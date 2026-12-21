import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const enabled = process.env.RUN_DB_INTEGRATION === "1" && Boolean(process.env.TEST_DATABASE_URL);
describe.runIf(enabled)("posts and payments read from Instagram and messages", () => {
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

  const brief = { mustInclude: [], hashtags: ["#ad", "#PuneRunExpo"], mentions: ["@punerunexpo"], links: [], promoCode: "DIYA15", avoid: [], productShipped: false, productReceived: false, checked: [] };

  async function setup(suffix: string) {
    const nonce = crypto.randomUUID();
    const created = await db.createOrganizationWithCreator({ name: suffix, currencyCode: "INR", timezone: "Asia/Kolkata", creator: { clerkUserId: `${nonce}-${suffix}`, email: `${nonce}-${suffix}@example.test` }, igAccount: { igUserId: `${nonce}-${suffix}`, handle: suffix, accountType: "creator" } });
    orgs.push(created.org.id);
    const org = db.asOrgId(created.org.id);
    const { threadId } = await db.upsertInboundMessage(org, { igAccountId: created.igAccount.id, igThreadId: `${nonce}-t`, participantHandle: "punerunexpo", participantIgId: `${nonce}-brand`, igMessageId: `${nonce}-m`, direction: "inbound", text: "Deal! 56k for two reels", sentAt: new Date(Date.now() - 60_000) });
    if (!threadId) throw new Error("message not written");
    const deal = await db.createDeal(org, {
      threadId, seatId: created.seat.id, title: "Expo reels", dealType: "brand", amountMinor: 5_600_000, idempotencyKey: `${nonce}-deal`,
      terms: {
        deliverables: [{ id: "r1", label: "1 reel", dueAt: null, done: false, format: "reel" }, { id: "p1", label: "1 static post", dueAt: null, done: false, format: "post" }],
        brief,
      },
    });
    return { org, seatId: created.seat.id, igAccountId: created.igAccount.id, threadId, nonce, deal };
  }

  const reel = { mediaId: "17900000000000101", permalink: "https://www.instagram.com/reel/EXPO1/", caption: "#ad Race day with @punerunexpo! Code DIYA15 #PuneRunExpo", postedAt: new Date().toISOString(), mediaType: "VIDEO", productType: "REELS" };
  const photo = { mediaId: "17900000000000102", permalink: "https://www.instagram.com/p/EXPO2/", caption: "Expo haul with @punerunexpo", postedAt: new Date().toISOString(), mediaType: "IMAGE", productType: "FEED" };
  const everyday = { mediaId: "17900000000000103", permalink: "https://www.instagram.com/p/RUN3/", caption: "Sunday long run, done.", postedAt: new Date().toISOString(), mediaType: "IMAGE", productType: "FEED" };

  it("reads an account's posts once every 30 minutes at most", async () => {
    const { org, igAccountId } = await setup("posts-claim");
    const now = new Date();
    expect(await db.claimPostScan(org, igAccountId, now)).toBe(true);
    expect(await db.claimPostScan(org, igAccountId, new Date(now.getTime() + 60_000))).toBe(false);
    expect(await db.claimPostScan(org, igAccountId, new Date(now.getTime() + 31 * 60_000))).toBe(true);
  });

  it("asks once about each matching post, and a yes sets the deliverable live and ticks the caption's checks", async () => {
    const { org, seatId, igAccountId, deal } = await setup("posts-match");
    expect(await db.recordRecentPosts(org, igAccountId, [reel, photo, everyday])).toBe(2);
    expect(await db.recordRecentPosts(org, igAccountId, [reel, photo, everyday])).toBe(0);
    const suggestions = await db.listPostSuggestions(org);
    expect(suggestions.map((item) => [item.deliverableId, item.permalink])).toEqual(expect.arrayContaining([["r1", reel.permalink], ["p1", photo.permalink]]));
    const forReel = suggestions.find((item) => item.deliverableId === "r1")!;
    expect(forReel.reasons).toEqual(expect.arrayContaining(["brand_tagged", "promo_code", "hashtag", "format"]));
    expect(forReel.checks).toEqual({ brief: ["hashtags", "mentions", "promo_code"], disclosure: ["label_upfront", "brand_tagged"] });

    const saved = await db.confirmPostSuggestion(org, seatId, forReel.id);
    expect(saved.terms.deliverables.find((item) => item.id === "r1")).toMatchObject({ status: "posted", done: true, postUrl: reel.permalink, postedAt: reel.postedAt });
    expect(saved.terms.brief?.checked).toEqual(expect.arrayContaining(["hashtags", "mentions", "promo_code"]));
    expect(saved.terms.disclosure).toEqual(expect.arrayContaining(["label_upfront", "brand_tagged"]));
    await expect(db.confirmPostSuggestion(org, seatId, forReel.id)).rejects.toMatchObject({ status: 409 });

    const forPhoto = (await db.listPostSuggestions(org)).find((item) => item.deliverableId === "p1")!;
    await db.dismissPostSuggestion(org, seatId, forPhoto.id);
    expect(await db.listPostSuggestions(org)).toEqual([]);
    // Dismissed and confirmed posts are never asked about again; the linked post neither.
    expect(await db.recordRecentPosts(org, igAccountId, [reel, photo])).toBe(0);

    const actions = (await prisma.auditLog.findMany({ where: { orgId: org, action: { startsWith: "post." } }, orderBy: { createdAt: "asc" } })).map((row) => row.action);
    expect(actions).toEqual(["post.confirmed", "post.dismissed"]);
    expect((await db.getDeal(org, deal.id))?.terms.deliverables.find((item) => item.id === "p1")).toMatchObject({ done: false });

    // Undo of "Not this": the post is asked about again, once, and a confirmed one stays confirmed.
    await db.restorePostSuggestion(org, seatId, forPhoto.id);
    await db.restorePostSuggestion(org, seatId, forPhoto.id);
    expect((await db.listPostSuggestions(org)).map((item) => item.deliverableId)).toEqual(["p1"]);
    await db.restorePostSuggestion(org, seatId, forReel.id);
    expect((await db.listPostSuggestions(org)).map((item) => item.deliverableId)).toEqual(["p1"]);
    expect((await prisma.auditLog.findMany({ where: { orgId: org, action: "post.restored" } })).length).toBe(1);
  });

  it("keeps each workspace to its own suggestions", async () => {
    const a = await setup("posts-a");
    const b = await setup("posts-b");
    await db.recordRecentPosts(a.org, a.igAccountId, [reel]);
    const [suggestion] = await db.listPostSuggestions(a.org);
    expect(await db.listPostSuggestions(b.org)).toEqual([]);
    await expect(db.confirmPostSuggestion(b.org, b.seatId, suggestion!.id)).rejects.toMatchObject({ status: 404 });
    await expect(db.dismissPostSuggestion(b.org, b.seatId, suggestion!.id)).rejects.toMatchObject({ status: 404 });
  });

  it("reads a payment message in the deal's conversation as a hint until it's dismissed or paid", async () => {
    const { org, seatId, igAccountId, deal, nonce } = await setup("payments");
    const say = (id: string, text: string, sentAt = new Date()) =>
      db.upsertInboundMessage(org, { igAccountId, igThreadId: `${nonce}-t`, participantHandle: "punerunexpo", participantIgId: `${nonce}-brand`, igMessageId: `${nonce}-${id}`, direction: "inbound", text, sentAt });
    expect(await db.listPaymentHints(org)).toEqual([]);
    await say("old", "Payment done for the last campaign.", new Date(Date.now() - 40 * 86_400_000));
    await say("later", "Payment will be released next week.");
    expect(await db.listPaymentHints(org)).toEqual([]);
    await say("paid", "Hi! Payment done, UTR 412345678901.");
    const [hint] = await db.listPaymentHints(org);
    expect(hint).toMatchObject({ dealId: deal.id, sameThread: true, amountMinor: null, excerpt: "Payment done, UTR 412345678901." });

    await db.dismissPaymentHint(org, seatId, hint!.id);
    expect(await db.listPaymentHints(org)).toEqual([]);
    await expect(db.dismissPaymentHint(db.asOrgId((await setup("payments-b")).org), seatId, hint!.id)).rejects.toBeTruthy();
    expect((await prisma.auditLog.findMany({ where: { orgId: org, action: "payment_hint.dismissed" } })).length).toBe(1);

    // Undo of "Not a payment": read as a payment again, and a second undo changes nothing.
    await db.restorePaymentHint(org, seatId, hint!.id);
    await db.restorePaymentHint(org, seatId, hint!.id);
    expect((await db.listPaymentHints(org)).map((entry) => entry.id)).toEqual([hint!.id]);
    expect((await prisma.auditLog.findMany({ where: { orgId: org, action: "payment_hint.restored" } })).length).toBe(1);
  });
});
