import type { DealDto, DealTerms, InvoiceKind, TaxKind } from "./api-types";
import { invoicePaymentTotals, isInvoiceLate, liveInvoices } from "./deal-view";
import { dealPaymentsMinor, isDealOverdue } from "./deals";
import { DEFAULT_GST_PERCENT, percentOfMinor } from "./invoices";

/**
 * The money fact on a deal (design guide 09 · A): paid of the total with tax,
 * what is owed, what is late, and what is not invoiced yet. One pure function
 * for the deal card, the folded bar and the Deals home. Amounts are minor
 * units; "paid" is the gross, what reached the bank plus the TDS held.
 */

export interface DealMoneyFact {
  state: "no_fee" | "nothing_invoiced" | "invoiced" | "part_paid" | "late" | "paid" | "cancelled";
  /** The fee with tax: what the deal is worth in "paid of total, with GST". */
  totalMinor: number;
  /** Gross paid: what reached the bank plus TDS, across invoices (or the deal's own payment). */
  paidMinor: number;
  /** Invoiced and not yet paid. */
  owedMinor: number;
  /** The part of owed that is past due. */
  lateMinor: number;
  /** Fee plus tax not yet on an invoice. */
  notInvoicedMinor: number;
  /** What reached the bank. */
  bankMinor: number;
  /** TDS held so far. */
  tdsMinor: number;
  /** What counts as revenue: the fee only, from the deal's recorded payments. */
  revenueMinor: number;
  /** The unpaid invoice due first (the deal's own due date without invoices). */
  nextDue: { invoiceId: string | null; amountMinor: number; dueAt: string | null; kind: InvoiceKind | null } | null;
  /** Invoices withdrawn, for the Cancelled fact (09 · A9). */
  voidedMinor: number;
}

const sum = (values: Iterable<number>) => {
  let total = 0;
  for (const value of values) total += value;
  return total;
};

export function dealMoneyFact(deal: DealDto, now: number, taxPercent: number): DealMoneyFact {
  // A draft isn't invoiced yet: its share of the fee stays "not invoiced".
  const live = liveInvoices(deal).filter((invoice) => invoice.status !== "draft");
  const voidedMinor = sum((deal.invoices ?? []).filter((invoice) => invoice.status === "void").map((invoice) => invoice.totalMinor));
  const revenueMinor = deal.paidMinor ?? 0;
  const base = { revenueMinor, voidedMinor };

  const totals = live.map((invoice) => ({ invoice, ...invoicePaymentTotals(invoice) }));
  const invoicedFee = sum(live.map((invoice) => invoice.subtotalMinor));
  // Paid straight to the creator (an advance, say): it needs no invoice any more.
  const directMinor = dealPaymentsMinor(deal);
  const uninvoicedFee = Math.max(0, deal.amountMinor - invoicedFee - directMinor);
  const notInvoicedMinor = uninvoicedFee + percentOfMinor(uninvoicedFee, taxPercent);

  if (deal.stage === "paid") {
    // The deal's totals already hold what its paid invoices brought in.
    const bankMinor = deal.receivedMinor ?? sum(totals.map((entry) => entry.receivedMinor));
    const tdsMinor = deal.tdsMinor ?? sum(totals.map((entry) => entry.tdsMinor));
    const paidMinor = deal.receivedMinor === null && totals.length === 0 ? deal.amountMinor : bankMinor + tdsMinor;
    return { ...base, state: "paid", totalMinor: paidMinor, paidMinor, owedMinor: 0, lateMinor: 0, notInvoicedMinor: 0, bankMinor: deal.receivedMinor === null && totals.length === 0 ? deal.amountMinor : bankMinor, tdsMinor, nextDue: null };
  }

  const directTdsMinor = sum((deal.payments ?? []).map((payment) => payment.tdsMinor ?? 0));
  const paidMinor = sum(totals.map((entry) => entry.grossMinor)) + directMinor;
  const bankMinor = sum(totals.map((entry) => entry.receivedMinor)) + directMinor - directTdsMinor;
  const tdsMinor = sum(totals.map((entry) => entry.tdsMinor)) + directTdsMinor;

  // Invoices still open, with what each has left to pay.
  const open = totals
    .filter((entry) => entry.invoice.status === "issued")
    .map((entry) => ({ invoice: entry.invoice, remaining: Math.max(0, entry.invoice.totalMinor - entry.grossMinor), partPaid: entry.grossMinor > 0, late: isInvoiceLate(entry.invoice, now) }));
  const first = open.slice().sort((a, b) => Date.parse(a.invoice.dueAt) - Date.parse(b.invoice.dueAt))[0];
  let nextDue: DealMoneyFact["nextDue"] = first ? { invoiceId: first.invoice.id, amountMinor: first.remaining, dueAt: first.invoice.dueAt, kind: first.invoice.kind } : null;
  let owedMinor = sum(open.map((entry) => entry.remaining));
  let lateMinor = sum(open.filter((entry) => entry.late).map((entry) => entry.remaining));

  // Cancelled: nothing more to invoice. An invoice kept open is still owed, and late when its day passed.
  if (deal.stage === "cancelled") {
    const total = sum(live.map((invoice) => invoice.totalMinor)) + voidedMinor;
    return {
      ...base,
      state: "cancelled",
      totalMinor: total > 0 ? total : deal.amountMinor + percentOfMinor(deal.amountMinor, taxPercent),
      paidMinor, owedMinor, lateMinor, notInvoicedMinor: 0, bankMinor, tdsMinor, nextDue,
    };
  }

  let notInvoiced = notInvoicedMinor;

  // Payment asked for at the deal level (no invoices): what's left of the fee is what is owed.
  if (live.length === 0 && deal.stage === "invoiced" && deal.amountMinor > 0) {
    owedMinor = notInvoiced;
    lateMinor = isDealOverdue(deal, now) ? owedMinor : 0;
    nextDue = { invoiceId: null, amountMinor: owedMinor, dueAt: deal.dueAt, kind: null };
    notInvoiced = 0;
  }

  const totalMinor = directMinor + sum(live.map((invoice) => invoice.totalMinor)) + (live.length === 0 && deal.stage === "invoiced" ? owedMinor : notInvoiced);
  const state: DealMoneyFact["state"] =
    deal.amountMinor === 0 && live.length === 0
      ? "no_fee"
      : open.some((entry) => entry.partPaid)
        ? "part_paid"
        : lateMinor > 0
          ? "late"
          : owedMinor > 0 || (live.length > 0 && notInvoiced === 0)
            ? "invoiced"
            : "nothing_invoiced";
  return { ...base, state, totalMinor, paidMinor, owedMinor, lateMinor, notInvoicedMinor: notInvoiced, bankMinor, tdsMinor, nextDue };
}

/** The tax rate on the creator's invoices, from their billing profile: GST 18% unless set, VAT at its rate, none otherwise. */
export function taxPercentOf(profile: { tax: { kind: TaxKind; ratePercent: number | null } } | null): number {
  if (!profile) return 0;
  if (profile.tax.kind === "gst_in") return profile.tax.ratePercent ?? DEFAULT_GST_PERCENT;
  if (profile.tax.kind === "vat") return profile.tax.ratePercent ?? 0;
  return 0;
}

/** Revisions in words: "No limit", "1 round", "2 rounds", or "Not agreed". */
export function revisionsWords(terms: Pick<DealTerms, "revisionsIncluded" | "revisionsUnlimited">): string {
  if (terms.revisionsUnlimited) return "No limit";
  if (terms.revisionsIncluded === null || terms.revisionsIncluded === undefined) return "Not agreed";
  return `${terms.revisionsIncluded} ${terms.revisionsIncluded === 1 ? "round" : "rounds"}`;
}
