import { formatMoneyExact, isDealOpen, isMoneyOpen, nextUp, pieceStage, type DealDto, type MoneyContext } from "@dealdock/core";
import { dateChipWords, pieceStateWords, weekdayDay } from "./deal-words";
import { comingUp, dealEvents, type DealEvent } from "./deals-home";
import { dayKey, formatDate } from "./format";
import { brandOf } from "./today-deals";

/**
 * Today's This week card (flag dealsWorkspace), no React: the next seven
 * days as a strip, today first, then what falls on them. "This week" means
 * the next seven days here, as on Deals: the rows come from the same
 * `comingUp` the Deals home uses, one per piece.
 */

const DAY = 86_400_000;

export interface WeekDay {
  /** "2026-12-14" in the org's zone. */
  key: string;
  /** "Mon". */
  weekday: string;
  /** 14. */
  day: number;
  today: boolean;
}

/** Today and the six days after it, in the org's zone and locale. */
export function weekDays(now: number, locale: string, timeZone: string): WeekDay[] {
  const today = dayKey(now, timeZone);
  const [year, month, day] = today.split("-").map(Number) as [number, number, number];
  // Noon UTC on the zone's calendar day keeps every step on the right date.
  const start = Date.UTC(year, month - 1, day, 12);
  return Array.from({ length: 7 }, (_, index) => {
    const at = start + index * DAY;
    return { key: dayKey(at, "UTC"), weekday: formatDate(at, locale, "UTC", { weekday: "short" }), day: new Date(at).getUTCDate(), today: index === 0 };
  });
}

export interface WeekRow {
  /** The weekDays key it sits under ("2026-12-17"); late to-dos and follow-ups sit on today. */
  day: string;
  kind: "results" | "live" | "deadline" | "review_closes" | "money_due" | "rights_end" | "session" | "followup" | "late_todo";
  dealId: string | null;
  pieceId: string | null;
  at: string;
  title: string;
  detail: string;
  chip: { words: string; tone: "neutral" | "waiting" | "review" | "info" | "money" | "docky" } | null;
  /** Who a follow-up row is about, for their faces (two at most). */
  people?: string[];
}

const ORDER: Record<WeekRow["kind"], number> = { late_todo: 0, followup: 1, results: 2, live: 2, deadline: 2, review_closes: 2, money_due: 2, rights_end: 2, session: 2 };
const INVOICE_WORDS = { advance: "Advance", balance: "Balance", full: "Invoice" } as const;

/**
 * Everything dated in the next seven days, one row per piece, day by day: the Deals home's coming-up
 * events, plus the follow-ups due (one row) and to-dos that were due before today (amber, on today).
 * Gifted and cancelled deals never show a money row; cancelled ones show nothing.
 */
export function weekRows(input: {
  deals: readonly DealDto[];
  followUps: ReadonlyArray<{ id: string; name: string; drafted: boolean }>;
  now: number;
  timeZone: string;
  locale: string;
  money: MoneyContext;
  flags: { invoices: boolean; brandReview: boolean };
  /** Invoices Docky thinks were paid ("Looks paid" on their due row). */
  looksPaid?: ReadonlySet<string>;
}): WeekRow[] {
  const { now, timeZone, locale } = input;
  // A cancelled deal keeps only the day its kept-open invoice falls due (dealEvents).
  const live = input.deals.filter((deal) => deal.stage !== "cancelled" || isMoneyOpen(deal));
  const byId = new Map(live.map((deal) => [deal.id, deal]));
  const today = dayKey(now, timeZone);
  const time = (at: string) => formatDate(at, locale, timeZone, { hour: "numeric", minute: "2-digit" }).replace(":00", "").toLowerCase().replace(/\u202f/g, " ");
  const events = dealEvents(live.filter((deal) => deal.amountMinor > 0 || deal.terms.deliverables.length > 0), { now, timeZone, money: (minor) => formatMoneyExact(minor, input.money), looksPaid: input.looksPaid, flags: input.flags });
  const rows: WeekRow[] = [];

  const days = comingUp(events, now, timeZone, 7);
  // A piece that goes live (or is a session) on a day needs no second "deadline" row: one row per piece.
  const dated = new Set(days.flatMap((entry) => entry.entries).filter((event) => event.kind === "live" || event.kind === "session").map((event) => event.pieceId));
  for (const { entries, day } of days) {
    for (const event of entries) {
      if (event.kind === "deadline" && dated.has(event.pieceId)) continue;
      const deal = byId.get(event.dealId);
      if (!deal) continue;
      if (event.kind === "money_due" && deal.amountMinor === 0) continue;
      const piece = event.pieceId ? deal.terms.deliverables.find((item) => item.id === event.pieceId) : undefined;
      const stage = piece ? pieceStateWords(input.flags.brandReview ? deal : { ...deal, reviews: undefined }, piece, now, { timeZone, locale }) : null;
      const base = { day, dealId: deal.id, pieceId: event.pieceId, at: event.at };
      switch (event.kind) {
        case "live":
          rows.push({ ...base, kind: "live", title: event.label, detail: `${time(event.at)} · ${event.brand}`, chip: event.approved ? { words: "Ready to post", tone: "info" } : { words: "Not approved", tone: "review" } });
          break;
        case "session":
          rows.push({ ...base, kind: "session", title: piece && /session/i.test(piece.label) ? "Session" : event.label, detail: `${time(event.at)} · ${event.brand}`, chip: stage ? { words: stage.text, tone: "neutral" } : null });
          break;
        case "results":
          rows.push({ ...base, kind: "results", title: event.label, detail: event.brand, chip: stage ? { words: stage.text.split(" · ")[0]!, tone: "neutral" } : null });
          break;
        case "deadline":
          rows.push({ ...base, kind: "deadline", title: event.label, detail: event.brand, chip: stage ? { words: stage.text, tone: stage.tone === "waiting" ? "waiting" : "neutral" } : null });
          break;
        case "review_closes": {
          const round = (deal.reviews ?? []).filter((link) => link.deliverableId === event.pieceId).length;
          const name = event.label.replace(/^Review link closes · /, "");
          rows.push({ ...base, kind: "review_closes", title: "Review link closes", detail: `${name} · ${event.brand}`, chip: { words: `Round ${Math.max(1, round)}`, tone: "review" } });
          break;
        }
        case "money_due": {
          const invoice = (deal.invoices ?? []).find((entry) => event.id.includes(entry.id));
          const owed = event.label.replace(/ (due|looks paid\?)$/, "");
          rows.push({ ...base, kind: "money_due", title: `${owed} due`, detail: `${invoice ? INVOICE_WORDS[invoice.kind] : "Payment"} · ${event.brand}`, chip: event.looksPaid ? { words: "Looks paid", tone: "docky" } : null });
          break;
        }
        case "rights_end":
          rows.push({ ...base, kind: "rights_end", title: event.label, detail: "Usage rights", chip: null });
          break;
        default:
          break;
      }
    }
  }

  // To-dos that were due before today (any open deal with a fee), on today in amber.
  for (const deal of live) {
    if (!isDealOpen(deal) || deal.amountMinor === 0) continue;
    for (const item of nextUp(deal, now, { ...input.flags, timeZone })) {
      if (item.kind !== "piece_due" || !item.at || dayKey(item.at, timeZone) >= today) continue;
      const piece = deal.terms.deliverables.find((entry) => entry.id === item.pieceId);
      if (!piece || pieceStage(deal, piece) === "live") continue;
      rows.push({
        day: today, kind: "late_todo", dealId: deal.id, pieceId: piece.id, at: item.at, title: piece.label, detail: `${brandOf(deal)} · you said ${weekdayDay(item.at, locale, timeZone)}`,
        chip: { words: dateChipWords(item.at, now, timeZone, "late", locale), tone: "waiting" },
      });
    }
  }

  if (input.followUps.length) {
    const names = input.followUps.slice(0, 2).map((item) => item.name);
    const more = input.followUps.length - names.length;
    rows.push({
      day: today, kind: "followup", dealId: null, pieceId: null, at: new Date(now).toISOString(), title: `Follow up: ${names.join(", ")}${more > 0 ? ` and ${more} more` : ""}`,
      detail: input.followUps.every((item) => item.drafted) ? (input.followUps.length === 1 ? "A nudge is drafted" : "A nudge is drafted for each") : "Gone quiet for a few days", chip: null, people: names,
    });
  }
  return rows.sort((a, b) => a.day.localeCompare(b.day) || ORDER[a.kind] - ORDER[b.kind] || Date.parse(a.at) - Date.parse(b.at));
}

export type { DealEvent };
