import { dealOwedMinor, isDealOverdue, isMoneyOpen, daysOverdue, type DealDto } from "@dealdock/core";
import { dealWith } from "./deals";
import { comingUp, dealEvents, homeFigures } from "./deals-home";
import { talkingThreads } from "./deals-list";
import { dayKey, waitingLowMinor } from "./format";
import type { DemoThread } from "./types";

/**
 * Today's money card and money strip (14 Dec audit §4d), no React: the
 * month so far as a cumulative series from the current month's ledger, the
 * change against last month, the goal's outlook with what Docky found, and
 * where the open money sits. No new API: the core refresh already carries
 * this month's sales and the open deals.
 */

/** "2026-12" for the month `at` falls in, in the org's zone. */
export function monthKey(at: number, timeZone: string): string {
  return dayKey(at, timeZone).slice(0, 7);
}

/** The month before "2026-12": "2026-11". */
export function previousMonthKey(key: string): string {
  const [year, month] = key.split("-").map(Number) as [number, number];
  return month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
}

export interface MonthSeries {
  /** Days in the month (28–31). */
  days: number;
  /** Today's day of the month, 1-based. */
  today: number;
  /** Earned by the end of each day, from day 1 through today (index 0 is day 1). */
  cumulative: number[];
  /** Earned so far this month. */
  earnedMinor: number;
}

/** The month so far, day by day, in the org's zone: sales from other months are left out. */
export function monthSeries(entries: ReadonlyArray<{ amountMinor: number; closedAt: number }>, now: number, timeZone: string): MonthSeries {
  const key = dayKey(now, timeZone);
  const [year, month, today] = key.split("-").map(Number) as [number, number, number];
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const perDay = new Array<number>(today).fill(0);
  for (const entry of entries) {
    const day = dayKey(entry.closedAt, timeZone);
    if (day.slice(0, 7) !== key.slice(0, 7)) continue;
    const index = Number(day.slice(8, 10)) - 1;
    if (index >= 0 && index < today) perDay[index]! += entry.amountMinor;
  }
  let running = 0;
  const cumulative = perDay.map((amount) => (running += amount));
  return { days, today, cumulative, earnedMinor: running };
}

/**
 * This month against all of last month: "up" with the percentage once this
 * month has caught up, else last month's total to beat, shown neutrally (an
 * early-month comparison is never a red alarm). Null with nothing to compare.
 */
export function monthDelta(earnedMinor: number, lastMonthMinor: number | null | undefined): { kind: "up"; pct: number } | { kind: "behind"; lastMinor: number } | null {
  if (!lastMonthMinor || lastMonthMinor <= 0) return null;
  if (earnedMinor >= lastMonthMinor) return { kind: "up", pct: Math.round(((earnedMinor - lastMonthMinor) / lastMonthMinor) * 100) };
  return { kind: "behind", lastMinor: lastMonthMinor };
}

export type GoalOutlook =
  | { kind: "reached" }
  /** Confirming today's finds passes the goal: earned plus found. */
  | { kind: "pass"; totalMinor: number }
  | { kind: "toGo"; toGoMinor: number };

/** The money card's footer: past the goal, passing it once today's finds are confirmed, else how much is left. */
export function goalOutlook(input: { earnedMinor: number; goalMinor: number | null | undefined; foundMinor: number }): GoalOutlook | null {
  const goal = input.goalMinor;
  if (!goal || goal <= 0) return null;
  if (input.earnedMinor >= goal) return { kind: "reached" };
  if (input.foundMinor > 0 && input.earnedMinor + input.foundMinor >= goal) return { kind: "pass", totalMinor: input.earnedMinor + input.foundMinor };
  return { kind: "toGo", toGoMinor: goal - input.earnedMinor };
}

/** Days left in the month after today. */
export function daysLeft(series: Pick<MonthSeries, "days" | "today">): number {
  return Math.max(0, series.days - series.today);
}

export interface MoneyPipeline {
  /** Agreed and still being made or delivered: nothing billed or late yet. */
  agreed: { minor: number; count: number; ids: string[] };
  /** Billed (invoiced, payment asked for) or past the payment date. */
  waiting: { minor: number; count: number; late: { days: number; who: string; minor: number } | null };
}

/**
 * Where the open money sits on Today's strip: agreed work in progress, then
 * money waiting on payment (billed or late). The two never overlap, so they
 * add up to what's owed; the most late payer, by amount, is named.
 */
export function moneyPipeline(deals: readonly DealDto[], now: number, who: (deal: DealDto) => string): MoneyPipeline {
  const agreed = { minor: 0, count: 0, ids: [] as string[] };
  const waiting = { minor: 0, count: 0 };
  let late: { days: number; who: string; minor: number } | null = null;
  for (const deal of deals) {
    if (!isMoneyOpen(deal)) continue;
    const owed = dealOwedMinor(deal);
    const billed = deal.stage === "invoiced" || (deal.invoices ?? []).some((invoice) => invoice.status === "issued");
    const overdue = isDealOverdue(deal, now);
    if (billed || overdue) {
      waiting.minor += owed;
      waiting.count += 1;
      if (overdue && (!late || owed > late.minor)) late = { days: daysOverdue(deal, now), who: who(deal), minor: owed };
    } else {
      agreed.minor += owed;
      agreed.count += 1;
      agreed.ids.push(deal.id);
    }
  }
  return { agreed, waiting: { ...waiting, late } };
}

/** The chart's top: the highest of what's earned, the goal, the pace and the found marker, with a little headroom. */
export function chartMax(values: ReadonlyArray<number | null | undefined>): number {
  const top = Math.max(0, ...values.filter((value): value is number => typeof value === "number" && Number.isFinite(value)));
  return top > 0 ? Math.ceil(top * 1.08) : 1;
}

/** Where this month would end at today's pace: what's earned, over the days gone, times the days in the month. Revenue works it out the same way. */
export function paceMinor(earnedMinor: number, series: Pick<MonthSeries, "days" | "today">): number {
  if (series.today <= 0) return 0;
  return Math.round((earnedMinor * series.days) / series.today);
}

/** The words on the chart's three markers; the found one only when Docky found something. */
export function chartLabels(input: { earnedMinor: number; paceMinor: number; foundMinor: number }, compact: (minor: number) => string): { today: string; pace: string; found: string | null } {
  return {
    today: `Today ${compact(input.earnedMinor)}`,
    pace: `On pace for ${compact(input.paceMinor)}`,
    found: input.foundMinor > 0 ? `+${compact(input.foundMinor)} found` : null,
  };
}

export interface StripFigures {
  inTalks: { minor: number; count: number };
  agreed: { minor: number; count: number; dueThisWeek: number };
  owed: { minor: number; lateMinor: number; lateBrand: string | null; nextDue: { at: string; brand: string } | null };
}

/**
 * Where the money is, in the Deals words: In talks (counted by the function Deals counts with), Agreed in
 * progress, and Owed to you with what's late. Owed and late come from `homeFigures`, so Today and the
 * Deals home agree to the rupee.
 */
export function stripFigures(input: {
  threads: readonly DemoThread[];
  deals: readonly DealDto[];
  ledger: ReadonlyArray<{ amountMinor: number; closedAt: number }>;
  now: number;
  timeZone: string;
  taxPercent: number;
}): StripFigures {
  const talking = talkingThreads(input.threads, input.deals);
  const figures = homeFigures(input.deals, input.ledger, talking.length, input.now, input.timeZone, input.taxPercent);
  const open = input.deals.filter((deal) => isMoneyOpen(deal) && deal.amountMinor > 0);
  const pipeline = moneyPipeline(open, input.now, (deal) => deal.counterpartyName?.trim() || dealWith(deal));
  const events = dealEvents(open, { now: input.now, timeZone: input.timeZone, money: String, flags: { invoices: true, brandReview: true } });
  const agreedIds = new Set(pipeline.agreed.ids);
  const week = new Set(comingUp(events, input.now, input.timeZone, 7).flatMap((day) => day.entries).filter((event) => agreedIds.has(event.dealId)).map((event) => event.dealId));
  const next = events.filter((event) => event.kind === "money_due" && Date.parse(event.at) >= input.now).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
  return {
    inTalks: { minor: waitingLowMinor(talking), count: talking.length },
    agreed: { minor: pipeline.agreed.minor, count: pipeline.agreed.count, dueThisWeek: week.size },
    owed: { minor: figures.owedMinor, lateMinor: figures.lateMinor, lateBrand: figures.lateBrand, nextDue: figures.lateMinor === 0 && next ? { at: next.at, brand: next.brand } : null },
  };
}
