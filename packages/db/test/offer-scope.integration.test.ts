import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const enabled = process.env.RUN_DB_INTEGRATION === "1" && Boolean(process.env.TEST_DATABASE_URL);
describe.runIf(enabled)("a creator's own price for a shared offer", () => {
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

  it("replaces the shared offer for that creator only, in drafts and on their rate card", async () => {
    const nonce = crypto.randomUUID();
    const created = await db.createOrganizationWithCreator({ name: "scope", tier: "roster", currencyCode: "INR", timezone: "Asia/Kolkata", creator: { clerkUserId: `${nonce}-c`, email: `${nonce}@example.test` }, igAccount: { igUserId: `${nonce}-a`, handle: "diya", accountType: "creator" } });
    orgs.push(created.org.id);
    const org = db.asOrgId(created.org.id);
    const seatId = created.seat.id;
    const diya = created.igAccount.id;
    const rohan = (await prisma.igAccount.create({ data: { orgId: org, igUserId: `${nonce}-b`, handle: "rohan", accountType: "creator", status: "active", platform: "instagram" } })).id;

    await db.createOffer(org, seatId, { name: "Reel + 2 stories", dealType: "brand", priceMinMinor: 6_000_000, priceMaxMinor: 9_000_000, igAccountId: null });
    await db.createOffer(org, seatId, { name: "reel + 2 Stories", dealType: "brand", priceMinMinor: 2_500_000, priceMaxMinor: 3_500_000, igAccountId: rohan });

    const forDiya = (await db.getCreatorContext(org, diya)).offers.map((offer) => offer.priceMinMinor);
    const forRohan = (await db.getCreatorContext(org, rohan)).offers.map((offer) => offer.priceMinMinor);
    expect(forDiya).toEqual([6_000_000]);
    expect(forRohan).toEqual([2_500_000]);

    const link = await db.setRateCardToken(org, seatId, rohan, `${nonce.replace(/-/g, "")}rohan`.slice(0, 40));
    const card = await db.getPublicRateCard(link.token!);
    expect(card?.offers.map((offer) => offer.priceMinMinor)).toEqual([2_500_000]);
  });
});
