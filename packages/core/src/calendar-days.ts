import { z } from "zod";

/**
 * Calendar days ("YYYY-MM-DD") in a workspace's time zone, and the days a
 * brand's own words name ("the first week of next month"). Pure.
 */

const DAY_MS = 86_400_000;
const keyOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const msOf = (day: string) => Date.parse(`${day}T00:00:00Z`);

export const DayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => Number.isFinite(msOf(value)) && keyOf(msOf(value)) === value, "Not a date");

export interface DayRange {
  from: string;
  to: string;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
/** The calendar day an instant falls on in a time zone. */
export function dayIn(at: Date | string | number, timeZone: string): string {
  let format = formatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    formatters.set(timeZone, format);
  }
  const parts = Object.fromEntries(format.formatToParts(new Date(at)).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export const addDays = (day: string, count: number): string => keyOf(msOf(day) + count * DAY_MS);
/** The Monday on or before a day. */
export const mondayOn = (day: string): string => addDays(day, -((new Date(msOf(day)).getUTCDay() + 6) % 7));
/** Whole days from one day to another. */
export const daysApart = (from: string, to: string): number => Math.round((msOf(to) - msOf(from)) / DAY_MS);
export const overlaps = (a: DayRange, b: DayRange): boolean => a.from <= b.to && b.from <= a.to;

const makeDay = (year: number, month: number, day: number) => keyOf(Date.UTC(year, month - 1, day));
const lastOf = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

const MONTHS = ["jan(?:uary)?", "feb(?:ruary)?", "mar(?:ch)?", "apr(?:il)?", "may", "june?", "july?", "aug(?:ust)?", "sept?(?:ember)?", "oct(?:ober)?", "nov(?:ember)?", "dec(?:ember)?"];
const MONTH = `(${MONTHS.join("|")})`;
const monthOf = (word: string) => MONTHS.findIndex((pattern) => new RegExp(`^${pattern}$`, "i").test(word)) + 1;
const ORDINAL = "(?:st|nd|rd|th)?";
const TO = "\\s*(?:-|–|—|to|till|until|and|se)\\s*";
const WEEK_OF_MONTH: Record<string, number> = { first: 1, "1st": 1, second: 2, "2nd": 2, third: 3, "3rd": 3, fourth: 4, "4th": 4 };
const COUNTS: Record<string, number> = { two: 2, three: 3, four: 4, "2": 2, "3": 3, "4": 4 };

const range = (from: string | null, to: string | null): DayRange | null => (from && to && from <= to ? { from, to } : null);

/** A day and month as a date: this year, or the next when that day is more than a month past. */
function dateOf(month: number, day: number, today: string, year?: number): string | null {
  if (month < 1 || month > 12 || day < 1) return null;
  const thisYear = Number(today.slice(0, 4));
  const inYear = year ?? (addDays(makeDay(thisYear, month, Math.min(day, lastOf(thisYear, month))), 30) < today ? thisYear + 1 : thisYear);
  return day <= lastOf(inYear, month) ? makeDay(inYear, month, day) : null;
}

/**
 * The days a phrase names, counted from when it was written: "the first week
 * of next month", "6 to 17 January", "by 1 January", "in December". Null when
 * it names none, so nothing is ever guessed onto a calendar.
 */
export function askWindow(text: string, askedAt: Date | string | number, timeZone: string): DayRange | null {
  const said = text.toLowerCase().replace(/\s+/g, " ").trim();
  if (!said) return null;
  const today = dayIn(askedAt, timeZone);
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const match = (pattern: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "iu").exec(said);

  // "6 Jan to 17 Jan", "6 to 17 January", "Jan 6-17"
  const twoMonths = match(`(\\d{1,2})${ORDINAL}\\s*${MONTH}${TO}(\\d{1,2})${ORDINAL}\\s*${MONTH}`);
  if (twoMonths) {
    const from = dateOf(monthOf(twoMonths[2]!), Number(twoMonths[1]), today);
    if (!from) return null;
    const end = (inYear: number) => dateOf(monthOf(twoMonths[4]!), Number(twoMonths[3]), today, inYear);
    const sameYear = end(Number(from.slice(0, 4)));
    return range(from, sameYear && sameYear < from ? end(Number(from.slice(0, 4)) + 1) : sameYear);
  }
  const dayFirst = match(`(\\d{1,2})${ORDINAL}${TO}(\\d{1,2})${ORDINAL}\\s*(?:of\\s+)?${MONTH}`);
  if (dayFirst) return range(dateOf(monthOf(dayFirst[3]!), Number(dayFirst[1]), today), dateOf(monthOf(dayFirst[3]!), Number(dayFirst[2]), today));
  const monthFirst = match(`${MONTH}\\s*(\\d{1,2})${ORDINAL}${TO}(\\d{1,2})${ORDINAL}`);
  if (monthFirst) return range(dateOf(monthOf(monthFirst[1]!), Number(monthFirst[2]), today), dateOf(monthOf(monthFirst[1]!), Number(monthFirst[3]), today));

  // The month they mean: "next month", "this month", or one by name with its year.
  const named = match(`(next month|agle mahine)|(this month|is mahine)|${MONTH}(?:\\s+(20\\d{2}))?`);
  let of: { year: number; month: number } | null = null;
  if (named?.[1]) of = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
  else if (named?.[2]) of = { year, month };
  else if (named?.[3]) {
    const index = monthOf(named[3]);
    // "May" is also a verb: only a month when the words around it say so.
    const meant = index !== 5 || match("(?:in|by|mid|early|late|of|before|during|this|next|\\d{1,2}(?:st|nd|rd|th)?)\\s+may|may\\s+\\d{1,4}") !== null || said === "may";
    if (meant) of = { year: named[4] ? Number(named[4]) : index < month ? year + 1 : year, month: index };
  }
  const inMonth = (from: number, to: number) => (of ? range(makeDay(of.year, of.month, from), makeDay(of.year, of.month, Math.min(to, lastOf(of.year, of.month)))) : null);

  // "first week of January", "last week of next month"
  const week = match("(first|1st|second|2nd|third|3rd|fourth|4th|last|final)\\s+week");
  if (week && of) {
    const nth = WEEK_OF_MONTH[week[1]!.toLowerCase()];
    return nth ? inMonth((nth - 1) * 7 + 1, nth * 7) : inMonth(lastOf(of.year, of.month) - 6, 31);
  }

  // One date: "by 1 January", "on the 12th of Jan", "Jan 12", "12/1" (the day first).
  const dated = match(`(\\d{1,2})${ORDINAL}\\s*(?:of\\s+)?${MONTH}`);
  const turned = dated ? null : match(`${MONTH}\\s*(\\d{1,2})${ORDINAL}`);
  const slashed = dated || turned ? null : match("(\\d{1,2})[/.](\\d{1,2})(?:[/.](20\\d{2}))?");
  const day = dated ? dateOf(monthOf(dated[2]!), Number(dated[1]), today)
    : turned ? dateOf(monthOf(turned[1]!), Number(turned[2]), today)
    : slashed ? dateOf(Number(slashed[2]), Number(slashed[1]), today, slashed[3] ? Number(slashed[3]) : undefined)
    : null;
  // "31 February" names a day that doesn't exist, so it names nothing.
  if (!day && (dated || turned)) return null;
  if (day) {
    // "After the 5th" has no end to draw.
    if (match("after|from|post|ke baad|starting")) return null;
    return match("by|before|till|until|latest|tak|se pehle") ? range(today, day) : { from: day, to: day };
  }

  if (of) {
    if (match("after")) return null;
    if (match("mid|middle of")) return inMonth(10, 20);
    if (match("early|start of|beginning of")) return inMonth(1, 10);
    if (match("late|end of")) return inMonth(21, 31);
    if (match("before")) return range(today, addDays(makeDay(of.year, of.month, 1), -1));
    const full = inMonth(1, 31);
    // A month already running starts today.
    return full && full.from < today ? range(today, full.to) : full;
  }

  const weeks = match("next\\s+(two|three|four|2|3|4)\\s+weeks?");
  if (weeks) return { from: today, to: addDays(today, COUNTS[weeks[1]!.toLowerCase()]! * 7 - 1) };
  const monday = mondayOn(today);
  if (match("next week|agle hafte")) return { from: addDays(monday, 7), to: addDays(monday, 13) };
  if (match("this week|is hafte")) return { from: today, to: addDays(monday, 6) };
  if (match("next weekend")) return { from: addDays(monday, 12), to: addDays(monday, 13) };
  if (match("this weekend|weekend")) return { from: addDays(monday, 5) < today ? today : addDays(monday, 5), to: addDays(monday, 6) };
  if (match("month end|end of the month")) return range(today, makeDay(year, month, lastOf(year, month)));
  if (match("tomorrow")) return { from: addDays(today, 1), to: addDays(today, 1) };
  return null;
}
