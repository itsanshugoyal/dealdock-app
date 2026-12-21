import { dealOwedMinor, dealPill, formatMoneyExact, pieceStage, type DealDto, type DealMoneyFact, type DealPill, type DealType, type DealWorkStage } from "@dealdock/core";
import { daysFrom, weekdayDate, type MoneyWordsContext } from "./deal-words";
import type { DealEvent } from "./deals-home";
import { formatTime, isCommerceLabel } from "./format";
import type { DemoThread } from "./types";

/**
 * Deals' list helpers (flag dealsWorkspace): search, the Talking group and
 * each group's money line.
 */

const fold = (text: string) => text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** A deal matches when the brand, its handle, a deliverable or an invoice number contains every word typed. */
export function matchesDealSearch(deal: DealDto, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = fold([
    deal.counterpartyName ?? "",
    deal.counterpartyHandle,
    ...deal.terms.deliverables.map((item) => item.label),
    ...(deal.invoices ?? []).map((invoice) => invoice.number),
  ].join(" ").replace(/@/g, ""));
  return words.every((word) => haystack.includes(word.replace(/^@/, "")));
}

/**
 * Talking: money conversations with some back and forth and no deal yet,
 * newest first. Scams, closed conversations and paid leads stay out.
 */
export function talkingThreads(threads: readonly DemoThread[], deals: readonly DealDto[]): DemoThread[] {
  const withDeal = new Set(deals.map((deal) => deal.threadId).filter(Boolean));
  return threads
    .filter((thread) => thread.routedTo === "inbox" && isCommerceLabel(thread.topLabel) && thread.state !== "closed" && thread.leadStage !== "paid" && !thread.scamReason && thread.messageCount >= 2 && !withDeal.has(thread.id))
    .sort((a, b) => b.lastMessageAt - a.lastMessageAt);
}

/** A conversation still in talks, as the Deals home shows it. */
export interface TalkingPerson { id: string; handle: string; name: string | null }

/**
 * Search found no deal (Deals guide 04 · C2): the first conversation still in talks whose name or handle has every
 * word typed, so the empty state can say the brand is a conversation and open it.
 */
export function talkingMatch<T extends TalkingPerson>(query: string, talking: readonly T[]): T | null {
  const words = fold(query.replace(/@/g, "")).split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  return talking.find((person) => {
    const haystack = fold(`${person.name ?? ""} ${person.handle}`);
    return words.every((word) => haystack.includes(word));
  }) ?? null;
}

/** What a stage group adds up to: fees while the work is on, what's owed once it's done. Null for done deals. */
export function stageTotal(stage: DealWorkStage, deals: readonly DealDto[]): { minor: number; kind: "fees" | "to_invoice" | "owed" } | null {
  if (stage === "done") return null;
  if (stage === "to_invoice") return { minor: deals.reduce((sum, deal) => sum + dealOwedMinor(deal), 0), kind: "to_invoice" };
  if (stage === "awaiting_payment") return { minor: deals.reduce((sum, deal) => sum + dealOwedMinor(deal), 0), kind: "owed" };
  return { minor: deals.reduce((sum, deal) => sum + deal.amountMinor, 0), kind: "fees" };
}

// ── The Deals home list (sheets 01 and 04) ────────────────────────────────

export type DealSort = "next" | "newest" | "amount";
export const DEAL_SORT_TEXT: Record<DealSort, string> = { next: "Next date", newest: "Newest", amount: "Amount" };

export interface DealFilters { stage: DealPill | ""; type: DealType | "" }

/** The stage and type filters; the creator picker narrows the list before this. */
export function filterDeals(deals: readonly DealDto[], filters: DealFilters, now: number): DealDto[] {
  return deals.filter((deal) => (!filters.stage || dealPill(deal, now) === filters.stage) && (!filters.type || deal.dealType === filters.type));
}

/** Next date soonest first (deals with no date last), newest agreed first, or the biggest fee first. */
export function sortDeals(deals: readonly DealDto[], sort: DealSort, nextAt: (deal: DealDto) => number | null): DealDto[] {
  const copy = [...deals];
  if (sort === "newest") return copy.sort((a, b) => Date.parse(b.agreedAt) - Date.parse(a.agreedAt));
  if (sort === "amount") return copy.sort((a, b) => b.amountMinor - a.amountMinor || Date.parse(b.agreedAt) - Date.parse(a.agreedAt));
  return copy.sort((a, b) => (nextAt(a) ?? Infinity) - (nextAt(b) ?? Infinity) || Date.parse(b.agreedAt) - Date.parse(a.agreedAt));
}

export interface DealListGroups { active: DealDto[]; paid: DealDto[]; cancelled: DealDto[] }

/** Active first, then paid, then cancelled (folded by the page). */
export function groupDeals(deals: readonly DealDto[], now: number): DealListGroups {
  const groups: DealListGroups = { active: [], paid: [], cancelled: [] };
  for (const deal of deals) {
    const pill = dealPill(deal, now);
    (pill === "cancelled" ? groups.cancelled : pill === "paid" ? groups.paid : groups.active).push(deal);
  }
  return groups;
}

export interface DealRowWords {
  /** "6 days late", "Sat 19 Dec", "Paid Thu 3 Dec". */
  date: string;
  dateTone: "late" | "normal";
  /** "₹70,800 was due Thu 10 Dec", "Reel 2 goes live · not approved". */
  dateNote: string;
  pieces: string;
  moneyMain: string;
  moneyRest: string;
}

/** One list row's words (01 · list): the date, the pieces and the money, from the same facts the deal page uses. */
export function dealRowWords(deal: DealDto, fact: DealMoneyFact, nextEvent: DealEvent | null, ctx: MoneyWordsContext): DealRowWords {
  const locale = ctx.locale ?? "en-IN";
  const rupees = (minor: number) => formatMoneyExact(minor, ctx.money);
  const stages = deal.terms.deliverables.map((item) => pieceStage(deal, item));
  const total = stages.length;
  const live = stages.filter((stage) => stage === "live").length;
  const done = stages.filter((stage) => stage === "done").length;
  const pill = dealPill(deal, ctx.now);
  const pieces = total === 0 ? "No pieces"
    : pill === "paid" && done === total ? "Results sent"
    : live > 0 && live + done === total ? `${total} of ${total} live`
    : `${live + done} of ${total} done`;
  const moneyMain = rupees(fact.paidMinor);
  const moneyRest = fact.state === "paid" ? `paid${fact.tdsMinor > 0 ? ` · ${rupees(fact.tdsMinor)} TDS` : ""}` : fact.state === "cancelled" ? (fact.owedMinor > 0 ? `of ${rupees(fact.paidMinor + fact.owedMinor)}` : "paid · kept") : fact.state === "no_fee" ? "" : `of ${rupees(fact.totalMinor)}`;

  if (pill === "cancelled") {
    // An invoice kept open when the deal was cancelled is still worth a line.
    const due = fact.nextDue?.dueAt ?? null;
    const late = fact.lateMinor > 0 && due !== null;
    return { date: "Cancelled", dateTone: late ? "late" : "normal", dateNote: fact.owedMinor > 0 ? `${rupees(fact.owedMinor)} ${late ? "was due" : "still due"}${due ? ` ${weekdayDate(due, locale, ctx.timeZone)}` : ""}` : "", pieces, moneyMain, moneyRest };
  }
  if (pill === "paid") {
    const paidAt = (deal.invoices ?? []).flatMap((invoice) => invoice.payments ?? []).map((payment) => payment.paidAt).sort().at(-1) ?? null;
    const rights = deal.terms.usageEndsAt && !deal.usageHandledAt ? `Ad rights end ${weekdayDate(deal.terms.usageEndsAt, locale, ctx.timeZone)}` : "No rights to track";
    return { date: paidAt ? `Paid ${weekdayDate(paidAt, locale, ctx.timeZone)}` : "Paid", dateTone: "normal", dateNote: rights, pieces, moneyMain, moneyRest };
  }
  if (pill === "payment_late" && fact.nextDue?.dueAt) {
    const days = Math.max(1, -daysFrom(fact.nextDue.dueAt, ctx.now, ctx.timeZone));
    return { date: `${days} ${days === 1 ? "day" : "days"} late`, dateTone: "late", dateNote: `${rupees(fact.lateMinor || fact.nextDue.amountMinor)} was due ${weekdayDate(fact.nextDue.dueAt, locale, ctx.timeZone)}`, pieces, moneyMain, moneyRest };
  }
  if (nextEvent) {
    const note = nextEvent.kind === "live" && nextEvent.approved === false ? `${nextEvent.label} · not approved` : nextEvent.kind === "session" ? `${nextEvent.label}, ${formatTime(nextEvent.at, locale, ctx.timeZone).toLowerCase()}` : nextEvent.label;
    return { date: weekdayDate(nextEvent.at, locale, ctx.timeZone), dateTone: "normal", dateNote: note, pieces, moneyMain, moneyRest };
  }
  return { date: "No dates yet", dateTone: "normal", dateNote: "", pieces, moneyMain, moneyRest };
}
