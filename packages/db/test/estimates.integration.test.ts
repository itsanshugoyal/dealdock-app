import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const shouldRun = process.env.RUN_DB_INTEGRATION === "1";
if (shouldRun && !process.env.TEST_DATABASE_URL) throw new Error("RUN_DB_INTEGRATION=1 requires TEST_DATABASE_URL");

const HOUR = 3_600_000;
const NOTHING = { summary: "A paid reel", asks: [], missing: [], flags: [], deliverables: [], usage: null, exclusivity: null, budgetMinor: null, giftingOnly: false, dates: [] };
const REEL = [{ format: "reel" as const, count: 1 }];

describe.runIf(shouldRun && Boolean(process.env.TEST_DATABASE_URL))("What a conversation could be worth", () => {
  let db: typeof import("../src/index");
  let prisma: typeof import("../src/client").prisma;
  const organizations: string[] = [];

  async function organization(label: string) {
    const nonce = `est-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const created = await db.createOrganizationWithCreator({
      name: `Estimates ${nonce}`,
      creator: { clerkUserId: `creator-${nonce}`, email: `${nonce}@example.test` },
      igAccount: { igUserId: `ig-${nonce}`, handle: `handle_${nonce}`, accountType: "creator" },
    });
    organizations.push(created.org.id);
    return { ...created, orgId: db.asOrgId(created.org.id), nonce };
  }
  type Org = Awaited<ReturnType<typeof organization>>;

  let count = 0;
  /** A message arrives and is sorted, as the classification worker does it. */
  async function receive(org: Org, thread: string, read: Partial<typeof NOTHING> & Record<string, unknown> = {}, sentAt = new Date()) {
    const inbound = await db.upsertInboundMessage(org.orgId, {
      igAccountId: org.igAccount.id, igThreadId: `thread-${thread}`, participantHandle: `brand_${thread}`, participantIgId: `brand-${thread}-${org.nonce}`,
      igMessageId: `m-${(count += 1)}-${org.nonce}`, direction: "inbound", text: "A paid collab", sentAt,
    });
    if ("skipped" in inbound) throw new Error("inbound fixture failed");
    const dealRead = { ...NOTHING, ...read } as never;
    const estimate = await db.estimateForMessage(org.orgId, { messageId: inbound.messageId, label: "brand_deal", read: dealRead });
    await db.saveClassification(org.orgId, {
      messageId: inbound.messageId, label: "brand_deal", confidence: 0.95, language: "en", rationale: "A paid collab", modelVersion: "test", promptVersion: "test", routedTo: "inbox", dealRead,
      valueMinMinor: estimate?.minMinor ?? null, valueMaxMinor: estimate?.maxMinor ?? null, valueSource: estimate?.source ?? null,
    });
    return inbound;
  }
  const row = async (org: Org, threadId: string) => (await db.listInboxPage(org.orgId, {})).rows.find((item) => item.threadId === threadId)!;

  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    vi.resetModules();
    db = await import("../src/index");
    ({ prisma } = await import("../src/client"));
  });
  afterAll(async () => {
    for (const orgId of organizations.splice(0)) await db.hardDeleteOrg(orgId).catch(() => undefined);
    await prisma?.$disconnect();
  });

  it("lets a newer message replace an older, higher estimate, in the inbox and the conversation alike", async () => {
    const org = await organization("newest");
    const now = Date.now();
    const { threadId } = await receive(org, "a", { budgetMinor: 90_000_00 }, new Date(now - 2 * HOUR));
    await receive(org, "a", { budgetMinor: 60_000_00 }, new Date(now - HOUR));
    expect(await row(org, threadId)).toMatchObject({ estValueMinMinor: 60_000_00, estValueMaxMinor: 60_000_00, estValueSource: "budget" });
    expect(await db.getThreadDetail(org.orgId, threadId)).toMatchObject({ estValueMinMinor: 60_000_00, estValueMaxMinor: 60_000_00, estValueSource: "budget" });
    // A follow-up that names nothing keeps the budget they gave an hour ago.
    await receive(org, "a", {}, new Date(now));
    expect(await row(org, threadId)).toMatchObject({ estValueMaxMinor: 60_000_00, estValueSource: "budget" });
  });

  it("shows no fee once they say it is gifted only", async () => {
    const org = await organization("gifted");
    await prisma.organization.update({ where: { id: org.org.id }, data: { businessContext: { typicalBrandDealMinor: { min: 50_000_00, max: 150_000_00 } } } });
    const now = Date.now();
    const { threadId } = await receive(org, "a", {}, new Date(now - HOUR));
    expect(await row(org, threadId)).toMatchObject({ estValueMinMinor: 50_000_00, estValueMaxMinor: 150_000_00, estValueSource: "usual" });
    await receive(org, "a", { giftingOnly: true }, new Date(now));
    expect(await row(org, threadId)).toMatchObject({ topLabel: "brand_deal", estValueMinMinor: null, estValueMaxMinor: null, estValueSource: "gifting" });
  });

  it("goes from followers to usual range to offers as the creator fills them in, without a new message", async () => {
    const org = await organization("refresh");
    const { threadId } = await receive(org, "a", { deliverables: REEL });
    expect(await row(org, threadId)).toMatchObject({ estValueMaxMinor: null, estValueSource: null });

    const { EMPTY_KNOWLEDGE } = await import("@dealdock/core");
    await db.saveKnowledge(org.orgId, org.igAccount.id, org.seat.id, { ...EMPTY_KNOWLEDGE, audience: { ...EMPTY_KNOWLEDGE.audience, followers: 30_000 } });
    const guided = await row(org, threadId);
    expect(guided.estValueSource).toBe("market");
    expect(guided.estValueMaxMinor).toBeGreaterThan(guided.estValueMinMinor!);

    await db.upsertOnboardingProfile(org.orgId, org.seat.id, { businessContext: { typicalBrandDealMinor: { min: 20_000_00, max: 40_000_00 } }, currencyCode: org.org.currencyCode, locale: "en-IN", timezone: "Asia/Kolkata" });
    expect(await row(org, threadId)).toMatchObject({ estValueMinMinor: 20_000_00, estValueMaxMinor: 40_000_00, estValueSource: "usual" });

    const offer = await db.createOffer(org.orgId, org.seat.id, { name: "Reel", dealType: "brand", priceMinMinor: 35_000_00 });
    expect(await row(org, threadId)).toMatchObject({ estValueMinMinor: 35_000_00, estValueMaxMinor: 35_000_00, estValueSource: "offers" });
    await db.updateOffer(org.orgId, org.seat.id, offer.id, { priceMinMinor: 45_000_00 });
    expect(await row(org, threadId)).toMatchObject({ estValueMaxMinor: 45_000_00, estValueSource: "offers" });
    await db.deleteOffer(org.orgId, org.seat.id, offer.id);
    expect(await row(org, threadId)).toMatchObject({ estValueMaxMinor: 40_000_00, estValueSource: "usual" });
  });

  it("reads past deals of the same creator only, and never another workspace's prices", async () => {
    const org = await organization("deals");
    const other = await organization("other");
    await db.createOffer(other.orgId, other.seat.id, { name: "Reel", dealType: "brand", priceMinMinor: 1_00 });
    for (const [i, amount] of [30_000_00, 36_000_00].entries()) {
      await db.createDeal(org.orgId, {
        seatId: org.seat.id, igAccountId: org.igAccount.id, counterpartyHandle: `past_${i}`, title: "A reel", dealType: "brand", amountMinor: amount, idempotencyKey: `past-${i}-${org.nonce}`,
        terms: { deliverables: [{ id: "d1", label: "Reel", dueAt: null, done: true, format: "reel" }] },
      });
    }
    const { threadId } = await receive(org, "a", { deliverables: REEL });
    expect(await row(org, threadId)).toMatchObject({ estValueMinMinor: 30_000_00, estValueMaxMinor: 36_000_00, estValueSource: "past_deals" });
  });

  it("puts right the estimates saved before sources were, and drops the ones with nothing behind them", async () => {
    const org = await organization("backfill");
    const invented = await receive(org, "a");
    const named = await receive(org, "b", { budgetMinor: 60_000_00 });
    // What the model used to save: a guess, with no source.
    await prisma.classification.updateMany({ where: { orgId: org.org.id }, data: { valueMinMinor: 50_000_00n, valueMaxMinor: 150_000_00n, valueSource: null } });
    await prisma.thread.updateMany({ where: { orgId: org.org.id }, data: { estValueMaxMinor: 150_000_00n, estCurrencyCode: org.org.currencyCode, estValueSource: null } });

    await db.refreshUnsourcedEstimates();
    expect(await row(org, named.threadId)).toMatchObject({ estValueMinMinor: 60_000_00, estValueMaxMinor: 60_000_00, estValueSource: "budget" });
    expect(await row(org, invented.threadId)).toMatchObject({ estValueMinMinor: null, estValueMaxMinor: null, estValueSource: null });
    // Nothing is left to put right.
    expect(await prisma.thread.count({ where: { orgId: org.org.id, estValueMaxMinor: { not: null }, estValueSource: null } })).toBe(0);
  });

  it("estimates a message once a person has said what it is", async () => {
    const org = await organization("review");
    await db.createOffer(org.orgId, org.seat.id, { name: "Reel", dealType: "brand", priceMinMinor: 35_000_00 });
    const inbound = await db.upsertInboundMessage(org.orgId, {
      igAccountId: org.igAccount.id, igThreadId: "thread-r", participantHandle: "maybe", participantIgId: `maybe-${org.nonce}`, igMessageId: `maybe-${org.nonce}`, direction: "inbound", text: "We should talk", sentAt: new Date(),
    });
    if ("skipped" in inbound) throw new Error("inbound fixture failed");
    const saved = await db.saveClassification(org.orgId, {
      messageId: inbound.messageId, label: "uncertain", confidence: 0.4, language: "en", valueMinMinor: null, valueMaxMinor: null, rationale: null, modelVersion: "test", promptVersion: "test", routedTo: "review_queue",
    });
    await db.reviewClassification(org.orgId, { classificationId: saved.id, seatId: org.seat.id, outcome: "overridden", overrideLabel: "brand_deal" });
    expect(await row(org, inbound.threadId)).toMatchObject({ topLabel: "brand_deal", estValueMaxMinor: 35_000_00, estValueSource: "offers" });
  });
});
