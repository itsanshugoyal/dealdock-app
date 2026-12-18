import { describe, expect, it } from "vitest";
import type { DealDto, InvoiceDto } from "../src/index";
import { matchPayment, paymentSignal } from "../src/payment-signal";

describe("a message that says money arrived", () => {
  it.each([
    ["Hi Diya, payment done! UTR 412345678901.", null],
    ["We've transferred ₹66,080 today, please check.", 6_608_000],
    ["INR 66,080.00 credited to your a/c XX1234 by NEFT from PUNE RUN EXPO", 6_608_000],
    ["Rs. 1,20,000/- has been credited to your account.", 12_000_000],
    ["Payment processed for invoice DD-2026-014. Amount: 66080/-", 6_608_000],
    ["Sharing the remittance advice for your invoice.", null],
    ["I’ve paid the balance.", null],
  ])("%s", (text, amountMinor) => {
    expect(paymentSignal(text)).toMatchObject({ amountMinor });
  });

  it.each([
    "Payment will be released next week.",
    "We'll transfer it once the reel is live.",
    "Have you received the payment?",
    "Payment is pending with finance.",
    "Sorry, the transfer failed. Retrying.",
    "The payment hasn’t been processed yet.",
    "Can you share your invoice for the payment?",
    "Loved the reel!",
    "",
  ])("not: %s", (text) => {
    expect(paymentSignal(text)).toBeNull();
  });

  it("finds the paying sentence in a longer message, and its currency", () => {
    expect(paymentSignal("Thanks for the reels! The payment of $1,200 was sent this morning. Will share the receipt soon.")).toEqual({ amountMinor: 120_000, currencyCode: "USD", excerpt: "The payment of $1,200 was sent this morning." });
  });
});

describe("the deal a payment pays", () => {
  const invoice = (patch: Partial<InvoiceDto>) => ({ id: "inv_1", status: "issued", totalMinor: 6_608_000, subtotalMinor: 5_600_000, ...patch }) as InvoiceDto;
  const deal = (id: string, patch: Partial<DealDto> = {}) =>
    ({ id, stage: "agreed", threadId: `t-${id}`, amountMinor: 5_600_000, paidMinor: 0, invoices: [], createdAt: "2026-12-01T00:00:00.000Z", ...patch }) as DealDto;
  const at = "2026-12-14T10:00:00.000Z";

  it("takes any payment message in the deal's own conversation", () => {
    expect(matchPayment({ threadId: "t-expo", text: "Payment done!", at }, [deal("expo"), deal("kesar")], "INR")).toMatchObject({ deal: { id: "expo" }, invoiceId: null });
  });

  it("needs the exact amount of one deal for a message anywhere else", () => {
    const expo = deal("expo", { stage: "invoiced", invoices: [invoice({})] });
    expect(matchPayment({ threadId: "t-bank", text: "INR 66,080.00 credited to your a/c", at }, [expo, deal("kesar")], "INR")).toMatchObject({ deal: { id: "expo" }, invoiceId: "inv_1" });
    expect(matchPayment({ threadId: "t-bank", text: "INR 56,000.00 credited to your a/c", at }, [deal("a"), deal("b")], "INR")).toBeNull();
    expect(matchPayment({ threadId: "t-bank", text: "INR 12,345.00 credited to your a/c", at }, [expo], "INR")).toBeNull();
    expect(matchPayment({ threadId: "t-bank", text: "Payment done!", at }, [expo], "INR")).toBeNull();
  });

  it("reads an amount net of the 10% TDS a brand withholds from the fee, and pre-fills it", () => {
    const expo = deal("expo", { stage: "invoiced", invoices: [invoice({})] });
    // ₹66,080 invoice, ₹56,000 fee: ₹60,480 is what reaches the bank after ₹5,600 TDS.
    expect(matchPayment({ threadId: "t-bank", text: "INR 60,480.00 credited to your a/c", at }, [expo], "INR")).toMatchObject({ deal: { id: "expo" }, invoiceId: "inv_1", tdsMinor: 560_000 });
    // The whole invoice arrived: no TDS withheld.
    expect(matchPayment({ threadId: "t-bank", text: "INR 66,080.00 credited to your a/c", at }, [expo], "INR")).toMatchObject({ invoiceId: "inv_1", tdsMinor: 0 });
    // A match on the deal rather than an invoice says nothing about TDS.
    expect(matchPayment({ threadId: "t-bank", text: "INR 56,000.00 credited to your a/c", at }, [deal("a")], "INR")).toMatchObject({ invoiceId: null, tdsMinor: null });
  });

  it("matches what is left of an invoice after a part arrived", () => {
    const part = invoice({
      paidGrossMinor: 3_000_000,
      payments: [{ id: "p1", paidAt: at, receivedMinor: 3_000_000, tdsMinor: 0, revenueMinor: 2_542_372, ledgerEntryId: "l1" }],
    });
    const expo = deal("expo", { stage: "invoiced", invoices: [part] });
    // ₹36,080 is left; its fee share is ₹30,57,628 paise, so TDS on it is ₹3,057.63.
    expect(matchPayment({ threadId: "t-bank", text: "INR 36,080.00 credited to your a/c", at }, [expo], "INR")).toMatchObject({ invoiceId: "inv_1", tdsMinor: 0 });
    expect(matchPayment({ threadId: "t-bank", text: "INR 66,080.00 credited to your a/c", at }, [expo], "INR")).toBeNull();
  });

  it("ignores paid and cancelled deals, other currencies and messages older than the deal", () => {
    expect(matchPayment({ threadId: "t-expo", text: "Payment done!", at }, [deal("expo", { stage: "paid" })], "INR")).toBeNull();
    expect(matchPayment({ threadId: "t-expo", text: "Payment done!", at }, [deal("expo", { stage: "cancelled" })], "INR")).toBeNull();
    expect(matchPayment({ threadId: "t-expo", text: "We've sent $560 today.", at }, [deal("expo")], "INR")).toBeNull();
    expect(matchPayment({ threadId: "t-expo", text: "Payment done!", at: "2026-11-01T00:00:00.000Z" }, [deal("expo")], "INR")).toBeNull();
    // The advance was recorded after "payment done": that message was about the advance.
    const advanced = deal("expo", { stage: "invoiced", invoices: [invoice({ id: "adv", status: "paid", paidAt: "2026-12-14T12:00:00.000Z" }), invoice({ id: "bal" })] });
    expect(matchPayment({ threadId: "t-expo", text: "Payment done!", at }, [advanced], "INR")).toBeNull();
  });
});
