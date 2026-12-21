import {
  addDays, byDoNext, categoriesOf, creatorFirstName, dayIn, doNext, dueWithin, exclusivitiesAgainst, formatMoneyExact, freeFrom, goLives, isDealOpen, isDelivered, lookedAfterToday, overlaps, questionTitle, setupSteps, workedWith,
  type CreatorAsk, type CreatorNumbers, type CreatorPerson, type CreatorQuestion, type CreatorSummary, type CreatorWorked, type DayRange, type DealDto, type DeliverableFormat, type DoNext, type ExclusivityNote,
  type GoLive, type MoneyContext, type SetupStep, type UpdateLanguage, type WeeklyUpdateInput,
} from "@dealdock/core";
import { owedRows, owedSummary, type OwedRow, type OwedSummary } from "../components/revenue/model";
import { shortPieceName, weekdayDate } from "./deal-words";
import { agoText, byValueDesc, displayName, formatDate, needsYou, pluralize, replyWindowInfo, toCheck } from "./format";
import { latePayments } from "./today-deals";
import type { DemoLedgerEntry, DemoThread } from "./types";

/**
 * Creators (flag creatorPages), no React: one view per creator, built from
 * what the app already holds (conversations, deals) and GET /creators. The
 * same rules as the screens these numbers come from: a reply counts as in the
 * Inbox, owed money as in Revenue, late as on the deal.
 */

// ── Days in words ────────────────────────────────────────────────────────

const atDay = (day: string) => `${day}T12:00:00Z`;
/** "3 Jan" */
export const dayShort = (day: string, locale: string): string => formatDate(atDay(day), locale, "UTC", { day: "numeric", month: "short" });
/** "Sun 3 Jan" */
export const dayLong = (day: string, locale: string): string => weekdayDate(atDay(day), locale, "UTC");
/** "1–7 Jan", "24 Dec – 3 Jan", "22 Dec" */
export function daysText(range: DayRange, locale: string): string {
  if (range.from === range.to) return dayShort(range.from, locale);
  if (range.from.slice(0, 7) === range.to.slice(0, 7)) return `${Number(range.from.slice(8))}–${dayShort(range.to, locale)}`;
  return `${dayShort(range.from, locale)} – ${dayShort(range.to, locale)}`;
}
/** "December" for "2026-12". */
export const monthText = (month: string, locale: string, style: "long" | "short" = "long"): string => formatDate(atDay(`${month}-15`), locale, "UTC", { month: style });

// ── One creator ──────────────────────────────────────────────────────────

export interface CreatorFlags {
  invoices: boolean;
  dealsWorkspace: boolean;
}

export interface CreatorView {
  creator: CreatorSummary;
  /** "Diya", or "@ira.wanders" without a name. */
  first: string;
  next: DoNext;
  /** Everything that needs the team, most urgent first. `next` is its first item. */
  todo: DoNext[];
  reply: { count: number; toCheck: number; closed: number; newestAt: number | null };
  /** People waiting, the biggest first: the update names the first. */
  asking: DemoThread[];
  owed: OwedSummary;
  owedRows: OwedRow[];
  openDeals: DealDto[];
  deals: DealDto[];
  earnedMinor: number;
  lastMonth: { month: string; minor: number } | null;
  /** Nothing was earned before this month. */
  firstMonth: boolean;
  goalPct: number | null;
  who: (CreatorPerson & { covering: boolean }) | null;
  /** Booked to go out, from today on. */
  live: GoLive[];
  promises: ExclusivityNote[];
  worked: CreatorWorked[];
  freeFrom: string | null;
  setup: { done: number; total: number };
}

export interface CreatorViewsInput {
  creators: readonly CreatorSummary[];
  threads: readonly DemoThread[];
  deals: readonly DealDto[];
  now: number;
  timeZone: string;
  flags: CreatorFlags;
}

/** When a reply can no longer be sent: a time, null for no limit (email), or "closed". */
export function closesAt(thread: Pick<DemoThread, "replyWindow">, now: number): number | null | "closed" {
  const { replyWindow } = thread;
  if (replyWindow.status === "none" || replyWindow.status === "unknown") return null;
  const info = replyWindowInfo(replyWindow, now, "row");
  if (info.closed) return "closed";
  const standard = Date.parse(replyWindow.standardClosesAt ?? "");
  const at = Number.isFinite(standard) && standard > now ? standard : Date.parse(replyWindow.extendedClosesAt ?? "");
  return Number.isFinite(at) ? at : null;
}

const nameOf = (thread: DemoThread) => displayName(thread.participant, thread.handle);

/** Creators with what each one needs, whoever needs the team first at the top. */
export function creatorViews(input: CreatorViewsInput): CreatorView[] {
  return input.creators
    .map((creator) => creatorView(creator, input))
    .sort((a, b) => byDoNext(a.next, b.next) || b.reply.count - a.reply.count || a.creator.handle.localeCompare(b.creator.handle));
}

export function creatorView(creator: CreatorSummary, { threads, deals, now, timeZone, flags }: Omit<CreatorViewsInput, "creators">): CreatorView {
  const today = dayIn(now, timeZone);
  const theirs = threads.filter((thread) => thread.igAccountId === creator.id);
  const theirDeals = deals.filter((deal) => deal.igAccountId === creator.id);
  const openDeals = theirDeals.filter(isDealOpen);
  const replies = theirs.filter(needsYou).sort(byValueDesc);
  const closes = new Map(replies.map((thread) => [thread.id, closesAt(thread, now)]));
  const waiting = replies.flatMap((thread) => {
    const at = closes.get(thread.id) ?? null;
    return at === "closed" || thread.scamReason ? [] : [{ threadId: thread.id, name: nameOf(thread), closesAt: at }];
  });
  const late = latePayments(theirDeals, now, { invoices: flags.invoices, timeZone }).map((item) => ({ dealId: item.deal.id, name: item.deal.counterpartyName?.trim() || `@${item.deal.counterpartyHandle}`, minor: item.owedMinor, days: item.daysLate }));
  const due = flags.dealsWorkspace
    ? dueWithin(openDeals, now, 7).map((item) => ({ dealId: item.deal.id, name: item.deal.counterpartyName?.trim() || `@${item.deal.counterpartyHandle}`, what: `${shortPieceName(item.item.label)}${item.kind === "draft" ? " draft" : ""}`, at: item.at }))
    : [];
  const next = doNext({ connected: creator.connected, waiting, late, due, questions: creator.questions.length }, now);
  // The same rule once per item, so the list and the one next thing can't disagree.
  const each = { connected: true, waiting: [], late: [], due: [], questions: 0 };
  const todo: DoNext[] = [
    ...(creator.connected ? [] : [{ kind: "reconnect" } as const]),
    ...waiting.map((item) => doNext({ ...each, waiting: [item] }, now)),
    ...late.sort((a, b) => b.days - a.days || b.minor - a.minor).map((item) => doNext({ ...each, late: [item] }, now)),
    ...due.map((item) => doNext({ ...each, due: [item] }, now)),
  ].sort(byDoNext);
  const rows = owedRows({ deals: theirDeals, hints: [], now, timezone: timeZone, invoices: flags.invoices, paymentDetection: false });
  // A brand that paid in advance still has its posts to come.
  const live = goLives(theirDeals, timeZone).filter((item) => item.day >= today);
  const earned = creator.earned.at(-1)?.minor ?? 0;
  const before = creator.earned.slice(0, -1);
  const steps = setupSteps(creator.setup);
  return {
    creator,
    first: creatorFirstName(creator),
    next,
    todo,
    reply: {
      count: replies.length,
      toCheck: theirs.filter(toCheck).length,
      closed: [...closes.values()].filter((at) => at === "closed").length,
      newestAt: replies.length ? Math.max(...replies.map((thread) => thread.lastInboundAt ?? thread.lastMessageAt)) : null,
    },
    asking: replies,
    owed: owedSummary(rows, now, timeZone),
    owedRows: rows,
    openDeals,
    deals: theirDeals,
    earnedMinor: earned,
    lastMonth: before.at(-1) ?? null,
    firstMonth: before.every((item) => item.minor === 0),
    goalPct: creator.goalMinor ? Math.round((earned * 100) / creator.goalMinor) : null,
    who: lookedAfterToday(creator, today),
    live,
    // A blank handle matches no brand, so every promise still running comes back.
    promises: exclusivitiesAgainst(theirDeals, { igAccountId: creator.id, counterpartyHandle: "" }, now),
    worked: workedWith(theirDeals),
    freeFrom: freeFrom({ today, live: live.map((item) => item.day), busy: creator.busy }),
    setup: { done: steps.filter((step) => step.done).length, total: steps.length },
  };
}

/** The first phrase of a bio: "Running & strength coach in Pune 🏃 DM for…" → "Running & strength coach in Pune". */
export function bioHeadline(bio: string | null): string | null {
  const first = bio?.split(/[\n|•·,.!?]|\p{Extended_Pictographic}/u).map((part) => part.trim()).find((part) => part.length >= 3);
  if (!first) return null;
  return first.length > 60 ? `${first.slice(0, 57).trimEnd()}…` : first;
}
/** What the creator does, under the name: their bio's first phrase, else "Fitness · Pune". */
export const creatorHeadline = (creator: Pick<CreatorSummary, "bio" | "niche" | "city">): string | null =>
  bioHeadline(creator.bio) ?? ([creator.niche, creator.city].filter(Boolean).join(" · ") || null);
/** The table's second line: "Fitness · Pune", or how long someone new has been here. */
export function creatorLine(creator: Pick<CreatorSummary, "bio" | "niche" | "city" | "since">, locale: string, timeZone: string): string {
  const what = creator.niche ?? bioHeadline(creator.bio);
  const where = creator.city ?? `here since ${formatDate(creator.since, locale, timeZone, { day: "numeric", month: "short" })}`;
  return what ? `${what} · ${where}` : where.charAt(0).toUpperCase() + where.slice(1);
}

// ── The next thing, in words ─────────────────────────────────────────────

export type NextAction = { label: string; href: string } | { label: string; sheet: "ask" | "reconnect" };
export interface NextWords {
  title: string;
  sub: string;
  action: NextAction | null;
  late: boolean;
}

export interface WordsContext {
  now: number;
  locale: string;
  timeZone: string;
  money: MoneyContext;
  /** The seat can open Settings and reconnect Instagram itself. */
  canConnect: boolean;
  dealsWorkspace: boolean;
}

const accountQuery = (id: string) => `account=${encodeURIComponent(id)}`;
export const threadHref = (threadId: string, accountId: string): string => `/thread/${encodeURIComponent(threadId)}?${accountQuery(accountId)}`;
export const creatorHref = (accountId: string, tab?: string): string => `/roster/${encodeURIComponent(accountId)}${tab && tab !== "overview" ? `?tab=${tab}` : ""}`;
export const dealHref = (dealId: string, accountId: string, dealsWorkspace: boolean): string => (dealsWorkspace ? `/deals/${encodeURIComponent(dealId)}` : `/ledger?${accountQuery(accountId)}`);

/** "35 min", "5h", "4d": how long is left, spelled out under an hour. */
export function leftText(ms: number): string {
  const minutes = Math.max(1, Math.floor(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}

export function nextWords(next: DoNext, view: Pick<CreatorView, "creator" | "first" | "live" | "asking">, ctx: WordsContext): NextWords {
  const id = view.creator.id;
  switch (next.kind) {
    case "reconnect":
      return { title: "Reconnect Instagram", sub: `Only ${view.first} can sign in`, action: ctx.canConnect ? { label: "Reconnect", href: "/settings#instagram" } : { label: `Message ${view.first}`, sheet: "reconnect" }, late: true };
    case "reply_closing":
      return { title: `Reply to ${next.name}`, sub: `Closes in ${leftText(next.closesAt - ctx.now)}`, action: { label: "Open", href: threadHref(next.threadId, id) }, late: false };
    case "payment_late":
      return { title: `${next.name}'s ${formatMoneyExact(next.minor, ctx.money)} is late`, sub: `${next.days} ${pluralize(next.days, "day")} past its date`, action: { label: "Open", href: dealHref(next.dealId, id, ctx.dealsWorkspace) }, late: true };
    case "work_due": {
      const overdue = Date.parse(next.at) < ctx.now;
      return { title: `${next.what} for ${next.name}`, sub: `${overdue ? "Was due" : "Due"} ${weekdayDate(next.at, ctx.locale, ctx.timeZone)}`, action: { label: "Open", href: dealHref(next.dealId, id, ctx.dealsWorkspace) }, late: overdue };
    }
    case "reply": {
      const thread = view.asking.find((item) => item.id === next.threadId);
      const at = thread?.lastInboundAt ?? thread?.lastMessageAt;
      return { title: `Reply to ${next.name}`, sub: at ? `Wrote ${agoText(at, ctx.now, ctx.locale, ctx.timeZone)}` : "Waiting for a reply", action: { label: "Open", href: threadHref(next.threadId, id) }, late: false };
    }
    case "ask_creator":
      return { title: `Ask ${view.first} ${next.count} ${pluralize(next.count, "question")}`, sub: "Drafts are waiting for the answers", action: { label: "Write it", sheet: "ask" }, late: false };
    case "nothing": {
      const upcoming = view.live[0];
      return { title: "Nothing waiting", sub: upcoming ? `Next live ${dayLong(upcoming.day, ctx.locale)}` : "All caught up", action: null, late: false };
    }
  }
}

/** Under the reply count: what to check, then windows that closed, then how fresh the newest is. */
export function replyNote(reply: CreatorView["reply"], ctx: Pick<WordsContext, "now" | "locale" | "timeZone">): string {
  if (reply.toCheck > 0) return `${reply.toCheck} to check`;
  if (reply.closed > 0) return `${reply.closed} ${pluralize(reply.closed, "window")} closed`;
  return reply.newestAt ? `Newest ${agoText(reply.newestAt, ctx.now, ctx.locale, ctx.timeZone)}` : "Nobody waiting";
}

/** The main page's one line: "18 people are waiting for a reply. One creator is disconnected." */
export function creatorsLine(views: readonly CreatorView[]): { waiting: number; rest: string } {
  const waiting = views.reduce((sum, view) => sum + view.reply.count, 0);
  const off = views.filter((view) => !view.creator.connected).length;
  const words = ["", "One creator is", "Two creators are", "Three creators are", "Four creators are", "Five creators are"];
  return { waiting, rest: off ? `${words[off] ?? `${off} creators are`} disconnected.` : "" };
}

// ── Who's free ───────────────────────────────────────────────────────────

export const FREE_DAYS = 28;
export type SlotKind = "live" | "ask" | "clash" | "promise" | "busy";
export interface Slot extends DayRange {
  key: string;
  kind: SlotKind;
  /** On the calendar: "Lumen Skincare, 6–17 Jan". */
  label: string;
  /** In the phone's list, beside its dates: "Lumen Skincare is asking". */
  line: string;
  /** Pieces going out that day. */
  count: number;
  href: string | null;
  /** The row it's drawn on, so nothing overlaps. */
  lane: number;
}

/** A bar shorter than this shows its words beside it instead of inside. */
export const SLOT_WORDS_DAYS = 6;

/** "Only skincare brand: GlowTonic", or the clause itself when it names no category. */
export function promiseText(note: ExclusivityNote): string {
  const category = [...categoriesOf(note.exclusivity)][0];
  const brand = note.counterpartyName?.trim() || `@${note.counterpartyHandle}`;
  return category ? `Only ${category} brand: ${brand}` : `${note.exclusivity}: ${brand}`;
}

export const askName = (ask: Pick<CreatorAsk, "name" | "handle">): string => ask.name?.trim() || `@${ask.handle}`;
export const clashKey = (ask: Pick<CreatorAsk, "threadId" | "clash">): string => `${ask.threadId}:${ask.clash?.dealId ?? ""}`;

/** What a creator's next weeks hold, packed onto as few rows as fit. */
export function creatorSlots(view: Pick<CreatorView, "creator" | "live" | "promises">, window: DayRange, ctx: { locale: string; timeZone: string; dealsWorkspace: boolean; notClashes: ReadonlySet<string> }): { slots: Slot[]; lanes: number } {
  const id = view.creator.id;
  const found: Array<Omit<Slot, "lane">> = [];
  for (const note of view.promises) {
    const until = dayIn(note.endsAt, ctx.timeZone);
    found.push({ key: `promise-${note.dealId}`, kind: "promise", from: window.from, to: until, label: `${promiseText(note)}, until ${dayShort(until, ctx.locale)}`, line: promiseText(note), count: 0, href: dealHref(note.dealId, id, ctx.dealsWorkspace) });
  }
  for (const [index, range] of view.creator.busy.entries()) {
    const what = range.note?.trim() || "Not free";
    found.push({ key: `busy-${index}`, kind: "busy", from: range.from, to: range.to, label: `${what}, ${daysText(range, ctx.locale)}`, line: what, count: 0, href: null });
  }
  const days = new Map<string, GoLive[]>();
  for (const item of view.live) days.set(item.day, [...(days.get(item.day) ?? []), item]);
  for (const [day, items] of days) {
    const words = items.map((item) => `${shortPieceName(item.label)} for ${item.brand}`).join(", ");
    found.push({ key: `live-${day}`, kind: "live", from: day, to: day, label: words, line: words, count: items.length, href: items.length === 1 || ctx.dealsWorkspace ? dealHref(items[0]!.dealId, id, ctx.dealsWorkspace) : null });
  }
  for (const ask of view.creator.asks) {
    const clash = ask.clash !== null && !ctx.notClashes.has(clashKey(ask));
    found.push({ key: `ask-${ask.threadId}`, kind: clash ? "clash" : "ask", from: ask.from, to: ask.to, label: `${askName(ask)}, ${daysText(ask, ctx.locale)}`, line: clash ? `${askName(ask)} clashes with ${ask.clash!.brand}` : `${askName(ask)} is asking`, count: 0, href: threadHref(ask.threadId, id) });
  }
  const order: Record<SlotKind, number> = { promise: 0, busy: 0, live: 1, ask: 2, clash: 2 };
  const shown = found.filter((slot) => overlaps(slot, window)).sort((a, b) => order[a.kind] - order[b.kind] || a.from.localeCompare(b.from) || a.key.localeCompare(b.key));
  const rows: DayRange[][] = [];
  const slots = shown.map((slot): Slot => {
    // Words beside a short bar need room too; a day's count doesn't.
    const room: DayRange = { from: slot.from, to: slot.kind === "live" || addDays(slot.from, SLOT_WORDS_DAYS - 1) <= slot.to ? slot.to : addDays(slot.from, SLOT_WORDS_DAYS + 3) };
    let lane = rows.findIndex((taken) => !taken.some((range) => overlaps(range, room)));
    if (lane < 0) lane = rows.push([]) - 1;
    rows[lane]!.push(room);
    return { ...slot, lane };
  });
  return { slots, lanes: Math.max(1, rows.length) };
}

// ── Docky noticed ────────────────────────────────────────────────────────

export type CreatorFind =
  | { kind: "clash"; key: string; view: CreatorView; ask: CreatorAsk }
  | { kind: "no_price"; key: string; view: CreatorView; question: CreatorQuestion; what: string }
  | { kind: "questions"; key: string; view: CreatorView };

const PRICE = /^(?:price|rate|fee|charge)s?\b/i;

/** A clash, a price nobody has set, and what only a creator can answer, across every creator. */
export function creatorFinds(views: readonly CreatorView[], notClashes: ReadonlySet<string>): CreatorFind[] {
  const clashes = views.flatMap((view) => view.creator.asks.filter((ask) => ask.clash && !notClashes.has(clashKey(ask))).map((ask): CreatorFind => ({ kind: "clash", key: `clash-${clashKey(ask)}`, view, ask })));
  const prices = views.flatMap((view): CreatorFind[] => {
    const question = view.creator.questions.find((item) => PRICE.test(questionTitle(item.fact)));
    if (!question) return [];
    const title = questionTitle(question.fact);
    return [{ kind: "no_price", key: `price-${view.creator.id}`, view, question, what: title.charAt(0).toLowerCase() + title.slice(1) }];
  });
  const questions = views.filter((view) => view.creator.questions.length > 0).map((view): CreatorFind => ({ kind: "questions", key: `questions-${view.creator.id}`, view }));
  return [...clashes, ...prices, ...questions];
}

/** What Docky is asked to write when a person picks other dates for a clash. It becomes a draft to approve. */
export function otherDatesInstruction(ask: CreatorAsk, locale: string): string {
  const until = ask.clash ? dayLong(ask.clash.until, locale) : null;
  return `Say the dates they asked for don't work, and offer any time after ${until}. Don't say why and don't name another brand.`;
}

// ── The cover ────────────────────────────────────────────────────────────

export interface CoverPiece {
  key: string;
  label: string;
  format: DeliverableFormat | null;
  brand: string;
}
/** Pieces across the top of a creator's page: what's out, the newest first, then what's next. */
export function coverPieces(deals: readonly DealDto[], count = 7): CoverPiece[] {
  const pieces = deals.filter((deal) => deal.stage !== "cancelled").flatMap((deal) =>
    deal.terms.deliverables.map((item) => ({ key: `${deal.id}:${item.id}`, label: item.label, format: item.format ?? null, brand: deal.counterpartyName?.trim() || `@${deal.counterpartyHandle}`, done: isDelivered(item), at: item.postedAt ?? item.goLiveAt ?? item.dueAt ?? deal.agreedAt })));
  const out = pieces.filter((piece) => piece.done).sort((a, b) => b.at.localeCompare(a.at));
  const next = pieces.filter((piece) => !piece.done).sort((a, b) => a.at.localeCompare(b.at));
  return [...out, ...next].slice(0, count).map(({ key, label, format, brand }) => ({ key, label, format, brand }));
}

// ── Numbers and setup ────────────────────────────────────────────────────

export interface NumberTile {
  label: string;
  value: number | null;
  percent: boolean;
}
/** What brands ask for first. A missing one offers to add it. */
export function numberTiles(numbers: CreatorNumbers): NumberTile[] {
  return [
    { label: "Followers", value: numbers.followers, percent: false },
    { label: "Engagement", value: numbers.engagementPercent, percent: true },
    // Instagram answers this one; it can't be typed, so it's left out when it's missing.
    ...(numbers.avgLikes === null ? [] : [{ label: "Average likes", value: numbers.avgLikes, percent: false }]),
    { label: "Average views per reel", value: numbers.avgViews, percent: false },
  ];
}

export interface SetupWords {
  title: string;
  why: string;
  action: string;
  href: (accountId: string) => string;
  /** Opening it needs the owner: Settings answers other seats with 403. */
  owner: boolean;
}
export const SETUP_WORDS: Record<SetupStep, SetupWords> = {
  instagram: { title: "Instagram", why: "Messages come in and approved replies go out here.", action: "Reconnect", href: () => "/settings#instagram", owner: true },
  email: { title: "Email", why: "Brand emails land in the same inbox.", action: "Connect", href: () => "/settings#email", owner: true },
  voice: { title: "Writing voice", why: "Drafts sound like them.", action: "Set up", href: (id) => `/voice?${accountQuery(id)}`, owner: false },
  offers: { title: "Prices", why: "Drafts quote these, and the rate card shows them.", action: "Add prices", href: (id) => `/offers?${accountQuery(id)}`, owner: false },
  audience: { title: "Audience numbers", why: "Brands ask for followers, views, engagement and top cities.", action: "Add", href: (id) => `/about-you?${accountQuery(id)}#audience`, owner: false },
  terms: { title: "Usual terms", why: "Usage, revisions, advance and payment days, for every quote.", action: "Add", href: (id) => `/about-you?${accountQuery(id)}#terms`, owner: false },
  payment: { title: "Payment details", why: "So invoices say where to pay.", action: "Add", href: () => "/settings#business", owner: true },
};

// ── The weekly update ────────────────────────────────────────────────────

export const UPDATE_DAYS = 7;

/** The last seven days, from the records. Money counts when it arrived, whichever way it was recorded. */
export function weeklyInput(view: CreatorView, ledger: readonly DemoLedgerEntry[], options: { amounts: boolean; language: UpdateLanguage }, ctx: Pick<WordsContext, "now" | "locale" | "timeZone" | "money">): WeeklyUpdateInput {
  const since = ctx.now - UPDATE_DAYS * 86_400_000;
  const inWeek = (at: number) => at >= since && at <= ctx.now;
  const sales = ledger.filter((entry) => entry.igAccountId === view.creator.id && inWeek(entry.closedAt));
  const known = new Set(sales.map((entry) => entry.dealId).filter(Boolean));
  // The ledger held here is this month's; early in a month the week reaches into the one before.
  const earlier = view.deals.filter((deal) => deal.stage === "paid" && deal.paidAt && inWeek(Date.parse(deal.paidAt)) && !known.has(deal.id) && dayIn(deal.paidAt, ctx.timeZone).slice(0, 7) !== dayIn(ctx.now, ctx.timeZone).slice(0, 7));
  const biggest = view.asking.find((thread) => !thread.scamReason && (thread.estValueMaxMinor ?? 0) > 0) ?? null;
  return {
    name: view.first,
    received: [
      ...earlier.map((deal) => ({ brand: deal.counterpartyName?.trim() || `@${deal.counterpartyHandle}`, minor: deal.paidMinor ?? deal.amountMinor })),
      ...sales.map((entry) => ({ brand: entry.counterpartyName?.trim() || `@${entry.handle}`, minor: entry.amountMinor })),
    ],
    late: view.todo.flatMap((item) => (item.kind === "payment_late" ? [{ brand: item.name, minor: item.minor, days: item.days }] : [])),
    fromThem: view.todo.flatMap((item) => (item.kind === "work_due" ? [{ what: `${item.what} for ${item.name}`, day: weekdayDate(item.at, ctx.locale, ctx.timeZone) }] : [])),
    asking: { count: view.reply.count, biggest: biggest ? { name: nameOf(biggest), minMinor: biggest.estValueMinMinor, maxMinor: biggest.estValueMaxMinor } : null },
    amounts: options.amounts,
    language: options.language,
    money: ctx.money,
  };
}
