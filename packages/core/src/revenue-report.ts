/**
 * Revenue for a financial year, a quarter or any run of months (flag
 * revenueReports): what was earned, from whom and how fast they paid, and the
 * tax figures a chartered accountant asks for. Months are the org's own
 * calendar months ("YYYY-MM"), as on Revenue. Pure, so the API and the demo
 * build the same report from their own rows.
 */

import type { Channel, DealType, InvoiceStatus } from "./api-types";

/** "YYYY-MM", inclusive at both ends. */
export interface ReportRange {
  from: string;
  to: string;
}

export const REPORT_PRESETS = ["this_fy", "last_fy", "q1", "q2", "q3", "q4"] as const;
export type ReportPreset = (typeof REPORT_PRESETS)[number];

/** The longest range a report covers: two financial years. */
export const REPORT_MAX_MONTHS = 24;

const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isMonthKey(value: unknown): value is string {
  return typeof value === "string" && MONTH_KEY.test(value);
}

/** The month (1–12) a financial year starts in: April in India, the UK and New Zealand, July in Australia, January elsewhere. */
export function fiscalYearStartMonth(currency: string): number {
  switch (currency.toUpperCase()) {
    case "INR":
    case "GBP":
    case "NZD":
      return 4;
    case "AUD":
      return 7;
    default:
      return 1;
  }
}

export function addMonths(month: string, count: number): string {
  const [year, value] = month.split("-").map(Number) as [number, number];
  const index = year * 12 + (value - 1) + count;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

function monthIndex(month: string): number {
  const [year, value] = month.split("-").map(Number) as [number, number];
  return year * 12 + value - 1;
}

/** The first month of the financial year `month` falls in. */
export function fiscalYearStart(month: string, startMonth: number): string {
  const [year, value] = month.split("-").map(Number) as [number, number];
  const startYear = value >= startMonth ? year : year - 1;
  return `${startYear}-${String(startMonth).padStart(2, "0")}`;
}

/** A preset's months, counted from the financial year `currentMonth` is in. Quarters are that year's. */
export function presetRange(preset: ReportPreset, currentMonth: string, startMonth: number): ReportRange {
  const thisYear = fiscalYearStart(currentMonth, startMonth);
  if (preset === "this_fy") return { from: thisYear, to: addMonths(thisYear, 11) };
  if (preset === "last_fy") {
    const from = addMonths(thisYear, -12);
    return { from, to: addMonths(from, 11) };
  }
  const quarter = Number(preset.slice(1)) - 1;
  const from = addMonths(thisYear, quarter * 3);
  return { from, to: addMonths(from, 2) };
}

/** The preset a range is, if it is one (for the picker). */
export function presetOf(range: ReportRange, currentMonth: string, startMonth: number): ReportPreset | null {
  return REPORT_PRESETS.find((preset) => {
    const candidate = presetRange(preset, currentMonth, startMonth);
    return candidate.from === range.from && candidate.to === range.to;
  }) ?? null;
}

export function monthsIn(range: ReportRange): string[] {
  const count = monthIndex(range.to) - monthIndex(range.from) + 1;
  return Array.from({ length: Math.max(0, count) }, (_, index) => addMonths(range.from, index));
}

/** Two month keys in order, at most REPORT_MAX_MONTHS apart. */
export function isValidRange(range: Partial<ReportRange>): range is ReportRange {
  if (!isMonthKey(range.from) || !isMonthKey(range.to)) return false;
  const count = monthIndex(range.to) - monthIndex(range.from) + 1;
  return count >= 1 && count <= REPORT_MAX_MONTHS;
}

/** "FY 2026–27" for a financial year that crosses calendar years, "2026" for one that doesn't. */
export function fiscalYearLabel(firstMonth: string, startMonth: number): string {
  const year = Number(firstMonth.slice(0, 4));
  return startMonth === 1 ? String(year) : `FY ${year}–${String((year + 1) % 100).padStart(2, "0")}`;
}

/** "FY 2026–27", "Q3 · FY 2026–27", or null for any other run of months (the screen names its months). */
export function rangeLabel(range: ReportRange, startMonth: number): string | null {
  const year = fiscalYearStart(range.from, startMonth);
  if (range.from === year && range.to === addMonths(year, 11)) return fiscalYearLabel(year, startMonth);
  const offset = monthIndex(range.from) - monthIndex(year);
  if (offset % 3 === 0 && range.to === addMonths(range.from, 2)) return `Q${offset / 3 + 1} · ${fiscalYearLabel(year, startMonth)}`;
  return null;
}

// ── The report ───────────────────────────────────────────────────────────

export interface RevenueBrandRow {
  handle: string;
  /** The deal's counterpartyName, when one of its sales has a deal; the screen falls back to the handle. */
  name: string | null;
  channel: Channel | null;
  /** The type it earned most from. */
  dealType: DealType;
  earnedMinor: number;
  saleCount: number;
  /** Average days from the invoice (or the deal, without one) to the money, over payments that had one. */
  avgDaysToPay: number | null;
}

export interface RevenueTaxSummary {
  /** Invoices issued in the range and not voided: their amount before tax, the GST or VAT on them, and how many. */
  invoicedMinor: number;
  taxChargedMinor: number;
  invoiceCount: number;
  /** Tax brands withheld (India TDS, section 194J or 194R) from payments received in the range, and on how many payments. */
  tdsMinor: number;
  tdsCount: number;
}

/** GET /ledger/report: revenue for a range of months (flag revenueReports). */
export interface RevenueReportDto {
  from: string;
  to: string;
  currencyCode: string;
  /** The financial year's first month (1–12), so the screen can name quarters. */
  fiscalYearStartMonth: number;
  earnedMinor: number;
  saleCount: number;
  /** Every month of the range, empty ones included, oldest first. */
  byMonth: RevenueMonthRow[];
  byType: Partial<Record<DealType, number>>;
  /** Biggest first. */
  byBrand: RevenueBrandRow[];
  tax: RevenueTaxSummary;
  /** Invoices issued in the range (drafts and void ones left out), oldest first. */
  invoices: RevenueInvoiceRow[];
  /** Gifted deals (no fee) agreed in the range, oldest first: products aren't earned, but the accountant asks. */
  gifts: RevenueGiftRow[];
}

export interface RevenueMonthRow {
  month: string;
  earnedMinor: number;
  saleCount: number;
  /** Invoices issued that month, before tax, and the GST or VAT on them. */
  invoicedMinor: number;
  taxChargedMinor: number;
  /** TDS held from payments that arrived that month. */
  tdsMinor: number;
}

export interface RevenueInvoiceRow {
  id: string;
  number: string;
  dealId: string;
  name: string | null;
  handle: string;
  sentAt: string | null;
  issuedAt: string;
  dueAt: string;
  subtotalMinor: number;
  taxMinor: number;
  totalMinor: number;
  status: InvoiceStatus;
  paidAt: string | null;
}

export interface RevenueGiftRow {
  dealId: string;
  name: string | null;
  handle: string;
  title: string;
  agreedAt: string;
}

/** One confirmed sale, keyed to its org-local month. */
export interface ReportEntryRow {
  month: string;
  handle: string;
  /** The deal's counterpartyName; null without a deal. */
  name?: string | null;
  channel: Channel | null;
  dealType: DealType;
  amountMinor: number;
  /** Tax the payer withheld on this payment, when recorded. */
  tdsMinor: number | null;
  /** Days from the invoice (or the deal) to this payment; null for a sale without a deal. */
  daysToPay: number | null;
}

/** One issued invoice (not a draft, not voided), keyed to the org-local month it was issued. */
export interface ReportInvoiceRow {
  month: string;
  subtotalMinor: number;
  taxMinor: number;
  /** The invoice as Year and tax lists it; rows without it count in the totals only. */
  invoice?: RevenueInvoiceRow;
}

/** A gifted deal, keyed to the org-local month it was agreed. */
export interface ReportGiftRow extends RevenueGiftRow {
  month: string;
}

function add(total: number, amount: number): number {
  const next = total + amount;
  if (!Number.isSafeInteger(next)) throw new Error("report_total_exceeds_javascript_safe_integer");
  return next;
}

/** Whole days between two instants, never below zero. */
export function daysBetween(from: Date | string, to: Date | string): number {
  return Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000));
}

export function buildRevenueReport(
  rows: { entries: readonly ReportEntryRow[]; invoices: readonly ReportInvoiceRow[]; gifts?: readonly ReportGiftRow[] },
  range: ReportRange,
  currencyCode: string,
): RevenueReportDto {
  const months = monthsIn(range);
  const inRange = new Set(months);
  const entries = rows.entries.filter((entry) => inRange.has(entry.month));
  const invoices = rows.invoices.filter((invoice) => inRange.has(invoice.month));

  const byMonth = new Map<string, RevenueMonthRow>(months.map((month) => [month, { month, earnedMinor: 0, saleCount: 0, invoicedMinor: 0, taxChargedMinor: 0, tdsMinor: 0 }]));
  const byType: Partial<Record<DealType, number>> = {};
  const brands = new Map<string, Omit<RevenueBrandRow, "dealType"> & { days: number[]; types: Partial<Record<DealType, number>> }>();
  let earnedMinor = 0;
  let tdsMinor = 0;
  let tdsCount = 0;
  for (const entry of entries) {
    earnedMinor = add(earnedMinor, entry.amountMinor);
    const month = byMonth.get(entry.month)!;
    month.earnedMinor = add(month.earnedMinor, entry.amountMinor);
    month.saleCount += 1;
    byType[entry.dealType] = add(byType[entry.dealType] ?? 0, entry.amountMinor);
    const key = `${entry.channel ?? "other"}:${entry.handle.toLowerCase()}`;
    const brand = brands.get(key) ?? { handle: entry.handle, name: null, channel: entry.channel, earnedMinor: 0, saleCount: 0, avgDaysToPay: null, days: [], types: {} };
    brand.name = brand.name ?? entry.name ?? null;
    brand.types[entry.dealType] = add(brand.types[entry.dealType] ?? 0, entry.amountMinor);
    brand.earnedMinor = add(brand.earnedMinor, entry.amountMinor);
    brand.saleCount += 1;
    if (entry.daysToPay !== null) brand.days.push(entry.daysToPay);
    brands.set(key, brand);
    if (entry.tdsMinor !== null && entry.tdsMinor > 0) {
      tdsMinor = add(tdsMinor, entry.tdsMinor);
      tdsCount += 1;
      month.tdsMinor = add(month.tdsMinor, entry.tdsMinor);
    }
  }

  let invoicedMinor = 0;
  let taxChargedMinor = 0;
  for (const invoice of invoices) {
    invoicedMinor = add(invoicedMinor, invoice.subtotalMinor);
    taxChargedMinor = add(taxChargedMinor, invoice.taxMinor);
    const month = byMonth.get(invoice.month)!;
    month.invoicedMinor = add(month.invoicedMinor, invoice.subtotalMinor);
    month.taxChargedMinor = add(month.taxChargedMinor, invoice.taxMinor);
  }
  const topType = (types: Partial<Record<DealType, number>>): DealType =>
    (Object.entries(types) as Array<[DealType, number]>).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "brand";

  return {
    from: range.from,
    to: range.to,
    currencyCode,
    fiscalYearStartMonth: fiscalYearStartMonth(currencyCode),
    earnedMinor,
    saleCount: entries.length,
    byMonth: [...byMonth.values()],
    byType,
    byBrand: [...brands.values()]
      .map(({ days, types, ...brand }) => ({ ...brand, dealType: topType(types), avgDaysToPay: days.length ? Math.round(days.reduce((sum, value) => sum + value, 0) / days.length) : null }))
      .sort((a, b) => b.earnedMinor - a.earnedMinor || a.handle.localeCompare(b.handle)),
    tax: { invoicedMinor, taxChargedMinor, invoiceCount: invoices.length, tdsMinor, tdsCount },
    invoices: invoices
      .flatMap((row) => (row.invoice ? [row.invoice] : []))
      .sort((a, b) => Date.parse(a.issuedAt) - Date.parse(b.issuedAt) || a.number.localeCompare(b.number)),
    gifts: (rows.gifts ?? [])
      .filter((gift) => inRange.has(gift.month))
      .map(({ month: _month, ...gift }) => gift)
      .sort((a, b) => Date.parse(a.agreedAt) - Date.parse(b.agreedAt)),
  };
}

// ── Exports (Revenue's one CSV, named for what's on screen) ─────────────

/** Paise to rupees with 2 decimals, by integer maths only ("7500.50", "-12.05"). */
export function minorToDecimal(minor: number): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** The money columns name the workspace's currency ("fee_inr", "fee_usd"): the amounts themselves carry no symbol. */
export function monthCsvHeader(currency: string): string {
  const code = currency.toLowerCase();
  return `date,brand_or_client,creator,type,for,invoice,fee_${code},tds_${code}`;
}
export function rangeCsvHeader(currency: string): string {
  const code = currency.toLowerCase();
  return `date,brand_or_client,creator,type,for,invoice,fee_${code},gst_${code},invoice_total_${code},tds_${code}`;
}

/** "dealdock-revenue-2026-12.csv" */
export function monthCsvName(month: string | null | undefined): string {
  return `dealdock-revenue-${month ?? "all"}.csv`;
}

/** "dealdock-revenue-fy-2026-27.csv", "dealdock-revenue-q3-2026-27.csv", else "dealdock-revenue-2026-07-to-2026-12.csv". */
export function rangeCsvName(range: ReportRange, startMonth: number): string {
  const label = rangeLabel(range, startMonth);
  const year = fiscalYearStart(range.from, startMonth);
  const first = Number(year.slice(0, 4));
  const fy = startMonth === 1 ? String(first) : `${first}-${String((first + 1) % 100).padStart(2, "0")}`;
  if (label?.startsWith("Q")) return `dealdock-revenue-${label.slice(0, 2).toLowerCase()}-${fy}.csv`;
  if (label) return `dealdock-revenue-fy-${fy}.csv`;
  return `dealdock-revenue-${range.from}-to-${range.to}.csv`;
}
