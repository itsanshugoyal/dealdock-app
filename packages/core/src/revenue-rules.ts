import type { DealDto, InvoiceDto } from "./api-types";
import { invoicePaidGrossMinor } from "./deal-view";
import { dealOwedMinor, dealPaymentsMinor, isMoneyOpen } from "./deals";

/**
 * Revenue's rules (design guide 12 · E): which deals are owed, how each reads,
 * the order of Owed to you, the one filled button, when Remind comes back, and
 * the band's percentages. Pure, so the web, the demo store and the tests agree.
 * Days are counted in the workspace's own calendar, never in UTC.
 */

export type OwedKind = "looks_paid" | "late" | "due_today" | "sent" | "not_sent" | "draft" | "agreed";

export interface OwedStatus {
  kind: OwedKind;
  /** late: days late; sent and not_sent: days until due. */
  days: number | null;
  /** Part of an open invoice already arrived. */
  partPaid: boolean;
}

const DAY_MS = 86_400_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

/** The org-local calendar day as a day number (days since 1970-01-01), for counting days between dates. */
export function orgDayIndex(at: Date | number | string, timeZone: string): number {
  let format = formatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric" });
    formatters.set(timeZone, format);
  }
  const parts = format.formatToParts(new Date(at));
  const part = (type: "year" | "month" | "day") => Number(parts.find((item) => item.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day")) / DAY_MS;
}

const ms = (at: string | number) => (typeof at === "number" ? at : Date.parse(at));

/** Issued invoices still open, soonest due first. */
function openInvoices(deal: Pick<DealDto, "invoices">): InvoiceDto[] {
  return (deal.invoices ?? []).filter((invoice) => invoice.status === "issued").sort((a, b) => ms(a.dueAt) - ms(b.dueAt));
}

/** Deals with money still owed and a fee above 0 (gifted deals never), a cancelled one with an invoice kept open included. One per deal. */
export function owedDeals(deals: readonly DealDto[]): DealDto[] {
  return deals.filter((deal) => isMoneyOpen(deal) && deal.amountMinor > 0 && dealOwedMinor(deal) > 0);
}

/** What an owed row says it is: "with GST" while an invoice (or its draft) is open, else the "fee". */
export function owedIsInvoiced(deal: Pick<DealDto, "invoices">): boolean {
  return (deal.invoices ?? []).some((invoice) => invoice.status === "issued" || invoice.status === "draft");
}

/** Org-local calendar days. looksPaid: a payment hint for this deal and paymentDetection on. */
export function owedStatus(deal: DealDto, now: number, timezone: string, looksPaid: boolean): OwedStatus {
  const open = openInvoices(deal);
  const partPaid = open.some((invoice) => invoicePaidGrossMinor(invoice) > 0) || (open.length === 0 && dealPaymentsMinor(deal) > 0);
  if (looksPaid) return { kind: "looks_paid", days: null, partPaid };
  const today = orgDayIndex(now, timezone);
  const byDue = (dueAt: string, sent: boolean): OwedStatus => {
    const due = orgDayIndex(dueAt, timezone);
    if (due < today) return { kind: "late", days: today - due, partPaid };
    if (due === today) return { kind: "due_today", days: 0, partPaid };
    return { kind: sent ? "sent" : "not_sent", days: due - today, partPaid };
  };
  const first = open[0];
  if (first) return byDue(first.dueAt, first.sentAt !== null && first.sentAt !== undefined);
  if ((deal.invoices ?? []).some((invoice) => invoice.status === "draft")) return { kind: "draft", days: null, partPaid };
  // No invoices (or invoices off): the deal's own due date decides; asked for at the deal level reads as sent.
  if (deal.dueAt) {
    const status = byDue(deal.dueAt, true);
    if (status.kind === "late" || status.kind === "due_today" || deal.stage === "invoiced") return status;
  } else if (deal.stage === "invoiced") {
    return { kind: "sent", days: null, partPaid };
  }
  return { kind: "agreed", days: null, partPaid };
}

/** "Looks paid" · "6 days late" · "Due today" · "Sent · due in 13 days" · "Not sent yet" · "Invoice draft" · "Agreed". */
export function owedStatusWords(status: OwedStatus): string {
  switch (status.kind) {
    case "looks_paid":
      return "Looks paid";
    case "late":
      return `${status.days} ${status.days === 1 ? "day" : "days"} late`;
    case "due_today":
      return "Due today";
    case "sent":
      return status.days === null ? "Sent" : status.days === 1 ? "Sent · due tomorrow" : `Sent · due in ${status.days} days`;
    case "not_sent":
      return "Not sent yet";
    case "draft":
      return "Invoice draft";
    default:
      return "Agreed";
  }
}

export interface OwedFacts {
  id: string;
  status: OwedStatus;
  owedMinor: number;
  dueAt: string | null;
  agreedAt: string;
}

const RANK: Record<OwedKind, number> = { looks_paid: 0, late: 1, due_today: 2, sent: 3, not_sent: 3, draft: 4, agreed: 5 };
const dueMs = (facts: OwedFacts) => (facts.dueAt ? ms(facts.dueAt) : Infinity);

/** First match wins: looks_paid (biggest first) → late (most days) → due_today → sent and not_sent (soonest due) → draft → agreed. */
export function compareOwed(a: OwedFacts, b: OwedFacts): number {
  const rank = RANK[a.status.kind] - RANK[b.status.kind];
  if (rank !== 0) return rank;
  const soonest = () => {
    const [x, y] = [dueMs(a), dueMs(b)];
    return x === y ? 0 : x < y ? -1 : 1;
  };
  let order = 0;
  switch (a.status.kind) {
    case "looks_paid":
    case "due_today":
      order = b.owedMinor - a.owedMinor;
      break;
    case "late":
      order = (b.status.days ?? 0) - (a.status.days ?? 0) || b.owedMinor - a.owedMinor;
      break;
    case "agreed":
      order = soonest() || ms(b.agreedAt) - ms(a.agreedAt);
      break;
    default:
      order = soonest() || b.owedMinor - a.owedMinor;
  }
  return order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** The id of the first looks-paid row in an ordered list, or null. Only that row's Mark paid is filled. */
export function filledOwedId(ordered: readonly OwedFacts[]): string | null {
  return ordered.find((facts) => facts.status.kind === "looks_paid")?.id ?? null;
}

/** Remind again 3 org-local days after the last reminder; at once after a payment that came later. */
export const REMIND_AGAIN_DAYS = 3;
export function canRemindAgain(lastRemindedAt: string | null, lastPaymentAt: string | null, now: number, timezone: string): boolean {
  if (!lastRemindedAt) return true;
  if (lastPaymentAt && ms(lastPaymentAt) > ms(lastRemindedAt)) return true;
  return orgDayIndex(now, timezone) - orgDayIndex(lastRemindedAt, timezone) >= REMIND_AGAIN_DAYS;
}

/** Owed to you when something is owed and the current month is on screen; otherwise Sales. */
export function defaultTab(input: { isCurrentMonth: boolean; owedCount: number }): "owed" | "sales" {
  return input.isCurrentMonth && input.owedCount > 0 ? "owed" : "sales";
}

/** Band tile 2: the goal (current month, all creators), a creator's share, or a past month's biggest sale. */
export function secondTile(input: { isCurrentMonth: boolean; accountPicked: boolean }): "goal" | "share" | "biggest" {
  if (input.accountPicked) return "share";
  return input.isCurrentMonth ? "goal" : "biggest";
}

/** Rounded down: 100 only once reached. Null without a goal. */
export function goalPct(earnedMinor: number, goalMinor: number | null): number | null {
  if (goalMinor === null || goalMinor <= 0) return null;
  return Math.floor((Math.max(0, earnedMinor) * 100) / goalMinor);
}

/** Rounded to the nearest whole %. Null when last month is 0. */
export function changePct(thisMinor: number, lastMinor: number): number | null {
  if (lastMinor <= 0) return null;
  return Math.round(((thisMinor - lastMinor) * 100) / lastMinor);
}

/** Largest remainder: whole percents that add up to 100 (empty or all-zero gives zeros). */
export function sharePcts(values: readonly number[]): number[] {
  const total = values.reduce((sum, value) => sum + Math.max(0, value), 0);
  if (total <= 0) return values.map(() => 0);
  const raw = values.map((value) => (Math.max(0, value) * 100) / total);
  const floors = raw.map(Math.floor);
  let left = 100 - floors.reduce((sum, value) => sum + value, 0);
  const order = raw.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    floors[index]! += 1;
    left -= 1;
  }
  return floors;
}
