import { formatMoneyCompact, formatMoneyExact, type ApprovalSignal, type CurrencyCode, type DealDto, type PaymentHintDto } from "@dealdock/core";
import { atHandle, byValueDesc, followUpDue, isWaiting, labelText, needsYou } from "./format";
import type { DemoThread, LeakScanSummary } from "./types";

/**
 * The Inbox's rules as pure functions (design guide 12 · F), so the list, the conversation and the tests share one
 * copy: the groups and their sums, which banner shows, what Next opens, which rows wait behind "N new · Show", and
 * the grey system lines in the timeline.
 */

export interface InboxGroup {
  id: "big" | "rest";
  title: "Big ones" | "Everything else";
  threads: DemoThread[];
  worthText: string | null;
}

const MONEY_LOCALE: Partial<Record<string, string>> = { INR: "en-IN" };

/**
 * The sum of each range's low end, rounded DOWN to one decimal of its unit, with "+" meaning at least:
 * ₹6.35L shows as ₹6.3L+. A conversation with no estimate adds nothing; none at all gives null.
 */
export function formatWorthSum(lowEnds: ReadonlyArray<number | null>, currency: string): string | null {
  const known = lowEnds.filter((minor): minor is number => typeof minor === "number" && Number.isFinite(minor) && minor > 0);
  if (known.length === 0) return null;
  const total = known.reduce((sum, minor) => sum + minor, 0);
  const rupees = total / 100;
  const indian = currency === "INR";
  // The unit's size in minor units, and the step (a tenth of it) the sum is floored to.
  const unit = indian
    ? rupees >= 1e7 ? 1e9 : rupees >= 1e5 ? 1e7 : rupees >= 1e3 ? 1e5 : 100
    : rupees >= 1e9 ? 1e11 : rupees >= 1e6 ? 1e8 : rupees >= 1e3 ? 1e5 : 100;
  const step = unit === 100 ? 100 : unit / 10;
  const floored = Math.floor(total / step) * step;
  const text = formatMoneyCompact(floored, { currency: currency as CurrencyCode, locale: MONEY_LOCALE[currency] });
  return `${text}+`;
}

/** Needs you only. Big ones first, then everything else, biggest first inside each group. An empty group is left out. */
export function inboxGroups(list: readonly DemoThread[], isBig: (thread: DemoThread) => boolean, currency: string): InboxGroup[] {
  const needs = list.filter((thread) => needsYou(thread)).sort(byValueDesc);
  const big = needs.filter(isBig);
  const rest = needs.filter((thread) => !isBig(thread));
  const group = (id: InboxGroup["id"], title: InboxGroup["title"], threads: DemoThread[]): InboxGroup[] =>
    threads.length ? [{ id, title, threads, worthText: formatWorthSum(threads.map((thread) => thread.estValueMinMinor), currency) }] : [];
  return [...group("big", "Big ones", big), ...group("rest", "Everything else", rest)];
}

export type BannerKind = "looks_paid" | "paid_link" | "sounds_yes" | "approval" | "quiet";

export interface BannerInput {
  /** dealSignal, nudgeDue, leadPayments, replyWindow, state. */
  thread: Pick<DemoThread, "id" | "dealSignal" | "hasDealSignal" | "nudgeDue" | "leadPayments" | "replyWindow" | "state" | "scamReason" | "channel">;
  /** The deals recorded from this conversation. */
  deals: readonly Pick<DealDto, "id" | "threadId">[];
  paymentHints: readonly PaymentHintDto[];
  /** From core approvalSignalFor; null while brandReview is off. */
  approval: ApprovalSignal | null;
  flags: { paymentDetection: boolean; brandReview: boolean };
  sending: boolean;
  now: number;
  /** Whether the reply window is closed (from replyWindowInfo). Only the follow-up banner minds. */
  windowClosed?: boolean;
}

/**
 * README rule 7: the first that applies wins, so banners never stack:
 *  1. looks paid (paymentDetection)  2. paid through your link  3. sounds like a yes  4. reads like an approval (brandReview)  5. quiet for N days.
 * Nothing shows while a send counts down, for a possible scam, or on a closed conversation. The follow-up banner
 * shows only while the reply window is open.
 */
export function bannerFor(input: BannerInput): { kind: BannerKind; dealId?: string; hintId?: string } | null {
  const { thread, deals, paymentHints, approval, flags, sending } = input;
  if (sending || thread.scamReason || thread.state === "closed") return null;
  const dealIds = new Set(deals.map((deal) => deal.id));
  if (flags.paymentDetection) {
    const hint = paymentHints.find((item) => dealIds.has(item.dealId) || item.threadId === thread.id);
    if (hint) return { kind: "looks_paid", dealId: hint.dealId, hintId: hint.id };
  }
  if (thread.leadPayments?.length) return { kind: "paid_link" };
  const recorded = deals.length > 0;
  if ((thread.dealSignal || thread.hasDealSignal) && !recorded) return { kind: "sounds_yes" };
  if (flags.brandReview && approval) return { kind: "approval", dealId: approval.dealId };
  if (thread.nudgeDue && thread.state === "waiting" && !input.windowClosed) return { kind: "quiet" };
  return null;
}

/**
 * What Next opens after a send: the first row after `currentId` in the order shown when the send started,
 * skipping the one just sent; wraps to the top; null when none is left.
 */
export function nextConversation(order: readonly string[], currentId: string, stillListed: ReadonlySet<string>): string | null {
  const at = order.indexOf(currentId);
  const after = at < 0 ? order : [...order.slice(at + 1), ...order.slice(0, at)];
  return after.find((id) => id !== currentId && stillListed.has(id)) ?? null;
}

/** Rows that arrived since the list was last shown wait behind "N new · Show"; shown rows keep their place (and take their new data). */
export function holdNewRows(shownIds: readonly string[], next: readonly DemoThread[]): { shown: DemoThread[]; waiting: DemoThread[] } {
  const byId = new Map(next.map((thread) => [thread.id, thread]));
  const shownSet = new Set(shownIds);
  const shown = shownIds.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  const waiting = next.filter((thread) => !shownSet.has(thread.id));
  return { shown, waiting };
}

export interface SystemLine {
  at: number;
  text: string;
  tone: "neutral" | "money";
  /** When it happened isn't recorded: shown last, with no time. */
  undated?: boolean;
}

/**
 * Grey timeline lines from data that exists: Deal recorded · ₹X (grey), Marked paid · ₹X (emerald), Moved to Waiting,
 * Closed. Words from the design guide's sheet 08 (B2). Sorted oldest first.
 */
export function systemLines(thread: Pick<DemoThread, "state" | "waitingSince" | "lastMessageAt">, deals: readonly DealDto[]): SystemLine[] {
  const lines: SystemLine[] = [];
  for (const deal of deals) {
    const ctx = { currency: deal.currencyCode as CurrencyCode, locale: MONEY_LOCALE[deal.currencyCode] };
    const recordedAt = Date.parse(deal.createdAt);
    if (Number.isFinite(recordedAt)) lines.push({ at: recordedAt, text: `Deal recorded · ${deal.title} · ${formatMoneyExact(deal.amountMinor, ctx)}`, tone: "neutral" });
    // The payment that closed the deal is the Marked paid line.
    for (const payment of (deal.payments ?? []).slice(0, deal.stage === "paid" ? -1 : undefined)) {
      const at = Date.parse(payment.paidAt);
      if (Number.isFinite(at)) lines.push({ at, text: `Part paid · ${formatMoneyExact(payment.receivedMinor + (payment.tdsMinor ?? 0), ctx)}`, tone: "money" });
    }
    const paidAt = deal.paidAt ? Date.parse(deal.paidAt) : NaN;
    if (deal.stage === "paid" && Number.isFinite(paidAt)) {
      const gross = deal.receivedMinor !== null ? deal.receivedMinor + (deal.tdsMinor ?? 0) : deal.amountMinor;
      const tds = deal.tdsMinor ? ` · ${formatMoneyExact(deal.tdsMinor, ctx)} TDS held` : "";
      lines.push({ at: paidAt, text: `Marked paid · ${formatMoneyExact(gross, ctx)}${tds}`, tone: "money" });
    }
    const cancelledAt = deal.stage === "cancelled" && deal.cancelledAt ? Date.parse(deal.cancelledAt) : NaN;
    if (Number.isFinite(cancelledAt)) lines.push({ at: cancelledAt, text: "Deal cancelled · nothing owed", tone: "neutral" });
  }
  if (thread.state === "waiting" && thread.waitingSince) lines.push({ at: thread.waitingSince, text: "You moved this to Waiting", tone: "neutral" });
  // The app doesn't keep when a conversation was closed, so it comes after everything else and says no time.
  if (thread.state === "closed") lines.push({ at: Math.max(thread.lastMessageAt, ...lines.map((line) => line.at)) + 1, text: "Conversation closed", tone: "neutral", undated: true });
  return lines.sort((a, b) => a.at - b.at);
}

/** "45m", "2h", "2h 10m". */
function replyTime(minutes: number): string {
  const value = Math.max(0, Math.round(minutes));
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  return hours === 0 ? `${value}m` : rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/**
 * Reply speed, said once when the Inbox is caught up (it was Revenue's This week card): this week's median first
 * reply and how it moved since last week. Null without a reply this week; no comparison without one last week.
 */
export function replySpeedWords(speed: { medianFirstReplyMinutes: number | null; prevMedianFirstReplyMinutes: number | null } | null | undefined): string | null {
  const now = speed?.medianFirstReplyMinutes;
  if (now == null) return null;
  const start = `This week you usually reply in ${replyTime(now)}`;
  const before = speed?.prevMedianFirstReplyMinutes;
  if (before == null) return `${start}.`;
  const moved = Math.round(before) - Math.round(now);
  return moved === 0 ? `${start}, the same as last week.` : `${start}, ${replyTime(Math.abs(moved))} ${moved > 0 ? "faster" : "slower"} than last week.`;
}

/** Where a search result is listed, said on its row: a search covers every view, so the row says which one it came from. */
export function viewWords(thread: DemoThread): string {
  if (thread.routedTo === "review_queue") return "Check";
  if (thread.state === "closed") return "Closed";
  if (followUpDue(thread)) return "Follow-up";
  if (isWaiting(thread)) return "Waiting";
  if (needsYou(thread)) return "Needs you";
  // In no tab: answered and still open, or not about money (a fan, a friend).
  return thread.unreplied && thread.topLabel ? labelText(thread.topLabel) : "Replied";
}

/**
 * The Inbox's search (design guide 02 · C): names, handles, subjects and the latest message, in every view. Conversations
 * whose name or handle matches come first; then the newest.
 */
export function searchThreads(threads: readonly DemoThread[], query: string): DemoThread[] {
  const needle = query.trim().replace(/^@/, "").toLowerCase();
  if (!needle) return [];
  const has = (value: string | null | undefined) => Boolean(value?.toLowerCase().includes(needle));
  const named = (thread: DemoThread) => has(thread.participant.name) || has(atHandle(thread.handle));
  const seen = new Set<string>();
  return threads
    .filter((thread) => { if (seen.has(thread.id)) return false; seen.add(thread.id); return named(thread) || has(thread.subject) || has(thread.preview); })
    .sort((a, b) => Number(named(b)) - Number(named(a)) || b.lastMessageAt - a.lastMessageAt);
}

/** The matched words in a line, to be marked; a match far along a message starts the line just before it. Null when there is none. */
export function markMatch(text: string, query: string, lead = 24): { before: string; match: string; after: string } | null {
  const needle = query.trim().replace(/^@/, "").toLowerCase();
  const at = needle ? text.toLowerCase().indexOf(needle) : -1;
  if (at < 0) return null;
  let from = 0;
  if (at > lead) {
    const space = text.indexOf(" ", at - lead);
    from = space >= 0 && space < at ? space + 1 : at;
  }
  return { before: `${from > 0 ? "\u2026" : ""}${text.slice(from, at)}`, match: text.slice(at, at + needle.length), after: text.slice(at + needle.length) };
}

/** Where the last 30 days stand for a connected inbox with nothing in it; "error" when that can't be read. */
export type EmptyInboxStatus = LeakScanSummary["status"] | "error";

/** What a connected inbox with no conversations says: it's reading only while a scan runs, never after one finished, failed or wasn't asked for. */
export function emptyInboxWords(status: EmptyInboxStatus): { title: string; description: string } {
  return status === "running"
    ? {
        title: "Reading your last 30 days",
        description: "Brand deals come in first, so you can start while the rest arrives. You can leave this page; it keeps going. Usually under 3 minutes.",
      }
    : {
        title: "No messages to show yet",
        description: "Your account is connected. New messages show up here within about two minutes of arriving.",
      };
}
