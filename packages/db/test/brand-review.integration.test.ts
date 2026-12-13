import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const enabled = process.env.RUN_DB_INTEGRATION === "1" && Boolean(process.env.TEST_DATABASE_URL);
describe.runIf(enabled)("brand review links", () => {
  let db: typeof import("../src/index");
  let prisma: typeof import("../src/client").prisma;
  const orgs: string[] = [];
  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    process.env.FEATURE_BRAND_REVIEW_ENABLED = "true";
    vi.resetModules();
    db = await import("../src/index");
    ({ prisma } = await import("../src/client"));
  }, 60000);
  afterAll(async () => {
    for (const id of orgs) await db.hardDeleteOrg(id);
    await prisma?.$disconnect();
    delete process.env.FEATURE_BRAND_REVIEW_ENABLED;
  });

  const token = () => crypto.randomUUID().replace(/-/g, "").slice(0, 32);

  async function setup(suffix: string) {
    const nonce = crypto.randomUUID();
    const created = await db.createOrganizationWithCreator({ name: suffix, currencyCode: "INR", timezone: "Asia/Kolkata", creator: { clerkUserId: `${nonce}-${suffix}`, email: `${nonce}-${suffix}@example.test` }, igAccount: { igUserId: `${nonce}-${suffix}`, handle: suffix, accountType: "creator" } });
    orgs.push(created.org.id);
    const org = db.asOrgId(created.org.id);
    const { threadId } = await db.upsertInboundMessage(org, { igAccountId: created.igAccount.id, igThreadId: `${nonce}-t`, participantHandle: "glowbrand", participantIgId: `${nonce}-brand`, igMessageId: `${nonce}-m`, direction: "inbound", text: "Deal! 50k for two reels", sentAt: new Date() });
    if (!threadId) throw new Error("message not written");
    const deal = await db.createDeal(org, {
      threadId, seatId: created.seat.id, title: "Two reels for Glow", dealType: "brand", amountMinor: 5_000_000, idempotencyKey: `${nonce}-deal`,
      terms: {
        deliverables: [{ id: "d1", label: "2 reels", dueAt: null, done: false, status: "drafting" }, { id: "d2", label: "1 story", dueAt: null, done: true, status: "posted" }],
        revisionsIncluded: 1,
        brief: { mustInclude: ["Show the serum"], hashtags: ["#ad"], mentions: ["@glowbrand"], links: [], promoCode: "GLOW10", avoid: [], productShipped: false, productReceived: false, checked: [] },
      },
    });
    return { org, seatId: created.seat.id, deal };
  }

  it("sends a draft out, takes a change request, then an approval, and moves the deliverable each time", async () => {
    const { org, seatId, deal } = await setup("review-a");
    const first = await db.createReviewLink(org, seatId, deal.id, "d1", { draftUrl: "https://drive.example/v1", note: "Cut 1" }, token());
    expect(first.link).toMatchObject({ round: 1, status: "open", note: "Cut 1" });
    expect(first.deal.terms.deliverables[0]).toMatchObject({ status: "approval" });
    expect(first.deal.reviews).toHaveLength(1);

    // What the brand sees: no amounts, no contact details.
    const page = await db.getPublicReview(first.link.token);
    expect(page).toMatchObject({ creatorHandle: "review-a", brand: "glowbrand", deliverable: "2 reels", revisionsIncluded: 1, revisionsUsed: 0, brief: { promoCode: "GLOW10" }, status: "open" });
    expect(JSON.stringify(page)).not.toMatch(/5000000|example\.test/);

    expect(await db.decideReview(first.link.token, { decision: "changes", note: "Show the serum earlier" })).toMatchObject({ status: "changes", revisionsUsed: 1 });
    expect(await db.decideReview(first.link.token, { decision: "approved" })).toBe("closed");
    expect((await db.getDeal(org, deal.id))!.terms.deliverables[0]).toMatchObject({ status: "drafting", revisionsUsed: 1 });

    const second = await db.createReviewLink(org, seatId, deal.id, "d1", { draftUrl: "https://drive.example/v2", note: null }, token());
    expect(second.link.round).toBe(2);
    expect(await db.reviewNotice(second.link.token)).toBeNull();
    expect(await db.decideReview(second.link.token, { decision: "approved", name: "Meera" })).toMatchObject({ status: "approved" });
    // What the creator's push says.
    expect(await db.reviewNotice(second.link.token)).toEqual({ orgId: org, dealId: deal.id, brand: "@glowbrand", deliverable: "2 reels", decision: "approved" });
    const saved = (await db.getDeal(org, deal.id))!;
    expect(saved.terms.deliverables[0]).toMatchObject({ status: "approved", revisionsUsed: 1 });
    expect(saved.reviews?.map((link) => [link.round, link.status, link.decidedBy])).toEqual([[1, "changes", null], [2, "approved", "Meera"]]);

    const actions = (await prisma.auditLog.findMany({ where: { orgId: org, action: { startsWith: "review." } }, orderBy: { createdAt: "asc" } })).map((row) => [row.action, row.seatId]);
    expect(actions).toEqual([["review.link_created", seatId], ["review.changes_requested", null], ["review.link_created", seatId], ["review.approved", null]]);
  });

  it("ends the open link when a new one is made, turns links off, and refuses posted deliverables and expired links", async () => {
    const { org, seatId, deal } = await setup("review-b");
    const first = await db.createReviewLink(org, seatId, deal.id, "d1", { draftUrl: "https://drive.example/v1", note: null }, token());
    const second = await db.createReviewLink(org, seatId, deal.id, "d1", { draftUrl: "https://drive.example/v1b", note: null }, token());
    expect(second.link.round).toBe(1);
    expect(await db.getPublicReview(first.link.token)).toBeNull();
    expect(await db.decideReview(first.link.token, { decision: "approved" })).toBeNull();

    await db.revokeReviewLink(org, seatId, deal.id, second.link.id);
    expect(await db.getPublicReview(second.link.token)).toBeNull();
    await expect(db.revokeReviewLink(org, seatId, deal.id, "nope")).rejects.toMatchObject({ status: 404 });

    await expect(db.createReviewLink(org, seatId, deal.id, "d2", { draftUrl: "https://drive.example/s", note: null }, token())).rejects.toMatchObject({ status: 409 });
    await expect(db.createReviewLink(org, seatId, deal.id, "missing", { draftUrl: "https://drive.example/s", note: null }, token())).rejects.toMatchObject({ status: 404 });

    const late = await db.createReviewLink(org, seatId, deal.id, "d1", { draftUrl: "https://drive.example/v3", note: null }, token());
    await prisma.deliverableReview.update({ where: { id: late.link.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await db.decideReview(late.link.token, { decision: "approved" })).toBe("closed");
  });

  it("keeps each workspace to its own deals", async () => {
    const a = await setup("review-c");
    const b = await setup("review-d");
    await expect(db.createReviewLink(b.org, b.seatId, a.deal.id, "d1", { draftUrl: "https://drive.example/x", note: null }, token())).rejects.toMatchObject({ status: 404 });
    await expect(db.createReviewLink(a.org, b.seatId, a.deal.id, "d1", { draftUrl: "https://drive.example/x", note: null }, token())).rejects.toBeTruthy();
  });
});
