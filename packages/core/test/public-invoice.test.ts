import { describe, expect, it } from "vitest";
import { publicInvoice } from "../src/index";
import { expoDeal } from "./expo-fixture";

// The invoice's private page (flag invoiceLinks): only what the PDF prints, where it stands and what's left.
const balance = expoDeal().invoices![1]!;
const payment = { upiId: "diya@okaxis", bankName: "HDFC Bank", accountName: "Diya", accountNumber: "12345678", ifsc: "HDFC0000001", swift: null, iban: null, paymentLink: null };
const withPayment = { ...balance, supplier: { ...balance.supplier, payment }, linkToken: "secret", voidReason: "private words", lastRemindedAt: "2026-12-10T00:00:00.000Z", tdsMinor: 5 };

describe("publicInvoice", () => {
  it("shows what's left and how to pay, and nothing private", () => {
    const page = publicInvoice({ ...withPayment, paidGrossMinor: 1_000_000 }, null);
    expect(page.dueMinor).toBe(balance.totalMinor - 1_000_000);
    expect(page.supplier.payment).toEqual(payment);
    expect(Object.keys(page).sort()).toEqual(["billTo", "currencyCode", "declaration", "dueAt", "dueMinor", "issuedAt", "lines", "notes", "number", "paidAt", "paidGrossMinor", "placeOfSupply", "proof", "status", "subtotalMinor", "supplier", "supplyType", "taxMinor", "taxes", "title", "totalMinor"]);
    expect(JSON.stringify(page)).not.toMatch(/secret|private words/);
  });

  it("drops the payment details once nothing is left to pay", () => {
    for (const status of ["paid", "void"] as const) {
      const page = publicInvoice({ ...withPayment, status }, null);
      expect(page.dueMinor).toBe(0);
      expect(Object.values(page.supplier.payment).every((value) => value === null)).toBe(true);
    }
  });
});
