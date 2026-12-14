import { buildRevenueReport, daysBetween, DomainError, monthsIn, type ReportEntryRow, type ReportInvoiceRow, type ReportRange, type RevenueReportDto } from "@dealdock/core";
import { prisma } from "../client";
import type { OrgId } from "../org-id";
import { requireIgAccountInOrg } from "../seat-scope";
import { minorUnitsToNumber } from "../money";
import { zonedMonthKey, zonedParts } from "../zoned-time";
import { channelOf } from "./deals";

const DAY_MS = 86_400_000;

/** UTC bounds that surely hold every instant of the range's org-local months; rows are then keyed to their own month. */
function roughBounds(range: ReportRange): { gte: Date; lt: Date } {
  const [fromYear, fromMonth] = range.from.split("-").map(Number) as [number, number];
  const [toYear, toMonth] = range.to.split("-").map(Number) as [number, number];
  return { gte: new Date(Date.UTC(fromYear, fromMonth - 1, 1) - DAY_MS), lt: new Date(Date.UTC(toYear, toMonth, 1) + DAY_MS) };
}

function zonedDateKey(date: Date, timeZone: string): string {
  const p = zonedParts(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** One confirmed sale in the range, with what a chartered accountant asks about it. */
export interface RevenueReportLine {
  closedAt: Date;
  /** "YYYY-MM-DD" in the workspace's time zone, the same calendar as `month`. */
  date: string;
  month: string;
  handle: string;
  channel: ReportEntryRow["channel"];
  dealType: ReportEntryRow["dealType"];
  amountMinor: number;
  currencyCode: string;
  tdsMinor: number | null;
  daysToPay: number | null;
  invoiceNumber: string | null;
  invoiceTaxMinor: number | null;
  note: string | null;
}

async function reportRows(orgId: OrgId, range: ReportRange, igAccountId?: string) {
  if (igAccountId !== undefined) await requireIgAccountInOrg(orgId, igAccountId);
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { currencyCode: true, timezone: true } });
  if (!org) throw new DomainError("org_not_found", 404);
  const bounds = roughBounds(range);
  const [entries, invoices] = await Promise.all([
    prisma.ledgerEntry.findMany({
      where: { orgId, deletedAt: null, closedAt: bounds, ...(igAccountId !== undefined ? { igAccountId } : {}) },
      orderBy: { closedAt: "asc" },
      include: {
        thread: { select: { participantHandle: true, igAccount: { select: { platform: true } } } },
        deal: { select: { agreedAt: true, invoicedAt: true, tdsMinor: true } },
        invoice: { select: { number: true, issuedAt: true, tdsMinor: true, taxMinor: true } },
      },
    }),
    prisma.invoice.findMany({
      where: { orgId, status: { not: "void" }, issuedAt: bounds, ...(igAccountId !== undefined ? { deal: { igAccountId } } : {}) },
      select: { issuedAt: true, subtotalMinor: true, taxMinor: true },
    }),
  ]);
  const lines: RevenueReportLine[] = entries.map((entry) => {
    // A payment against an invoice carries that invoice's TDS; a deal paid without one carries the deal's.
    const tds = entry.invoice ? entry.invoice.tdsMinor : entry.deal ? entry.deal.tdsMinor : null;
    const start = entry.invoice?.issuedAt ?? entry.deal?.invoicedAt ?? entry.deal?.agreedAt ?? null;
    return {
      closedAt: entry.closedAt,
      date: zonedDateKey(entry.closedAt, org.timezone),
      month: zonedMonthKey(entry.closedAt, org.timezone),
      handle: entry.thread?.participantHandle ?? entry.counterpartyHandle,
      channel: entry.thread ? channelOf(entry.thread.igAccount.platform) : null,
      dealType: entry.dealType,
      amountMinor: minorUnitsToNumber(entry.amountMinor),
      currencyCode: entry.currencyCode,
      tdsMinor: tds === null ? null : minorUnitsToNumber(tds),
      daysToPay: start ? daysBetween(start, entry.closedAt) : null,
      invoiceNumber: entry.invoice?.number ?? null,
      invoiceTaxMinor: entry.invoice ? minorUnitsToNumber(entry.invoice.taxMinor) : null,
      note: entry.note,
    };
  });
  const invoiceRows: ReportInvoiceRow[] = invoices.map((invoice) => ({
    month: zonedMonthKey(invoice.issuedAt, org.timezone),
    subtotalMinor: minorUnitsToNumber(invoice.subtotalMinor),
    taxMinor: minorUnitsToNumber(invoice.taxMinor),
  }));
  return { org, lines, invoiceRows };
}

/** GET /ledger/report: revenue, brands and tax figures for a range of org-local months (flag revenueReports). */
export async function getRevenueReport(orgId: OrgId, range: ReportRange, igAccountId?: string): Promise<RevenueReportDto> {
  const { org, lines, invoiceRows } = await reportRows(orgId, range, igAccountId);
  return buildRevenueReport({ entries: lines, invoices: invoiceRows }, range, org.currencyCode);
}

/** The range's sales, one line each, for the accountant's export. */
export async function revenueReportLines(orgId: OrgId, range: ReportRange, igAccountId?: string): Promise<RevenueReportLine[]> {
  const { lines } = await reportRows(orgId, range, igAccountId);
  const months = new Set(monthsIn(range));
  return lines.filter((line) => months.has(line.month));
}
