import { dealMoneyFact, formatMoneyExact, hasNoMetrics, isInvoiceLate, isStoryDeliverable, metricsLine, latestReview, pieceStage, type PieceStage, type DealDeliverable, type DealDto, type DealMoneyFact, type DealTerms, type InvoiceDto, type MoneyContext } from "@dealdock/core";
import { dayKey, formatDate, pluralize } from "./format";

/**
 * The deal page's words (no React): chips, facts, the money line and what was agreed, in the Deals design
 * guide's wording (sheets 06, 08, 09 and 10). Rules live in @dealdock/core; these only say them.
 */

const DAY = 86_400_000;

/** Calendar days from `now` to `at` in the zone: positive ahead, negative behind. */
export function daysFrom(at: string | number, now: number, timeZone: string): number {
  return Math.round((Date.parse(dayKey(at, timeZone)) - Date.parse(dayKey(now, timeZone))) / DAY);
}

/** "Sat 19": weekday and day of the month. */
export function weekdayDay(at: string | number, locale: string, timeZone: string): string {
  return formatDate(at, locale, timeZone, { weekday: "short", day: "numeric" }).replace(",", "");
}

/** "Sat 19 Dec": weekday, day and month. */
export function weekdayDate(at: string | number, locale: string, timeZone: string): string {
  return formatDate(at, locale, timeZone, { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
}

/** "Sat 19 Dec, 6 pm". A day picked without a time is kept as noon, so noon reads as the day alone: never a time nobody chose. */
export function weekdayDateTime(at: string | number, locale: string, timeZone: string): string {
  const time = formatDate(at, locale, timeZone, { hour: "numeric", minute: "2-digit" }).replace(":00", "").toLowerCase();
  return /^12\s?(?:pm)?$/.test(time) ? weekdayDate(at, locale, timeZone) : `${weekdayDate(at, locale, timeZone)}, ${time}`;
}

/** What a date chip says: "before Sat 19", "by Fri 18", "on Mon 21", "6 days late". */
export function dateChipWords(at: string, now: number, timeZone: string, kind: "before" | "by" | "late" | "on", locale = "en-IN"): string {
  if (kind === "late") {
    const days = Math.max(0, -daysFrom(at, now, timeZone));
    return days === 0 ? "late today" : `${days} ${pluralize(days, "day")} late`;
  }
  return `${kind} ${weekdayDay(at, locale, timeZone)}`;
}

/** "in 3 days", "tomorrow", "today", "2 days ago". */
export function inDaysWords(at: string | number, now: number, timeZone: string): string {
  const days = daysFrom(at, now, timeZone);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

export interface PieceFact {
  text: string;
  /** Amber only when something needs you: no limit agreed, over the limit, late. */
  tone: "neutral" | "waiting";
  icon: "deadline" | "revision" | "collab" | "late";
}

const revisionWords = (n: number) => `${n} ${pluralize(n, "revision")}`;

/** The facts line under a piece's title (08 · B2). Reels and posts only for revisions. */
export function pieceFacts(item: DealDeliverable, deal: DealDto, timeZone: string, now = Date.now(), locale = "en-IN"): PieceFact[] {
  const facts: PieceFact[] = [];
  const { terms } = deal;
  if (item.dueAt && !item.done) facts.push({ text: `Contract deadline ${weekdayDate(item.dueAt, locale, timeZone)}`, tone: "neutral", icon: "deadline" });
  const used = item.revisionsUsed ?? 0;
  const rounds = (deal.reviews ?? []).filter((link) => link.deliverableId === item.id && link.status !== "revoked").length;
  if (!isStoryDeliverable(item.label) && (used > 0 || rounds > 0 || terms.revisionsUnlimited || terms.revisionsIncluded !== null)) {
    if (terms.revisionsUnlimited) facts.push({ text: `${revisionWords(used)} used · no limit`, tone: "neutral", icon: "revision" });
    else if (terms.revisionsIncluded === null) facts.push({ text: `${revisionWords(used)} used · none agreed`, tone: "waiting", icon: "revision" });
    else if (used >= terms.revisionsIncluded) facts.push({ text: `Round ${used + 1} of ${terms.revisionsIncluded} agreed`, tone: "waiting", icon: "revision" });
    else facts.push({ text: `${used} of ${terms.revisionsIncluded} revisions used`, tone: "neutral", icon: "revision" });
  }
  if (terms.collabWith) facts.push({ text: `Collab post with ${terms.collabWith}`, tone: "neutral", icon: "collab" });
  const draftLate = item.draftDueAt && pieceStage(deal, item) === "to_make" ? -daysFrom(item.draftDueAt, now, timeZone) : 0;
  if (draftLate > 0) facts.push({ text: `Draft ${draftLate} ${pluralize(draftLate, "day")} late`, tone: "waiting", icon: "late" });
  return facts;
}

/** The facts as plain strings (for tests and screen readers). */
export function pieceFactsWords(item: DealDeliverable, deal: DealDto, timeZone: string, now = Date.now(), locale = "en-IN"): string[] {
  return pieceFacts(item, deal, timeZone, now, locale).map((fact) => fact.text);
}

/* ── The money fact (09 · A) ───────────────────────────────────────────── */

export interface MoneyWordsContext {
  now: number;
  timeZone: string;
  money: MoneyContext;
  locale?: string;
  /** Flag invoices. Off: the words never mention an invoice. */
  invoices?: boolean;
}

const rupees = (minor: number, ctx: MoneyWordsContext) => formatMoneyExact(minor, ctx.money);

/** What the pieces still to do are called in "Balance ₹66,080 after the reels". */
function afterWords(deal: DealDto): string {
  const left = deal.terms.deliverables.filter((item) => !item.done && item.status !== "posted" && item.status !== "results");
  if (left.length > 0 && left.every((item) => /\breels?\b/i.test(item.label))) return "the reels";
  if (left.length > 0 && left.every((item) => isStoryDeliverable(item.label))) return "the stories";
  return "the work";
}

/** The big figure and what it's "of": "₹28,320" "paid of ₹94,400". */
export function moneyHeadline(fact: DealMoneyFact, ctx: MoneyWordsContext): { amountMinor: number | null; text: string; of: string } {
  switch (fact.state) {
    case "no_fee": return { amountMinor: null, text: "No fee", of: "" };
    case "paid": return { amountMinor: fact.paidMinor, text: rupees(fact.paidMinor, ctx), of: "paid in full" };
    case "cancelled": return { amountMinor: fact.paidMinor, text: rupees(fact.paidMinor, ctx), of: fact.owedMinor > 0 ? `paid of ${rupees(fact.paidMinor + fact.owedMinor, ctx)}` : "paid · kept" };
    default: return { amountMinor: fact.paidMinor, text: rupees(fact.paidMinor, ctx), of: `paid of ${rupees(fact.totalMinor, ctx)}` };
  }
}

/** The line under the money bar (09 · A1 to A10). `dockyLooksPaid` only changes the chip, never the figures. */
export interface MoneySentencePart {
  text: string;
  tone: "plain" | "strong" | "money" | "waiting";
}

/**
 * The money section in one sentence (06 · 5): what's paid of the whole, then what the rest is waiting for. Emerald only
 * on money that arrived; amber only on what's late. `looksPaid` adds Docky's guess, which stays a guess.
 */
export function moneySentence(fact: DealMoneyFact, deal: DealDto, ctx: MoneyWordsContext, looksPaid = false): MoneySentencePart[] {
  const locale = ctx.locale ?? "en-IN";
  const plain = (text: string): MoneySentencePart => ({ text, tone: "plain" });
  const strong = (minor: number): MoneySentencePart => ({ text: rupees(minor, ctx), tone: "strong" });
  if (fact.state === "cancelled" && fact.lateMinor > 0) return [{ text: moneyLineWords(fact, deal, ctx), tone: "waiting" }, plain(". You kept the invoice open when you cancelled.")];
  if (fact.state === "no_fee" || fact.state === "cancelled" || (fact.state === "nothing_invoiced" && fact.paidMinor === 0)) return [plain(`${moneyLineWords(fact, deal, ctx)}.`)];
  if (fact.state === "paid") return [{ text: rupees(fact.paidMinor, ctx), tone: "money" }, plain(` is paid in full. ${moneyLineWords(fact, deal, ctx)}.`)];
  const paid: MoneySentencePart[] = fact.paidMinor > 0 ? [{ text: rupees(fact.paidMinor, ctx), tone: "money" }, plain(` of ${rupees(fact.totalMinor, ctx)} is paid. `)] : [plain(`Nothing of ${rupees(fact.totalMinor, ctx)} is paid yet. `)];
  const guess = looksPaid ? ", and Docky thinks it arrived" : "";
  if (fact.state === "nothing_invoiced") return [...paid, plain("The "), strong(fact.notInvoicedMinor), plain(ctx.invoices === false ? " left isn\u2019t paid yet." : " left isn\u2019t invoiced yet.")];
  const due = fact.nextDue?.dueAt ?? null;
  if (fact.state === "late") {
    const days = due ? Math.max(1, -daysFrom(due, ctx.now, ctx.timeZone)) : 1;
    return [...paid, { text: `${rupees(fact.lateMinor, ctx)} is ${days} ${pluralize(days, "day")} late`, tone: "waiting" }, plain(`${guess}.`)];
  }
  const what = fact.nextDue?.kind === "advance" ? " advance" : fact.nextDue?.kind === "balance" ? " balance" : "";
  const when = due ? (fact.state === "part_paid" ? ` was due ${weekdayDate(due, locale, ctx.timeZone)}` : ` is due ${weekdayDate(due, locale, ctx.timeZone)}`) : " is still owed";
  return [...paid, plain("The "), strong(fact.owedMinor), plain(`${what}${when}${guess}.`)];
}

export function moneyLineWords(fact: DealMoneyFact, deal: DealDto, ctx: MoneyWordsContext): string {
  const locale = ctx.locale ?? "en-IN";
  const due = fact.nextDue?.dueAt ?? null;
  const dueDay = due ? weekdayDate(due, locale, ctx.timeZone) : null;
  switch (fact.state) {
    case "no_fee": return ctx.invoices === false ? "Gifted or barter · no fee" : "Gifted or barter · nothing to invoice";
    case "paid": return `${rupees(fact.bankMinor, ctx)} reached you${fact.tdsMinor > 0 ? ` · ${rupees(fact.tdsMinor, ctx)} TDS held` : ""}`;
    case "cancelled": {
      if (fact.owedMinor > 0) {
        const kept = (deal.invoices ?? []).filter((invoice) => invoice.status === "issued").map((invoice) => invoice.number).join(", ");
        const days = fact.lateMinor > 0 && due ? Math.max(1, -daysFrom(due, ctx.now, ctx.timeZone)) : 0;
        return `${rupees(fact.owedMinor, ctx)} still owed on ${kept}${days ? ` · ${days} ${pluralize(days, "day")} late` : dueDay ? ` · due ${dueDay}` : ""}`;
      }
      const voided = (deal.invoices ?? []).filter((invoice) => invoice.status === "void");
      return fact.voidedMinor > 0 ? `${rupees(fact.voidedMinor, ctx)} voided · ${voided.map((invoice) => invoice.number).join(", ")}` : fact.paidMinor > 0 ? `${rupees(fact.paidMinor, ctx)} arrived before it was cancelled` : ctx.invoices === false ? "Nothing was paid" : "Nothing was invoiced";
    }
    case "late": {
      const days = due ? Math.max(1, -daysFrom(due, ctx.now, ctx.timeZone)) : 1;
      return `${rupees(fact.lateMinor, ctx)} · ${days} ${pluralize(days, "day")} late`;
    }
    case "part_paid": return `${rupees(fact.owedMinor, ctx)} still owed${dueDay ? ` · was due ${dueDay}` : ""}`;
    case "invoiced": {
      if (fact.paidMinor === 0 && fact.nextDue?.kind === "advance") return `${rupees(fact.owedMinor, ctx)} advance due ${dueDay ?? "soon"}`;
      return `${rupees(fact.owedMinor, ctx)} owed${dueDay ? ` · due ${dueDay}` : ""}`;
    }
    case "nothing_invoiced": {
      if (fact.paidMinor > 0) return `Balance ${rupees(fact.notInvoicedMinor, ctx)} after ${afterWords(deal)}`;
      const advance = deal.terms.advancePercent;
      const waiting = ctx.invoices === false ? "not paid yet" : "not invoiced yet";
      if (advance) return `Advance ${rupees(Math.round((fact.notInvoicedMinor * advance) / 100), ctx)} ${waiting}`;
      return `${rupees(fact.notInvoicedMinor, ctx)} ${waiting}`;
    }
  }
}

/** The part of the invoiced balance that arrived: "₹30,000 of the balance arrived." (09 · A7). */
export function partArrivedWords(invoice: InvoiceDto, ctx: MoneyWordsContext): string | null {
  if (invoice.status !== "issued" || invoice.paidGrossMinor <= 0) return null;
  const name = invoice.kind === "balance" ? "the balance" : invoice.kind === "advance" ? "the advance" : "the invoice";
  return `${rupees(invoice.paidGrossMinor, ctx)} of ${name} arrived.`;
}

export function moneyFactOf(deal: DealDto, now: number, taxPercent: number): DealMoneyFact {
  return dealMoneyFact(deal, now, taxPercent);
}

/* ── What was agreed (10 · A) ──────────────────────────────────────────── */

export type OpenTerm = "usage" | "exclusivity" | "revisions";

/** A term that isn't agreed: no usage, no exclusivity, no revision limit. Nothing guesses a value. */
export function openTerms(terms: DealTerms): OpenTerm[] {
  const open: OpenTerm[] = [];
  if (!terms.usage) open.push("usage");
  if (!terms.exclusivity) open.push("exclusivity");
  if (terms.revisionsIncluded === null && !terms.revisionsUnlimited) open.push("revisions");
  return open;
}

export interface AgreedWords {
  fee: string;
  payment: string;
  pieces: string;
  results: string;
  postAs: string;
  /** Terms agreed on top, in the order they were added. */
  extras: Array<{ id: OpenTerm; label: string; value: string }>;
}

/** The five terms every deal has, and the agreed extras. */
export function agreedWords(deal: DealDto, ctx: MoneyWordsContext, taxPercent: number, resultsDefaultDays = 7): AgreedWords {
  const { terms } = deal;
  const locale = ctx.locale ?? "en-IN";
  const tax = taxPercent > 0 ? ` + ${taxPercent}% GST` : "";
  const fee = deal.amountMinor > 0 ? `${rupees(deal.amountMinor, ctx)}${tax}` : "No fee";
  const advance = terms.advancePercent;
  const days = terms.paymentDays;
  const payment = advance && days ? `${advance}% advance, rest in ${days} ${pluralize(days, "day")}`
    : advance ? `${advance}% advance`
    : days ? `${days} ${pluralize(days, "day")} after invoice`
    : "Not agreed";
  const names = deal.terms.deliverables.map((item) => item.label.replace(/^(?:1|one|a|an)\s+/i, ""));
  const pieces = names.length === 0 ? "None listed" : names.join(", ");
  const resultsDays = terms.resultsDueDays ?? resultsDefaultDays;
  const results = `${resultsDays} ${pluralize(resultsDays, "day")} after each post`;
  const postAs = terms.collabWith ? `Collab with ${terms.collabWith}` : "On your profile";
  const extras: AgreedWords["extras"] = [];
  if (terms.usage) {
    const ends = terms.usageEndsAt ? ` · ends ${weekdayDate(terms.usageEndsAt, locale, ctx.timeZone)}` : "";
    const fee = terms.usageFeeMinor ? ` · extra ${rupees(terms.usageFeeMinor, ctx)}` : "";
    extras.push({ id: "usage", label: "Usage rights", value: `${terms.usage}${ends}${fee}` });
  }
  if (terms.exclusivity) {
    const until = terms.exclusivityEndsAt ? ` until ${weekdayDate(terms.exclusivityEndsAt, locale, ctx.timeZone)}` : "";
    extras.push({ id: "exclusivity", label: "Exclusivity", value: `${terms.exclusivity}${until}` });
  }
  if (terms.revisionsUnlimited) extras.push({ id: "revisions", label: "Revisions", value: "No limit" });
  else if (terms.revisionsIncluded !== null) extras.push({ id: "revisions", label: "Revisions", value: `${terms.revisionsIncluded} ${pluralize(terms.revisionsIncluded, "round")} per reel` });
  return { fee, payment, pieces, results, postAs, extras };
}

/** What an exclusivity would keep the creator from, in the deal's own words: race events for a run, else brand work. */
export function exclusivityKind(deal: Pick<DealDto, "title" | "counterpartyName">): "race events" | "brand work" {
  return /\b(race|run|running|marathon)\b/i.test(`${deal.title} ${deal.counterpartyName ?? ""}`) ? "race events" : "brand work";
}

const QUESTION: Record<OpenTerm, string> = {
  usage: "Will you run the {pieces} as ads, and for how long?",
  exclusivity: "Should I skip other {kind} for a while? If so, how long?",
  revisions: "How many rounds of changes per {piece}?",
};

/** One message that asks about every open term, for the creator to copy and send themselves. */
export function askAboutTerms(open: readonly OpenTerm[], deal: DealDto, contact: string | null): string {
  if (open.length === 0) return "";
  const pieces = deal.terms.deliverables.filter((item) => !item.done);
  const reels = pieces.length > 0 && pieces.every((item) => /\breels?\b/i.test(item.label));
  const next = pieces.find((item) => item.label.trim()) ?? deal.terms.deliverables[0];
  const lead = next ? `Before ${next.label.replace(/^(?:1|one|a|an)\s+/i, "").replace(/^(?=(?:reel|story|post|carousel|video|short)$)/i, "the ").replace(/^the \w+$/i, (words) => words.toLowerCase())} goes live` : "Before we go further";
  const lines = open.map((id, index) => `${index + 1}. ${QUESTION[id].replace("{pieces}", reels ? "reels" : "pieces").replace("{piece}", reels ? "reel" : "piece").replace("{kind}", exclusivityKind(deal))}`);
  const hello = contact ? `Hi ${contact}!` : "Hi!";
  return `${hello} ${lead}, could we confirm ${open.length === 1 ? "one thing" : open.length === 2 ? "two things" : "three things"}?\n${lines.join("\n")}\nThanks!`;
}

/** Riya, from the brand's last answer on a review link, until the creator types a name. */
export function contactNameOf(deal: Pick<DealDto, "terms" | "reviews">): string | null {
  const typed = deal.terms.contactName?.trim();
  if (typed) return typed;
  const decided = [...(deal.reviews ?? [])].filter((link) => link.decidedBy).sort((a, b) => Date.parse(b.decidedAt ?? b.createdAt) - Date.parse(a.decidedAt ?? a.createdAt))[0];
  return decided?.decidedBy?.trim().split(/\s+/)[0] ?? null;
}

/** The round a piece is in with the brand: the number of links shared, never counting revoked ones. */
export function reviewRound(deal: Pick<DealDto, "reviews">, pieceId: string): number {
  return (deal.reviews ?? []).filter((link) => link.deliverableId === pieceId && link.status !== "revoked").length;
}


/* ── The pieces, in short (06 · 1 and 07) ──────────────────────────────── */

/** "Reel 2" and "Story 1" stay; "Stage session" and "45-minute session" read "Session". */
export function shortPieceName(label: string): string {
  const text = label.trim().replace(/^(?:1|one|a|an)\s+/i, "");
  const numbered = /^(reel|story|post|carousel|video|short)s?\s*(\d+)?/i.exec(text);
  if (numbered) return `${numbered[1]!.charAt(0).toUpperCase()}${numbered[1]!.slice(1).toLowerCase()}${numbered[2] ? ` ${numbered[2]}` : ""}`;
  const words = text.split(/\s+/);
  const last = words[words.length - 1] ?? text;
  return words.length > 1 ? `${last.charAt(0).toUpperCase()}${last.slice(1)}` : text.charAt(0).toUpperCase() + text.slice(1);
}

/** A piece that hadn't gone live when its deal was cancelled (08 · A8): it reads "Dropped" and asks for nothing. */
export function dropped(deal: Pick<DealDto, "stage">, stage: PieceStage): boolean {
  return deal.stage === "cancelled" && stage !== "live" && stage !== "done";
}

/** The kind a piece's label names: "2 stories" is a story, "Reel 1 · Stage highlights" a reel; a session names none. */
export function labelKind(label: string): string {
  const word = (/^\s*(?:\d+\s+|one\s+|an?\s+)?(reel|stor(?:y|ies)|post|carousel|video|short)s?\b/i.exec(label)?.[1] ?? "").toLowerCase();
  return word.startsWith("stor") ? "story" : word;
}

/** How a piece's stage reads in one or two words: "Draft by Tue 8", "With the brand", "Ready · Sat 19", "Live · results due Fri", "Done". */
export function pieceStateWords(deal: DealDto, item: DealDeliverable, now: number, ctx: { timeZone: string; locale?: string }): { text: string; tone: "neutral" | "waiting" | "review" | "info" | "ink" } {
  const locale = ctx.locale ?? "en-IN";
  const stage: PieceStage = pieceStage(deal, item);
  const review = latestReview(deal, item.id);
  const day = (at: string) => weekdayDay(at, locale, ctx.timeZone);
  if (dropped(deal, stage)) return { text: "Dropped · deal cancelled", tone: "neutral" };
  switch (stage) {
    case "done": return { text: "Done", tone: "neutral" };
    case "live": {
      const due = item.postedAt ? new Date(Date.parse(item.postedAt) + (deal.terms.resultsDueDays ?? 7) * DAY).toISOString() : null;
      return { text: due ? `Live · results due ${day(due).split(" ")[0]}` : "Live", tone: "ink" };
    }
    case "ready_to_post": return { text: item.goLiveAt ? `Ready · ${day(item.goLiveAt)}` : "Ready to post", tone: "info" };
    case "with_brand":
      if (review?.status === "changes") return { text: `Changes asked${review.decisionNote ? " · 1 note" : ""}`, tone: "waiting" };
      return { text: item.goLiveAt ? `With the brand · live ${day(item.goLiveAt)}` : "With the brand", tone: "review" };
    default: {
      const late = item.draftDueAt ? -daysFrom(item.draftDueAt, now, ctx.timeZone) : 0;
      if (late > 0) return { text: `Draft ${late} ${pluralize(late, "day")} late`, tone: "waiting" };
      return { text: item.draftDueAt ? `Draft by ${day(item.draftDueAt)}` : "To make", tone: "neutral" };
    }
  }
}

/** The "Next post" fact (06 · 1): which piece goes live next, when, and what stands in its way. */
export function nextPostWords(deal: DealDto, now: number, ctx: { timeZone: string; locale?: string }): { pieceId: string; title: string; sub: string; tone: "neutral" | "waiting" } | null {
  // A cancelled deal posts nothing more, whatever its dates said.
  if (deal.stage === "cancelled") return null;
  const locale = ctx.locale ?? "en-IN";
  const open = deal.terms.deliverables
    .filter((item) => !item.done && item.status !== "posted" && item.status !== "results")
    .map((item) => ({ item, at: item.goLiveAt ?? item.dueAt }))
    .filter((entry): entry is { item: DealDeliverable; at: string } => Boolean(entry.at))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const next = open[0];
  if (!next) return null;
  const { item, at } = next;
  const stage = pieceStage(deal, item);
  const when = inDaysWords(at, now, ctx.timeZone);
  const name = shortPieceName(item.label);
  const status = stage === "with_brand"
    ? (latestReview(deal, item.id)?.status === "changes" ? { text: "changes asked", tone: "waiting" as const } : { text: item.status === "approval" ? "not approved yet" : "waiting for approval", tone: "waiting" as const })
    : stage === "ready_to_post" ? { text: item.approvedAt ? `approved ${weekdayDay(item.approvedAt, locale, ctx.timeZone)}` : "approved", tone: "neutral" as const }
    : item.draftDueAt && stage === "to_make" ? { text: `draft due ${weekdayDay(item.draftDueAt, locale, ctx.timeZone)}`, tone: "neutral" as const }
    : { text: "", tone: "neutral" as const };
  const title = item.goLiveAt ? `${name} · ${weekdayDateTime(item.goLiveAt, locale, ctx.timeZone)}` : `${name} · ${weekdayDate(at, locale, ctx.timeZone)}`;
  return { pieceId: item.id, title, sub: [when, status.text].filter(Boolean).join(" · "), tone: status.tone };
}

/* ── Pieces in a sentence (06 · 3) and the message that carries a piece's results (08 · F) ── */

export interface PieceSentence {
  pieceId: string;
  /** Said in bold: "Reel 2", "The stage session". */
  name: string;
  /** The rest: "is with Riya for round 2." */
  rest: string;
}

/** "Reel 2 is with Riya for round 2. Reel 1 is live, with results due Friday. The stage session is done." */
export function piecesSummary(deal: DealDto, now: number, ctx: { timeZone: string; locale?: string }): PieceSentence[] {
  const locale = ctx.locale ?? "en-IN";
  const who = contactNameOf(deal) ?? "the brand";
  const day = (at: string) => weekdayDay(at, locale, ctx.timeZone);
  const order: Record<PieceStage, number> = { to_make: 0, with_brand: 0, ready_to_post: 0, live: 1, done: 2 };
  return [...deal.terms.deliverables]
    .map((item) => ({ item, stage: pieceStage(deal, item) }))
    .sort((a, b) => order[a.stage] - order[b.stage] || Date.parse(a.item.goLiveAt ?? a.item.dueAt ?? "9999-01-01") - Date.parse(b.item.goLiveAt ?? b.item.dueAt ?? "9999-01-01"))
    .map(({ item, stage }): PieceSentence => {
      const short = shortPieceName(item.label);
      const named = /^(?:reel|story|post|carousel|video|short) ?\d*$/i.test(short);
      const name = named ? short : `The ${item.label.trim().toLowerCase()}`;
      const review = latestReview(deal, item.id);
      // "The 2 stories are live", "Reel is done".
      const many = Number(/^\s*(\d+)\s/.exec(item.label)?.[1] ?? 1) > 1;
      const is = many ? "are" : "is";
      let rest: string;
      if (dropped(deal, stage)) return { pieceId: item.id, name, rest: `${many ? "were" : "was"} dropped when the deal was cancelled.` };
      switch (stage) {
        case "done": rest = `${is} done.`; break;
        case "live": {
          const due = item.postedAt ? new Date(Date.parse(item.postedAt) + (deal.terms.resultsDueDays ?? 7) * DAY).toISOString() : null;
          rest = due && item.status !== "results" ? `${is} live, with results due ${new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: ctx.timeZone }).format(new Date(due))}.` : `${is} live.`;
          break;
        }
        case "ready_to_post": rest = item.goLiveAt ? `${is} ready to post ${day(item.goLiveAt)}.` : `${is} ready to post.`; break;
        case "with_brand": rest = review?.status === "changes" ? `${many ? "have" : "has"} changes asked by ${who}.` : `${is} with ${who} for round ${Math.max(1, reviewRound(deal, item.id))}.`; break;
        default: {
          const late = item.draftDueAt ? -daysFrom(item.draftDueAt, now, ctx.timeZone) : 0;
          rest = late > 0 ? `${is} still to make, ${late} ${pluralize(late, "day")} late.` : item.draftDueAt ? `${is} still to make, due ${day(item.draftDueAt)}.` : `${is} still to make.`;
        }
      }
      return { pieceId: item.id, name, rest };
    });
}

/** "Copy results" for one piece (08 · F): a short message to the brand with the post's link and its numbers. DealDock never sends it. */
export function pieceResultsText(deal: DealDto, item: DealDeliverable, ctx: { timeZone: string; locale?: string }): string {
  const locale = ctx.locale ?? "en-IN";
  const who = contactNameOf(deal);
  const posted = item.postedAt ? ` (posted ${weekdayDate(item.postedAt, locale, ctx.timeZone)})` : "";
  const lines = [`Hi${who ? ` ${who}` : ""}! Here are the results for ${shortPieceName(item.label)}${posted}.`];
  if (item.postUrl) lines.push(item.postUrl);
  if (item.metrics && !hasNoMetrics(item.metrics)) lines.push(`${metricsLine(item.metrics, locale)}${item.metricsAt ? ` (as of ${weekdayDate(item.metricsAt, locale, ctx.timeZone)})` : ""}.`);
  lines.push("Thank you for working with me. I'd love to do more together.");
  return lines.join("\n");
}

/* ── Invoice rows, the totals line and Mark paid (09 · B, C and E) ─────── */

export type InvoiceRowState = "issued" | "soon" | "late" | "looks_paid" | "part_paid" | "paid" | "void";

export interface InvoiceRowWords {
  state: InvoiceRowState;
  /** "Balance · 70%". */
  title: string;
  /** "DM-2026-27-003 · issued Mon 14 Dec". */
  sub: string;
  /** The plain line on the right: "Due Tue 29 Dec · in 13 days", or "₹36,080 still owed". */
  line: string | null;
  /** A coloured chip: "Paid Tue 1 Dec", "4 days late", "Looks paid · check Docky", "Void". */
  chip: { text: string; tone: "neutral" | "waiting" | "money" | "docky" } | null;
  /** A smaller line under it: "₹60,480 arrived · ₹5,600 TDS", "Reminded Fri 18". */
  note: string | null;
  /** The next step as a link under the line: "Draft a nudge" (due soon) or "Draft a reminder" (late). */
  nudge: "Draft a nudge" | "Draft a reminder" | null;
  struck: boolean;
}

/** One invoice row's words, in the nine states of 09 · B. `looksPaid` is Docky's guess; it never changes the figures. */
export function invoiceRowWords(invoice: InvoiceDto, deal: Pick<DealDto, "amountMinor">, ctx: MoneyWordsContext, looksPaid = false): InvoiceRowWords {
  const locale = ctx.locale ?? "en-IN";
  const day = (at: string) => weekdayDate(at, locale, ctx.timeZone);
  const short = (at: string) => weekdayDay(at, locale, ctx.timeZone);
  const kind = invoice.kind === "advance" ? "Advance" : invoice.kind === "balance" ? "Balance" : "Full invoice";
  const percent = invoice.kind !== "full" && deal.amountMinor > 0 ? ` · ${Math.round((invoice.subtotalMinor / deal.amountMinor) * 100)}%` : "";
  const title = `${kind}${percent}`;
  const issued = `${invoice.number} · issued ${day(invoice.issuedAt)}`;
  const reminded = invoice.lastRemindedAt ? `Reminded ${short(invoice.lastRemindedAt)}` : null;
  const base = { title, line: null, chip: null, note: null, nudge: null, struck: false } as const;

  if (invoice.status === "void") {
    return { ...base, state: "void", sub: `${invoice.number} · voided ${invoice.voidedAt ? day(invoice.voidedAt) : ""}`.trim(), chip: { text: "Void", tone: "neutral" }, struck: true };
  }
  if (invoice.status === "paid") {
    const paidAt = invoice.paidAt ?? invoice.payments.at(-1)?.paidAt ?? null;
    const tds = invoice.tdsMinor ?? 0;
    return { ...base, state: "paid", sub: issued, chip: { text: `Paid${paidAt ? ` ${day(paidAt)}` : ""}`, tone: "money" }, note: tds > 0 ? `${rupees(invoice.receivedMinor ?? 0, ctx)} arrived · ${rupees(tds, ctx)} TDS` : null };
  }
  const remaining = Math.max(0, invoice.totalMinor - invoice.paidGrossMinor);
  const late = isInvoiceLate(invoice, ctx.now);
  const lateDays = late ? Math.max(1, -daysFrom(invoice.dueAt, ctx.now, ctx.timeZone)) : 0;
  const lateChip = late ? { text: `${lateDays} ${pluralize(lateDays, "day")} late`, tone: "waiting" as const } : null;
  if (invoice.paidGrossMinor > 0) {
    const last = invoice.payments.at(-1);
    return { ...base, state: "part_paid", sub: `${invoice.number} · ${rupees(invoice.paidGrossMinor, ctx)} arrived${last ? ` ${day(last.paidAt)}` : ""}`, line: `${rupees(remaining, ctx)} still owed`, chip: lateChip, note: reminded, nudge: late ? "Draft a reminder" : null };
  }
  if (late) {
    return { ...base, state: "late", sub: `${invoice.number} · was due ${day(invoice.dueAt)}`, chip: lateChip, note: reminded, nudge: "Draft a reminder" };
  }
  const days = daysFrom(invoice.dueAt, ctx.now, ctx.timeZone);
  const due = `Due ${day(invoice.dueAt)}`;
  if (looksPaid) return { ...base, state: "looks_paid", sub: issued, line: due, chip: { text: "Looks paid · check Docky", tone: "docky" }, note: reminded };
  if (days <= 3) return { ...base, state: "soon", sub: issued, line: `${due} · ${inDaysWords(invoice.dueAt, ctx.now, ctx.timeZone)}`, note: reminded, nudge: "Draft a nudge" };
  return { ...base, state: "issued", sub: issued, line: `${due} · ${inDaysWords(invoice.dueAt, ctx.now, ctx.timeZone)}`, note: reminded };
}

export interface TotalsCell { label: string; minor: number; sub: string; tone?: "money" }

/** The four figures under the invoices (09 · C): what the deal is worth with tax, TDS held, what reached the bank, what counts as revenue. */
export function totalsLine(deal: DealDto, fact: DealMoneyFact, ctx: MoneyWordsContext, taxPercent: number): TotalsCell[] | null {
  if (fact.paidMinor <= 0 && fact.revenueMinor <= 0) return null;
  const locale = ctx.locale ?? "en-IN";
  const payments = (deal.invoices ?? []).flatMap((invoice) => invoice.payments ?? []).sort((a, b) => Date.parse(a.paidAt) - Date.parse(b.paidAt));
  // Paid without an invoice: the deal's own paid day is the only payment there is.
  const paidDays = payments.length ? payments.map((payment) => payment.paidAt) : deal.paidAt ? [deal.paidAt] : [];
  const days = [...new Set(paidDays.map((at) => weekdayDate(at, locale, ctx.timeZone)))];
  const month = (at: string) => new Intl.DateTimeFormat(locale, { month: "long", timeZone: ctx.timeZone }).format(new Date(at));
  const byMonth = new Map<string, number>();
  for (const payment of payments) byMonth.set(month(payment.paidAt), (byMonth.get(month(payment.paidAt)) ?? 0) + payment.revenueMinor);
  const months = [...byMonth.entries()];
  const fee = deal.amountMinor;
  const taxMinor = Math.max(0, fact.totalMinor - fee);
  const heldPercent = fact.revenueMinor > 0 ? Math.round((fact.tdsMinor * 100) / fact.revenueMinor) : 0;
  return [
    { label: "Deal", minor: fact.totalMinor, sub: taxPercent > 0 && taxMinor > 0 ? `${rupees(fee, ctx)} fee + ${rupees(taxMinor, ctx)} GST` : taxPercent === 0 ? "No GST: you're not registered" : `${rupees(fee, ctx)} fee` },
    { label: "TDS they held", minor: fact.tdsMinor, sub: fact.tdsMinor > 0 ? `${heldPercent > 0 ? `${heldPercent}% · ` : ""}claim it when you file` : "None held" },
    { label: "Reached your bank", minor: fact.bankMinor, sub: days.length === 0 ? "Nothing yet" : days.length <= 2 ? days.join(" and ") : `${days[0]} to ${days.at(-1)}` },
    { label: "Counted as revenue", minor: fact.revenueMinor, tone: "money", sub: months.length <= 1 ? `${months[0]?.[0] ?? month(deal.paidAt ?? new Date(ctx.now).toISOString())} · fee only` : months.map(([name, minor]) => `${name.slice(0, 3)} ${rupees(minor, ctx)}`).join(" · ") },
  ];
}

export type MarkPaidCheck =
  | { kind: "empty" }
  | { kind: "match"; text: string; remainingMinor: number }
  | { kind: "short"; text: string; shortMinor: number; remainingMinor: number }
  | { kind: "over"; text: string; overMinor: number; remainingMinor: number };

/** What a payment does to an invoice, or to a fee that never had one (08 · A): it covers it, falls short (so part or write-off), or is more than it asks. */
export function markPaidCheck(invoice: Pick<InvoiceDto, "totalMinor" | "paidGrossMinor">, receivedMinor: number | null, tdsMinor: number | null, ctx: MoneyWordsContext, what: "invoice" | "fee" = "invoice"): MarkPaidCheck {
  const remaining = Math.max(0, invoice.totalMinor - invoice.paidGrossMinor);
  const gross = (receivedMinor ?? 0) + (tdsMinor ?? 0);
  if (receivedMinor === null || gross <= 0) return { kind: "empty" };
  const parts = tdsMinor && tdsMinor > 0 ? `${rupees(receivedMinor, ctx)} + ${rupees(tdsMinor, ctx)} TDS` : null;
  const rest = invoice.paidGrossMinor > 0 ? `the rest of the ${what}` : `the whole ${what}`;
  if (gross === remaining) return { kind: "match", text: `${parts ? `${parts} = ` : ""}${rupees(gross, ctx)}, ${rest}`, remainingMinor: remaining };
  if (gross < remaining) return { kind: "short", text: `${rupees(gross, ctx)} arrived. ${rupees(remaining - gross, ctx)} is still owed`, shortMinor: remaining - gross, remainingMinor: remaining };
  return { kind: "over", text: `${parts ?? rupees(gross, ctx)} is ${rupees(gross - remaining, ctx)} more than ${what === "invoice" ? "this invoice" : "the fee"}`, overMinor: gross - remaining, remainingMinor: remaining };
}

export type ReminderTone = "gentle" | "firm" | "final";

/** The payment reminder (08 · C): written for the person to send, never sent by DealDock. It names the invoice, the amount and the due date. */
export function reminderText(deal: DealDto, invoice: Pick<InvoiceDto, "number" | "totalMinor" | "paidGrossMinor" | "dueAt">, tone: ReminderTone, ctx: MoneyWordsContext): string {
  const locale = ctx.locale ?? "en-IN";
  const who = contactNameOf(deal);
  const owed = rupees(Math.max(0, invoice.totalMinor - invoice.paidGrossMinor), ctx);
  const due = weekdayDate(invoice.dueAt, locale, ctx.timeZone);
  const daysLate = Math.max(0, Math.floor((ctx.now - Date.parse(invoice.dueAt)) / 86_400_000));
  const late = Date.parse(invoice.dueAt) < ctx.now;
  const hello = `Hi${who ? ` ${who}` : ""}`;
  const number = invoice.number ?? "";
  const lateWords = daysLate > 0 ? ` and is now ${daysLate} ${daysLate === 1 ? "day" : "days"} late` : "";
  if (tone === "gentle") return `${hello}! A quick nudge on invoice ${number} for ${owed}, which ${late ? "was" : "is"} due on ${due}. Thanks so much!`;
  if (tone === "firm") return `${hello}, invoice ${number} for ${owed} ${late ? "was" : "is"} due on ${due}${lateWords}. Could you share when it'll be paid?`;
  const by = weekdayDate(new Date(ctx.now + 7 * 86_400_000).toISOString(), locale, ctx.timeZone);
  return `${hello}, invoice ${number} for ${owed} ${late ? "was" : "is"} due on ${due}${lateWords}. Please clear it by ${by}, or let me know what's holding it up.`;
}
