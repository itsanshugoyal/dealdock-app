import {
  DomainError, parseKnowledge, CreatorKnowledgeSchema, InstagramProfileSchema, isFeatureEnabled, knowledgeSuggestions, normalizeDealTerms, parseInstagramProfile,
  type CreatorKnowledge, type InstagramProfile, type KnowledgeResponse,
} from "@dealdock/core";
import type { Prisma } from "@prisma/client";
import { prisma } from "../client";
import type { OrgId } from "../org-id";
import { writeAudit } from "../audit-log";
import { creatorAccountOf, requireIgAccountInOrg, requireSeatInOrg } from "../seat-scope";
import { refreshEstimatesQuietly } from "./estimates";

/** Brands from this creator's paid deals, newest first, each once. */
export async function pastBrandsOf(orgId: OrgId, igAccountId: string, limit = 8): Promise<string[]> {
  const deals = await prisma.deal.findMany({
    where: { orgId, igAccountId, deletedAt: null, stage: "paid", dealType: "brand" },
    orderBy: { paidAt: "desc" },
    take: 40,
    select: { counterpartyName: true, counterpartyHandle: true, thread: { select: { participantName: true, participantHandle: true } } },
  });
  const names = deals.map((deal) => (deal.thread?.participantName ?? deal.counterpartyName ?? deal.thread?.participantHandle ?? deal.counterpartyHandle).trim()).filter(Boolean);
  return [...new Map(names.map((name) => [name.toLowerCase(), name])).values()].slice(0, limit);
}

/** About you for one creator account (an email inbox reads its creator's). Never another org's. */
export async function getKnowledge(orgId: OrgId, accountId: string, now = new Date()): Promise<KnowledgeResponse> {
  const igAccountId = await creatorAccountOf(orgId, accountId);
  // Instagram profile sync (flag instagramProfileSync): the stored profile and answers from this creator's own deals.
  const withInstagram = isFeatureEnabled("instagramProfileSync");
  const [account, pastBrands, deals, org] = await Promise.all([
    prisma.igAccount.findFirst({ where: { id: igAccountId, orgId }, select: { knowledge: true, knowledgeUpdatedAt: true, instagramProfile: true } }),
    pastBrandsOf(orgId, igAccountId),
    withInstagram
      ? prisma.deal.findMany({ where: { orgId, igAccountId, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 60, select: { stage: true, counterpartyName: true, counterpartyHandle: true, terms: true } })
      : Promise.resolve([]),
    withInstagram ? prisma.organization.findUnique({ where: { id: orgId }, select: { timezone: true } }) : Promise.resolve(null),
  ]);
  if (!account) throw new DomainError("ig_account_not_in_org", 404);
  const knowledge = parseKnowledge(account.knowledge);
  return {
    igAccountId,
    knowledge,
    pastBrands,
    updatedAt: account.knowledgeUpdatedAt?.toISOString() ?? null,
    ...(withInstagram
      ? {
          instagram: parseInstagramProfile(account.instagramProfile),
          suggestions: knowledgeSuggestions(knowledge, deals.map((deal) => ({ ...deal, terms: normalizeDealTerms(deal.terms) })), now.getTime(), org?.timezone ?? "UTC"),
        }
      : {}),
  };
}

/** The creator account an account id stands for: an email inbox reads its creator's. Never another org's. */
export function creatorAccountIdOf(orgId: OrgId, accountId: string): Promise<string> {
  return creatorAccountOf(orgId, accountId);
}

/** The profile last read from Instagram for a creator account, or null. */
export async function instagramProfileOf(orgId: OrgId, igAccountId: string): Promise<InstagramProfile | null> {
  const account = await prisma.igAccount.findFirst({ where: { id: igAccountId, orgId }, select: { instagramProfile: true } });
  return parseInstagramProfile(account?.instagramProfile ?? null);
}

/** When the profile was last read, to keep refreshes to one per PROFILE_REFRESH_MS. */
export async function instagramProfileFetchedAt(orgId: OrgId, igAccountId: string): Promise<Date | null> {
  const account = await prisma.igAccount.findFirst({ where: { id: igAccountId, orgId }, select: { instagramProfileFetchedAt: true } });
  return account?.instagramProfileFetchedAt ?? null;
}

/** Stores a profile the API read from Instagram for one of this org's creator accounts. */
export async function saveInstagramProfile(orgId: OrgId, igAccountId: string, profile: InstagramProfile): Promise<void> {
  await requireIgAccountInOrg(orgId, igAccountId);
  const parsed = InstagramProfileSchema.parse(profile);
  await prisma.igAccount.update({
    where: { id: igAccountId },
    data: { instagramProfile: parsed as unknown as Prisma.InputJsonValue, instagramProfileFetchedAt: new Date(parsed.fetchedAt) },
  });
  // Followers and engagement can be all the market guide has.
  await refreshEstimatesQuietly(orgId, { igAccountId });
}

export async function saveKnowledge(orgId: OrgId, igAccountId: string, seatId: string, input: CreatorKnowledge): Promise<KnowledgeResponse> {
  await requireSeatInOrg(orgId, seatId);
  await requireIgAccountInOrg(orgId, igAccountId);
  const parsed = CreatorKnowledgeSchema.safeParse(input);
  if (!parsed.success) throw new DomainError("invalid_knowledge", 400);
  await prisma.$transaction(async (tx) => {
    await tx.igAccount.update({ where: { id: igAccountId }, data: { knowledge: parsed.data as unknown as Prisma.InputJsonValue, knowledgeUpdatedAt: new Date() } });
    await writeAudit(tx, { orgId, seatId, action: "knowledge.updated", entityType: "ig_account", entityId: igAccountId, detail: {} });
  });
  await refreshEstimatesQuietly(orgId, { igAccountId });
  return getKnowledge(orgId, igAccountId);
}
