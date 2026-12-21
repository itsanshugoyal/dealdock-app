import { z } from "zod";
import type { DealDeliverable, DealDto, DeliverableFormat, ExclusivityNote, PaymentDetails } from "./api-types";
import { dayIn, DayKey, addDays, mondayOn, overlaps, askWindow, type DayRange } from "./calendar-days";
import type { CreatorKnowledge } from "./creator-knowledge";
import { deliverablesText, type DealReadExtract } from "./deal-read";
import { isDelivered } from "./deal-work";
import { dealRevenueMinor } from "./deals";
import type { InstagramProfile } from "./instagram-profile";
import { formatMoneyCompact, formatMoneyExact, type CurrencyCode, type MoneyContext } from "./money";

/**
 * Creators (flag creatorPages): the rules behind the main page, a creator's
 * page, and what brands see of them (flags brandPage and brandShortlist).
 * Pure, so the API, the web and the demo store agree. Days are calendar days
 * ("YYYY-MM-DD") in the workspace's time zone.
 */

// ── Clashes ──────────────────────────────────────────────────────────────

/** What brands sell, by the words they and an exclusivity clause use for it. */
const CATEGORIES: ReadonlyArray<[string, string]> = [
  ["skincare", "skin ?care|serums?|moisturi[sz]ers?|sunscreens?|face ?wash|face creams?"],
  ["makeup", "make-?up|cosmetics?|lipsticks?|kajal"],
  ["haircare", "hair ?care|shampoos?|hair oils?"],
  ["fitness gear", "sportswear|activewear|athleisure|running shoes?|gym ?wear"],
  ["nutrition", "protein|supplements?|nutrition|whey|vitamins?"],
  ["tea and coffee", "teas?|coffees?|chai"],
  ["food", "spices?|masalas?|snacks?|meal kits?|cookware|kadai"],
  ["fashion", "fashion|clothing|apparel|ethnic ?wear|sarees?"],
  ["jewellery", "jewell?ery"],
  ["finance", "fintech|trading|mutual funds?|credit cards?|insurance|loans?|banks?"],
  ["travel", "hotels?|resorts?|airlines?|travel|homestays?"],
  ["tech", "smartphones?|laptops?|earbuds?|headphones?|smartwatch(?:es)?|gadgets?"],
  ["edtech", "ed-?tech|online courses?|learning apps?"],
  ["gaming", "gaming|fantasy (?:sports|cricket)|rummy|betting"],
  ["alcohol", "alcohol|beers?|whisk(?:e)?ys?|wines?|gin"],
];
const COMMON = new Set(["other", "brand", "brands", "only", "exclusive", "exclusivity", "with", "from", "same", "category", "months", "month", "days", "weeks", "competitor", "competitors", "competing", "products", "product", "until", "their", "these", "this", "that", "your", "none", "similar", "work", "deal", "deals"]);
const wordsIn = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** The categories a clause or a message is about: "No other skincare brands" → skincare. */
export function categoriesOf(text: string): Set<string> {
  return new Set(CATEGORIES.filter(([, words]) => new RegExp(`(?<![\\p{L}])(?:${words})(?![\\p{L}])`, "iu").test(text)).map(([name]) => name));
}

function sharesCategory(exclusivity: string, ask: string): boolean {
  const promised = categoriesOf(exclusivity);
  if (promised.size > 0) return [...categoriesOf(ask)].some((name) => promised.has(name));
  // A clause outside the list still counts by its own words ("No other yoga mats").
  const said = new Set(wordsIn(ask));
  return wordsIn(exclusivity).some((word) => word.length > 3 && !COMMON.has(word) && said.has(word));
}

export interface CreatorClash {
  dealId: string;
  /** Who the creator promised: "GlowTonic". */
  brand: string;
  /** "No other skincare brands" */
  exclusivity: string;
  /** The last day of the promise. */
  until: string;
}

/**
 * An ask clashes with a promise when they share days and a category. Without a
 * category in common there is no warning: a false alarm costs a deal.
 */
export function clashFor(ask: DayRange & { text: string }, exclusivities: readonly ExclusivityNote[], timeZone: string): CreatorClash | null {
  for (const note of exclusivities) {
    const until = dayIn(note.endsAt, timeZone);
    if (ask.from > until || !sharesCategory(note.exclusivity, ask.text)) continue;
    return { dealId: note.dealId, brand: note.counterpartyName ?? note.counterpartyHandle, exclusivity: note.exclusivity, until };
  }
  return null;
}

// ── Asks, questions and what's booked ────────────────────────────────────

/** A brand asking for days that can be drawn on a calendar. */
export interface CreatorAsk extends DayRange {
  threadId: string;
  handle: string;
  name: string | null;
  /** "2 reels + 3 stories"; null when the message names none. */
  what: string | null;
  /** The brand's own words for when: "the first week of next month". */
  when: string;
  askedAt: string;
  clash: CreatorClash | null;
}

/** Docky's read of a message as a calendar ask, or null when it names no days. */
export function askFrom(input: {
  threadId: string;
  handle: string;
  name: string | null;
  read: Pick<DealReadExtract, "dates" | "deliverables">;
  /** The whole message: the clash check looks for the brand's category in it. */
  text: string;
  askedAt: Date | string | number;
  exclusivities: readonly ExclusivityNote[];
  timeZone: string;
}): CreatorAsk | null {
  for (const date of input.read.dates) {
    const window = askWindow(date.text, input.askedAt, input.timeZone);
    if (!window) continue;
    return {
      threadId: input.threadId,
      handle: input.handle,
      name: input.name,
      ...window,
      what: input.read.deliverables.length ? deliverablesText(input.read.deliverables) : null,
      when: date.text,
      askedAt: new Date(input.askedAt).toISOString(),
      clash: clashFor({ ...window, text: input.text }, input.exclusivities, input.timeZone),
    };
  }
  return null;
}

/** A fact a waiting draft needs that only the creator knows. */
export interface CreatorQuestion {
  threadId: string;
  handle: string;
  name: string | null;
  /** As the draft wrote it: "your price for a 3-reel series". */
  fact: string;
  askedAt: string;
}

/** Facts worth asking the creator; a "check …" note is for whoever sends the reply. */
export const isQuestion = (fact: string): boolean => fact.trim().length > 0 && !/^check\b/i.test(fact.trim());

const bare = (fact: string) => fact.trim().replace(/[.?\s]+$/, "").replace(/^(?:your|the creator['’]?s)\s+/i, "");
const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "your price for a reel" → "Price for a reel" (a line in a list). */
export const questionTitle = (fact: string): string => upper(bare(fact));

/** "your price for a reel" → "What's your price for a reel?" (a line in the message). */
export function questionText(fact: string): string {
  const clean = fact.trim().replace(/[.?\s]+$/, "");
  const able = /^(?:whether|if)\s+you\s+(can|are|have|will|would|could)\b\s*(.*)$/i.exec(clean);
  if (able) return `${upper(able[1]!.toLowerCase())} you ${able[2]}?`;
  if (/^(?:whether|if)\s+you\b/i.test(clean)) return `${clean.replace(/^(?:whether|if)\s+you/i, "Do you")}?`;
  if (/^(?:what|when|where|which|who|how|can|are|is|do|does|will)\b/i.test(clean)) return `${upper(clean)}?`;
  if (/^(?:an?|the)\s+(?:link|copy|photo|picture|pdf)\b/i.test(clean)) return `Can you send me ${clean}?`;
  return `What's your ${bare(clean)}?`;
}

/** A piece of work that goes out on a day. */
export interface GoLive {
  day: string;
  dealId: string;
  pieceId: string;
  /** "Reel 2" */
  label: string;
  format: DeliverableFormat | null;
  brand: string;
  dealTitle: string;
}

type DealWork = Pick<DealDto, "id" | "title" | "stage" | "terms" | "counterpartyName" | "counterpartyHandle">;
const brandOf = (deal: Pick<DealDto, "counterpartyName" | "counterpartyHandle">) => deal.counterpartyName ?? deal.counterpartyHandle;

/** What is booked to go out and when, soonest first. Delivered pieces and cancelled deals are done with. */
export function goLives(deals: readonly DealWork[], timeZone: string): GoLive[] {
  return deals
    .filter((deal) => deal.stage !== "cancelled")
    .flatMap((deal) =>
      deal.terms.deliverables
        .filter((item) => item.goLiveAt && !isDelivered(item))
        .map((item) => ({ day: dayIn(item.goLiveAt!, timeZone), dealId: deal.id, pieceId: item.id, label: item.label, format: item.format ?? null, brand: brandOf(deal), dealTitle: deal.title })),
    )
    .sort((a, b) => a.day.localeCompare(b.day) || a.dealId.localeCompare(b.dealId));
}

/**
 * The first day a brand could book: today when nothing goes out and nothing is
 * blocked for the next seven days, else the first Monday whose whole week is
 * clear. Never before `notBefore`. Null when half a year has no clear week.
 */
export function freeFrom(input: { today: string; live: readonly string[]; busy: readonly DayRange[]; notBefore?: string | null }): string | null {
  const start = input.notBefore && input.notBefore > input.today ? input.notBefore : input.today;
  const clear = (week: DayRange) => !input.live.some((day) => day >= week.from && day <= week.to) && !input.busy.some((range) => overlaps(range, week));
  const monday = mondayOn(start);
  // Seven days, not "the rest of the week": on a Sunday that would be one free day.
  if (clear({ from: start, to: addDays(start, 6) })) return start;
  for (let week = 1; week <= 26; week += 1) {
    const from = addDays(monday, week * 7);
    if (clear({ from, to: addDays(from, 6) })) return from;
  }
  return null;
}

/** A brand this creator was paid by. */
export interface CreatorWorked {
  name: string;
  handle: string;
  deals: number;
  earnedMinor: number;
  lastAt: string;
}

/** Brands that paid, the most recent first. Only these can be named on a public page. */
export function workedWith(deals: readonly DealDto[]): CreatorWorked[] {
  const brands = new Map<string, CreatorWorked>();
  for (const deal of deals) {
    const earnedMinor = deal.stage === "paid" ? dealRevenueMinor(deal) : deal.paidMinor ?? 0;
    if (deal.dealType !== "brand" || deal.stage === "cancelled" || earnedMinor <= 0) continue;
    const name = brandOf(deal).trim();
    const lastAt = deal.paidAt ?? deal.updatedAt;
    const known = brands.get(name.toLowerCase());
    brands.set(name.toLowerCase(), known
      ? { ...known, deals: known.deals + 1, earnedMinor: known.earnedMinor + earnedMinor, lastAt: lastAt > known.lastAt ? lastAt : known.lastAt }
      : { name, handle: deal.counterpartyHandle, deals: 1, earnedMinor, lastAt });
  }
  return [...brands.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt) || a.name.localeCompare(b.name));
}

/** A live post recorded on a deal, by its public link. */
export interface CreatorPost {
  key: string;
  dealId: string;
  label: string;
  format: DeliverableFormat | null;
  url: string;
  brand: string;
  title: string;
  postedAt: string | null;
}

export const postKey = (dealId: string, item: Pick<DealDeliverable, "id">): string => `${dealId}:${item.id}`;

/** Posts that are out, newest first. Instagram's pictures aren't stored, so a post is its link and what it was. */
export function creatorPosts(deals: readonly DealWork[]): CreatorPost[] {
  return deals
    .filter((deal) => deal.stage !== "cancelled")
    .flatMap((deal) =>
      deal.terms.deliverables
        .filter((item) => item.postUrl)
        .map((item) => ({ key: postKey(deal.id, item), dealId: deal.id, label: item.label, format: item.format ?? null, url: item.postUrl!, brand: brandOf(deal), title: deal.title, postedAt: item.postedAt ?? null })),
    )
    .sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? "") || a.key.localeCompare(b.key));
}

// ── The team ─────────────────────────────────────────────────────────────

export interface CreatorPerson {
  seatId: string;
  name: string;
}
export interface CreatorCover extends CreatorPerson, DayRange {}

/** Who looks after a creator today: the person covering while their dates run, else the usual one. A label, never a permission. */
export function lookedAfterToday(input: { lookedAfterBy: CreatorPerson | null; cover: CreatorCover | null }, today: string): (CreatorPerson & { covering: boolean }) | null {
  const { cover, lookedAfterBy } = input;
  if (cover && cover.from <= today && today <= cover.to) return { seatId: cover.seatId, name: cover.name, covering: true };
  return lookedAfterBy ? { ...lookedAfterBy, covering: false } : null;
}

const SeatId = z.string().min(1).max(64);
/** PUT /creators/:id — what is sent changes; what isn't stays. */
export const CreatorPatchSchema = z
  .object({
    goalMinor: z.number().int().positive().safe().nullable().optional(),
    lookedAfterBySeatId: SeatId.nullable().optional(),
    cover: z.object({ seatId: SeatId, from: DayKey, to: DayKey }).strict().refine((value) => value.from <= value.to, "The cover ends before it starts").nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Nothing to change");
export type CreatorPatch = z.infer<typeof CreatorPatchSchema>;

export const CREATOR_NOTE_MAX = 1000;
export const CreatorNoteRequestSchema = z.object({ body: z.string().trim().min(1).max(CREATOR_NOTE_MAX), idempotencyKey: z.string().min(8).max(100) }).strict();
export type CreatorNoteRequest = z.infer<typeof CreatorNoteRequestSchema>;
/** A note for the team. Never given to Docky, never shown to a brand. */
export interface CreatorNoteDto {
  id: string;
  body: string;
  createdAt: string;
  author: CreatorPerson | null;
  /** Written by the seat asking. */
  mine: boolean;
}
export interface CreatorNotesResponse {
  igAccountId: string;
  notes: CreatorNoteDto[];
}

// ── GET /creators ────────────────────────────────────────────────────────

/** What drafts and brands need from a creator, and what's still missing. */
export interface CreatorSetup {
  instagram: boolean;
  email: boolean;
  voice: boolean;
  offers: number;
  /** Of followers, average views, engagement and top cities. Null while About you is off. */
  audienceMissing: number | null;
  /** Of usage, revisions, advance and payment days. Null while About you is off. */
  termsMissing: number | null;
  /** UPI, bank or a payment link for invoices. Null while invoices are off. */
  payment: boolean | null;
}

export interface CreatorNumbers {
  followers: number | null;
  engagementPercent: number | null;
  avgLikes: number | null;
  avgViews: number | null;
  /** When Instagram was last read; null when the numbers were typed. */
  checkedAt: string | null;
}

export interface CreatorSummary {
  id: string;
  handle: string;
  /** From the Instagram profile (flag instagramProfileSync); null shows the handle. */
  name: string | null;
  connected: boolean;
  /** When they joined this workspace. */
  since: string;
  niche: string | null;
  city: string | null;
  bio: string | null;
  numbers: CreatorNumbers;
  goalMinor: number | null;
  /** This month and the five before it, oldest first. */
  earned: Array<{ month: string; minor: number }>;
  lookedAfterBy: CreatorPerson | null;
  /** Absent once its last day has passed. */
  cover: CreatorCover | null;
  questions: CreatorQuestion[];
  asks: CreatorAsk[];
  busy: Array<DayRange & { note: string | null }>;
  wontDo: string[];
  setup: CreatorSetup;
  rateCardToken: string | null;
}
export interface CreatorsResponse {
  /** Creators the plan includes. */
  limit: number;
  creators: CreatorSummary[];
}

/** The numbers brands ask for: what the creator typed in About you, filled from their Instagram profile. */
export function creatorNumbers(audience: CreatorKnowledge["audience"] | null, profile: InstagramProfile | null): CreatorNumbers {
  return {
    followers: audience?.followers ?? profile?.followers ?? null,
    engagementPercent: audience?.engagementPercent ?? profile?.engagementPercent ?? null,
    avgLikes: profile?.avgLikes ?? null,
    avgViews: audience?.avgViews ?? null,
    checkedAt: profile?.fetchedAt ?? null,
  };
}

/** The facts brands ask about an audience, and the terms every quote needs: what "Add 2" counts. */
export function audienceMissing(numbers: CreatorNumbers, topCities: readonly string[]): number {
  return [numbers.followers, numbers.avgViews, numbers.engagementPercent, topCities.length || null].filter((value) => value === null).length;
}
export function termsMissing(defaults: { usageIncluded: string | null; revisionsIncluded: number | null; advancePercent: number | null; paymentDays: number | null }): number {
  return [defaults.usageIncluded, defaults.revisionsIncluded, defaults.advancePercent, defaults.paymentDays].filter((value) => value === null).length;
}

/** Whether an invoice can say where to pay: UPI, a bank account or a payment link. */
export const hasPaymentDetails = (payment: Partial<PaymentDetails> | null | undefined): boolean => Boolean(payment && (payment.upiId || payment.accountNumber || payment.iban || payment.paymentLink));

export const SETUP_STEPS = ["instagram", "email", "voice", "offers", "audience", "terms", "payment"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];
export interface SetupState {
  id: SetupStep;
  done: boolean;
  missing: number;
}

/** Each step that applies here, and whether it's done. */
export function setupSteps(setup: CreatorSetup): SetupState[] {
  const counted = (id: SetupStep, missing: number | null): SetupState[] => (missing === null ? [] : [{ id, done: missing === 0, missing }]);
  return [
    { id: "instagram", done: setup.instagram, missing: 0 },
    { id: "email", done: setup.email, missing: 0 },
    { id: "voice", done: setup.voice, missing: 0 },
    { id: "offers", done: setup.offers > 0, missing: 0 },
    ...counted("audience", setup.audienceMissing),
    ...counted("terms", setup.termsMissing),
    ...(setup.payment === null ? [] : [{ id: "payment" as const, done: setup.payment, missing: 0 }]),
  ];
}

// ── The one next thing ───────────────────────────────────────────────────

export type DoNext =
  | { kind: "reconnect" }
  | { kind: "reply_closing"; threadId: string; name: string; closesAt: number }
  | { kind: "payment_late"; dealId: string; name: string; minor: number; days: number }
  | { kind: "work_due"; dealId: string; name: string; what: string; at: string }
  | { kind: "reply"; threadId: string; name: string }
  | { kind: "ask_creator"; count: number }
  | { kind: "nothing" };

export interface DoNextInput {
  connected: boolean;
  /** People waiting for a reply that can still be sent, with when Instagram's window closes (null: no limit, as in email). */
  waiting: ReadonlyArray<{ threadId: string; name: string; closesAt: number | null }>;
  late: ReadonlyArray<{ dealId: string; name: string; minor: number; days: number }>;
  due: ReadonlyArray<{ dealId: string; name: string; what: string; at: string }>;
  questions: number;
}

/** A reply window this close comes before money and work. */
const CLOSING_MS = 86_400_000;

/** One creator's most useful next step: the account, the closest deadline, late money, work due, then whoever waits. */
export function doNext(input: DoNextInput, now: number): DoNext {
  if (!input.connected) return { kind: "reconnect" };
  const closing = input.waiting
    .flatMap((item) => (item.closesAt !== null && item.closesAt > now ? [{ ...item, closesAt: item.closesAt }] : []))
    .sort((a, b) => a.closesAt - b.closesAt)[0];
  if (closing && closing.closesAt - now <= CLOSING_MS) return { kind: "reply_closing", ...closing };
  const late = [...input.late].sort((a, b) => b.days - a.days || b.minor - a.minor)[0];
  if (late) return { kind: "payment_late", ...late };
  const due = [...input.due].sort((a, b) => a.at.localeCompare(b.at))[0];
  if (due) return { kind: "work_due", ...due };
  const reply = closing ?? input.waiting[0];
  if (reply) return { kind: "reply", threadId: reply.threadId, name: reply.name };
  return input.questions > 0 ? { kind: "ask_creator", count: input.questions } : { kind: "nothing" };
}

const DO_NEXT_RANK: Record<DoNext["kind"], number> = { reconnect: 0, reply_closing: 1, payment_late: 2, work_due: 3, reply: 4, ask_creator: 5, nothing: 6 };
/** Who needs the team first: a lost connection, then the closest deadline, then the rest in the order above. */
export function byDoNext(a: DoNext, b: DoNext): number {
  if (a.kind === "reply_closing" && b.kind === "reply_closing") return a.closesAt - b.closesAt;
  return DO_NEXT_RANK[a.kind] - DO_NEXT_RANK[b.kind];
}

// ── Words a person copies and sends ──────────────────────────────────────

/** "Diya Mehra" → "Diya"; a creator without a name goes by their handle. */
export const creatorFirstName = (creator: Pick<CreatorSummary, "name" | "handle">): string => creator.name?.trim().split(/\s+/)[0] || `@${creator.handle}`;

const asker = (question: CreatorQuestion) => question.name ?? `@${question.handle}`;

/**
 * One message with everything only the creator can answer, so they aren't asked
 * three times. Copied or opened in WhatsApp by a person; DealDock sends nothing.
 */
export function creatorMessage(input: { name: string; questions: readonly CreatorQuestion[]; extra?: string | null }): string {
  const { questions } = input;
  const extra = input.extra?.trim() || null;
  if (questions.length === 0) return [`Hi ${input.name}!`, ...(extra ? [extra] : [])].join(" ");
  const askers = [...new Set(questions.map(asker))];
  const opening =
    questions.length === 1
      ? `Hi ${input.name}! One quick thing for ${askers[0]}:`
      : `Hi ${input.name}! ${questions.length} quick things for ${askers.length === 1 ? askers[0] : `${askers.length} people waiting`}:`;
  const lines =
    questions.length === 1
      ? [questionText(questions[0]!.fact)]
      : questions.map((item, index) => `${index + 1}. ${questionText(item.fact)}${askers.length > 1 ? ` (${asker(item)})` : ""}`);
  return [opening, lines.join("\n"), ...(extra ? [extra] : [])].join("\n\n");
}

export type UpdateLanguage = "en" | "hinglish";

export interface WeeklyUpdateInput {
  name: string;
  /** Money that arrived in the week. */
  received: ReadonlyArray<{ brand: string; minor: number }>;
  late: ReadonlyArray<{ brand: string; minor: number; days: number }>;
  /** What the creator owes in the next 7 days, with the day in words: "Sat 19 Dec". */
  fromThem: ReadonlyArray<{ what: string; day: string }>;
  asking: { count: number; biggest: { name: string; minMinor: number | null; maxMinor: number | null } | null };
  amounts: boolean;
  language: UpdateLanguage;
  money: MoneyContext;
}

const listed = (items: readonly string[], and: string) => (items.length <= 1 ? items[0] ?? "" : `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`);

/** The creator's week from the records: money in, what's late, what's theirs to do, who's asking. No cut and no tax figures. */
export function weeklyUpdate(input: WeeklyUpdateInput): string {
  const hi = input.language === "hinglish";
  const and = hi ? "aur" : "and";
  const exact = (minor: number) => formatMoneyExact(minor, input.money);
  const received = input.received.map((item) => (!input.amounts ? item.brand : hi ? `${item.brand} se ${exact(item.minor)}` : `${exact(item.minor)} from ${item.brand}`));
  const late = input.late.map((item) => `${item.brand}${input.amounts ? `, ${exact(item.minor)}` : ""}, ${item.days} ${hi ? "din" : item.days === 1 ? "day" : "days"} late`);
  const owed = input.fromThem.map((item) => `${item.what} (${item.day})`);
  const { biggest, count } = input.asking;
  const size = !biggest || !input.amounts || biggest.maxMinor === null ? null
    : biggest.minMinor !== null && biggest.minMinor !== biggest.maxMinor ? `${formatMoneyCompact(biggest.minMinor, input.money)}–${formatMoneyCompact(biggest.maxMinor, input.money)}`
    : formatMoneyCompact(biggest.maxMinor, input.money);
  const asking = hi
    ? count === 0 ? "abhi koi reply ka wait nahi kar raha" : `${count} log${biggest ? `. Sabse bada ${biggest.name}${size ? `, ${size}` : ""}` : ""}`
    : count === 0 ? "nobody is waiting for a reply" : `${count === 1 ? "1 person" : `${count} people`}${biggest ? `, with ${biggest.name} the biggest${size ? ` at ${size}` : ""}` : ""}`;
  return [
    hi ? `Hi ${input.name}! Is hafte ka update:` : `Hi ${input.name}! Your week:`,
    [
      received.length ? `${hi ? "Aaya" : "In"}: ${listed(received, and)}.` : hi ? "Aaya: is hafte kuch nahi." : "In: nothing new this week.",
      ...(late.length ? [`${hi ? "Late hai" : "Late"}: ${late.join("; ")}.`] : []),
    ].join("\n"),
    owed.length ? `${hi ? "Aapse chahiye" : "From you"}: ${listed(owed, and)}.` : hi ? "Aapse chahiye: agle 7 din kuch nahi." : "From you: nothing in the next 7 days.",
    `${hi ? "Pooch rahe hain" : "Asking"}: ${asking}.`,
  ].join("\n\n");
}

// ── What brands see: the public link's new parts (flag brandPage) ─────────

export const BRAND_PAGE_POSTS = 6;
/** Nothing shows until it's picked. Amounts are never among the choices. */
export const BrandPageSchema = z
  .object({
    /** Posts picked, by postKey. */
    posts: z.array(z.string().trim().min(3).max(160)).max(BRAND_PAGE_POSTS),
    freeDates: z.boolean(),
    /** Brands picked, by name: only ones that paid ever show. */
    brands: z.array(z.string().trim().min(1).max(120)).max(12),
  })
  .strict();
export type BrandPage = z.infer<typeof BrandPageSchema>;
export const EMPTY_BRAND_PAGE: BrandPage = { posts: [], freeDates: false, brands: [] };
export function parseBrandPage(stored: unknown): BrandPage {
  const parsed = BrandPageSchema.safeParse(stored);
  return parsed.success ? parsed.data : EMPTY_BRAND_PAGE;
}
export interface BrandPageResponse {
  igAccountId: string;
  page: BrandPage;
}

/** The parts of a public page a brand sees: no amounts, no reasons, no other creators. */
export interface PublicBrandPage {
  niche: string | null;
  city: string | null;
  posts: Array<{ label: string; format: DeliverableFormat | null; url: string; brand: string }>;
  /** The first free day, or null when it isn't shown. */
  freeFrom: string | null;
  brands: string[];
}

/** What was picked and is still true: a post that is out, a brand that paid. */
export function publicBrandPage(input: { page: BrandPage; deals: readonly DealDto[]; busy: readonly DayRange[]; niche: string | null; city: string | null; today: string; timeZone: string }): PublicBrandPage {
  const posts = new Map(creatorPosts(input.deals).map((post) => [post.key, post]));
  const brands = new Map(workedWith(input.deals).map((brand) => [brand.name.toLowerCase(), brand.name]));
  return {
    niche: input.niche,
    city: input.city,
    posts: input.page.posts.flatMap((key) => {
      const post = posts.get(key);
      return post ? [{ label: post.label, format: post.format, url: post.url, brand: post.brand }] : [];
    }),
    freeFrom: input.page.freeDates ? freeFrom({ today: input.today, live: goLives(input.deals, input.timeZone).map((item) => item.day), busy: input.busy }) : null,
    brands: input.page.brands.flatMap((name) => {
      const brand = brands.get(name.trim().toLowerCase());
      return brand ? [brand] : [];
    }),
  };
}

// ── Shortlist for a brand (flag brandShortlist) ──────────────────────────

/** Long enough for a slow brand, short enough not to linger. */
export const SHORTLIST_DAYS = 30;
export const SHORTLIST_MAX = 5;
export const ShortlistRequestSchema = z
  .object({
    brandName: z.string().trim().min(1).max(80),
    note: z.string().trim().max(200).nullable(),
    creators: z
      .array(z.object({ igAccountId: z.string().min(1).max(64), freeFrom: DayKey.nullable() }).strict())
      .min(1)
      .max(SHORTLIST_MAX)
      .refine((list) => new Set(list.map((item) => item.igAccountId)).size === list.length, "Each creator once"),
    showPrices: z.boolean(),
    showNumbers: z.boolean(),
    threadId: z.string().min(1).max(64).nullable(),
  })
  .strict();
export type ShortlistRequest = z.infer<typeof ShortlistRequestSchema>;

export interface ShortlistDto extends ShortlistRequest {
  id: string;
  token: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}
export interface ShortlistsResponse {
  shortlists: ShortlistDto[];
}

export interface PublicShortlistCreator {
  handle: string;
  niche: string | null;
  city: string | null;
  /** Only when the link shows numbers and this creator shares theirs. */
  followers: number | null;
  engagementPercent: number | null;
  freeFrom: string | null;
  /** Null: price on request. Before GST. */
  offers: Array<{ name: string; priceMinMinor: number | null; priceMaxMinor: number | null }> | null;
}
/** GET /public/shortlists/:token — public data only: never why someone isn't free, never another brand. */
export interface PublicShortlist {
  brandName: string;
  note: string | null;
  /** The workspace it came from. */
  from: string;
  createdAt: string;
  currencyCode: CurrencyCode;
  locale: string;
  timeZone: string;
  creators: PublicShortlistCreator[];
}

/** A shortlist link works while it's on and before it runs out. */
export const isShortlistLive = (row: { revokedAt: Date | string | null; expiresAt: Date | string }, now: Date | number): boolean => row.revokedAt === null && new Date(row.expiresAt).getTime() > new Date(now).getTime();

/** The line a shortlist adds to a draft; a person still approves the reply. */
export const shortlistLine = (count: number, url: string): string => `${count === 1 ? "Here's a creator" : `Here are ${count} creators`} who could work for this, with prices and dates: ${url}`;
