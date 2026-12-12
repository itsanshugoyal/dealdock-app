import { DomainError } from "@dealdock/core";
import type { Prisma } from "@prisma/client";
import { prisma } from "../client";
import { writeAudit } from "../audit-log";
import type { OrgId } from "../org-id";
import { creatorAccountOf, requireSeatInOrg } from "../seat-scope";

type ScopeClient = Pick<Prisma.TransactionClient, "seat" | "igAccount">;

/** Writing consent lets DealDock learn how an account writes; speaking consent clones a person's voice. */
export type ConsentPurpose = "writing" | "speaking";

/**
 * Consent ownership: writing- and speaking-voice consent for a creator account
 * comes from the person the account belongs to. IgAccount.consentSeatId names
 * that person. Without it, a solo or studio workspace (one creator by design)
 * falls back to its creator seat. An agency (roster) workspace falls back to
 * it for writing only, the agency's own call as it already runs the account;
 * speaking consent there needs the account's own person to be set.
 * shortcut: roster writing consent falls back to the owner seat until an in-app way to name the account's person exists (pending.md).
 * A channel inbox (Gmail) answers to its creator account.
 */
export async function consentSeatOf(orgId: OrgId, igAccountId: string, purpose: ConsentPurpose, client: ScopeClient = prisma): Promise<string | null> {
  const creatorId = await creatorAccountOf(orgId, igAccountId, client);
  const account = await client.igAccount.findFirst({
    where: { id: creatorId, orgId },
    select: { consentSeatId: true, org: { select: { tier: true } } },
  });
  if (account?.consentSeatId) return account.consentSeatId;
  if (!account || (account.org.tier === "roster" && purpose === "speaking")) return null;
  const creator = await client.seat.findFirst({ where: { orgId, role: "creator" }, orderBy: { createdAt: "asc" }, select: { id: true } });
  return creator?.id ?? null;
}

export async function isConsentSeat(orgId: OrgId, igAccountId: string, seatId: string, purpose: ConsentPurpose, client: ScopeClient = prisma) {
  return (await consentSeatOf(orgId, igAccountId, purpose, client)) === seatId;
}

/** Granting consent needs the account's own person; anyone else gets 403 consent_person_required. */
export async function requireConsentSeat(orgId: OrgId, igAccountId: string, seatId: string, purpose: ConsentPurpose, client: ScopeClient = prisma) {
  if (!(await isConsentSeat(orgId, igAccountId, seatId, purpose, client))) throw new DomainError("consent_person_required", 403);
}

/**
 * Name the person a creator account belongs to (null restores the default).
 * No route calls this: on agency workspaces DealDock sets it during personal
 * onboarding, after confirming who the creator is, so a workspace admin can't
 * appoint themselves for a creator they don't represent. Audited.
 */
export async function setAccountConsentSeat(orgId: OrgId, igAccountId: string, seatId: string | null, actorSeatId: string | null = null) {
  return prisma.$transaction(async (tx) => {
    if (seatId) await requireSeatInOrg(orgId, seatId, tx);
    const account = await tx.igAccount.findFirst({ where: { id: igAccountId, orgId }, select: { id: true, ownerAccountId: true } });
    if (!account) throw new DomainError("ig_account_not_in_org", 404);
    // A channel inbox has no person of its own; set its creator account instead.
    if (account.ownerAccountId) throw new DomainError("consent_person_on_creator_account", 400);
    await tx.igAccount.update({ where: { id: account.id }, data: { consentSeatId: seatId } });
    await writeAudit(tx, {
      orgId,
      seatId: actorSeatId,
      action: "voice.consent_person_set",
      entityType: "ig_account",
      entityId: account.id,
      detail: { consentSeatId: seatId },
    });
  });
}
