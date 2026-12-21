import {
  creatorNumbers, DomainError, isShortlistLive, offersForCreator, parseInstagramProfile, parseKnowledge, ShortlistRequestSchema, SHORTLIST_DAYS,
  type CurrencyCode, type PublicShortlist, type PublicShortlistCreator, type ShortlistDto, type ShortlistRequest,
} from "@dealdock/core";
import type { Prisma, Shortlist } from "@prisma/client";
import { prisma } from "../client";
import type { OrgId } from "../org-id";
import { writeAudit } from "../audit-log";
import { minorUnitsToNumber } from "../money";
import { requireSeatInOrg } from "../seat-scope";

/**
 * Shortlist for a brand (flag brandShortlist): a few of the workspace's
 * creators on one private page. The unguessable token is the capability; a
 * link runs out by itself and can be turned off. It reaches a brand only in a
 * reply a person approves, or when a person copies it.
 */

/** Stored creators read back: an entry that no longer validates is left out. */
function creatorsOf(value: unknown): ShortlistRequest["creators"] {
  const parsed = ShortlistRequestSchema.shape.creators.safeParse(value);
  return parsed.success ? parsed.data : [];
}

const toDto = (row: Shortlist): ShortlistDto => ({
  id: row.id, token: row.token, brandName: row.brandName, note: row.note, creators: creatorsOf(row.creators), showPrices: row.showPrices, showNumbers: row.showNumbers,
  threadId: row.threadId, createdAt: row.createdAt.toISOString(), expiresAt: row.expiresAt.toISOString(), revokedAt: row.revokedAt?.toISOString() ?? null,
});

export async function listShortlists(orgId: OrgId): Promise<ShortlistDto[]> {
  return (await prisma.shortlist.findMany({ where: { orgId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 50 })).map(toDto);
}

export async function createShortlist(orgId: OrgId, seatId: string, input: ShortlistRequest, token: string, now = new Date()): Promise<ShortlistDto> {
  await requireSeatInOrg(orgId, seatId);
  const parsed = ShortlistRequestSchema.safeParse(input);
  if (!parsed.success) throw new DomainError("invalid_shortlist", 400);
  const { creators, threadId, ...rest } = parsed.data;
  return prisma.$transaction(async (tx) => {
    const ids = creators.map((creator) => creator.igAccountId);
    if ((await tx.igAccount.count({ where: { orgId, id: { in: ids }, ownerAccountId: null, NOT: { platform: "email" } } })) !== ids.length) throw new DomainError("ig_account_not_in_org", 404);
    if (threadId && !(await tx.thread.findFirst({ where: { id: threadId, orgId }, select: { id: true } }))) throw new DomainError("thread_not_in_org", 404);
    const row = await tx.shortlist.create({
      data: { ...rest, orgId, token, threadId, creators: creators as unknown as Prisma.InputJsonValue, expiresAt: new Date(now.getTime() + SHORTLIST_DAYS * 86_400_000), createdBySeatId: seatId },
    });
    // The token itself is a capability: it never enters the audit log.
    await writeAudit(tx, { orgId, seatId, action: "shortlist.created", entityType: "shortlist", entityId: row.id, detail: { creators: ids.length, showPrices: row.showPrices, showNumbers: row.showNumbers } });
    return toDto(row);
  });
}

/** Turns the link off. Doing it twice changes nothing. */
export async function revokeShortlist(orgId: OrgId, seatId: string, shortlistId: string, now = new Date()): Promise<ShortlistDto> {
  await requireSeatInOrg(orgId, seatId);
  return prisma.$transaction(async (tx) => {
    const current = await tx.shortlist.findFirst({ where: { id: shortlistId, orgId } });
    if (!current) throw new DomainError("shortlist_not_found", 404);
    if (current.revokedAt) return toDto(current);
    const row = await tx.shortlist.update({ where: { id: current.id }, data: { revokedAt: now } });
    await writeAudit(tx, { orgId, seatId, action: "shortlist.turned_off", entityType: "shortlist", entityId: row.id, detail: {} });
    return toDto(row);
  });
}

/**
 * SYSTEM CONTEXT: a shortlist link. Public data only: handles, what they make,
 * when they're free, and prices and numbers when the person who made it turned
 * them on. Never why someone isn't free, and never another brand. Null when
 * the link is off, has run out or never existed.
 */
export async function getPublicShortlist(token: string, opts: { knowledge: boolean; profile: boolean }, now = new Date()): Promise<PublicShortlist | null> {
  const row = await prisma.shortlist.findUnique({ where: { token }, include: { org: { select: { name: true, currencyCode: true, locale: true, timezone: true } } } });
  if (!row || !isShortlistLive(row, now)) return null;
  const picked = creatorsOf(row.creators);
  const [accounts, offers] = await Promise.all([
    prisma.igAccount.findMany({
      where: { orgId: row.orgId, id: { in: picked.map((creator) => creator.igAccountId) }, NOT: { status: "disconnected" } },
      select: { id: true, handle: true, knowledge: true, instagramProfile: true, rateCardStats: true },
    }),
    row.showPrices
      ? prisma.offer.findMany({ where: { orgId: row.orgId, active: true, dealType: "brand", currencyCode: row.org.currencyCode }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] })
      : Promise.resolve([]),
  ]);
  const creators = picked.flatMap((entry): PublicShortlistCreator[] => {
    const account = accounts.find((candidate) => candidate.id === entry.igAccountId);
    if (!account) return [];
    const knowledge = opts.knowledge ? parseKnowledge(account.knowledge) : null;
    const numbers = row.showNumbers && account.rateCardStats ? creatorNumbers(knowledge?.audience ?? null, opts.profile ? parseInstagramProfile(account.instagramProfile) : null) : null;
    const priced = offersForCreator(offers, account.id)
      .filter((offer) => offer.priceMinMinor !== null || offer.priceMaxMinor !== null)
      .slice(0, 8)
      .map((offer) => ({ name: offer.name, priceMinMinor: offer.priceMinMinor === null ? null : minorUnitsToNumber(offer.priceMinMinor), priceMaxMinor: offer.priceMaxMinor === null ? null : minorUnitsToNumber(offer.priceMaxMinor) }));
    return [{
      handle: account.handle, niche: knowledge?.you.niche ?? null, city: knowledge?.you.city ?? null,
      followers: numbers?.followers ?? null, engagementPercent: numbers?.engagementPercent ?? null,
      freeFrom: entry.freeFrom, offers: priced.length ? priced : null,
    }];
  });
  if (creators.length === 0) return null;
  return { brandName: row.brandName, note: row.note, from: row.org.name, createdAt: row.createdAt.toISOString(), currencyCode: row.org.currencyCode as CurrencyCode, locale: row.org.locale, timeZone: row.org.timezone, creators };
}
