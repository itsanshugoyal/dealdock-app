import { Prisma, type ClassificationLabel } from "@prisma/client";
import {
  estimateDeal, HIGH_INTENT_LABELS, isFeatureEnabled, offersForCreator, parseDealReadExtract, parseInstagramProfile, parseKnowledge, readInConversation, withInstagramProfile,
  type CurrencyCode, type DealDeliverable, type DealEstimate, type DealReadExtract, type EstimateInput,
} from "@dealdock/core";
import { prisma } from "../client";
import { minorUnitsToNumber } from "../money";
import { asOrgId, type OrgId } from "../org-id";
import { creatorAccountOf } from "../seat-scope";
import { pickTopClassification } from "../sender-context";
import { businessContextOf, statedSummary } from "./creator-context";
import { creatorAccountId, threadsOfCreator } from "./deals";
import { storedAddOns } from "./offers";

/**
 * What each money conversation could be worth (core estimateDeal), from this
 * creator's own prices, past deals, usual range and audience. Worked out when
 * a message is sorted, and again when any of those change, so a new price
 * shows on the conversations already waiting.
 */

/** Reads in a conversation that can still carry a budget or deliverables forward (as the thread shows them). */
const RECENT_READS = 8;
const DEAL_WINDOW_MS = 548 * 86_400_000;
const PAGE = 200;
/** The newest conversations a price change reaches at once. */
const REFRESH_LIMIT = 1_000;
const OPEN_STATES = ["open", "waiting"] as const;

type Basis = Omit<EstimateInput, "label" | "read" | "usual"> & { usual: Partial<Record<string, { min: number; max: number } | null>> };

/** Everything about one creator an estimate can rest on. */
async function basisOf(orgId: OrgId, igAccountId: string, now = new Date()): Promise<Basis | null> {
  const [org, account, offers, deals] = await Promise.all([
    prisma.organization.findUnique({ where: { id: orgId }, select: { currencyCode: true, locale: true, businessContext: true } }),
    prisma.igAccount.findFirst({ where: { id: igAccountId, orgId }, select: { knowledge: true, instagramProfile: true } }),
    prisma.offer.findMany({
      where: { orgId, active: true, OR: [{ igAccountId }, { igAccountId: null }] },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
    prisma.deal.findMany({
      where: { orgId, igAccountId, deletedAt: null, stage: { not: "cancelled" }, agreedAt: { gte: new Date(now.getTime() - DEAL_WINDOW_MS) } },
      orderBy: { agreedAt: "desc" },
      take: 60,
      select: { dealType: true, amountMinor: true, currencyCode: true, terms: true },
    }),
  ]);
  if (!org || !account) return null;
  const typed = isFeatureEnabled("creatorKnowledge") ? parseKnowledge(account.knowledge) : parseKnowledge(null);
  const knowledge = isFeatureEnabled("instagramProfileSync") ? withInstagramProfile(typed, parseInstagramProfile(account.instagramProfile)) : typed;
  const usual = businessContextOf(org, igAccountId);
  return {
    currency: org.currencyCode as CurrencyCode,
    offers: offersForCreator(offers, igAccountId).filter((offer) => offer.currencyCode === org.currencyCode).map((offer) => ({
      name: offer.name,
      dealType: offer.dealType,
      priceMinMinor: offer.priceMinMinor === null ? null : minorUnitsToNumber(offer.priceMinMinor),
      priceMaxMinor: offer.priceMaxMinor === null ? null : minorUnitsToNumber(offer.priceMaxMinor),
      addOns: offer.dealType === "brand" ? storedAddOns(offer.addOns) : null,
    })),
    deals: deals.filter((deal) => deal.currencyCode === org.currencyCode).map((deal) => ({
      dealType: deal.dealType,
      amountMinor: minorUnitsToNumber(deal.amountMinor),
      deliverables: (deal.terms as { deliverables?: DealDeliverable[] } | null)?.deliverables ?? [],
    })),
    usual: { brand_deal: usual.typicalBrandDealMinor, coaching_lead: usual.typicalCoachingMinor, course_inquiry: usual.typicalCourseMinor },
    audience: {
      followers: knowledge.audience.followers,
      avgViews: knowledge.audience.avgViews,
      engagementPercent: knowledge.audience.engagementPercent,
      niche: knowledge.you.niche ?? statedSummary(org.businessContext, igAccountId),
    },
    minimumFeeMinor: knowledge.defaults.minimumFeeMinor,
  };
}

const estimateWith = (basis: Basis, label: ClassificationLabel, read: DealReadExtract | null) =>
  estimateDeal({ ...basis, label, read, usual: basis.usual[label] ?? null });

/** The estimate for a message being sorted: what it says, with what the same person said just before it. Null when there is nothing to go on. */
export async function estimateForMessage(orgId: OrgId, input: { messageId: string; label: ClassificationLabel; read: DealReadExtract | null }): Promise<DealEstimate | null> {
  if (!(HIGH_INTENT_LABELS as readonly string[]).includes(input.label)) return null;
  const message = await prisma.message.findFirst({ where: { id: input.messageId, orgId }, select: { threadId: true, sentAt: true, thread: { select: { igAccountId: true } } } });
  if (!message) return null;
  const [igAccountId, before, lastDeal] = await Promise.all([
    creatorAccountOf(orgId, message.thread.igAccountId),
    prisma.classification.findMany({
      where: { orgId, messageId: { not: input.messageId }, dealRead: { not: Prisma.DbNull }, message: { threadId: message.threadId, direction: "inbound", sentAt: { lte: message.sentAt } } },
      orderBy: { message: { sentAt: "desc" } },
      take: RECENT_READS,
      select: { label: true, dealRead: true, message: { select: { sentAt: true } } },
    }),
    prisma.deal.findFirst({ where: { orgId, threadId: message.threadId, deletedAt: null }, orderBy: { agreedAt: "desc" }, select: { agreedAt: true } }),
  ]);
  const basis = await basisOf(orgId, igAccountId);
  if (!basis) return null;
  const read = input.read && readInConversation(
    [{ extract: input.read, label: input.label as string, sentAt: message.sentAt }, ...before.flatMap((row) => { const extract = parseDealReadExtract(row.dealRead); return extract ? [{ extract, label: row.label as string, sentAt: row.message.sentAt }] : []; })],
    lastDeal?.agreedAt ?? null,
  );
  return estimateWith(basis, input.label, read);
}

const threadSelect = {
  id: true, igAccountId: true, estValueMaxMinor: true, estValueSource: true, topLabel: true,
  igAccount: { select: { ownerAccountId: true } },
  deals: { where: { deletedAt: null }, orderBy: { agreedAt: "desc" }, take: 1, select: { agreedAt: true } },
  messages: {
    where: { direction: "inbound", classification: { isNot: null } },
    orderBy: [{ sentAt: "desc" }, { id: "desc" }],
    take: 40,
    select: { sentAt: true, classification: { select: { id: true, label: true, routedTo: true, valueMinMinor: true, valueMaxMinor: true, valueSource: true, dealRead: true } } },
  },
} satisfies Prisma.ThreadSelect;

/** Works the estimate out again for these threads of one org, from what is stored. Returns how many changed. */
async function reestimate(orgId: OrgId, threads: Array<Prisma.ThreadGetPayload<{ select: typeof threadSelect }>>, bases: Map<string, Basis | null>): Promise<number> {
  let changed = 0;
  for (const thread of threads) {
    const accountId = creatorAccountId(thread);
    if (!bases.has(accountId)) bases.set(accountId, await basisOf(orgId, accountId));
    const basis = bases.get(accountId);
    if (!basis) continue;
    const rows = thread.messages.map((message) => ({ ...message.classification!, sentAt: message.sentAt }));
    const top = pickTopClassification(rows);
    if (!top) continue;
    const reads = rows.flatMap((row) => { const extract = parseDealReadExtract(row.dealRead); return extract ? [{ extract, label: row.label as string, sentAt: row.sentAt }] : []; }).slice(0, RECENT_READS);
    // Only what was said about this kind of money, as the conversation's own read has it.
    const read = readInConversation(reads.filter((item) => item.label === top.label), thread.deals[0]?.agreedAt ?? null);
    const estimate = estimateWith(basis, top.label, read);
    const min = estimate?.minMinor == null ? null : BigInt(estimate.minMinor);
    const max = estimate?.maxMinor == null ? null : BigInt(estimate.maxMinor);
    const source = estimate?.source ?? null;
    if (top.valueMinMinor === min && top.valueMaxMinor === max && top.valueSource === source && thread.estValueMaxMinor === max && thread.estValueSource === source) continue;
    const data = { valueMinMinor: min, valueMaxMinor: max, valueSource: source };
    await prisma.$transaction([
      // Nothing to go on now: an older message's number must not take its place.
      prisma.classification.updateMany({ where: estimate ? { id: top.id, orgId } : { orgId, message: { threadId: thread.id } }, data }),
      // Only while the thread still shows what this was worked out from: a message sorted meanwhile has the newer answer.
      prisma.thread.updateMany({
        where: { id: thread.id, orgId, topLabel: thread.topLabel, estValueMaxMinor: thread.estValueMaxMinor, estValueSource: thread.estValueSource },
        data: { estValueMaxMinor: max, estValueSource: source, estCurrencyCode: max === null ? null : basis.currency },
      }),
    ]);
    changed += 1;
  }
  return changed;
}

/** After a price, range, audience or label changed: the open money conversations of one creator, of the workspace, or one thread. */
async function refreshEstimates(orgId: OrgId, scope: { igAccountId?: string | null; threadId?: string } = {}): Promise<number> {
  const bases = new Map<string, Basis | null>();
  let changed = 0;
  let after: string | undefined;
  for (let seen = 0; seen < REFRESH_LIMIT; seen += PAGE) {
    const threads = await prisma.thread.findMany({
      where: {
        orgId, topLabel: { in: [...HIGH_INTENT_LABELS] },
        ...(scope.threadId ? { id: scope.threadId } : { state: { in: [...OPEN_STATES] } }),
        ...(scope.igAccountId ? threadsOfCreator(scope.igAccountId) : {}),
      },
      orderBy: [{ lastMessageAt: "desc" }, { id: "asc" }],
      ...(after ? { cursor: { id: after }, skip: 1 } : {}),
      take: PAGE,
      select: threadSelect,
    });
    changed += await reestimate(orgId, threads, bases);
    if (threads.length < PAGE) break;
    after = threads[threads.length - 1]!.id;
  }
  return changed;
}

/** refreshEstimates for the end of a save: what was saved stands even if this fails, and the next message works it out again. */
export async function refreshEstimatesQuietly(orgId: OrgId, scope: { igAccountId?: string | null; threadId?: string } = {}): Promise<void> {
  await refreshEstimates(orgId, scope).catch((error: unknown) => {
    console.error(`estimates not refreshed: ${error instanceof Error ? error.message : "unknown error"}`);
  });
}

/**
 * System read (no org scope), for the worker's tick: estimates saved before
 * they had a source were a model's guess. Each is worked out again, or
 * cleared when there is nothing behind it, so this soon finds none.
 */
export async function refreshUnsourcedEstimates(limit = PAGE): Promise<number> {
  const threads = await prisma.thread.findMany({
    where: { topLabel: { in: [...HIGH_INTENT_LABELS] }, state: { in: [...OPEN_STATES] }, estValueMaxMinor: { not: null }, estValueSource: null },
    orderBy: { id: "asc" },
    take: limit,
    select: { ...threadSelect, orgId: true },
  });
  let changed = 0;
  for (const orgId of new Set(threads.map((thread) => thread.orgId))) {
    changed += await reestimate(asOrgId(orgId), threads.filter((thread) => thread.orgId === orgId), new Map());
  }
  return changed;
}
