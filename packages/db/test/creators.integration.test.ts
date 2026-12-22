import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { addDays, DEFAULT_LEAVE_TO_ME, dayIn, EMPTY_KNOWLEDGE, type CreatorKnowledge } from "@dealdock/core";

const enabled = process.env.RUN_DB_INTEGRATION === "1" && Boolean(process.env.TEST_DATABASE_URL);
describe.runIf(enabled)("creators, what brands see of them, and leave to me", () => {
  let db: typeof import("../src/index");
  let prisma: typeof import("../src/client").prisma;
  const orgs: string[] = [];
  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    vi.resetModules();
    db = await import("../src/index");
    ({ prisma } = await import("../src/client"));
  }, 60000);
  afterAll(async () => {
    for (const id of orgs) await db.hardDeleteOrg(id);
    await prisma?.$disconnect();
  });

  const TZ = "Asia/Kolkata";
  const ALL = { knowledge: true, profile: true, dealRead: true, invoices: true };
  const NONE = { knowledge: false, profile: false, dealRead: false, invoices: false };
  const token = () => crypto.randomUUID().replace(/-/g, "");

  async function setup(suffix: string) {
    const nonce = crypto.randomUUID();
    const created = await db.createOrganizationWithCreator({ name: "Moves & Co", tier: "roster", currencyCode: "INR", timezone: TZ, creator: { clerkUserId: `${nonce}-${suffix}`, email: `${nonce}-${suffix}@example.test` }, igAccount: { igUserId: `${nonce}-a`, handle: "diya.moves", accountType: "creator" } });
    orgs.push(created.org.id);
    const org = db.asOrgId(created.org.id);
    const rohan = await prisma.igAccount.create({ data: { orgId: org, igUserId: `${nonce}-b`, handle: "rohan.cooks", accountType: "creator", status: "active", platform: "instagram" } });
    const manager = await db.inviteSeat(org, { email: `${nonce}-m@example.test`, name: "Kabir Rao", role: "manager", invitedBySeatId: created.seat.id });
    return { org, seatId: created.seat.id, diya: created.igAccount.id, rohan: rohan.id, managerId: manager.id, nonce };
  }

  const knowledge: CreatorKnowledge = { ...EMPTY_KNOWLEDGE, you: { ...EMPTY_KNOWLEDGE.you, niche: "Fitness", city: "Pune" }, audience: { ...EMPTY_KNOWLEDGE.audience, followers: 48_200, topCities: ["Pune"] }, defaults: { ...EMPTY_KNOWLEDGE.defaults, usageIncluded: "30 days" }, wontDo: ["betting"] };

  /** A brand's message, as the pipeline leaves it: labelled, read and with a draft that lacks a fact. */
  async function ask(org: Awaited<ReturnType<typeof setup>>["org"], igAccountId: string, handle: string, text: string, dates: string) {
    const nonce = crypto.randomUUID();
    const { threadId } = await db.upsertInboundMessage(org, { igAccountId, igThreadId: `${nonce}-t`, participantHandle: handle, participantIgId: `${nonce}-p`, igMessageId: `${nonce}-m`, direction: "inbound", text, sentAt: new Date(Date.now() - 60_000) });
    const message = await prisma.message.findFirstOrThrow({ where: { threadId: threadId! } });
    await prisma.classification.create({
      data: {
        orgId: org, messageId: message.id, label: "brand_deal", confidence: 0.95, language: "en", currencyCode: "INR", modelVersion: "test", promptVersion: "test", routedTo: "inbox",
        dealRead: { summary: "Two reels", asks: [], missing: [], flags: [], deliverables: [{ format: "reel", count: 2 }], usage: null, exclusivity: null, budgetMinor: null, giftingOnly: false, dates: [{ label: "Timeline", text: dates }] },
      },
    });
    await prisma.thread.update({ where: { id: threadId! }, data: { topLabel: "brand_deal", state: "open", hasPendingReview: false } });
    await prisma.draft.create({ data: { orgId: org, threadId: threadId!, body: "Hi!", modelVersion: "test", promptVersion: "test", generationContext: { missingFacts: ["your price for 2 reels", "check this brand's site"] } } });
    return threadId!;
  }

  it("rows hold each creator's own money, setup, questions and dates, and nothing of the others", async () => {
    const { org, seatId, diya, rohan, nonce } = await setup("creators-a");
    await db.saveKnowledge(org, diya, seatId, knowledge);
    const soon = addDays(dayIn(new Date(), TZ), 20);
    await db.createDeal(org, { seatId, igAccountId: diya, counterpartyHandle: "glowtonic.in", counterpartyName: "GlowTonic", title: "GlowTonic", dealType: "brand", amountMinor: 7_500_000, idempotencyKey: `${nonce}-d1`, terms: { deliverables: [], exclusivity: "No other skincare brands", exclusivityEndsAt: `${soon}T12:00:00.000Z` } });
    const paid = await db.createDeal(org, { seatId, igAccountId: rohan, counterpartyHandle: "tealeaf", title: "TeaLeaf", dealType: "brand", amountMinor: 4_000_000, idempotencyKey: `${nonce}-d2` });
    await db.markDealPaid(org, paid.id, seatId, { receivedMinor: 4_000_000, idempotencyKey: `${nonce}-p` });
    const threadId = await ask(org, diya, "kesarandclay", "We're a skincare brand from Jaipur. 2 reels next week?", "next week");

    const { limit, creators } = await db.listCreators(org, ALL);
    expect(limit).toBe(5);
    const [first, second] = creators;
    expect(creators.map((creator) => creator.handle)).toEqual(["diya.moves", "rohan.cooks"]);
    expect(first).toMatchObject({ niche: "Fitness", city: "Pune", wontDo: ["betting"], goalMinor: null, lookedAfterBy: null, cover: null });
    expect(first!.numbers.followers).toBe(48_200);
    expect(first!.questions).toEqual([expect.objectContaining({ threadId, fact: "your price for 2 reels" })]);
    expect(first!.asks).toEqual([expect.objectContaining({ threadId, when: "next week", what: "2 reels", clash: expect.objectContaining({ brand: "GlowTonic", until: soon }) })]);
    expect(first!.setup).toMatchObject({ instagram: true, email: false, audienceMissing: 2, termsMissing: 3, payment: false });
    expect(first!.earned.map((entry) => entry.minor)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(second!.earned.at(-1)!.minor).toBe(4_000_000);
    expect(second!.questions).toEqual([]);
    expect(second!.asks).toEqual([]);

    // A feature that's off leaves its fields empty, never half filled.
    const [bare] = (await db.listCreators(org, NONE)).creators;
    expect(bare).toMatchObject({ niche: null, city: null, wontDo: [], busy: [], asks: [], numbers: { followers: null }, setup: { audienceMissing: null, termsMissing: null, payment: null } });

    // Once the deal is recorded the dates are booked work, not an ask.
    await db.createDeal(org, { seatId, threadId, title: "Kesar & Clay", dealType: "brand", amountMinor: 5_000_000, idempotencyKey: `${nonce}-d3` });
    expect((await db.listCreators(org, ALL)).creators[0]!.asks).toEqual([]);
  });

  it("goals, who looks after them and cover: only this workspace's people, and a removed person leaves the label empty", async () => {
    const a = await setup("creators-b");
    const b = await setup("creators-c");
    const today = dayIn(new Date(), TZ);
    await db.updateCreator(a.org, a.seatId, a.rohan, { goalMinor: 15_000_000, lookedAfterBySeatId: a.managerId, cover: { seatId: a.seatId, from: today, to: addDays(today, 5) } });
    const rohan = async () => (await db.listCreators(a.org, NONE)).creators.find((creator) => creator.id === a.rohan)!;
    expect(await rohan()).toMatchObject({ goalMinor: 15_000_000, lookedAfterBy: { seatId: a.managerId, name: "Kabir Rao" }, cover: { seatId: a.seatId, from: today, to: addDays(today, 5) } });
    // What isn't sent stays; a cover that ended is gone from the answer.
    await db.updateCreator(a.org, a.seatId, a.rohan, { cover: { seatId: a.seatId, from: addDays(today, -9), to: addDays(today, -1) } });
    expect(await rohan()).toMatchObject({ goalMinor: 15_000_000, cover: null });

    for (const attempt of [
      () => db.updateCreator(a.org, a.seatId, b.rohan, { goalMinor: 100 }),
      () => db.updateCreator(a.org, b.seatId, a.rohan, { goalMinor: 100 }),
      () => db.updateCreator(a.org, a.seatId, a.rohan, { lookedAfterBySeatId: b.managerId }),
      () => db.updateCreator(a.org, a.seatId, a.rohan, { cover: { seatId: b.seatId, from: today, to: today } }),
    ]) await expect(attempt()).rejects.toMatchObject({ status: 404 });

    await db.removeSeat(a.org, a.managerId, a.seatId);
    expect((await rohan()).lookedAfterBy).toBeNull();
  });

  it("notes stay in the workspace, once per key, deleted by their writer or the owner", async () => {
    const a = await setup("creators-d");
    const b = await setup("creators-e");
    const note = { body: "Prefers a call on Mondays.", idempotencyKey: `${a.nonce}-note` };
    const added = await db.addCreatorNote(a.org, a.rohan, a.seatId, note);
    expect((await db.addCreatorNote(a.org, a.rohan, a.seatId, note)).id).toBe(added.id);
    await expect(db.addCreatorNote(a.org, a.diya, a.seatId, note)).rejects.toMatchObject({ status: 409 });
    const byManager = await db.addCreatorNote(a.org, a.rohan, a.managerId, { body: "Knife brand wants a call.", idempotencyKey: `${a.nonce}-note2` });
    expect(await db.listCreatorNotes(a.org, a.rohan, a.managerId)).toEqual([
      expect.objectContaining({ id: byManager.id, mine: true, author: { seatId: a.managerId, name: "Kabir Rao" } }),
      expect.objectContaining({ id: added.id, mine: false }),
    ]);
    await expect(db.listCreatorNotes(b.org, a.rohan, b.seatId)).rejects.toMatchObject({ status: 404 });
    await expect(db.deleteCreatorNote(a.org, a.rohan, added.id, a.managerId)).rejects.toMatchObject({ status: 403 });
    await expect(db.deleteCreatorNote(b.org, a.rohan, added.id, b.seatId)).rejects.toMatchObject({ status: 404 });
    await db.deleteCreatorNote(a.org, a.rohan, byManager.id, a.seatId);
    await db.deleteCreatorNote(a.org, a.rohan, added.id, a.seatId);
    expect(await db.listCreatorNotes(a.org, a.rohan, a.seatId)).toEqual([]);
    const audit = await prisma.auditLog.findMany({ where: { orgId: a.org, action: { startsWith: "creator.note" } } });
    expect(audit).toHaveLength(4);
    expect(JSON.stringify(audit)).not.toContain("Mondays");
  });

  it("one creator's activity holds their rows only", async () => {
    const { org, seatId, diya, rohan, nonce } = await setup("creators-f");
    await db.createDeal(org, { seatId, igAccountId: diya, counterpartyHandle: "brand-a", title: "A", dealType: "brand", amountMinor: 100, idempotencyKey: `${nonce}-a` });
    await db.createDeal(org, { seatId, igAccountId: rohan, counterpartyHandle: "brand-b", title: "B", dealType: "brand", amountMinor: 100, idempotencyKey: `${nonce}-b` });
    await db.updateCreator(org, seatId, rohan, { goalMinor: 100 });
    const rows = await db.listAuditRows(org, 50, rohan);
    expect(rows.map((row) => [row.action, row.handle])).toEqual([["creator.goal_changed", null], ["deal.created", "brand-b"]]);
    expect((await db.listAuditRows(org, 50)).length).toBeGreaterThan(rows.length);
    await expect(db.listAuditRows((await setup("creators-g")).org, 50, rohan)).rejects.toMatchObject({ status: 404 });
  });

  it("the public link shows only what was picked and is still true", async () => {
    const { org, seatId, diya, nonce } = await setup("creators-h");
    await db.saveKnowledge(org, diya, seatId, knowledge);
    const link = (await db.setRateCardToken(org, seatId, diya, token())).token!;
    const deal = await db.createDeal(org, { seatId, igAccountId: diya, counterpartyHandle: "glowtonic.in", counterpartyName: "GlowTonic", title: "GlowTonic", dealType: "brand", amountMinor: 7_500_000, idempotencyKey: `${nonce}-d`, terms: { deliverables: [{ id: "r1", label: "Reel", dueAt: null, done: true, format: "reel", status: "posted", postUrl: "https://www.instagram.com/reel/GLOW/" }] } });
    // Never picked anything: the card is what it was.
    expect(await db.getPublicRateCard(link, { page: true, knowledge: true })).not.toHaveProperty("page");
    await db.saveBrandPage(org, diya, seatId, { posts: [`${deal.id}:r1`, "gone:x"], freeDates: true, brands: ["GlowTonic", "Never Worked With"] });
    const open = async () => (await db.getPublicRateCard(link, { page: true, knowledge: true }))!.page!;
    expect(await open()).toEqual({ niche: "Fitness", city: "Pune", posts: [expect.objectContaining({ url: "https://www.instagram.com/reel/GLOW/", brand: "GlowTonic" })], freeFrom: dayIn(new Date(), TZ), brands: [] });
    await db.markDealPaid(org, deal.id, seatId, { receivedMinor: 7_500_000, idempotencyKey: `${nonce}-p` });
    expect((await open()).brands).toEqual(["GlowTonic"]);
    expect(JSON.stringify(await open())).not.toContain("7500000");
    expect(await db.getPublicRateCard(link, { page: false })).not.toHaveProperty("page");
    const other = await setup("creators-i");
    await expect(db.saveBrandPage(other.org, diya, other.seatId, { posts: [], freeDates: false, brands: [] })).rejects.toMatchObject({ status: 404 });
  });

  it("a shortlist opens for a brand until it's turned off or runs out, with prices and numbers only when asked for", async () => {
    const a = await setup("creators-j");
    const b = await setup("creators-k");
    await db.saveKnowledge(a.org, a.diya, a.seatId, knowledge);
    await db.createOffer(a.org, a.seatId, { name: "Reel", dealType: "brand", priceMinMinor: 3_500_000, priceMaxMinor: 5_500_000, igAccountId: a.diya });
    await db.createOffer(a.org, a.seatId, { name: "1:1 coaching", dealType: "coaching", priceMinMinor: 500_000, priceMaxMinor: 500_000, igAccountId: null });
    const input = { brandName: "Kesar & Clay", note: "2 reels in January", creators: [{ igAccountId: a.diya, freeFrom: "2027-01-04" }, { igAccountId: a.rohan, freeFrom: null }], showPrices: true, showNumbers: true, threadId: null };
    const made = await db.createShortlist(a.org, a.seatId, input, token());
    const see = (now?: Date) => db.getPublicShortlist(made.token, { knowledge: true, profile: true }, now);
    expect(await see()).toMatchObject({
      brandName: "Kesar & Clay", from: "Moves & Co", currencyCode: "INR",
      // Numbers wait for the creator's own yes; coaching isn't for a brand.
      creators: [{ handle: "diya.moves", niche: "Fitness", followers: null, freeFrom: "2027-01-04", offers: [{ name: "Reel", priceMinMinor: 3_500_000, priceMaxMinor: 5_500_000 }] }, { handle: "rohan.cooks", freeFrom: null, offers: null }],
    });
    await db.setRateCardStats(a.org, a.seatId, a.diya, true);
    expect((await see())!.creators[0]!.followers).toBe(48_200);
    // The workspace's export has it, without the address that opens it; another workspace's export doesn't.
    const archive = JSON.stringify(await db.exportOrgArchive(a.org));
    expect(JSON.parse(archive).shortlists).toMatchObject([{ id: made.id, brandName: made.brandName }]);
    expect(archive).not.toContain(made.token);
    const quiet = await db.createShortlist(a.org, a.seatId, { ...input, showPrices: false, showNumbers: false }, token());
    expect((await db.getPublicShortlist(quiet.token, { knowledge: true, profile: true }))!.creators[0]).toMatchObject({ offers: null, followers: null });

    expect(await see(new Date(Date.now() + 31 * 86_400_000))).toBeNull();
    await expect(db.revokeShortlist(b.org, b.seatId, made.id)).rejects.toMatchObject({ status: 404 });
    expect(await db.listShortlists(b.org)).toEqual([]);
    expect((await db.revokeShortlist(a.org, a.seatId, made.id)).revokedAt).toBeTruthy();
    expect(await see()).toBeNull();
    await expect(db.createShortlist(b.org, b.seatId, input, token())).rejects.toMatchObject({ status: 404 });
    const audit = await prisma.auditLog.findMany({ where: { orgId: a.org, action: { startsWith: "shortlist." } } });
    expect(audit).toHaveLength(3);
    expect(JSON.stringify(audit)).not.toContain(made.token);
  });

  it("leave to me is saved per creator, read by drafting only while its flag is on, and never across workspaces", async () => {
    const a = await setup("creators-l");
    const b = await setup("creators-m");
    const settings = { ...DEFAULT_LEAVE_TO_ME, topics: { ...DEFAULT_LEAVE_TO_ME.topics, discount: true }, holdingLine: "Give me a day on this one." };
    expect(await db.getLeaveToMe(a.org, a.diya)).toMatchObject({ saved: false, settings: DEFAULT_LEAVE_TO_ME });
    await db.saveLeaveToMe(a.org, a.diya, a.seatId, settings);
    expect(await db.getLeaveToMe(a.org, a.diya)).toMatchObject({ saved: true, settings });
    expect((await db.getLeaveToMe(a.org, a.rohan)).saved).toBe(false);
    await expect(db.getLeaveToMe(b.org, a.diya)).rejects.toMatchObject({ status: 404 });
    await expect(db.saveLeaveToMe(b.org, a.diya, b.seatId, settings)).rejects.toMatchObject({ status: 404 });
    vi.stubEnv("FEATURE_LEAVE_TO_ME_ENABLED", "false");
    expect((await db.getCreatorContext(a.org, a.diya)).leaveToMe ?? null).toBeNull();
    vi.stubEnv("FEATURE_LEAVE_TO_ME_ENABLED", "true");
    expect((await db.getCreatorContext(a.org, a.diya)).leaveToMe).toEqual(settings);
    vi.unstubAllEnvs();
  });
});
