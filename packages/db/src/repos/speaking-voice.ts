import { voiceDisclosureRequired, DomainError, type SpeakingVoiceDto } from "@dealdock/core";
import type { Prisma } from "@prisma/client";
import { prisma } from "../client";
import type { OrgId } from "../org-id";
import { writeAudit } from "../audit-log";
import { requireIgAccountInOrg, requireSeatInOrg } from "../seat-scope";
import { audioAssetData } from "./media";
import { requireConsentSeat } from "./consent-person";

/**
 * Cloned speaking voice (F9). Read helpers shared by the voice studio, thread
 * DTOs and the send gate; creation/revocation live beside them (BE media owner).
 * Consent is separate from writing-style consent: the creator reads a consent
 * statement aloud, and revocation deletes the vendor voice and recordings.
 */

export async function getSpeakingVoice(orgId: OrgId, igAccountId: string) {
  return prisma.speakingVoice.findFirst({ where: { orgId, igAccountId } });
}

/** The DTO every surface shows; "none" when the account never recorded a voice. */
export async function getSpeakingVoiceSummary(orgId: OrgId, igAccountId: string): Promise<SpeakingVoiceDto> {
  const voice = await getSpeakingVoice(orgId, igAccountId);
  if (!voice) {
    return { status: "none", provider: null, consentedAt: null, sampleSeconds: 0, disclosureEnabled: true, lastError: null, createdAt: null };
  }
  return {
    status: voice.status,
    provider: voice.provider,
    consentedAt: voice.consentedAt.toISOString(),
    sampleSeconds: voice.sampleSeconds,
    disclosureEnabled: voice.disclosureEnabled,
    lastError: voice.lastError,
    createdAt: voice.createdAt.toISOString(),
  };
}

/**
 * The voice a voice note may be sent with, or null: ready, unrevoked, held by
 * a vendor (externalVoiceId). Pass the deployment's provider kind to also
 * require that this vendor holds it (switching SPEECH_PROVIDER strands voices
 * cloned elsewhere); a null provider matches no voice.
 */
export async function getReadySpeakingVoice(orgId: OrgId, igAccountId: string, provider?: string | null) {
  const [voice, org] = await Promise.all([
    getSpeakingVoice(orgId, igAccountId),
    prisma.organization.findUnique({ where: { id: orgId }, select: { currencyCode: true } }),
  ]);
  if (!voice || voice.status !== "ready" || voice.revokedAt || !voice.externalVoiceId) return null;
  if (provider !== undefined && voice.provider !== provider) return null;
  // A setting saved before the rule (or edited directly) never silences a required disclosure.
  const disclosureEnabled = voice.disclosureEnabled || voiceDisclosureRequired(org?.currencyCode ?? "");
  return { ...voice, disclosureEnabled, externalVoiceId: voice.externalVoiceId };
}

/** A voice note may be sent only with a voice getReadySpeakingVoice returns. */
export async function isSpeakingVoiceReady(orgId: OrgId, igAccountId: string, provider?: string | null): Promise<boolean> {
  return (await getReadySpeakingVoice(orgId, igAccountId, provider)) !== null;
}

export interface RecordedTake {
  bytes: Uint8Array;
  mimeType: string;
  durationMs: number;
}

/** Lock the account row so (re)recordings and revocations of one voice never interleave. */
async function lockAccount(tx: Prisma.TransactionClient, orgId: OrgId, igAccountId: string) {
  const account = await requireIgAccountInOrg(orgId, igAccountId, tx);
  await tx.$queryRaw`SELECT "id" FROM "IgAccount" WHERE "id" = ${account.id} FOR UPDATE`;
  return account.id;
}

export type VendorVoiceDeletionReason = "replaced" | "revoked" | "discarded" | "account_deleted" | "org_deleted";

/**
 * Hand a vendor voice to durable deletion inside the caller's transaction, the
 * same one that stops DealDock using it, so the vendor id is never forgotten
 * before the vendor confirms (VendorVoiceDeletion). Idempotent per vendor id.
 */
export async function queueVendorVoiceDeletion(
  tx: Prisma.TransactionClient,
  input: { orgId: string; provider: string; externalVoiceId: string; reason: VendorVoiceDeletionReason },
) {
  const row = await tx.vendorVoiceDeletion.upsert({
    where: { provider_externalVoiceId: { provider: input.provider, externalVoiceId: input.externalVoiceId } },
    create: input,
    update: {},
    select: { id: true },
  });
  return row.id;
}

/**
 * Begin (re)creating an account's cloned voice: store the spoken consent and
 * the sample takes, and mark the voice "pending" with the statement the
 * creator read aloud. Earlier recordings are replaced; the earlier vendor
 * voice (if any) is queued for deletion, and its deletion id returned so the
 * caller can start the job.
 */
export async function startSpeakingVoice(
  orgId: OrgId,
  input: {
    igAccountId: string;
    seatId: string;
    provider: string;
    consentStatement: string;
    consentTake: RecordedTake;
    sampleTakes: RecordedTake[];
  }
) {
  return prisma.$transaction(async (tx) => {
    await requireSeatInOrg(orgId, input.seatId, tx);
    const igAccountId = await lockAccount(tx, orgId, input.igAccountId);
    // Only the person the account belongs to may clone their own voice (research 03 §5), never an org role.
    await requireConsentSeat(orgId, igAccountId, input.seatId, "speaking", tx);
    const previous = await tx.speakingVoice.findFirst({ where: { orgId, igAccountId } });
    const takes = [
      { kind: "consent" as const, ...input.consentTake },
      ...input.sampleTakes.map((take) => ({ kind: "voice_sample" as const, ...take })),
    ];
    // sampleAssetIds lists every recording of this voice, the consent take first.
    const assetIds: string[] = [];
    for (const take of takes) {
      const asset = await tx.audioAsset.create({ data: audioAssetData(orgId, take), select: { id: true } });
      assetIds.push(asset.id);
    }
    if (previous?.sampleAssetIds.length) {
      await tx.audioAsset.deleteMany({ where: { orgId, id: { in: previous.sampleAssetIds } } });
    }
    const data = {
      provider: input.provider,
      externalVoiceId: null,
      status: "pending" as const,
      consentStatement: input.consentStatement,
      consentedAt: new Date(),
      consentSeatId: input.seatId,
      sampleSeconds: Math.round(takes.reduce((sum, take) => sum + take.durationMs, 0) / 100) / 10,
      sampleAssetIds: assetIds,
      lastError: null,
      revokedAt: null,
    };
    const voice = await tx.speakingVoice.upsert({
      where: { igAccountId },
      create: { orgId, igAccountId, ...data },
      // Keeps the creator's disclosure choice; a new revision voids clips approved in the old voice.
      update: { ...data, revision: { increment: 1 } },
      select: { id: true },
    });
    const replacedDeletionId = previous?.externalVoiceId
      ? await queueVendorVoiceDeletion(tx, { orgId, provider: previous.provider, externalVoiceId: previous.externalVoiceId, reason: "replaced" })
      : null;
    return { voiceId: voice.id, assetIds, replacedDeletionId };
  });
}

/**
 * Record the vendor's answer for the attempt identified by its recordings.
 * A newer recording or a revocation in the meantime wins: nothing is written.
 * A vendor voice that isn't kept (that race, or an error such as the vendor
 * wanting verification) is queued for deletion; its id comes back as
 * `deletionId` for the caller to start the job.
 */
export async function completeSpeakingVoice(
  orgId: OrgId,
  input: { voiceId: string; seatId: string; assetIds: string[]; provider: string; externalVoiceId?: string; error?: string }
) {
  return prisma.$transaction(async (tx) => {
    const ready = Boolean(input.externalVoiceId) && !input.error;
    const updated = await tx.speakingVoice.updateMany({
      where: { id: input.voiceId, orgId, status: "pending", sampleAssetIds: { equals: input.assetIds } },
      data: ready
        ? { status: "ready", externalVoiceId: input.externalVoiceId, lastError: null }
        : { status: "failed", externalVoiceId: null, lastError: input.error ?? "clone_failed" },
    });
    const kept = ready && updated.count > 0;
    const deletionId = input.externalVoiceId && !kept
      ? await queueVendorVoiceDeletion(tx, { orgId, provider: input.provider, externalVoiceId: input.externalVoiceId, reason: "discarded" })
      : null;
    if (!updated.count) return { applied: false as const, deletionId };
    await writeAudit(tx, {
      orgId,
      seatId: input.seatId,
      action: ready ? "voice.clone_created" : "voice.clone_failed",
      entityType: "speaking_voice",
      entityId: input.voiceId,
      detail: ready ? { recordings: input.assetIds.length } : { error: input.error ?? "clone_failed" },
    });
    return { applied: true as const, deletionId };
  });
}

/**
 * Revoke the cloned voice: unusable at once, recordings deleted, audit row,
 * and the vendor voice queued for deletion in the same transaction (its
 * deletion id comes back for the caller to start the job). Null when the
 * account never had a speaking voice.
 */
export async function revokeSpeakingVoice(orgId: OrgId, igAccountId: string, seatId: string) {
  await requireSeatInOrg(orgId, seatId);
  return prisma.$transaction(async (tx) => {
    const accountId = await lockAccount(tx, orgId, igAccountId);
    const voice = await tx.speakingVoice.findFirst({ where: { orgId, igAccountId: accountId } });
    if (!voice) return null;
    if (voice.sampleAssetIds.length) {
      await tx.audioAsset.deleteMany({ where: { orgId, id: { in: voice.sampleAssetIds } } });
    }
    const deletionId = voice.externalVoiceId
      ? await queueVendorVoiceDeletion(tx, { orgId, provider: voice.provider, externalVoiceId: voice.externalVoiceId, reason: "revoked" })
      : null;
    if (voice.status !== "revoked" || voice.externalVoiceId) {
      await tx.speakingVoice.update({
        where: { id: voice.id },
        data: { status: "revoked", revokedAt: voice.revokedAt ?? new Date(), externalVoiceId: null, sampleAssetIds: [], lastError: null },
      });
    }
    if (voice.status !== "revoked") {
      await writeAudit(tx, { orgId, seatId, action: "voice.clone_revoked", entityType: "speaking_voice", entityId: voice.id });
    }
    return { voiceId: voice.id, deletionId };
  });
}

/** Accounts whose voice still needs revoking (account deletion). */
export async function listSpeakingVoicesToRevoke(orgId: OrgId) {
  return prisma.speakingVoice.findMany({
    where: { orgId, OR: [{ status: { not: "revoked" } }, { externalVoiceId: { not: null } }] },
    select: { igAccountId: true },
  });
}

/** Queue every vendor voice an org or one account still holds, inside a hard delete's transaction. */
export async function queueVendorVoiceDeletionsFor(
  tx: Prisma.TransactionClient,
  where: { orgId: string; igAccountId?: string },
  reason: "account_deleted" | "org_deleted",
) {
  const voices = await tx.speakingVoice.findMany({
    where: { ...where, externalVoiceId: { not: null } },
    select: { orgId: true, provider: true, externalVoiceId: true },
  });
  for (const voice of voices) {
    await queueVendorVoiceDeletion(tx, { orgId: voice.orgId, provider: voice.provider, externalVoiceId: voice.externalVoiceId!, reason });
  }
  return voices.length;
}

/** SYSTEM-CONTEXT (worker): one queued vendor deletion. */
export async function getVendorVoiceDeletion(id: string) {
  return prisma.vendorVoiceDeletion.findUnique({ where: { id } });
}

/** SYSTEM-CONTEXT (worker): vendor deletions not yet confirmed, oldest first. */
export async function listPendingVendorVoiceDeletions(limit = 100) {
  return prisma.vendorVoiceDeletion.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true },
  });
}

/**
 * SYSTEM-CONTEXT (worker): record one vendor call. Only the vendor's
 * confirmation sets deletedAt; a failure keeps the row (and the vendor id)
 * for the next retry, with the vendor's machine code, never prose.
 */
export async function settleVendorVoiceDeletion(id: string, outcome: { deleted: true } | { error: string }) {
  await prisma.vendorVoiceDeletion.updateMany({
    where: { id, deletedAt: null },
    data: "deleted" in outcome
      ? { deletedAt: new Date(), lastError: null, attempts: { increment: 1 } }
      : { lastError: outcome.error.slice(0, 200), attempts: { increment: 1 } },
  });
}

/** SYSTEM-CONTEXT (worker): drop deletion receipts once the vendor confirmed them long enough ago. */
export async function purgeConfirmedVendorVoiceDeletions(now = new Date(), keepDays = 30) {
  const { count } = await prisma.vendorVoiceDeletion.deleteMany({ where: { deletedAt: { lt: new Date(now.getTime() - keepDays * 864e5) } } });
  return count;
}

/** The AI-voice disclosure (on by default), spoken at the start of each voice note. Required in India. */
export async function setSpeakingVoiceDisclosure(orgId: OrgId, igAccountId: string, seatId: string, enabled: boolean) {
  await requireSeatInOrg(orgId, seatId);
  if (!enabled) {
    const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { currencyCode: true } });
    if (voiceDisclosureRequired(org?.currencyCode ?? "")) throw new DomainError("disclosure_required", 409);
  }
  await prisma.$transaction(async (tx) => {
    const voice = await tx.speakingVoice.findFirst({ where: { orgId, igAccountId }, select: { id: true } });
    if (!voice) throw new DomainError("speaking_voice_not_found", 404);
    await tx.speakingVoice.update({ where: { id: voice.id }, data: { disclosureEnabled: enabled } });
    await writeAudit(tx, {
      orgId,
      seatId,
      action: enabled ? "voice.disclosure_enabled" : "voice.disclosure_disabled",
      entityType: "speaking_voice",
      entityId: voice.id,
    });
  });
}
