import {
  canRemindAgain,
  compareOwed,
  dealAskedMinor,
  dealOwedMinor,
  filledOwedId,
  invoicePaidGrossMinor,
  orgDayIndex,
  owedDeals,
  owedIsInvoiced,
  owedStatus,
  owedStatusWords,
  sharePcts,
  type DealDto,
  type DealType,
  type InvoiceDto,
  type OwedFacts,
  type OwedStatus,
  type PaymentHintDto,
  dealPaymentsMinor,
} from "@dealdock/core";
import type { DemoLedgerEntry } from "../../lib/types";

/**
 * Revenue's rows, built once from the snapshot (design guide 04–06): the owed
 * rows in their order with their one action, the month's sales and its payers.
 * Pure, so the page, the side sheet and the phone rows read the same facts.
 */

export type OwedAction = "mark_paid" | "remind" | "remind_again" | "create_invoice" | "finish_invoice";

export interface OwedRow {
  id: string;
  deal: DealDto;
  name: string;
  status: OwedStatus;
  words: string;
  /** The invoice the row is about: its first open issued invoice, else its draft. */
  invoice: InvoiceDto | null;
  invoiced: boolean;
  owedMinor: number;
  /** What the deal's open invoices (or the deal) come to in full, for "₹35,400 of ₹70,800". */
  totalMinor: number;
  paidMinor: number;
  dueAt: string | null;
  hint: PaymentHintDto | null;
  action: OwedAction;
  filled: boolean;
}

export interface OwedInput {
  deals: readonly DealDto[];
  hints: readonly PaymentHintDto[];
  now: number;
  timezone: string;
  /** Flags: invoices and paymentDetection. */
  invoices: boolean;
  paymentDetection: boolean;
}

export const nameOf = (deal: Pick<DealDto, "counterpartyName" | "counterpartyHandle">) => deal.counterpartyName?.trim() || deal.counterpartyHandle;

function openIssued(deal: DealDto): InvoiceDto[] {
  return (deal.invoices ?? []).filter((invoice) => invoice.status === "issued").sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
}

/** The payment that came last on the deal, for the Remind again clock. */
function lastPaymentAt(deal: DealDto): string | null {
  const times = (deal.invoices ?? []).flatMap((invoice) => invoice.payments.map((payment) => payment.paidAt));
  return times.sort().at(-1) ?? null;
}

export function owedRows(input: OwedInput): OwedRow[] {
  const hintFor = new Map<string, PaymentHintDto>();
  if (input.paymentDetection) for (const hint of input.hints) if (!hintFor.has(hint.dealId)) hintFor.set(hint.dealId, hint);
  const rows = owedDeals(input.deals).map((source) => {
    // Invoices off: the rows read as fees and late counts from the deal's own due date (02 · C2).
    const deal = input.invoices ? source : { ...source, invoices: [] };
    const hint = hintFor.get(deal.id) ?? null;
    const status = owedStatus(deal, input.now, input.timezone, hint !== null);
    const open = openIssued(deal);
    const invoice = open[0] ?? (deal.invoices ?? []).find((item) => item.status === "draft") ?? null;
    const owedMinor = dealOwedMinor(source);
    // Parts of a fee that came without an invoice.
    const direct = open.length ? 0 : dealPaymentsMinor(source);
    const totalMinor = open.length ? open.reduce((sum, item) => sum + item.totalMinor, 0) : owedMinor + direct;
    const paidMinor = open.reduce((sum, item) => sum + invoicePaidGrossMinor(item), 0) + direct;
    const dueAt = invoice && invoice.status === "issued" ? invoice.dueAt : deal.dueAt;
    let action: OwedAction = "mark_paid";
    if (status.kind === "late" || status.kind === "due_today") {
      const reminded = invoice?.lastRemindedAt ?? null;
      action = !reminded ? "remind" : canRemindAgain(reminded, lastPaymentAt(deal), input.now, input.timezone) ? "remind_again" : "mark_paid";
    } else if (status.kind === "draft") action = "finish_invoice";
    else if (status.kind === "agreed" && input.invoices) action = "create_invoice";
    return { id: deal.id, deal: source, name: nameOf(deal), status, words: status.partPaid && status.kind !== "looks_paid" ? `Part paid · ${owedStatusWords(status)}` : owedStatusWords(status), invoice, invoiced: input.invoices && owedIsInvoiced(deal), owedMinor, totalMinor, paidMinor, dueAt, hint, action, filled: false };
  });
  const facts = (row: OwedRow): OwedFacts => ({ id: row.id, status: row.status, owedMinor: row.owedMinor, dueAt: row.dueAt, agreedAt: row.deal.agreedAt });
  rows.sort((a, b) => compareOwed(facts(a), facts(b)));
  const filled = filledOwedId(rows.map(facts));
  return rows.map((row) => (row.id === filled ? { ...row, filled: true } : row));
}

export interface OwedSummary {
  /** Asked for and not arrived: the same figure Deals and Today show. */
  owedMinor: number;
  /** Agreed and not asked for yet: listed under Owed, counted apart. */
  agreedMinor: number;
  lateMinor: number;
  late: string[];
  /** The soonest due when nothing is late. */
  next: { at: string; name: string } | null;
}

/** The band's Owed tile and the totals line: late counts from due dates, even when a row looks paid (03 · C). */
export function owedSummary(rows: readonly OwedRow[], now: number, timezone: string): OwedSummary {
  const today = orgDayIndex(now, timezone);
  const lateRows = rows.filter((row) => row.dueAt && orgDayIndex(row.dueAt, timezone) < today);
  const upcoming = rows.filter((row) => row.dueAt && orgDayIndex(row.dueAt, timezone) >= today).sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!))[0];
  const askedMinor = rows.reduce((sum, row) => sum + dealAskedMinor(row.deal, now), 0);
  return {
    owedMinor: askedMinor,
    agreedMinor: rows.reduce((sum, row) => sum + row.owedMinor, 0) - askedMinor,
    lateMinor: lateRows.reduce((sum, row) => sum + row.owedMinor, 0),
    late: [...lateRows].sort((a, b) => b.owedMinor - a.owedMinor).map((row) => row.name),
    next: upcoming ? { at: upcoming.dueAt!, name: upcoming.name } : null,
  };
}

export interface SaleRow {
  entry: DemoLedgerEntry;
  name: string;
  /** What the sale was for: the deal's title, else the note. */
  title: string;
}

export function saleRows(entries: readonly DemoLedgerEntry[], names: (entry: DemoLedgerEntry) => string | null): SaleRow[] {
  return entries.map((entry) => ({ entry, name: entry.counterpartyName?.trim() || names(entry) || entry.handle, title: entry.dealTitle ?? entry.note ?? "" }));
}

export interface BrandRow {
  key: string;
  name: string;
  handle: string;
  channel: DemoLedgerEntry["channel"] | null;
  dealType: DealType;
  sales: number;
  earnedMinor: number;
  sharePct: number;
  /** Mean days to pay of the sales that have a start date; null: "Not tracked". */
  paidWithin: number | null;
  rows: SaleRow[];
}

export interface SaleSort { by: "date" | "name" | "amount"; down: boolean }
export const NEWEST: SaleSort = { by: "date", down: true };

/** Date, Brand or client and Amount sort (05 · F1); a second press turns the order round. Ties keep newest first. */
export function sortSales(rows: readonly SaleRow[], sort: SaleSort): SaleRow[] {
  const turn = sort.down ? -1 : 1;
  return [...rows].sort((a, b) => turn * (sort.by === "amount" ? a.entry.amountMinor - b.entry.amountMinor : sort.by === "name" ? a.name.localeCompare(b.name) : a.entry.closedAt - b.entry.closedAt) || b.entry.closedAt - a.entry.closedAt);
}

export function sortWords(sort: SaleSort): string {
  return sort.by === "amount" ? (sort.down ? "Biggest first" : "Smallest first") : sort.by === "name" ? (sort.down ? "Name, Z to A" : "Name, A to Z") : sort.down ? "Newest first" : "Oldest first";
}

/** "Part of DM-2026-27-001 · ₹30,000 of ₹60,000": a sale that is one payment of an invoice paid in parts; null otherwise. */
export function partOfInvoice(row: SaleRow, deals: readonly DealDto[], money: (minor: number) => string): string | null {
  const number = row.entry.invoiceNumber;
  if (!number) return null;
  const invoice = deals.flatMap((deal) => deal.invoices ?? []).find((item) => item.number === number);
  return invoice && invoice.subtotalMinor > row.entry.amountMinor ? `Part of ${number} · ${money(row.entry.amountMinor)} of ${money(invoice.subtotalMinor)}` : null;
}

/** One row per brand or client, biggest first, ties by name; shares add up to 100 (06 · A). */
export function brandRows(sales: readonly SaleRow[]): BrandRow[] {
  const groups = new Map<string, SaleRow[]>();
  for (const sale of sales) {
    const key = sale.entry.handle.toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), sale]);
  }
  const rows = [...groups.entries()].map(([key, items]) => {
    const byType = new Map<DealType, number>();
    for (const item of items) byType.set(item.entry.dealType, (byType.get(item.entry.dealType) ?? 0) + item.entry.amountMinor);
    const timed = items.map((item) => item.entry.daysToPay).filter((days): days is number => typeof days === "number");
    return {
      key, name: items[0]!.name, handle: items[0]!.entry.handle, channel: items[0]!.entry.threadId ? (items[0]!.entry.channel ?? "instagram") : null,
      dealType: [...byType.entries()].sort((a, b) => b[1] - a[1])[0]![0], sales: items.length,
      earnedMinor: items.reduce((sum, item) => sum + item.entry.amountMinor, 0), sharePct: 0,
      paidWithin: timed.length ? Math.round(timed.reduce((sum, days) => sum + days, 0) / timed.length) : null, rows: items,
    };
  }).sort((a, b) => b.earnedMinor - a.earnedMinor || a.name.localeCompare(b.name));
  const shares = sharePcts(rows.map((row) => row.earnedMinor));
  return rows.map((row, index) => ({ ...row, sharePct: shares[index] ?? 0 }));
}

/** "2h ago" · "14m ago" · "3 days ago" (Docky's find, a reminder). */
export function agoText(at: string | number, now: number): string {
  const minutes = Math.max(0, Math.round((now - (typeof at === "number" ? at : Date.parse(at))) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

/** Where Docky read the payment: the bank's email, or a message. */
export function hintSource(hint: PaymentHintDto): string {
  return hint.threadId === null ? "A bank email" : hint.sameThread ? "Their message" : "A message";
}

/** Org-local days between two moments ("3 days ago"), never negative. */
export function daysAgo(at: string, now: number, timezone: string): number {
  return Math.max(0, orgDayIndex(now, timezone) - orgDayIndex(at, timezone));
}
