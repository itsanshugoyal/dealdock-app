import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const shouldRun = process.env.RUN_DB_INTEGRATION === "1";
if (shouldRun && !process.env.TEST_DATABASE_URL) {
  throw new Error("RUN_DB_INTEGRATION=1 requires TEST_DATABASE_URL");
}

describe.runIf(shouldRun && Boolean(process.env.TEST_DATABASE_URL))("Postgres billing event safety", () => {
  let db: typeof import("../src/index");
  let prisma: typeof import("../src/client").prisma;
  const organizations: string[] = [];

  async function organization(currencyCode = "INR") {
    const nonce = `billing-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const created = await db.createOrganizationWithCreator({
      name: `Billing ${nonce}`,
      currencyCode,
      creator: { clerkUserId: `creator-${nonce}`, email: `${nonce}@example.test` },
      igAccount: { igUserId: `ig-${nonce}`, handle: `handle_${nonce}`, accountType: "creator" },
    });
    organizations.push(created.org.id);
    return created;
  }

  async function subscription(org: Awaited<ReturnType<typeof organization>>, externalId: string) {
    const orgId = db.asOrgId(org.org.id);
    const created = await db.ensureSubscription(orgId, "solo");
    await prisma.subscription.update({
      where: { id: created.id },
      data: { externalId, status: "pending_first_invoice", currentPeriodEnd: null },
    });
    return orgId;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    process.env.TOKEN_ENCRYPTION_KEY ||= "11".repeat(32);
    vi.resetModules();
    db = await import("../src/index");
    ({ prisma } = await import("../src/client"));
  });

  afterAll(async () => {
    for (const orgId of organizations.splice(0)) await db.hardDeleteOrg(orgId).catch(() => undefined);
    await prisma?.$disconnect();
  });

  it("deduplicates receipts and never lets an older event or period regress a newer paid state", async () => {
    const created = await organization("USD");
    const orgId = await subscription(created, `sub-paid-${created.org.id}`);
    const externalId = `sub-paid-${created.org.id}`;
    const newer = new Date("2026-04-03T10:00:00.000Z");
    const periodEnd = new Date("2026-05-01T00:00:00.000Z");
    await expect(db.applyBillingEvent({
      rail: "paddle", eventId: `paid-${created.org.id}`, occurredAt: newer, externalId,
      kind: "charged", currentPeriodEnd: periodEnd,
    })).resolves.toMatchObject({ applied: true, status: "active" });
    await expect(db.applyBillingEvent({
      rail: "paddle", eventId: `old-failure-${created.org.id}`, occurredAt: new Date("2026-04-02T10:00:00.000Z"),
      externalId, kind: "payment_failed", currentPeriodEnd: new Date("2026-04-15T00:00:00.000Z"),
    })).resolves.toMatchObject({ applied: true, ignoredStale: true });
    await expect(db.applyBillingEvent({
      rail: "paddle", eventId: `paid-${created.org.id}`, occurredAt: newer, externalId,
      kind: "charged", currentPeriodEnd: periodEnd,
    })).resolves.toMatchObject({ applied: true, deduplicated: true });
    const saved = await prisma.subscription.findUniqueOrThrow({ where: { orgId: created.org.id } });
    expect(saved.status).toBe("active");
    expect(saved.currentPeriodEnd).toEqual(periodEnd);
    expect(saved.lastEventAt).toEqual(newer);
    expect(await prisma.billingEventReceipt.count({ where: { orgId: created.org.id } })).toBe(2);
  });

  it("keeps cancellation terminal and rejects wrong-rail or forged foreign-org events", async () => {
    const alpha = await organization("USD");
    const beta = await organization("USD");
    const alphaId = await subscription(alpha, `sub-alpha-${alpha.org.id}`);
    await subscription(beta, `sub-beta-${beta.org.id}`);
    const externalId = `sub-alpha-${alpha.org.id}`;
    await db.applyBillingEvent({ rail: "paddle", eventId: `cancel-${alpha.org.id}`, occurredAt: new Date("2026-05-01T00:00:00.000Z"), externalId, kind: "cancelled" });
    await expect(db.applyBillingEvent({
      rail: "paddle", eventId: `resurrect-${alpha.org.id}`, occurredAt: new Date("2026-05-02T00:00:00.000Z"), externalId, kind: "charged",
    })).resolves.toMatchObject({ applied: false, reason: "subscription_cancelled_terminal" });
    await expect(db.applyBillingEvent({
      rail: "razorpay", eventId: `wrong-rail-${alpha.org.id}`, occurredAt: new Date("2026-05-03T00:00:00.000Z"), externalId, kind: "charged",
    })).resolves.toMatchObject({ applied: false, reason: "wrong_billing_rail" });
    await expect(db.applyBillingEvent({
      rail: "paddle", eventId: `forged-tag-${alpha.org.id}`, occurredAt: new Date("2026-05-03T00:00:00.000Z"), externalId, kind: "charged", orgId: beta.org.id,
    })).resolves.toMatchObject({ applied: false, reason: "billing_org_mismatch" });
    expect((await db.getSubscription(alphaId))?.status).toBe("cancelled");
    expect(await prisma.billingEventReceipt.count({ where: { orgId: alpha.org.id, eventId: `forged-tag-${alpha.org.id}` } })).toBe(0);
  });

  it("starts the 30 free days at the Instagram connect, never restarts them, and raises the first invoice only after them", async () => {
    const created = await organization();
    const orgId = db.asOrgId(created.org.id);
    await db.ensureSubscription(orgId, "solo");
    expect((await db.getSubscription(orgId))?.activeUseStartedAt).toBeNull();
    const connect = () => db.connectGraphAccount(orgId, { igUserId: created.igAccount.igUserId, handle: created.igAccount.handle, accountType: "creator", accessToken: "t" });

    await connect();
    expect((await db.getSubscription(orgId))?.activeUseStartedAt).toBeInstanceOf(Date);

    const day29 = new Date(Date.now() - 29 * 864e5);
    await prisma.subscription.update({ where: { orgId }, data: { activeUseStartedAt: day29 } });
    await connect();
    expect((await db.getSubscription(orgId))?.activeUseStartedAt).toEqual(day29);
    expect(await db.claimFirstInvoice(orgId)).toBeNull();
    expect(await db.listSubscriptionsDueFirstInvoice()).not.toContainEqual(expect.objectContaining({ orgId }));

    await prisma.subscription.update({ where: { orgId }, data: { activeUseStartedAt: new Date(Date.now() - 31 * 864e5) } });
    expect(await db.listSubscriptionsDueFirstInvoice()).toContainEqual(expect.objectContaining({ orgId }));
    expect(await db.claimFirstInvoice(orgId)).toMatchObject({ orgId });
  });

  it("makes a pending cancellation unclaimable for first invoice and deletes billing receipts with the org", async () => {
    const created = await organization();
    const orgId = await subscription(created, `sub-delete-${created.org.id}`);
    await prisma.subscription.update({
      where: { orgId: created.org.id },
      data: { externalId: null, activeUseStartedAt: new Date(Date.now() - 31 * 864e5), firstInvoiceRequestedAt: null },
    });
    await db.requestCancellation(orgId, created.seat.id);
    expect(await db.claimFirstInvoice(orgId)).toBeNull();
    expect(await db.listSubscriptionsDueFirstInvoice()).not.toContainEqual(expect.objectContaining({ orgId: created.org.id }));

    // A separate active receipt proves deletion cascades through the billing
    // audit table, rather than weakening the pending-cancellation assertion.
    const receiptOrg = await organization();
    await subscription(receiptOrg, `sub-delete-${receiptOrg.org.id}`);
    await db.applyBillingEvent({
      rail: "razorpay", eventId: `receipt-delete-${receiptOrg.org.id}`, occurredAt: new Date(),
      externalId: `sub-delete-${receiptOrg.org.id}`, kind: "charged",
    });
    expect(await prisma.billingEventReceipt.count({ where: { orgId: receiptOrg.org.id } })).toBe(1);
    await db.hardDeleteOrg(receiptOrg.org.id);
    organizations.splice(organizations.indexOf(receiptOrg.org.id), 1);
    expect(await prisma.billingEventReceipt.count({ where: { orgId: receiptOrg.org.id } })).toBe(0);
    expect(await db.countOrgResidue(receiptOrg.org.id)).toMatchObject({ org: 0, billingEvents: 0 });
  });
  it("lists stale first-invoice claims without a rail id, cancelled orgs included, and releases them in any status", async () => {
    const hourAgo = new Date(Date.now() - 60 * 60_000);
    const old = new Date(Date.now() - 2 * 60 * 60_000);
    const claimed = async (hasRailId: boolean, firstInvoiceRequestedAt: Date, status: "pending_first_invoice" | "cancelled" = "pending_first_invoice") => {
      const created = await organization();
      const orgId = await subscription(created, `sub-sweep-${created.org.id}`);
      await prisma.subscription.update({
        where: { orgId },
        data: { ...(hasRailId ? {} : { externalId: null }), firstInvoiceRequestedAt, status, activeUseStartedAt: new Date(Date.now() - 31 * 864e5) },
      });
      return orgId;
    };
    const stale = await claimed(false, old);
    const fresh = await claimed(false, new Date());
    const saved = await claimed(true, old);
    const cancelled = await claimed(false, old, "cancelled");

    const listed = await db.listStaleFirstInvoiceClaims(hourAgo);
    expect(listed).toContainEqual({ orgId: stale, rail: "razorpay", claimedAt: old });
    expect(listed).toContainEqual({ orgId: cancelled, rail: "razorpay", claimedAt: old });
    expect(listed.map((s) => s.orgId)).not.toContain(fresh);
    expect(listed.map((s) => s.orgId)).not.toContain(saved);

    // Only the claim it was given: a newer claim on the same org stays put.
    await db.releaseFirstInvoiceClaim(stale, new Date(old.getTime() - 1));
    expect((await db.getSubscription(stale))?.firstInvoiceRequestedAt).toEqual(old);
    await db.releaseFirstInvoiceClaim(stale, old);
    expect((await db.getSubscription(stale))?.firstInvoiceRequestedAt).toBeNull();
    expect(await db.claimFirstInvoice(stale)).toMatchObject({ orgId: stale });

    await db.releaseFirstInvoiceClaim(cancelled, old);
    expect((await db.getSubscription(cancelled))?.firstInvoiceRequestedAt).toBeNull();
    expect(await db.claimFirstInvoice(cancelled)).toBeNull();
    expect((await db.listStaleFirstInvoiceClaims(hourAgo)).map((s) => s.orgId)).not.toContain(cancelled);

    await db.releaseFirstInvoiceClaim(saved, old);
    expect((await db.getSubscription(saved))?.firstInvoiceRequestedAt).toEqual(old);
  });

  it("applies concurrent deliveries of the same event once", async () => {
    const created = await organization("USD");
    await subscription(created, `concurrent-${created.org.id}`);
    const event = {
      rail: "paddle" as const, eventId: `concurrent-event-${created.org.id}`,
      occurredAt: new Date("2026-06-01T00:00:00.000Z"), externalId: `concurrent-${created.org.id}`,
      kind: "charged" as const, currentPeriodEnd: new Date("2026-07-01T00:00:00.000Z"),
    };
    const results = await Promise.all([db.applyBillingEvent(event), db.applyBillingEvent(event)]);
    expect(results.filter((result) => "deduplicated" in result && result.deduplicated)).toHaveLength(1);
    expect(results.every((result) => result.applied)).toBe(true);
    expect(await prisma.billingEventReceipt.count({ where: { orgId: created.org.id, eventId: event.eventId } })).toBe(1);
    const saved = await prisma.subscription.findUniqueOrThrow({ where: { orgId: created.org.id } });
    expect(saved.status).toBe("active");
    expect(saved.currentPeriodEnd).toEqual(event.currentPeriodEnd);
  });

});
