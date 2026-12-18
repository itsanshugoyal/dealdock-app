import { dayKey } from "./format";
import type { DealEvent, EventCategory } from "./deals-home";

/*
 * The Deals calendar (sheet 03), no React: a month of Monday-first weeks, every date on the creator's deals on the day it
 * falls in the creator's time zone, and the five filters with their counts for the month. Pure, so it is tested.
 */

export const CALENDAR_FILTERS: ReadonlyArray<{ id: EventCategory; label: string }> = [
  { id: "post", label: "Posts" },
  { id: "brand", label: "Brand reviews" },
  { id: "money", label: "Money" },
  { id: "event", label: "Events" },
  { id: "right", label: "Rights" },
];

export interface CalendarDay { day: string; inMonth: boolean; today: boolean; events: DealEvent[] }

const DAY_MS = 86_400_000;
const utc = (day: string) => { const [y, m, d] = day.split("-").map(Number); return Date.UTC(y!, m! - 1, d!); };
const keyOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** "2026-12" for a moment, in the creator's time zone. */
export const monthOf = (at: number | string, timeZone: string): string => dayKey(at, timeZone).slice(0, 7);

/** The month `delta` months from "2026-12" ("2027-01" for +1). */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const index = y! * 12 + (m! - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** The Monday of the week a day falls in. */
export function weekStart(day: string): string {
  return keyOf(utc(day) - ((new Date(utc(day)).getUTCDay() + 6) % 7) * DAY_MS);
}

const byDay = (events: readonly DealEvent[], timeZone: string, active: ReadonlySet<EventCategory>): Map<string, DealEvent[]> => {
  const map = new Map<string, DealEvent[]>();
  for (const event of events) {
    if (!active.has(event.category)) continue;
    const day = dayKey(event.at, timeZone);
    map.set(day, [...(map.get(day) ?? []), event]);
  }
  return map;
};

function days(first: string, count: number, month: string | null, today: string, events: Map<string, DealEvent[]>): CalendarDay[] {
  return Array.from({ length: count }, (_, index) => {
    const day = keyOf(utc(first) + index * DAY_MS);
    return { day, inMonth: month === null || day.startsWith(month), today: day === today, events: events.get(day) ?? [] };
  });
}

/** The month's weeks, Monday first: whole weeks that cover it, with the days of the months either side marked outside. */
export function calendarMonth(events: readonly DealEvent[], month: string, timeZone: string, now: number, active: ReadonlySet<EventCategory> = new Set(CALENDAR_FILTERS.map((entry) => entry.id))): CalendarDay[] {
  const first = `${month}-01`;
  const start = weekStart(first);
  const last = keyOf(utc(shiftMonth(month, 1) + "-01") - DAY_MS);
  const weeks = Math.ceil(((utc(last) - utc(start)) / DAY_MS + 1) / 7);
  return days(start, weeks * 7, month, dayKey(now, timeZone), byDay(events, timeZone, active));
}

/** The seven days of the week a day falls in. */
export function calendarWeek(events: readonly DealEvent[], day: string, timeZone: string, now: number, active: ReadonlySet<EventCategory> = new Set(CALENDAR_FILTERS.map((entry) => entry.id))): CalendarDay[] {
  return days(weekStart(day), 7, null, dayKey(now, timeZone), byDay(events, timeZone, active));
}

/** How many dates each filter holds in the month (the numbers on the chips). */
export function filterCounts(events: readonly DealEvent[], month: string, timeZone: string): Record<EventCategory, number> {
  const counts: Record<EventCategory, number> = { post: 0, brand: 0, money: 0, event: 0, right: 0 };
  for (const event of events) if (monthOf(event.at, timeZone) === month) counts[event.category] += 1;
  return counts;
}
