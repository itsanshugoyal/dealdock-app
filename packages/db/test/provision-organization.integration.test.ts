import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const enabled = process.env.RUN_DB_INTEGRATION === "1" && Boolean(process.env.TEST_DATABASE_URL);
describe.runIf(enabled)("provisionOrganization (onboarding bootstrap)", () => {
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
    for (const id of orgs) await db.hardDeleteOrg(id).catch(() => undefined);
    await prisma?.$disconnect();
  });

  // Regression: the advisory lock ran through $queryRaw, whose void result Prisma can't read (P2010), so every first bootstrap answered 500.
  it("creates the workspace once, and a repeat or concurrent call returns the same one", async () => {
    const orgId = db.asOrgId(`org_${crypto.randomUUID()}`);
    orgs.push(orgId);
    const input = { name: "Bootstrap", clerkUserId: `user_${crypto.randomUUID()}`, email: "creator@example.test", currencyCode: "INR", locale: "en-IN", timezone: "Asia/Calcutta" };
    const [first, second] = await Promise.all([db.provisionOrganization(orgId, input), db.provisionOrganization(orgId, input)]);
    expect([first.created, second.created].sort()).toEqual([false, true]);
    expect((await db.provisionOrganization(orgId, input)).created).toBe(false);
    const org = await prisma.organization.findUniqueOrThrow({ where: { id: orgId }, include: { seats: true, subscription: true } });
    expect(org).toMatchObject({ currencyCode: "INR", timezone: "Asia/Calcutta" });
    expect(org.seats).toHaveLength(1);
    expect(org.subscription).toMatchObject({ tier: "solo", rail: "razorpay" });
  });
});
