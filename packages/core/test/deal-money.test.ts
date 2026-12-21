import { describe, expect, it } from "vitest";
import { dealMoneyFact, revisionsWords, taxPercentOf, type DealDto, type InvoiceDto } from "../src/index";
import { DAY, NOW, expoDeal, invoice, ist } from "./expo-fixture";

const expo = expoDeal();
const GST = 18;

describe("the money fact", () => {
  it("Pune Run Expo: ₹28,320 paid of ₹94,400, ₹66,080 owed", () => {
    expect(dealMoneyFact(expo, NOW, GST)).toEqual({
      state: "invoiced",
      totalMinor: 9_440_000,
      paidMinor: 2_832_000,
      owedMinor: 6_608_000,
      lateMinor: 0,
      notInvoicedMinor: 0,
      bankMinor: 2_592_000,
      tdsMinor: 240_000,
      revenueMinor: 2_400_000,
      nextDue: { invoiceId: "inv-bal", amountMinor: 6_608_000, dueAt: ist("2026-12-29"), kind: "balance" },
      voidedMinor: 0,
    });
  });

  it("an advance paid with the balance not invoiced yet is still to invoice (09 · A3)", () => {
    const advanceOnly = expoDeal({ invoices: [expo.invoices![0]!] });
    expect(dealMoneyFact(advanceOnly, NOW, GST)).toMatchObject({ state: "nothing_invoiced", paidMinor: 2_832_000, owedMinor: 0, notInvoicedMinor: 6_608_000, totalMinor: 9_440_000 });
  });

  it("the same deal on Sat 2 Jan is late by the whole balance", () => {
    const fact = dealMoneyFact(expo, NOW + 17 * DAY, GST);
    expect(fact).toMatchObject({ state: "late", lateMinor: 6_608_000, owedMinor: 6_608_000, paidMinor: 2_832_000 });
  });

  it("part paid: ₹30,000 of the balance arrived, ₹36,080 still owed", () => {
    const part = expoDeal({
      invoices: [
        expo.invoices![0]!,
        { ...expo.invoices![1]!, payments: [{ id: "p1", paidAt: ist("2026-12-15"), receivedMinor: 3_000_000, tdsMinor: null, revenueMinor: 2_542_372, ledgerEntryId: "l1" }], paidGrossMinor: 3_000_000 } as InvoiceDto,
      ],
    });
    expect(dealMoneyFact(part, NOW, GST)).toMatchObject({ state: "part_paid", paidMinor: 5_832_000, owedMinor: 3_608_000, bankMinor: 5_592_000, tdsMinor: 240_000 });
  });

  it("nothing invoiced: the fee with GST is not invoiced yet", () => {
    const fresh = expoDeal({ stage: "agreed", invoices: [], paidMinor: 0 });
    expect(dealMoneyFact(fresh, NOW, GST)).toMatchObject({ state: "nothing_invoiced", totalMinor: 9_440_000, notInvoicedMinor: 9_440_000, paidMinor: 0, owedMinor: 0, nextDue: null });
    // Without tax (no billing profile, or invoices off) the fee is the total.
    expect(dealMoneyFact(fresh, NOW, 0)).toMatchObject({ totalMinor: 8_000_000, notInvoicedMinor: 8_000_000 });
  });

  it("an advance invoiced and a balance not yet: the rest stays not invoiced", () => {
    const advance = expoDeal({ stage: "agreed", invoices: [invoice({ id: "a", kind: "advance", subtotalMinor: 2_400_000, taxMinor: 432_000, totalMinor: 2_832_000, dueAt: ist("2026-12-20") })], paidMinor: 0 });
    expect(dealMoneyFact(advance, NOW, GST)).toMatchObject({ state: "invoiced", totalMinor: 9_440_000, owedMinor: 2_832_000, notInvoicedMinor: 6_608_000, paidMinor: 0 });
  });

  it("no fee is its own state", () => {
    const gifted = expoDeal({ amountMinor: 0, invoices: [], stage: "agreed", paidMinor: 0 });
    expect(dealMoneyFact(gifted, NOW, GST)).toMatchObject({ state: "no_fee", totalMinor: 0, notInvoicedMinor: 0, owedMinor: 0 });
  });

  it("cancelled with its invoice kept open still owes that invoice, and is late once its day passes", () => {
    const kept = expoDeal({ stage: "cancelled" });
    expect(dealMoneyFact(kept, NOW, GST)).toMatchObject({ state: "cancelled", paidMinor: 2_832_000, owedMinor: 6_608_000, lateMinor: 0, notInvoicedMinor: 0, nextDue: { amountMinor: 6_608_000 } });
    expect(dealMoneyFact(kept, NOW + 17 * DAY, GST)).toMatchObject({ state: "cancelled", lateMinor: 6_608_000 });
  });

  it("cancelled keeps what was paid and shows what was voided", () => {
    const cancelled = expoDeal({ stage: "cancelled", invoices: [expo.invoices![0]!, { ...expo.invoices![1]!, status: "void", voidedAt: ist("2026-12-15") }] });
    expect(dealMoneyFact(cancelled, NOW, GST)).toMatchObject({ state: "cancelled", paidMinor: 2_832_000, voidedMinor: 6_608_000, totalMinor: 9_440_000, owedMinor: 0, lateMinor: 0 });
  });

  it("paid in full: ₹94,400, ₹86,400 reached the bank, ₹8,000 TDS held", () => {
    const paid = expoDeal({
      stage: "paid",
      receivedMinor: 8_640_000,
      tdsMinor: 800_000,
      paidMinor: 8_000_000,
      invoices: [expo.invoices![0]!, { ...expo.invoices![1]!, status: "paid", receivedMinor: 6_048_000, tdsMinor: 560_000, paidAt: ist("2026-12-20") }],
    });
    expect(dealMoneyFact(paid, NOW, GST)).toMatchObject({ state: "paid", totalMinor: 9_440_000, paidMinor: 9_440_000, bankMinor: 8_640_000, tdsMinor: 800_000, owedMinor: 0, notInvoicedMinor: 0, revenueMinor: 8_000_000 });
  });

  it("a paid deal with no invoices uses its own payment", () => {
    const paid = expoDeal({ stage: "paid", invoices: [], receivedMinor: 7_200_000, tdsMinor: 800_000, paidMinor: 8_000_000 });
    expect(dealMoneyFact(paid, NOW, 0)).toMatchObject({ state: "paid", paidMinor: 8_000_000, bankMinor: 7_200_000, tdsMinor: 800_000, totalMinor: 8_000_000 });
  });

  it("payment asked for with no invoices: the fee is owed, late after its due date", () => {
    const asked = expoDeal({ stage: "invoiced", invoices: [], paidMinor: 0, dueAt: ist("2026-12-10") });
    expect(dealMoneyFact(asked, NOW, 0)).toMatchObject({ state: "late", owedMinor: 8_000_000, lateMinor: 8_000_000, notInvoicedMinor: 0, totalMinor: 8_000_000, nextDue: { invoiceId: null, amountMinor: 8_000_000, dueAt: ist("2026-12-10"), kind: null } });
    expect(dealMoneyFact({ ...asked, dueAt: ist("2026-12-30") } as DealDto, NOW, 0)).toMatchObject({ state: "invoiced", lateMinor: 0 });
  });
});

describe("tax and revision words", () => {
  it("reads the rate from the billing profile", () => {
    expect(taxPercentOf(null)).toBe(0);
    expect(taxPercentOf({ tax: { kind: "gst_in", ratePercent: null } })).toBe(18);
    expect(taxPercentOf({ tax: { kind: "gst_in", ratePercent: 12 } })).toBe(12);
    expect(taxPercentOf({ tax: { kind: "vat", ratePercent: 20 } })).toBe(20);
    expect(taxPercentOf({ tax: { kind: "vat", ratePercent: null } })).toBe(0);
    expect(taxPercentOf({ tax: { kind: "none", ratePercent: 18 } })).toBe(0);
  });

  it("says revisions in words", () => {
    expect(revisionsWords({ revisionsIncluded: null })).toBe("Not agreed");
    expect(revisionsWords({ revisionsIncluded: 1 })).toBe("1 round");
    expect(revisionsWords({ revisionsIncluded: 2 })).toBe("2 rounds");
    expect(revisionsWords({ revisionsIncluded: null, revisionsUnlimited: true })).toBe("No limit");
  });
});
