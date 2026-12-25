import { DomainError, TIER_LIMITS, can } from "@dealdock/core";
import { prisma } from "../client";
import { Prisma } from "@prisma/client";
import { writeAudit } from "../audit-log";
import { decryptToken, encryptToken } from "../crypto";
import type { OrgId } from "../org-id";

/**
 * Connected-account lifecycle for the real Graph adapter (M3).
 * Tokens are AES-256-GCM encrypted at rest; decryption happens only here,
 * inside the repository layer, when building a ConnectedAccount for an adapter.
 */

/**
 * Appended to a released row's platform id (`<igUserId>#released:<row id>`), so the
 * unique (platform, igUserId) frees up for the workspace that took the account over.
 * Webhooks and syncs match the exact id, so they never reach a released row; Meta's
 * data-deletion callbacks still find it by this prefix (meta-deletion.ts).
 */
export const RELEASED_MARK = "#released:";

type LinkedElsewhere = { id: string; orgId: string; platform: string; igUserId: string; status: string; disconnectedAt: Date | null };

/**
 * An account (Instagram or Gmail) already linked to another workspace moves only when
 * that link no longer counts: it was disconnected there, that workspace is being
 * deleted, or the person connecting runs both workspaces (a seat that can manage
 * settings in each). Otherwise account_connected_to_other_org, so nothing moves
 * between tenants silently. The old row stays with the old workspace as history:
 * its threads, deals and money keep pointing at it; only its platform id is marked
 * released and its tokens are dropped.
 */
async function releaseFromOtherWorkspace(tx: Prisma.TransactionClient, existing: LinkedElsewhere, claimantClerkUserId?: string) {
  const owner = await tx.organization.findUnique({ where: { id: existing.orgId }, select: { deletionRequestedAt: true } });
  let released = existing.status === "disconnected" || Boolean(owner?.deletionRequestedAt);
  if (!released && claimantClerkUserId) {
    const seat = await tx.seat.findFirst({ where: { orgId: existing.orgId, user: { clerkUserId: claimantClerkUserId } }, select: { role: true } });
    released = Boolean(seat && can(seat.role, "manage_settings"));
  }
  if (!released) throw new DomainError("account_connected_to_other_org", 409);
  await tx.igAccount.update({
    where: { id: existing.id },
    data: {
      igUserId: `${existing.igUserId}${RELEASED_MARK}${existing.id}`,
      status: "disconnected",
      disconnectedAt: existing.disconnectedAt ?? new Date(),
      accessTokenEnc: null,
      refreshTokenEnc: null,
    },
  });
  await writeAudit(tx, {
    orgId: existing.orgId,
    seatId: null,
    action: existing.platform === "email" ? "email.released" : "ig.released",
    entityType: "ig_account",
    entityId: existing.id,
  });
}

const LINK_FIELDS = { id: true, orgId: true, platform: true, igUserId: true, status: true, disconnectedAt: true } as const;

/**
 * Connects run serializable so the plan cap holds. Postgres aborts one of two
 * transactions that touch the same rows at once (Prisma P2034); the work rolled
 * back, so running it again is safe. Without this, a busy moment reads as a failed connect.
 */
async function serializable<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (err) {
      if (attempt < 3 && err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2034") continue;
      throw err;
    }
  }
}

export async function connectGraphAccount(
  orgId: OrgId,
  input: {
    igUserId: string;
    handle: string;
    accountType: "business" | "creator";
    accessToken: string;
    /** Seconds; null = never expires (Unified Login system-user token); unset = Instagram Login's 60 days. */
    expiresIn?: number | null;
    /** The id Meta's deauthorize / data-deletion callbacks may carry (see IgAccount.metaUserId). */
    metaUserId?: string | null;
    /** Who started the connect: if they also run the workspace the account is linked to, it moves here. */
    claimantClerkUserId?: string;
  }
) {
  const accessTokenEnc = encryptToken(input.accessToken);
  const tokenExpiresAt = input.expiresIn === null ? null : new Date(Date.now() + (input.expiresIn ?? 60 * 86400) * 1000);
  return serializable(async (tx) => {
    // Serialize tier-cap decisions per organization. Count-then-create without
    // this lock lets two simultaneous OAuth callbacks exceed Solo/Roster caps.
    await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${orgId} FOR UPDATE`;
    let existing = await tx.igAccount.findFirst({
      where: { platform: "instagram", igUserId: input.igUserId },
      select: LINK_FIELDS,
    });
    if (existing && existing.orgId !== orgId) {
      await releaseFromOtherWorkspace(tx, existing, input.claimantClerkUserId);
      existing = null;
    }
    const org = await tx.organization.findUnique({ where: { id: orgId }, select: { tier: true } });
    if (!org) throw new DomainError("org_not_found", 404);
    // Only accounts in use take a place on the plan: a disconnected one keeps its history and frees its place, so
    // reconnecting it needs a free place again. One whose access ran out is still in use.
    if (!existing || existing.status === "disconnected") {
      const cap = TIER_LIMITS[org.tier].igAccounts;
      const inUse = await tx.igAccount.count({ where: { orgId, platform: "instagram", status: { not: "disconnected" } } });
      if (inUse >= cap) throw new DomainError(`ig_account_limit:${cap}`, 409);
    }
    // The free days (billing.ts FREE_DAYS) count from the first Instagram connect; a reconnect never restarts them.
    await tx.subscription.updateMany({ where: { orgId, activeUseStartedAt: null }, data: { activeUseStartedAt: new Date() } });
    if (existing) {
      // Reconnect: refresh token, reactivate, ingestion resumes.
      return tx.igAccount.update({
        where: { id: existing.id },
        data: {
          accessTokenEnc,
          tokenRefreshedAt: new Date(),
          tokenExpiresAt,
          handle: input.handle,
          accountType: input.accountType,
          status: "active",
          disconnectedAt: null,
          provider: "instagram_graph",
          ...(input.metaUserId ? { metaUserId: input.metaUserId } : {}),
        },
      });
    }
    // Disconnected ones count here: an inbox already belongs to one of them.
    const isFirst = (await tx.igAccount.count({ where: { orgId, platform: "instagram", NOT: { igUserId: { contains: RELEASED_MARK } } } })) === 0;
    const account = await tx.igAccount.create({
      data: {
        orgId,
        platform: "instagram",
        provider: "instagram_graph",
        igUserId: input.igUserId,
        metaUserId: input.metaUserId ?? null,
        handle: input.handle,
        accountType: input.accountType,
        accessTokenEnc,
        tokenRefreshedAt: new Date(),
        tokenExpiresAt,
      },
    });
    await tx.ingestionCheckpoint.create({
      data: { orgId, igAccountId: account.id },
    });
    await tx.voiceProfile.create({
      data: { orgId, igAccountId: account.id, enabled: false, sampleMessageIds: [] },
    });
    // A creator who started with Gmail: their inbox joins the first Instagram account, so it stays one creator,
    // and what they recorded on the inbox (deals, Revenue, offers, ignored senders) moves with it. Voice consent
    // does not: it was given for Gmail replies, so Instagram asks again.
    if (isFirst) {
      const inboxes = (await tx.igAccount.findMany({ where: { orgId, platform: "email", ownerAccountId: null }, select: { id: true } })).map((inbox) => inbox.id);
      if (inboxes.length) {
        const moved = { where: { orgId, igAccountId: { in: inboxes } }, data: { igAccountId: account.id } };
        await tx.igAccount.updateMany({ where: { id: { in: inboxes } }, data: { ownerAccountId: account.id } });
        await tx.deal.updateMany(moved);
        await tx.ledgerEntry.updateMany(moved);
        await tx.offer.updateMany(moved);
        await tx.ignoreListEntry.updateMany(moved);
      }
    }
    return account;
  });
}

/**
 * The creator account a new email inbox belongs to: the given Instagram
 * account, else the org's one in use. Roster workspaces have several creators,
 * so they must say which. Null when a solo workspace has no Instagram yet:
 * a creator starting with Gmail, whose inbox is then their creator account.
 */
export async function resolveInboxOwner(orgId: OrgId, igAccountId?: string) {
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { tier: true } });
  if (!org) throw new DomainError("org_not_found", 404);
  if (!igAccountId && org.tier === "roster") throw new DomainError("ig_account_required", 400);
  const accounts = await prisma.igAccount.findMany({
    where: { orgId, platform: "instagram", ...(igAccountId ? { id: igAccountId } : {}) },
    orderBy: [{ connectedAt: "asc" }, { id: "asc" }],
    select: { id: true, handle: true, status: true },
  });
  const found = accounts.find((account) => account.status !== "disconnected") ?? accounts[0];
  const owner = found ? { id: found.id, handle: found.handle } : null;
  if (!owner && igAccountId) throw new DomainError("ig_account_not_in_org", 404);
  return owner ?? null;
}

/**
 * Connects (or reconnects) a Gmail inbox for one creator account. One live
 * inbox per creator; an inbox still live for another creator must be
 * disconnected there first, so threads and money never move silently.
 */
export async function connectEmailAccount(
  orgId: OrgId,
  input: { ownerAccountId: string | null; address: string; accessToken: string; refreshToken: string; expiresIn: number }
) {
  const igUserId = input.address.toLowerCase();
  const tokens = {
    accessTokenEnc: encryptToken(input.accessToken),
    refreshTokenEnc: encryptToken(input.refreshToken),
    tokenRefreshedAt: new Date(),
    tokenExpiresAt: new Date(Date.now() + input.expiresIn * 1000),
  };
  return serializable(async (tx) => {
    // Same per-org lock as connectGraphAccount: two callbacks must not both pass the one-inbox check.
    await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${orgId} FOR UPDATE`;
    const owner = input.ownerAccountId
      ? await tx.igAccount.findFirst({ where: { id: input.ownerAccountId, orgId, platform: "instagram" }, select: { id: true } })
      : null;
    if (input.ownerAccountId && !owner) throw new DomainError("ig_account_not_in_org", 404);
    // No owner only while the workspace has no Instagram: connectGraphAccount adopts the inbox later.
    if (!owner && (await tx.igAccount.count({ where: { orgId, platform: "instagram" } })) > 0) throw new DomainError("ig_account_required", 400);
    const ownerId = owner?.id ?? null;
    let existing = await tx.igAccount.findFirst({
      where: { platform: "email", igUserId },
      select: { ...LINK_FIELDS, ownerAccountId: true },
    });
    // The Gmail callback doesn't know who started it, so only a link that no longer counts moves.
    if (existing && existing.orgId !== orgId) {
      await releaseFromOtherWorkspace(tx, existing);
      existing = null;
    }
    if (existing?.ownerAccountId && existing.ownerAccountId !== ownerId && existing.status !== "disconnected") {
      throw new DomainError("email_connected_to_other_creator", 409);
    }
    // One live inbox per creator; with no owner, one per workspace.
    const otherInbox = await tx.igAccount.findFirst({
      where: { orgId, platform: "email", ownerAccountId: ownerId, status: { not: "disconnected" }, ...(existing ? { id: { not: existing.id } } : {}) },
      select: { id: true },
    });
    if (otherInbox) throw new DomainError("email_account_limit", 409);
    if (existing) {
      return tx.igAccount.update({
        where: { id: existing.id },
        data: { ...tokens, handle: input.address, ownerAccountId: ownerId, status: "active", disconnectedAt: null },
      });
    }
    const account = await tx.igAccount.create({
      data: { orgId, platform: "email", provider: "gmail", igUserId, handle: input.address, accountType: "creator", ownerAccountId: ownerId, ...tokens },
    });
    await tx.ingestionCheckpoint.create({ data: { orgId, igAccountId: account.id } });
    await tx.voiceProfile.create({ data: { orgId, igAccountId: account.id, enabled: false, sampleMessageIds: [] } });
    return account;
  });
}

/** Settings → Email: the org's live inboxes (disconnected ones are history, not accounts). */
export async function listEmailAccounts(orgId: OrgId) {
  const accounts = await prisma.igAccount.findMany({
    where: { orgId, platform: "email", status: { not: "disconnected" } },
    orderBy: [{ connectedAt: "asc" }, { id: "asc" }],
    select: { id: true, handle: true, status: true, connectedAt: true, ownerAccountId: true, checkpoint: { select: { lastBackfillAt: true } } },
  });
  return accounts.map((account) => ({
    id: account.id,
    address: account.handle,
    status: account.status,
    connectedAt: account.connectedAt,
    lastSyncedAt: account.checkpoint?.lastBackfillAt ?? null,
    ownerAccountId: account.ownerAccountId,
  }));
}

/** ConnectedAccount for adapters — the only decryption path (send gate + backfill). */
export async function getConnectedAccount(orgId: OrgId, igAccountId: string) {
  const account = await prisma.igAccount.findFirst({
    where: { id: igAccountId, orgId },
    include: { checkpoint: { select: { syncCursor: true } } },
  });
  if (!account) return null;
  return {
    accountId: account.id,
    platformUserId: account.igUserId,
    handle: account.handle,
    accessToken: account.accessTokenEnc ? decryptToken(account.accessTokenEnc) : "",
    refreshToken: account.refreshTokenEnc ? decryptToken(account.refreshTokenEnc) : null,
    provider: account.provider,
    status: account.status,
    tokenRefreshedAt: account.tokenRefreshedAt,
    tokenExpiresAt: account.tokenExpiresAt,
    syncCursor: account.checkpoint?.syncCursor ?? null,
  };
}

export async function saveRefreshedGraphToken(orgId: OrgId, igAccountId: string, accessToken: string, expiresIn: number) {
  await prisma.igAccount.updateMany({
    where: { id: igAccountId, orgId, status: "active" },
    data: { accessTokenEnc: encryptToken(accessToken), tokenRefreshedAt: new Date(), tokenExpiresAt: new Date(Date.now() + expiresIn * 1000) },
  });
}

export async function disconnectAccount(orgId: OrgId, igAccountId: string, seatId: string, platform?: "instagram" | "email") {
  const account = await prisma.igAccount.findFirst({
    where: { id: igAccountId, orgId, ...(platform ? { platform } : {}) },
    select: { id: true, platform: true },
  });
  if (!account) throw new DomainError("account not in org", 404);

  // Ingestion stops immediately (PRD §6.1): consumers check status per job,
  // and the tokens are dropped, not just flagged.
  await prisma.$transaction([
    prisma.igAccount.update({
      where: { id: account.id },
      data: { status: "disconnected", disconnectedAt: new Date(), accessTokenEnc: null, refreshTokenEnc: null },
    }),
    writeAudit(prisma, {
      orgId,
      seatId,
      action: account.platform === "email" ? "email.disconnected" : "ig.disconnected",
      entityType: "ig_account",
      entityId: account.id,
    }),
  ]);
}

/** Org-scoped like every repo write (F11 / ADR-7) — never trust a bare id. */
export async function markTokenExpired(orgId: OrgId, igAccountId: string) {
  await prisma.igAccount.updateMany({
    where: { id: igAccountId, orgId, status: "active" },
    data: { status: "token_expired" },
  });
}

/**
 * SYSTEM context (no org scope): webhook receivers resolve which org an event
 * belongs to by the account's platform id (IGSID, or the Gmail address for a
 * Gmail push). Read-only, id-keyed.
 */
export async function findAccountByPlatformUserId(igUserId: string, platform: "instagram" | "email" = "instagram") {
  return prisma.igAccount.findFirst({
    where: { platform, igUserId, status: "active" },
    select: { id: true, orgId: true, provider: true },
  });
}

/** SYSTEM context: accounts a polling scheduler walks (ARCHITECTURE.md §4.3), by provider. */
export async function listActiveGraphAccounts(provider: "instagram_graph" | "gmail" = "instagram_graph") {
  const accounts = await prisma.igAccount.findMany({
    where: { provider, status: "active" },
    include: { checkpoint: true },
  });
  return accounts.map((a) => ({
    igAccountId: a.id,
    orgId: a.orgId,
    igUserId: a.igUserId,
    handle: a.handle,
    commentKeywords: a.commentKeywords,
    lastBackfillAt: a.checkpoint?.lastBackfillAt ?? null,
  }));
}

/** `syncCursor` (Gmail historyId) is saved with the sync it resumes after; Instagram passes none. */
export async function updateBackfillCheckpoint(orgId: OrgId, igAccountId: string, syncCursor?: string) {
  await prisma.ingestionCheckpoint.updateMany({
    where: { orgId, igAccountId },
    data: { lastBackfillAt: new Date(), ...(syncCursor ? { syncCursor } : {}) },
  });
}
