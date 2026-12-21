import { createHash } from "node:crypto";
import { DomainError } from "@dealdock/core";
import { prisma } from "../client";
import type { OrgId } from "../org-id";
import { advanceThreadClocks } from "../thread-writes";

/**
 * Audio clips (F8 voice notes in, F9 voice notes out). Bytes live in
 * AudioAsset (pilot scale; object storage later) and leave the database only
 * through GET /media/a/:id. Content is never logged.
 */

/** Instagram's audio cap; the AudioAsset_size_cap CHECK enforces the same bound. */
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

export interface AudioClipInput {
  kind: "voice_sample" | "consent" | "tts" | "inbound";
  bytes: Uint8Array;
  mimeType: string;
  durationMs?: number | null;
  /** TTS source text or transcript snapshot. */
  text?: string | null;
  expiresAt?: Date | null;
}

export function audioAssetData(orgId: OrgId, clip: AudioClipInput) {
  if (!clip.bytes.length || clip.bytes.length > MAX_AUDIO_BYTES) throw new DomainError("audio_size_out_of_bounds", 400);
  return {
    orgId,
    kind: clip.kind,
    mimeType: clip.mimeType,
    // Prisma accepts any Uint8Array view at runtime; its Bytes type is the narrower ArrayBuffer-backed one.
    bytes: clip.bytes as Uint8Array<ArrayBuffer>,
    sizeBytes: clip.bytes.length,
    durationMs: clip.durationMs ?? null,
    text: clip.text ?? null,
    sha256: createHash("sha256").update(clip.bytes).digest("hex"),
    expiresAt: clip.expiresAt ?? null,
  };
}

/** Store one clip (TTS reply or preview); returns metadata, never bytes. */
export async function createAudioAsset(orgId: OrgId, clip: AudioClipInput) {
  return prisma.audioAsset.create({
    data: audioAssetData(orgId, clip),
    select: { id: true, mimeType: true, sizeBytes: true, durationMs: true, sha256: true, expiresAt: true },
  });
}

/**
 * What an approved voice note is bound to: its draft, the voice at one
 * revision, and the exact words spoken (the disclosure included). The sent
 * clip must be the one previewed for this binding.
 */
export interface VoiceNoteBinding {
  draftId: string;
  voiceId: string;
  voiceRevision: number;
  text: string;
}

function voiceNoteBindingKey(orgId: OrgId, binding: VoiceNoteBinding) {
  return createHash("sha256")
    .update(JSON.stringify([orgId, binding.draftId, binding.voiceId, binding.voiceRevision, binding.text]))
    .digest("hex");
}

/** How long one request may take to synthesize a claimed clip before another may take the claim over. */
const VOICE_NOTE_CLAIM_MS = 2 * 60_000;

export type VoiceNoteClaim =
  | { status: "ready"; clipId: string; mimeType: string; expiresAt: Date }
  | { status: "busy" }
  | { status: "claimed"; clipId: string };

/**
 * The one clip for a voice-note binding. "ready": it exists, reuse it and
 * synthesize nothing. "busy": another request is making it right now.
 * "claimed": the caller synthesizes it, then fillVoiceNoteClip (or
 * releaseVoiceNoteClip on failure). The claim is an empty placeholder row
 * under the unique bindingKey, so of two concurrent previews exactly one
 * inserts it; an expired clip or abandoned claim is taken over atomically.
 */
export async function claimVoiceNoteClip(orgId: OrgId, binding: VoiceNoteBinding, now = new Date()): Promise<VoiceNoteClaim> {
  const bindingKey = voiceNoteBindingKey(orgId, binding);
  const placeholder = {
    mimeType: "application/octet-stream",
    bytes: new Uint8Array(0),
    sizeBytes: 0,
    durationMs: null,
    sha256: "",
    text: binding.text,
    expiresAt: new Date(now.getTime() + VOICE_NOTE_CLAIM_MS),
  };
  const existing = await prisma.audioAsset.findUnique({
    where: { bindingKey },
    select: { id: true, sizeBytes: true, mimeType: true, expiresAt: true },
  });
  if (existing?.expiresAt && existing.expiresAt > now) {
    return existing.sizeBytes > 0
      ? { status: "ready", clipId: existing.id, mimeType: existing.mimeType, expiresAt: existing.expiresAt }
      : { status: "busy" };
  }
  if (existing) {
    const taken = await prisma.audioAsset.updateMany({ where: { id: existing.id, expiresAt: { lte: now } }, data: placeholder });
    return taken.count === 1 ? { status: "claimed", clipId: existing.id } : { status: "busy" };
  }
  try {
    const created = await prisma.audioAsset.create({ data: { orgId, kind: "tts", bindingKey, ...placeholder }, select: { id: true } });
    return { status: "claimed", clipId: created.id };
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") return { status: "busy" };
    throw err;
  }
}

/** Store the synthesized audio in a claimed clip. False if the claim was lost meanwhile. */
export async function fillVoiceNoteClip(
  orgId: OrgId,
  clipId: string,
  audio: { bytes: Uint8Array; mimeType: string; durationMs?: number | null },
  expiresAt: Date,
) {
  const data = audioAssetData(orgId, { kind: "tts", ...audio, expiresAt });
  const filled = await prisma.audioAsset.updateMany({
    where: { id: clipId, orgId, sizeBytes: 0 },
    data: { mimeType: data.mimeType, bytes: data.bytes, sizeBytes: data.sizeBytes, durationMs: data.durationMs, sha256: data.sha256, expiresAt },
  });
  return filled.count === 1;
}

/** Give up a claim whose synthesis failed, so the next preview may try again at once. */
export async function releaseVoiceNoteClip(orgId: OrgId, clipId: string) {
  await prisma.audioAsset.deleteMany({ where: { id: clipId, orgId, sizeBytes: 0 } });
}

/**
 * The send gate's check: the clip the approver previewed is still bound to
 * this draft, voice revision and spoken text, and still live. It is kept
 * until keepUntil for the platform to fetch, and its stored source text comes
 * back for the disclosure check. Null: the approval no longer matches (text
 * or voice changed, or the clip expired) and needs a new preview.
 */
export async function takeApprovedVoiceNoteClip(orgId: OrgId, clipId: string, binding: VoiceNoteBinding, keepUntil: Date, now = new Date()) {
  const taken = await prisma.audioAsset.updateMany({
    where: {
      id: clipId,
      orgId,
      kind: "tts",
      bindingKey: voiceNoteBindingKey(orgId, binding),
      sizeBytes: { gt: 0 },
      expiresAt: { gt: now },
    },
    data: { expiresAt: keepUntil },
  });
  if (taken.count !== 1) return null;
  const clip = await prisma.audioAsset.findUniqueOrThrow({ where: { id: clipId }, select: { text: true } });
  return { text: clip.text ?? "" };
}

/**
 * SYSTEM-CONTEXT (no org claim): GET /media/a/:id hands a clip to Meta's
 * fetcher or an <audio> element. The HMAC-signed, expiring link checked by
 * the API before this read IS the capability; expired clips are never served.
 */
export async function getAudioAssetForDelivery(assetId: string, now = new Date()) {
  return prisma.audioAsset.findFirst({
    where: { id: assetId, sizeBytes: { gt: 0 }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    select: { mimeType: true, bytes: true, sizeBytes: true },
  });
}

export type InboundMediaOutcome =
  | { status: "ready"; audio: { bytes: Uint8Array; mimeType: string; durationMs?: number | null }; transcript?: string | null; transcriptLanguage?: string | null }
  | { status: "failed" | "unavailable" };

/**
 * Settle a voice note the worker just processed: keep the clip (kind
 * inbound, no expiry — it lives and dies with its message through retention
 * and org deletion), link it, record the transcript, and release the held
 * classification hand-off in the same transaction so the classifier reads
 * the transcript. Idempotent: only a message still "pending" is settled.
 */
export async function completeInboundMedia(orgId: OrgId, messageId: string, outcome: InboundMediaOutcome) {
  return prisma.$transaction(async (tx) => {
    const message = await tx.message.findFirst({
      where: { id: messageId, orgId, direction: "inbound" },
      select: { id: true, igMessageId: true, mediaStatus: true },
    });
    if (!message) throw new DomainError("message_not_in_org", 404);
    if (message.mediaStatus !== "pending") return { settled: false as const };
    const asset = outcome.status === "ready"
      ? await tx.audioAsset.create({ data: audioAssetData(orgId, { kind: "inbound", ...outcome.audio }), select: { id: true } })
      : null;
    await tx.message.update({
      where: { id: message.id },
      data: outcome.status === "ready"
        ? {
            mediaStatus: "ready",
            audioAssetId: asset!.id,
            durationMs: outcome.audio.durationMs ?? null,
            transcript: outcome.transcript?.trim() || null,
            transcriptLanguage: outcome.transcriptLanguage ?? null,
          }
        : { mediaStatus: outcome.status },
    });
    // Release only a hold no dispatcher has claimed yet, so it is never published twice.
    await tx.outboxEvent.updateMany({
      where: { orgId, kind: "classification", dedupeKey: `classification:${message.igMessageId}`, processedAt: null, leasedAt: null },
      data: { leaseExpiresAt: null },
    });
    return { settled: true as const, audioAssetId: asset?.id ?? null };
  });
}

/** Show a sent voice note as audio in the thread: link the approved TTS clip to its outbound message. */
export async function attachVoiceNoteToMessage(orgId: OrgId, messageId: string, audioAssetId: string) {
  const asset = await prisma.audioAsset.findFirst({
    where: { id: audioAssetId, orgId, kind: "tts" },
    select: { id: true, durationMs: true },
  });
  if (!asset) throw new DomainError("audio_asset_not_in_org", 404);
  await prisma.message.updateMany({
    where: { id: messageId, orgId, direction: "outbound", audioAssetId: null },
    data: { contentType: "audio", audioAssetId: asset.id, mediaStatus: "ready", durationMs: asset.durationMs, origin: "dealdock" },
  });
}

/**
 * The AI-voice disclosure text sent right after a voice note under the same
 * human approval: an outbound DealDock message, never creator style
 * evidence. If the platform echo got here first (as "native"), correct it.
 */
export async function recordVoiceNoteDisclosure(
  orgId: OrgId,
  input: { threadId: string; platformMessageId: string; text: string; sentAt: Date }
) {
  return prisma.$transaction(async (tx) => {
    const thread = await tx.thread.findFirst({ where: { id: input.threadId, orgId }, select: { id: true } });
    if (!thread) throw new DomainError("thread_not_in_org", 404);
    const message = await tx.message.upsert({
      where: { igMessageId: input.platformMessageId },
      create: {
        orgId,
        threadId: thread.id,
        igMessageId: input.platformMessageId,
        direction: "outbound",
        text: input.text,
        sentAt: input.sentAt,
        origin: "dealdock",
      },
      update: {},
      select: { id: true, orgId: true, threadId: true, direction: true, origin: true },
    });
    if (message.orgId !== orgId || message.threadId !== thread.id || message.direction !== "outbound") {
      throw new DomainError("platform_message_collision_conflict", 409);
    }
    if (message.origin !== "dealdock") await tx.message.update({ where: { id: message.id }, data: { origin: "dealdock" } });
    await advanceThreadClocks(tx, thread.id, "outbound", input.sentAt);
    return { messageId: message.id };
  });
}
