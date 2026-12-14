import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { presetRange, type BillingProfileInput, type InvoiceParty } from "@dealdock/core";

const enabled = process.env.RUN_DB_INTEGRATION === "1" && Boolean(process.env.TEST_DATABASE_URL);
describe.runIf(enabled)("Revenue's year and tax report", () => {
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

  const profile: BillingProfileInput = {
    legalName: "Riya Sharma", addressLines: ["12 Carter Road"], city: "Mumbai", state: "27", country: "IN", email: "riya@example.test", phone: null,
    tax: { kind: "gst_in", number: "27AAPFU0939F1ZV", ratePercent: null, lutArn: null }, pan: "AAPFU0939F", udyamNumber: null, sacCode: "998361",
    payment: { upiId: "riya@okhdfcbank", bankName: null, accountName: null, accountNumber: null, ifsc: null, swift: null, iban: null, paymentLink: null },
    invoicePrefix: "RIYA",
  };
  const glow: InvoiceParty = { name: "Glow Co", addressLines: [], city: "Mumbai", state: "27", country: "IN", taxNumber: "27AAACR5055K1Z7" };

  it("adds this year's sales, the GST on invoices issued and the TDS withheld, per brand", async () => {
    const nonce = crypto.randomUUID();
    const created = await db.createOrganizationWithCreator({ name: "report", currencyCode: "INR", timezone: "Asia/Kolkata", creator: { clerkUserId: `${nonce}-c`, email: `${nonce}@example.test` }, igAccount: { igUserId: `${nonce}-ig`, handle: "report", accountType: "creator" } });
    orgs.push(created.org.id);
    const org = db.asOrgId(created.org.id);
    const seatId = created.seat.id;
    const { threadId } = await db.upsertInboundMessage(org, { igAccountId: created.igAccount.id, igThreadId: `${nonce}-t`, participantHandle: "glowbrand", participantIgId: `${nonce}-b`, igMessageId: `${nonce}-m`, direction: "inbound", text: "Deal!", sentAt: new Date() });
    await db.upsertBillingProfile(org, seatId, undefined, profile);

    // Glow: an advance invoice paid less TDS, and a balance invoice still open.
    const deal = await db.createDeal(org, { threadId: threadId!, seatId, title: "Reel for Glow", dealType: "brand", amountMinor: 5_250_000, terms: { advancePercent: 50 }, idempotencyKey: `${nonce}-deal` });
    const advance = await db.createInvoice(org, deal.id, seatId, { kind: "advance", billTo: glow });
    await db.markInvoicePaid(org, advance.id, seatId, { idempotencyKey: `${nonce}-advance`, tdsMinor: 262_500 });
    await db.createInvoice(org, deal.id, seatId, { kind: "balance", billTo: glow });
    // A deal agreed outside DealDock, paid without an invoice, less TDS.
    const elsewhere = await db.createDeal(org, { seatId, igAccountId: created.igAccount.id, counterpartyHandle: "Kesar Foods", title: "Story set", dealType: "brand", amountMinor: 1_000_000, idempotencyKey: `${nonce}-elsewhere` });
    await db.markDealPaid(org, elsewhere.id, seatId, { idempotencyKey: `${nonce}-paid`, tdsMinor: 100_000 });

    const ledger = await db.getLedger(org);
    const range = presetRange("this_fy", ledger.selectedMonth, 4);
    const report = await db.getRevenueReport(org, range);
    expect(report).toMatchObject({ from: range.from, to: range.to, currencyCode: "INR", fiscalYearStartMonth: 4, earnedMinor: ledger.totalMinor, saleCount: 2 });
    expect(report.byMonth).toHaveLength(12);
    expect(report.byMonth.find((month) => month.month === ledger.selectedMonth)).toMatchObject({ earnedMinor: ledger.totalMinor, saleCount: 2 });
    expect(report.tax).toEqual({ invoicedMinor: 5_250_000, taxChargedMinor: 945_000, invoiceCount: 2, tdsMinor: 362_500, tdsCount: 2 });
    expect(report.byBrand.map((brand) => [brand.handle, brand.saleCount, brand.avgDaysToPay])).toEqual(expect.arrayContaining([["glowbrand", 1, 0], ["Kesar Foods", 1, 0]]));

    const lines = await db.revenueReportLines(org, range);
    expect(lines.every((line) => /^\d{4}-\d{2}-\d{2}$/.test(line.date) && line.date.startsWith(line.month))).toBe(true);
    expect(lines.find((line) => line.handle === "glowbrand")).toMatchObject({ invoiceNumber: advance.number, invoiceTaxMinor: 472_500, tdsMinor: 262_500, channel: "instagram" });
    expect(lines.find((line) => line.handle === "Kesar Foods")).toMatchObject({ invoiceNumber: null, tdsMinor: 100_000, channel: null });

    // Last year is empty, and a creator from another workspace is refused.
    expect((await db.getRevenueReport(org, presetRange("last_fy", ledger.selectedMonth, 4))).saleCount).toBe(0);
    await expect(db.getRevenueReport(org, range, "not-this-orgs-account")).rejects.toMatchObject({ status: 404 });
  });
});
