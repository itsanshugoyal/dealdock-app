import { dealOwedMinor, type DealDto } from "@dealdock/core";
import { atHandle, pluralize, replyWindowInfo } from "./format";
import type { nextReply } from "./today-priority";

/**
 * One thing on Docky's brief on Today: a title, one quiet line, and the
 * button that does it. `estimate` is a guess, shown as "could be worth",
 * never as money; `amountMinor` is money owed.
 */
export interface BriefItem {
  id: "reconnect" | "reply" | "overdue" | "check" | "calm";
  title: string;
  detail: string;
  cta: string;
  href: string;
  tone: "neutral" | "alert" | "money" | "waiting" | "review";
  estimate?: { minMinor: number | null; maxMinor: number | null };
  amountMinor?: number;
}

const DAY = 864e5;

/**
 * What Docky says first on Today, at most three things, in this order: a
 * connection that stopped replies, the one reply to send (closing soon, else
 * the biggest), the most overdue payment, and messages to check. Nothing
 * waiting: one calm line.
 */
export function dockyBrief(input: {
  recommendation: ReturnType<typeof nextReply>;
  deals: readonly DealDto[];
  toCheck: number;
  reconnect: readonly string[];
  now: number;
}): BriefItem[] {
  const items: BriefItem[] = [];
  if (input.reconnect.length) {
    items.push({ id: "reconnect", tone: "alert", href: "/settings#instagram", cta: "Reconnect", title: `Replies are paused for ${input.reconnect.map(atHandle).join(", ")}`, detail: "Instagram signed DealDock out. Reconnect to send again." });
  }
  const pick = input.recommendation;
  if (pick) {
    const who = atHandle(pick.thread.handle);
    const left = pick.thread.replyWindow ? replyWindowInfo(pick.thread.replyWindow, input.now, "row") : null;
    const closing = pick.reason === "closing_soon";
    items.push({
      id: "reply",
      tone: closing ? "alert" : "money",
      href: `/thread/${pick.thread.id}`,
      cta: pick.thread.draftReady ? "Review reply" : "Reply",
      title: closing ? `Reply to ${who} before the window closes` : `Reply to ${who} first`,
      detail: [closing && left?.visible ? left.text : closing ? "Closing soon" : "The biggest one waiting", pick.thread.draftReady ? "draft ready" : null].filter(Boolean).join(" · "),
      ...(pick.thread.estValueMinMinor !== null || pick.thread.estValueMaxMinor !== null ? { estimate: { minMinor: pick.thread.estValueMinMinor, maxMinor: pick.thread.estValueMaxMinor } } : {}),
    });
  }
  const late = input.deals
    .filter((deal) => (deal.stage === "agreed" || deal.stage === "invoiced") && deal.dueAt && Date.parse(deal.dueAt) < input.now)
    .sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!))[0];
  if (late) {
    const days = Math.max(1, Math.floor((input.now - Date.parse(late.dueAt!)) / DAY));
    items.push({ id: "overdue", tone: "waiting", href: "/ledger#owed", cta: "Remind", title: `${late.counterpartyName?.trim() || atHandle(late.counterpartyHandle)}'s payment is ${days} ${pluralize(days, "day")} late`, detail: "Send a friendly reminder", amountMinor: dealOwedMinor(late) });
  }
  if (input.toCheck > 0) {
    items.push({ id: "check", tone: "review", href: "/review", cta: "Check", title: `${input.toCheck} ${pluralize(input.toCheck, "message")} I'm not sure about`, detail: "A tap each, and I learn from your answer" });
  }
  return items.length ? items.slice(0, 3) : [{ id: "calm", tone: "neutral", href: "/inbox", cta: "Open inbox", title: "Nothing needs you right now", detail: "I'll put anything that could pay right here" }];
}

/** Docky's faces on Today. Kept in step with DOCKY_MOODS in components/docky.tsx (which this file can't import). */
export type TodayMood = "happy" | "excited" | "concerned" | "wink" | "sleepy" | "celebrating" | "thinking";

/**
 * Docky's mood on Today (docs/redesign/2026-12-13-redesign-v2-plan.md §8), first match wins:
 * celebrating right after a deal is recorded or paid; concerned (never cross) only when a broken
 * connection is all there is, since it has its own red row and his face follows the day, not its worst
 * row; sleepy late at night and wink by day when nothing waits; excited when a big one is the reply to
 * send; otherwise happy. "focused" stays for scams.
 */
export function todayMood(items: readonly BriefItem[], context: { hour: number; bigOne?: boolean; justWon?: boolean; loading?: boolean }): TodayMood {
  if (context.loading) return "thinking";
  if (context.justWon) return "celebrating";
  if (items.every((item) => item.id === "reconnect")) return "concerned";
  if (items.every((item) => item.id === "calm")) return context.hour >= 22 || context.hour < 6 ? "sleepy" : "wink";
  if (context.bigOne && items.some((item) => item.id === "reply")) return "excited";
  return "happy";
}

/** A deal recorded or paid in the last ten minutes: Today celebrates it once. */
export function justWon(deals: ReadonlyArray<Pick<DealDto, "createdAt" | "paidAt">>, now: number): boolean {
  const recent = (at: string | null | undefined) => Boolean(at) && now - Date.parse(at!) >= 0 && now - Date.parse(at!) < 10 * 60_000;
  return deals.some((deal) => recent(deal.createdAt) || recent(deal.paidAt));
}
