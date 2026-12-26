import { AT_RISK_MS, type DealDto, type EstimateSource, type ReplyWindow } from "@dealdock/core";
import { atHandle, displayName, pluralize, replyWindowInfo } from "./format";
import type { NextUpRow } from "./next-up-rows";
import { brandOf, type LatePayment } from "./today-deals";
import type { nextReply } from "./today-priority";

/**
 * One thing on Docky's plan for tonight on Today: a title, one quiet line,
 * and the button that does it. `estimate` is a guess, shown as "could be
 * worth", never as money; `amountMinor` is money owed. Each carries what
 * Today's Tonight card needs to do it in place: a reply its conversation, a
 * late payment its deal (and conversation), follow-ups their conversations.
 */
export interface BriefItem {
  id: "reconnect" | "reply" | "overdue" | "deal_todo" | "followup" | "check" | "calm";
  title: string;
  detail: string;
  cta: string;
  href: string;
  tone: "neutral" | "alert" | "money" | "waiting" | "review";
  estimate?: { minMinor: number | null; maxMinor: number | null; source?: EstimateSource | null };
  amountMinor?: number;
  threadId?: string;
  /** A late payment's deal. */
  dealId?: string;
  /** The invoice a late payment is about, and its number ("DM-2026-27-001"). */
  invoiceId?: string;
  invoiceNumber?: string;
  /** How many days a late payment is late. */
  daysLate?: number;
  /** A deal to-do's piece and its Next up row: the same words, chip and button as the deal page. */
  pieceId?: string;
  row?: NextUpRow;
  /** The date chip beside a deal to-do ("before Sat 19"). */
  chip?: { words: string; tone: "neutral" | "waiting" };
  /** The conversations a follow-up item covers, biggest first. */
  threadIds?: readonly string[];
}

const DAY = 864e5;

/** The most things Docky lines up for tonight (Today's Tonight card shows three when a reply leads it). */
export const PLAN_MAX = 5;

/**
 * What Docky lines up on Today, at most five things, most urgent first: the
 * one reply to send (closing soon, else the biggest), the most overdue
 * payment, a connection that stopped replies, the follow-ups due, the next
 * overdue payments, then messages to check. A broken connection is real work
 * but rarely the most urgent, and it never leads the plan in red (14 Dec
 * audit §4d). Nothing waiting: one calm line. tonightPlan() picks how many
 * the Tonight card shows.
 */
export function dockyBrief(input: {
  recommendation: ReturnType<typeof nextReply>;
  /** Late payments (latePayments), already without the ones chased in the last three days. */
  late: readonly LatePayment[];
  /** The deal to-do that can't wait, with its Next up row (flag dealsWorkspace). */
  dealTodo?: { deal: DealDto; row: NextUpRow } | null;
  toCheck: number;
  reconnect: readonly string[];
  /** DMs waiting on each connection that stopped replies, for "3 DMs waiting". */
  reconnectWaiting?: number;
  /** Conversations quiet long enough for a nudge, biggest first. */
  followUps?: ReadonlyArray<{ id: string; name: string; drafted: boolean }>;
  now: number;
}): BriefItem[] {
  const items: BriefItem[] = [];
  const pick = input.recommendation;
  if (pick) {
    const left = pick.thread.replyWindow ? replyWindowInfo(pick.thread.replyWindow, input.now, "row") : null;
    const closing = pick.reason === "closing_soon";
    items.push({
      id: "reply",
      tone: closing ? "alert" : "money",
      href: `/thread/${pick.thread.id}`,
      threadId: pick.thread.id,
      cta: pick.thread.draftReady ? "Review & send" : "Reply",
      title: `Reply to ${displayName(pick.thread.participant, pick.thread.handle)}`,
      detail: [closing && left?.visible ? left.text : closing ? "Closing soon" : "The biggest one waiting", pick.thread.draftReady ? "draft ready" : null].filter(Boolean).join(" · "),
      ...(pick.thread.estValueMinMinor !== null || pick.thread.estValueMaxMinor !== null ? { estimate: { minMinor: pick.thread.estValueMinMinor, maxMinor: pick.thread.estValueMaxMinor, source: pick.thread.estValueSource ?? null } } : {}),
    });
  }
  const late = input.late;
  const remind = ({ deal, invoice, owedMinor, daysLate }: LatePayment): BriefItem => ({
    id: "overdue", tone: "waiting", href: "/ledger#owed", cta: "Remind", title: `Remind ${deal.counterpartyName?.trim() || atHandle(deal.counterpartyHandle)}`,
    detail: invoice ? `invoice ${invoice.number}` : "payment asked for on the deal", amountMinor: owedMinor, daysLate, dealId: deal.id,
    ...(invoice ? { invoiceId: invoice.id, invoiceNumber: invoice.number ?? undefined } : {}), ...(deal.threadId ? { threadId: deal.threadId } : {}),
  });
  if (late[0]) items.push(remind(late[0]));
  const todo = input.dealTodo;
  if (todo) {
    items.push({
      id: "deal_todo", tone: todo.row.tone === "waiting" ? "waiting" : todo.row.tone === "review" ? "review" : "neutral", href: `/deals/${todo.deal.id}`, cta: todo.row.action?.label ?? "Open the deal",
      title: todo.row.title, detail: [brandOf(todo.deal), todo.row.detail].filter(Boolean).join(" · "), dealId: todo.deal.id,
      row: todo.row, ...(todo.row.pieceId ? { pieceId: todo.row.pieceId } : {}), ...(todo.row.chip ? { chip: todo.row.chip } : {}),
    });
  }
  if (input.reconnect.length) {
    items.push({ id: "reconnect", tone: "neutral", href: "/settings#instagram", cta: "Reconnect", title: `Reconnect ${input.reconnect.map(atHandle).join(", ")}`, detail: input.reconnectWaiting ? `replies paused · ${input.reconnectWaiting} ${pluralize(input.reconnectWaiting, "DM")} waiting` : "replies paused" });
  }
  const quiet = input.followUps ?? [];
  if (quiet.length) {
    const names = quiet.length <= 2 ? quiet.map((item) => item.name).join(" and ") : `${quiet[0]!.name}, ${quiet[1]!.name} and ${quiet.length - 2} more`;
    const drafted = quiet.every((item) => item.drafted);
    items.push({
      id: "followup",
      tone: "waiting",
      href: quiet.length === 1 ? `/thread/${quiet[0]!.id}` : "/inbox?view=followups",
      threadIds: quiet.map((item) => item.id),
      cta: "Follow up",
      title: `Follow up with ${names}`,
      detail: drafted ? (quiet.length === 1 ? "a nudge is drafted" : "a nudge is drafted for each") : "gone quiet for a few days",
    });
  }
  for (const deal of late.slice(1)) items.push(remind(deal));
  if (input.toCheck > 0) {
    items.push({ id: "check", tone: "review", href: "/review", cta: "Check", title: `${input.toCheck} ${pluralize(input.toCheck, "message")} I'm not sure about`, detail: "A tap each, and I learn from your answer" });
  }
  return items.length ? items.slice(0, PLAN_MAX) : [{ id: "calm", tone: "neutral", href: "/inbox", cta: "Open inbox", title: "Nothing needs you right now", detail: "I'll put anything that could pay right here" }];
}

/**
 * Tonight on Today: the brief without messages to check, which wait in
 * Docky's finds (Teach me) instead; when checking is all there is, it stays,
 * so the plan is never emptier than the day. A reply in focus (its draft or
 * their message, the clock, two buttons) takes the room of two rows, so the
 * card holds three things then; led by anything else it holds five, so it
 * never leaves a gap beside the month's money.
 */
export function tonightPlan(items: readonly BriefItem[]): BriefItem[] {
  const plan = items.filter((item) => item.id !== "check");
  const kept = plan.length ? plan : [...items];
  return kept.slice(0, kept[0]?.id === "reply" ? 3 : PLAN_MAX);
}

/** What the plan is for at this hour: beside "Good morning" it's today's, from the evening until 5 am it's tonight's. */
export function dayPart(hour: number): "today" | "tonight" {
  return hour >= 5 && hour < 17 ? "today" : "tonight";
}

/** How long a reminder keeps a late payment off tonight's plan: the brand gets a few days to pay. */
export const REMINDED_DAYS = 3;

/**
 * Late deals the creator already chased: their conversation's last message is the creator's,
 * sent after the payment fell due and within the last few days. Tonight leaves those out, so a
 * reminder sent from Tonight (or the conversation) takes it off the plan; Revenue still shows
 * it as late.
 */
export function remindedRecently(
  deals: ReadonlyArray<Pick<DealDto, "id" | "dueAt" | "threadId">>,
  threads: ReadonlyArray<{ id: string; previewOutbound: boolean; lastMessageAt: number }>,
  now: number,
): Set<string> {
  const byId = new Map(threads.map((thread) => [thread.id, thread]));
  const reminded = new Set<string>();
  for (const deal of deals) {
    const thread = deal.threadId ? byId.get(deal.threadId) : undefined;
    if (!deal.dueAt || !thread?.previewOutbound) continue;
    if (thread.lastMessageAt >= Date.parse(deal.dueAt) && now - thread.lastMessageAt < REMINDED_DAYS * DAY) reminded.add(deal.id);
  }
  return reminded;
}

/** Docky's faces on Today. Kept in step with DOCKY_MOODS in components/docky.tsx (which this file can't import). */
export type TodayMood = "happy" | "excited" | "concerned" | "wink" | "sleepy" | "celebrating" | "thinking";

/**
 * Docky's mood on Today (docs/redesign/2026-12-13-redesign-v2-plan.md §8), first match wins:
 * celebrating right after a deal is recorded or paid; concerned (never cross) only when a broken
 * connection is all there is, since it has its own row and his face follows the day, not its worst
 * row; sleepy late at night and wink by day when nothing waits; excited when a big one is the reply to
 * send; otherwise happy. "focused" stays for scams. Pass the whole brief (checks included).
 */
export function todayMood(items: readonly BriefItem[], context: { hour: number; bigOne?: boolean; justWon?: boolean; loading?: boolean; firstRun?: boolean }): TodayMood {
  if (context.loading) return "thinking";
  if (context.firstRun) return "happy";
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

/* ── The reply's clock ─────────────────────────────────────────────────── */

const MINUTE = 60_000;
/** The focus card's clock turns red only in the last few minutes (14 Dec audit §4d: the red ring felt alarming). */
export const TIMER_DANGER_MS = 10 * MINUTE;

/**
 * The time left on a reply window that closes within the at-risk span (six
 * hours), for the focus card's clock: null when there is plenty of time, the
 * window isn't a standard open one, or it already closed.
 */
export function replyTimer(window: ReplyWindow | null | undefined, now: number): { msLeft: number; closesAt: number } | null {
  if (!window || window.status !== "open" || !window.standardClosesAt) return null;
  const closesAt = Date.parse(window.standardClosesAt);
  const msLeft = closesAt - now;
  if (!Number.isFinite(msLeft) || msLeft <= 0 || msLeft > AT_RISK_MS) return null;
  return { msLeft, closesAt };
}

/** Calm on a soft warm tint; danger red only under ten minutes. */
export function timerTone(msLeft: number): "calm" | "danger" {
  return msLeft < TIMER_DANGER_MS ? "danger" : "calm";
}

/** "34 min", "2 h 5 min", "3 h". */
export function timerText(msLeft: number): string {
  const minutes = Math.max(1, Math.floor(msLeft / MINUTE));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** "34 minutes", "1 minute", "2 hours": the time left as Docky says it. */
export function timeLeftWords(msLeft: number): string {
  const minutes = Math.max(1, Math.floor(msLeft / MINUTE));
  if (minutes < 60) return `${minutes} ${pluralize(minutes, "minute")}`;
  const hours = Math.floor(minutes / 60);
  return `${hours} ${pluralize(hours, "hour")}`;
}

/* ── Docky's opening sentence ──────────────────────────────────────────── */

/** Text, or a part shown in bold. */
export type LinePart = string | { strong: string };

const NUMBER_WORDS = ["no", "one", "two", "three"];

/**
 * The hero's sentence on Today, leading with progress, not problems (14 Dec
 * audit §3): where the month stands against the goal, what changed since
 * the last visit, then the plan for tonight (and the window that closes
 * first) and how many things Docky found. Money and dates come in already
 * formatted.
 */
export function todayLine(input: {
  loading: boolean;
  /** pct of the month's goal (0–100+), the month's name and the days left after today. */
  goal: { pct: number; month: string; daysLeft: number } | null;
  /** Earned this month, formatted, when there is no goal. */
  earned: { text: string; month: string } | null;
  /** What changed since the last visit ("3 new money messages", "₹75K paid"). */
  since: readonly string[];
  /** Things on tonight's plan (the calm line doesn't count) and the first reply's time left, in words. */
  plan: { count: number; closesIn: string | null };
  /** What the plan is for (dayPart). */
  when?: "today" | "tonight";
  finds: number;
  /** Docky knows when the last visit was: "while you were away" then reads true. */
  away: boolean;
  /** A deal to-do that blocks a post, in words ("Reel 2 needs Riya's approval before Saturday's post."): it replaces the plan sentence. */
  todo?: string | null;
  /** Nothing is connected and nothing has happened yet: he says hello and what connecting does (sheet 02 · A1). */
  firstRun?: boolean;
}): LinePart[] {
  if (input.loading) return ["Reading your conversations…"];
  if (input.firstRun) return ["Welcome to DealDock. Connect Instagram and I'll find the DMs that could pay, and draft your replies in your voice."];
  const parts: LinePart[] = [];
  const when = input.when ?? "tonight";
  const goal = input.goal;
  if (goal) {
    if (goal.pct >= 100) parts.push("You've passed ", { strong: `${goal.month}'s goal` }, goal.daysLeft > 0 ? ` with ${goal.daysLeft} ${pluralize(goal.daysLeft, "day")} to spare. ` : ". ");
    else parts.push("You're at ", { strong: `${Math.floor(goal.pct)}% of ${goal.month}'s goal` }, goal.daysLeft > 0 ? ` with ${goal.daysLeft} ${pluralize(goal.daysLeft, "day")} to go. ` : " on its last day. ");
  } else if (input.earned) {
    parts.push("You've earned ", { strong: input.earned.text }, ` in ${input.earned.month}. `);
  }
  if (input.since.length) parts.push(`Since your last visit: ${input.since.join(", ")}. `);
  const count = Math.min(3, input.plan.count);
  const found: LinePart[] = input.finds > 0 ? [{ strong: `${input.finds} ${pluralize(input.finds, "thing")}` }, input.away ? " while you were away." : " for you."] : [];
  if (input.todo) {
    parts.push(input.todo);
    if (found.length) parts.push(" I found ", ...found);
  } else if (count > 0) {
    parts.push(`I've lined up ${NUMBER_WORDS[count]} ${pluralize(count, "thing")} for ${when}`);
    if (input.plan.closesIn) parts.push(count === 1 ? " that closes in " : ", one closes in ", { strong: input.plan.closesIn });
    parts.push(...(found.length ? [", and I found ", ...found] : ["."]));
  } else {
    parts.push(...(found.length ? [`Nothing needs you ${when}, and I found `, ...found] : ["Nothing needs you right now."]));
  }
  // Trailing spaces only ever separate sentences.
  const last = parts[parts.length - 1];
  if (typeof last === "string") parts[parts.length - 1] = last.trimEnd();
  return parts;
}
