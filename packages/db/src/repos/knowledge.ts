import { DomainError, parseKnowledge, CreatorKnowledgeSchema, type CreatorKnowledge, type KnowledgeResponse } from "@dealdock/core";
import type { Prisma } from "@prisma/client";
import { prisma } from "../client";
import type { OrgId } from "../org-id";
import { writeAudit } from "../audit-log";
import { creatorAccountOf, requireIgAccountInOrg, requireSeatInOrg } from "../seat-scope";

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
export async function getKnowledge(orgId: OrgId, accountId: string): Promise<KnowledgeResponse> {
  const igAccountId = await creatorAccountOf(orgId, accountId);
  const [account, pastBrands] = await Promise.all([
    prisma.igAccount.findFirst({ where: { id: igAccountId, orgId }, select: { knowledge: true, knowledgeUpdatedAt: true } }),
    pastBrandsOf(orgId, igAccountId),
  ]);
  if (!account) throw new DomainError("ig_account_not_in_org", 404);
  return { igAccountId, knowledge: parseKnowledge(account.knowledge), pastBrands, updatedAt: account.knowledgeUpdatedAt?.toISOString() ?? null };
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
  return getKnowledge(orgId, igAccountId);
}
