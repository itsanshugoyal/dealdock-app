import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { BillingProfileInput, InvoiceParty } from "@dealdock/core";

const enabled = process.env.RUN_DB_INTEGRATION === "1" && Boolean(process.env.TEST_DATABASE_URL);
describe.runIf(enabled)("part payments, reasons and reminders", () => {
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
  const brand: InvoiceParty = { name: "Pune Run Expo", addressLines: [], city: "Pune", state: "27", country: "IN", taxNumber: "27AAACR5055K1Z7" };

  /** The guide's Pune Run Expo: ₹80,000 fee, a 30% advance, and a balance invoice of ₹66,080 on ₹56,000. */
  async function expo(suffix: string) {
    const nonce = crypto.randomUUID();
    const created = await db.createOrganizationWithCreator({ name: suffix, tier: "solo", currencyCode: "INR", timezone: "Asia/Kolkata", creator: { clerkUserId: `${nonce}-${suffix}`, email: `${nonce}-${suffix}@example.test` }, igAccount: { igUserId: `${nonce}-${suffix}`, handle: suffix, accountType: "creator" } });
    orgs.push(created.org.id);
    const org = db.asOrgId(created.org.id);
    const { threadId } = await db.upsertInboundMessage(org, { igAccountId: created.igAccount.id, igThreadId: `${nonce}-t`, participantHandle: "punerunexpo", participantIgId: `${nonce}-brand`, igMessageId: `${nonce}-m`, direction: "inbound", text: "Deal at 80k", sentAt: new Date() });
    if (!threadId) throw new Error("message not written");
    const seatId = created.seat.id;
    const deal = await db.createDeal(org, { threadId, seatId, title: "Pune Run Expo", dealType: "brand", amountMinor: 8_000_000, terms: { advancePercent: 30, paymentDays: 30 }, idempotencyKey: `${nonce}-deal` });
    await db.upsertBillingProfile(org, seatId, undefined, profile);
    const advance = await db.createInvoice(org, deal.id, seatId, { kind: "advance", billTo: brand });
    const balance = await db.createInvoice(org, deal.id, seatId, { kind: "balance", billTo: brand });
    return { org, seatId, nonce, deal, advance, balance };
  }

  it("keeps the invoice open for a part, closes it with the rest, and counts the fee exactly", async () => {
    const { org, seatId, nonce, deal, advance, balance } = await expo("parts-a");
    expect(balance).toMatchObject({ subtotalMinor: 5_600_000, totalMinor: 6_608_000, payments: [], paidGrossMinor: 0, voidReason: null, lastRemindedAt: null });
    await db.markInvoicePaid(org, advance.id, seatId, { idempotencyKey: `${nonce}-adv`, tdsMinor: 240_000 });

    // ₹30,000 arrived, TDS 0.
    const key = `${nonce}-part1`;
    const part = await db.markInvoicePaid(org, balance.id, seatId, { idempotencyKey: key, receivedMinor: 3_000_000, close: false });
    expect(part.invoice).toMatchObject({ status: "issued", paidGrossMinor: 3_000_000, payments: [{ receivedMinor: 3_000_000, tdsMinor: null, revenueMinor: 2_542_372 }] });
    expect(part.payment).toMatchObject({ receivedMinor: 3_000_000, revenueMinor: 2_542_372 });
    expect(part.deal).toMatchObject({ stage: "invoiced" });
    // A retry returns the same payment; the same key with other values is a conflict.
    expect(await db.markInvoicePaid(org, balance.id, seatId, { idempotencyKey: key, receivedMinor: 3_000_000, close: false })).toEqual(part);
    await expect(db.markInvoicePaid(org, balance.id, seatId, { idempotencyKey: key, receivedMinor: 2_000_000, close: false })).rejects.toMatchObject({ status: 409 });
    // An invoice with money on it can't be voided; the part is undone first.
    await expect(db.voidInvoice(org, balance.id, seatId, { reason: "no" })).rejects.toMatchObject({ status: 409 });

    // The rest: received defaults to what is left, so it closes the invoice and the deal.
    const rest = await db.markInvoicePaid(org, balance.id, seatId, { idempotencyKey: `${nonce}-part2` });
    expect(rest.invoice).toMatchObject({ status: "paid", receivedMinor: 6_608_000, tdsMinor: null, paidGrossMinor: 6_608_000 });
    expect(rest.invoice.payments.map((payment) => payment.revenueMinor)).toEqual([2_542_372, 3_057_628]);
    expect(rest.deal).toMatchObject({ stage: "paid", paidMinor: 8_000_000 });

    // Revenue across the invoice's payments is its subtotal, exactly.
    const entries = await prisma.ledgerEntry.findMany({ where: { orgId: org, invoiceId: balance.id, deletedAt: null } });
    expect(entries.reduce((sum, entry) => sum + Number(entry.amountMinor), 0)).toBe(5_600_000);

    // Refunding the second part reopens the invoice and the deal; the first part stays.
    await db.deleteLedgerEntry(org, rest.payment.ledgerEntryId, seatId);
    const reopened = await db.getInvoice(org, balance.id);
    expect(reopened).toMatchObject({ status: "issued", paidAt: null, receivedMinor: null, paidGrossMinor: 3_000_000 });
    expect(reopened?.payments).toHaveLength(1);
    expect(await db.getDeal(org, deal.id)).toMatchObject({ stage: "invoiced", paidMinor: 2_400_000 + 2_542_372 });
    expect(await prisma.invoicePayment.count({ where: { invoiceId: balance.id } })).toBe(1);
  });

  it("lets Close it anyway write off the rest, and undoing the part reopens it", async () => {
    const { org, seatId, nonce, advance, balance } = await expo("parts-b");
    await db.markInvoicePaid(org, advance.id, seatId, { idempotencyKey: `${nonce}-adv` });
    const part = await db.markInvoicePaid(org, balance.id, seatId, { idempotencyKey: `${nonce}-p1`, receivedMinor: 3_000_000, close: false });
    const closed = await db.markInvoicePaid(org, balance.id, seatId, { idempotencyKey: `${nonce}-p2`, receivedMinor: 1_000_000 });
    expect(closed.invoice).toMatchObject({ status: "paid", receivedMinor: 4_000_000 });
    expect(closed.payment.revenueMinor).toBe(4_000_000 - 1_008_000 - 2_542_372);
    await db.deleteLedgerEntry(org, part.payment.ledgerEntryId, seatId);
    expect((await db.getInvoice(org, balance.id))?.status).toBe("issued");
    expect((await db.getInvoice(org, balance.id))?.payments).toHaveLength(1);
  });

  it("refuses a payment on a paid or void invoice, and one with nothing in it", async () => {
    const { org, seatId, nonce, advance, balance } = await expo("parts-c");
    await expect(db.markInvoicePaid(org, balance.id, seatId, { idempotencyKey: `${nonce}-zero`, receivedMinor: 0 })).rejects.toMatchObject({ status: 400 });
    await db.markInvoicePaid(org, advance.id, seatId, { idempotencyKey: `${nonce}-adv` });
    await expect(db.markInvoicePaid(org, advance.id, seatId, { idempotencyKey: `${nonce}-again` })).rejects.toMatchObject({ status: 409 });
    await db.voidInvoice(org, balance.id, seatId);
    await expect(db.markInvoicePaid(org, balance.id, seatId, { idempotencyKey: `${nonce}-void` })).rejects.toMatchObject({ status: 409 });
  });

  it("keeps private reasons for a void and a cancel, and clears the cancel when it is reopened", async () => {
    const { org, seatId, deal, balance } = await expo("reasons-a");
    expect(await db.voidInvoice(org, balance.id, seatId, { reason: "  Brand changed the plan " })).toMatchObject({ status: "void", voidReason: "Brand changed the plan" });
    await expect(db.updateDeal(org, deal.id, seatId, { stage: "cancelled", cancelReason: "x".repeat(301) })).rejects.toMatchObject({ status: 400 });
    await expect(db.updateDeal(org, deal.id, seatId, { stage: "agreed", cancelReason: "no" })).rejects.toMatchObject({ status: 400 });
    // The advance is still unpaid: void it too, then cancel.
    const advance = (await db.getDeal(org, deal.id))!.invoices!.find((invoice) => invoice.kind === "advance")!;
    await db.voidInvoice(org, advance.id, seatId, { reason: "Brand changed the plan" });
    const cancelled = await db.updateDeal(org, deal.id, seatId, { stage: "cancelled", cancelReason: " Brand paused the campaign " });
    expect(cancelled).toMatchObject({ stage: "cancelled", cancelReason: "Brand paused the campaign", cancelledAt: expect.any(String) });
    const reopened = await db.updateDeal(org, deal.id, seatId, { stage: "agreed" });
    expect(reopened).toMatchObject({ stage: "agreed", cancelReason: null, cancelledAt: null });
    const cancelRows = await prisma.auditLog.findMany({ where: { orgId: org, action: "deal.cancelled" } });
    expect(cancelRows).toHaveLength(1);
    expect(cancelRows[0]?.detail).toMatchObject({ reason: "Brand paused the campaign" });
  });

  it("marks an open invoice reminded, and refuses a paid or void one", async () => {
    const { org, seatId, nonce, advance, balance } = await expo("reminded-a");
    const reminded = await db.markInvoiceReminded(org, balance.id, seatId);
    expect(reminded.lastRemindedAt).toEqual(expect.any(String));
    expect(await prisma.auditLog.count({ where: { orgId: org, action: "invoice.reminded" } })).toBe(1);
    await db.markInvoicePaid(org, advance.id, seatId, { idempotencyKey: `${nonce}-adv` });
    await expect(db.markInvoiceReminded(org, advance.id, seatId)).rejects.toMatchObject({ status: 409 });
    await db.voidInvoice(org, balance.id, seatId);
    await expect(db.markInvoiceReminded(org, balance.id, seatId)).rejects.toMatchObject({ status: 409 });
  });
});
