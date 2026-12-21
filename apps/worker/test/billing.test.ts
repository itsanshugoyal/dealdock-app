import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  due: vi.fn(), claim: vi.fn(), release: vi.fn(), save: vi.fn(), stale: vi.fn(), capture: vi.fn(), forRail: vi.fn(),
  rail: { rail: "paddle", configured: true, createSubscription: vi.fn(), cancelAtPeriodEnd: vi.fn(), findCreated: vi.fn() },
}));
vi.mock("@dealdock/db", () => ({
  asOrgId: (id: string) => id,
  listSubscriptionsDueFirstInvoice: m.due,
  listStaleFirstInvoiceClaims: m.stale,
  claimFirstInvoice: m.claim,
  releaseFirstInvoiceClaim: m.release,
  saveRailSubscription: m.save,
  applyBillingEvent: vi.fn(),
  listSubscriptionsForReconciliation: vi.fn(),
}));
vi.mock("@dealdock/billing", () => ({ providerForCurrency: () => m.rail, providerForRail: m.forRail }));
vi.mock("@sentry/node", () => ({ captureException: m.capture }));
vi.mock("../src/connection", () => ({ redisConnection: () => ({}) }));

import { requestFirstInvoices, sweepStaleFirstInvoiceClaims } from "../src/consumers/billing";

const org = { orgId: "org_1", tier: "solo", currencyCode: "USD", creatorEmail: "c@x.io", creatorName: "C" };
const claimedAt = new Date("2026-11-21T10:00:00Z");

describe("first-invoice pass", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    m.rail.configured = true;
    m.due.mockResolvedValue([org]);
    m.claim.mockResolvedValue({ orgId: "org_1", claimedAt });
    m.save.mockResolvedValue({ saved: true });
  });

  it("skips a rail that isn't configured without claiming the org", async () => {
    m.rail.configured = false;
    const notify = vi.fn();
    await requestFirstInvoices(notify);
    expect(m.claim).not.toHaveBeenCalled();
    expect(m.rail.createSubscription).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it("releases the claim when the rail refuses, so the next tick retries", async () => {
    m.rail.createSubscription.mockRejectedValue(Object.assign(new Error("Paddle transaction create failed: 400"), { definite: true }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const notify = vi.fn();
    await requestFirstInvoices(notify);
    expect(m.release).toHaveBeenCalledWith("org_1", claimedAt);
    expect(m.save).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it("keeps the claim when the create was ambiguous, so it can't create a second subscription", async () => {
    m.rail.createSubscription.mockRejectedValue(new Error("Razorpay createSubscription failed: 503"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await requestFirstInvoices(vi.fn());
    expect(m.release).not.toHaveBeenCalled();
    expect(String(log.mock.calls[0]?.[0])).toContain("claim sweep will check");
    expect(m.capture).toHaveBeenCalledWith(expect.objectContaining({ name: "BillingAmbiguousCreate" }), expect.objectContaining({ level: "warning" }));
  });

  it("cancels the remote checkout and drops the claim when the org was cancelled mid-create", async () => {
    m.rail.createSubscription.mockResolvedValue({ externalId: "txn_1", checkoutUrl: null });
    m.save.mockResolvedValue({ saved: false });
    const notify = vi.fn();
    await requestFirstInvoices(notify);
    expect(m.rail.cancelAtPeriodEnd).toHaveBeenCalledWith("txn_1");
    expect(m.release).toHaveBeenCalledWith("org_1", claimedAt);
    expect(notify).not.toHaveBeenCalled();
  });

  it("carries on with the next org when one fails", async () => {
    m.due.mockResolvedValue([org, { ...org, orgId: "org_2" }]);
    m.claim.mockRejectedValueOnce(new Error("db down")).mockResolvedValueOnce({ orgId: "org_2", claimedAt });
    m.rail.createSubscription.mockResolvedValue({ externalId: "txn_2", checkoutUrl: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const notify = vi.fn();
    expect(await requestFirstInvoices(notify)).toBe(2);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ orgId: "org_2" }));
  });

  it("saves the subscription and sends the checkout link on success", async () => {
    m.rail.createSubscription.mockResolvedValue({ externalId: "txn_1", checkoutUrl: "https://app.dealdock.io/pay?_ptxn=txn_1" });
    const notify = vi.fn();
    expect(await requestFirstInvoices(notify)).toBe(1);
    expect(m.release).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith({ orgId: "org_1", kind: "billing_checkout_ready", checkoutUrl: "https://app.dealdock.io/pay?_ptxn=txn_1" });
  });
});

describe("stale first-invoice claim sweep", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  const stale = { orgId: "org_1", rail: "razorpay", claimedAt };

  beforeEach(() => {
    vi.resetAllMocks();
    m.forRail.mockReturnValue(m.rail);
    m.stale.mockResolvedValue([stale]);
    m.save.mockResolvedValue({ saved: true });
  });

  it("only looks at claims older than an hour, searching from a little before the claim", async () => {
    m.rail.findCreated.mockResolvedValue(null);
    await sweepStaleFirstInvoiceClaims(vi.fn(), now);
    expect(m.stale).toHaveBeenCalledWith(new Date(now - 60 * 60_000));
    expect(m.forRail).toHaveBeenCalledWith("razorpay");
    expect(m.rail.findCreated).toHaveBeenCalledWith("org_1", new Date(claimedAt.getTime() - 15 * 60_000));
  });

  it("saves a checkout the rail has and sends the creator its link, as a successful create would", async () => {
    m.rail.findCreated.mockResolvedValue({ externalId: "sub_1", checkoutUrl: "https://rzp.io/i/abc" });
    const notify = vi.fn();
    expect(await sweepStaleFirstInvoiceClaims(notify, now)).toBe(1);
    expect(m.save).toHaveBeenCalledWith("org_1", { externalId: "sub_1", checkoutUrl: "https://rzp.io/i/abc" });
    expect(notify).toHaveBeenCalledWith({ orgId: "org_1", kind: "billing_checkout_ready", checkoutUrl: "https://rzp.io/i/abc" });
    expect(m.release).not.toHaveBeenCalled();
  });

  it("cancels a found checkout for an org cancelled since the claim, and drops the claim", async () => {
    m.rail.findCreated.mockResolvedValue({ externalId: "sub_1", checkoutUrl: null });
    m.save.mockResolvedValue({ saved: false });
    const notify = vi.fn();
    await sweepStaleFirstInvoiceClaims(notify, now);
    expect(m.rail.cancelAtPeriodEnd).toHaveBeenCalledWith("sub_1");
    expect(m.release).toHaveBeenCalledWith("org_1", claimedAt);
    expect(notify).not.toHaveBeenCalled();
  });

  it("releases the claim when the rail definitely has nothing, so the create pass retries", async () => {
    m.rail.findCreated.mockResolvedValue(null);
    const notify = vi.fn();
    await sweepStaleFirstInvoiceClaims(notify, now);
    expect(m.release).toHaveBeenCalledWith("org_1", claimedAt);
    expect(m.save).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it("keeps the claim and pages someone when the lookup fails", async () => {
    m.rail.findCreated.mockRejectedValue(new Error("Paddle transaction lookup failed: 503"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await sweepStaleFirstInvoiceClaims(vi.fn(), now);
    expect(m.release).not.toHaveBeenCalled();
    expect(m.save).not.toHaveBeenCalled();
    expect(String(log.mock.calls[0]?.[0])).toContain("NEEDS MANUAL CHECK");
    expect(m.capture).toHaveBeenCalledWith(expect.objectContaining({ name: "BillingNeedsManualCheck" }), expect.objectContaining({ level: "fatal", tags: { rail: "razorpay", org: "org_1" } }));
  });

  it("carries on with the next org when one fails", async () => {
    m.stale.mockResolvedValue([stale, { ...stale, orgId: "org_2", rail: "paddle" }, { ...stale, orgId: "org_3" }]);
    m.rail.findCreated
      .mockRejectedValueOnce(new Error("lookup failed"))
      .mockResolvedValueOnce({ externalId: "txn_2", checkoutUrl: null })
      .mockResolvedValueOnce(null);
    m.save.mockRejectedValueOnce(new Error("db down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sweepStaleFirstInvoiceClaims(vi.fn(), now)).toBe(3);
    expect(m.release).toHaveBeenCalledWith("org_3", claimedAt);
    expect(m.release).toHaveBeenCalledTimes(1);
  });
});
