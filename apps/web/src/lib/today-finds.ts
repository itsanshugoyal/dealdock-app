import {
  brandAnswers, dealOwedMinor, dealProgress, deliverableStageText, isDealOpen, isStoryDeliverable, matchReasonText, nextUp, paymentSignal, planInvoicePayment, resultsDue,
  RESULTS_AFTER_DAYS, STORY_RESULTS_AFTER_DAYS, usageReminderDue,
  type DealDeliverable, type DealDto, type InvoiceDto, type InvoiceKind, type PaymentHintDto, type PostSuggestionDto, type ReviewLinkDto,
} from "@dealdock/core";
import { shortPieceName } from "./deal-words";
import { openInvoice } from "./deals";
import { brandOf } from "./today-deals";
import { displayName, pluralize } from "./format";
import type { DemoThread } from "./types";

/**
 * Docky's finds on Today (14 Dec audit §4b–§4d, digest list chosen 16 Dec),
 * no React: what he noticed that one tap can settle, in the order money
 * moves first, with what applying each one changes. Every find keeps the
 * confirmation it has elsewhere: a deal is recorded in its sheet, a payment
 * is marked in the Mark paid sheet, a post is a yes or a no. Nothing here
 * sends a message.
 */

export type ReadyFind =
  /** A conversation that looks agreed or paid: Record opens its deal sheet. */
  | { kind: "agreed"; key: string; thread: DemoThread; amountMinor: number | null; paid: boolean }
  /** A message that reads like a payment on an open deal (flag paymentDetection). */
  | { kind: "payment"; key: string; hint: PaymentHintDto; deal: DealDto; invoice: InvoiceDto | null }
  /** A post that looks like a deliverable (flag postDetection). */
  | { kind: "post"; key: string; suggestion: PostSuggestionDto; deal: DealDto; item: DealDeliverable }
  /** A brand's answer on an approval link (flag brandReview): it already moved the deliverable. */
  | { kind: "brand"; key: string; deal: DealDto; item: DealDeliverable; link: ReviewLinkDto }
  /** An invoice the terms say to create: the advance, the balance or the whole fee (flags dealsWorkspace and invoices). */
  | { kind: "invoice"; key: string; deal: DealDto; invoiceKind: InvoiceKind }
  /** Usage rights ending. */
  | { kind: "usage"; key: string; deal: DealDto }
  /** Posts whose results are due. */
  | { kind: "results"; key: string; deal: DealDto; due: DealDeliverable[] };

export type FindKind = ReadyFind["kind"];

/** Already done, nothing left to answer: a brand's yes on an approval link. It's told once and goes with "Got it", or once it's opened. */
export function isNews(find: ReadyFind): boolean {
  return find.kind === "brand" && find.link.status === "approved";
}

/** A conversation that reads as agreed or paid, for an "agreed" find: still open, in the inbox, never a likely scam. */
export function looksAgreed(thread: Pick<DemoThread, "routedTo" | "hasDealSignal" | "state" | "scamReason">): boolean {
  return thread.routedTo === "inbox" && Boolean(thread.hasDealSignal) && thread.state !== "closed" && !thread.scamReason;
}

/** The invoice a payment hint's Mark paid settles: the one the amount matched, else the deal's open one. */
export function hintInvoice(hint: Pick<PaymentHintDto, "invoiceId">, deal: Pick<DealDto, "invoices">): InvoiceDto | null {
  return (hint.invoiceId ? deal.invoices?.find((entry) => entry.id === hint.invoiceId) : null) ?? openInvoice(deal) ?? null;
}

/**
 * Every find ready to apply, money first: conversations that look agreed
 * (paid ones first), payments, posts, brand answers, invoices to send, usage
 * rights ending, results due. `hints` and `suggestions` are null while their
 * flags are off; `brandReview` and `readyToInvoice` carry the other flags.
 */
export function readyFinds(input: {
  now: number;
  closed: readonly DemoThread[];
  deals: readonly DealDto[];
  hints: readonly PaymentHintDto[] | null;
  suggestions: readonly PostSuggestionDto[] | null;
  brandReview: boolean;
  readyToInvoice: boolean;
}): ReadyFind[] {
  const dealOf = (id: string) => input.deals.find((deal) => deal.id === id);
  const agreed = input.closed.map((thread): ReadyFind => {
    const amountMinor = thread.dealSignal?.suggestedAmountMinor ?? null;
    return { kind: "agreed", key: `agreed-${thread.id}`, thread, amountMinor, paid: paymentSignal(thread.dealSignal?.phrase ?? null) !== null };
  }).sort((a, b) => Number((b as { paid: boolean }).paid) - Number((a as { paid: boolean }).paid));
  const payments = (input.hints ?? []).flatMap((hint): ReadyFind[] => {
    const deal = dealOf(hint.dealId);
    return deal ? [{ kind: "payment", key: `payment-${hint.id}`, hint, deal, invoice: hintInvoice(hint, deal) }] : [];
  });
  const posts = (input.suggestions ?? []).flatMap((suggestion): ReadyFind[] => {
    const deal = dealOf(suggestion.dealId);
    const item = deal?.terms.deliverables.find((entry) => entry.id === suggestion.deliverableId);
    return deal && item ? [{ kind: "post", key: `post-${suggestion.id}`, suggestion, deal, item }] : [];
  });
  const brand = input.brandReview ? brandAnswers(input.deals, input.now).map(({ deal, item, link }): ReadyFind => ({ kind: "brand", key: `brand-${link.id}`, deal, item, link })) : [];
  const invoice = input.readyToInvoice
    ? input.deals.flatMap((deal): ReadyFind[] => {
        if (!isDealOpen(deal) || deal.amountMinor <= 0) return [];
        const todo = nextUp(deal, input.now, { invoices: true, brandReview: input.brandReview }).find((item) => item.kind === "invoice_to_create");
        return todo?.invoiceKind ? [{ kind: "invoice", key: `invoice-${deal.id}`, deal, invoiceKind: todo.invoiceKind }] : [];
      })
    : [];
  const usage = input.deals.filter((deal) => usageReminderDue(deal, input.now)).map((deal): ReadyFind => ({ kind: "usage", key: `usage-${deal.id}`, deal }));
  const results = input.deals.flatMap((deal): ReadyFind[] => {
    const due = resultsDue(deal, input.now);
    return due.length ? [{ kind: "results", key: `results-${deal.id}`, deal, due }] : [];
  });
  return orderFinds([...agreed, ...payments, ...posts, ...brand, ...invoice, ...usage, ...results]);
}

/**
 * What applying a find adds to this month's revenue (0 when it moves no earned money). Revenue counts the
 * fee before tax: a payment that closes its invoice brings what is left of the fee (so ₹60,480 plus ₹5,600
 * TDS and a full ₹66,080 both bring the subtotal), a short one only its share of what arrived.
 */
export function revenueDelta(find: ReadyFind): number {
  if (find.kind === "agreed") return find.paid && find.amountMinor ? find.amountMinor : 0;
  if (find.kind !== "payment") return 0;
  const { invoice, hint } = find;
  if (!invoice) return hint.amountMinor !== null ? hint.amountMinor + (hint.tdsMinor ?? 0) : dealOwedMinor(find.deal);
  if (hint.amountMinor === null) return invoice.subtotalMinor;
  try {
    const remaining = Math.max(0, invoice.totalMinor - (invoice.paidGrossMinor ?? 0));
    const short = hint.amountMinor + (hint.tdsMinor ?? 0) < remaining;
    return planInvoicePayment(invoice, invoice.payments ?? [], { receivedMinor: hint.amountMinor, ...(hint.tdsMinor ? { tdsMinor: hint.tdsMinor } : {}), ...(short ? { close: false } : {}) }).revenueMinor;
  } catch {
    return 0;
  }
}

/** The money a find moves, for ordering: what the brand pays, agrees to or owes. */
function moneyMoved(find: ReadyFind): number {
  if (find.kind === "payment") return (find.hint.amountMinor ?? 0) + (find.hint.tdsMinor ?? 0) || dealOwedMinor(find.deal);
  if (find.kind === "agreed") return find.amountMinor ?? 0;
  if (find.kind === "invoice") return dealOwedMinor(find.deal);
  return 0;
}

const FIND_RANK: Record<ReadyFind["kind"], number> = { payment: 0, agreed: 0, invoice: 0, post: 1, brand: 2, usage: 3, results: 4 };

/** Money first (payment, agreed, invoice) by the money they move, biggest first; then posts, brand answers, usage rights, results. Stable. */
export function orderFinds(finds: readonly ReadyFind[]): ReadyFind[] {
  return finds
    .map((find, index) => ({ find, index }))
    .sort((a, b) => FIND_RANK[a.find.kind] - FIND_RANK[b.find.kind] || (FIND_RANK[a.find.kind] === 0 ? moneyMoved(b.find) - moneyMoved(a.find) : 0) || a.index - b.index)
    .map(({ find }) => find);
}

/** Money Docky found that confirming would add to this month: the money card's "found" chip. */
export function foundMinor(finds: readonly ReadyFind[]): number {
  return finds.reduce((sum, find) => sum + revenueDelta(find), 0);
}

/** How sure Docky is, for the finds he guessed: three bars "Sure", two "Likely". Facts (answers, dates) carry none. */
export function confidence(find: ReadyFind): { bars: 2 | 3; label: "Sure" | "Likely" } | null {
  const sure = { bars: 3, label: "Sure" } as const;
  const likely = { bars: 2, label: "Likely" } as const;
  if (find.kind === "agreed") return find.amountMinor !== null ? sure : likely;
  if (find.kind === "payment") return find.hint.invoiceId !== null || (find.hint.amountMinor !== null && find.hint.amountMinor === dealOwedMinor(find.deal)) ? sure : likely;
  if (find.kind === "post") return find.suggestion.reasons.length >= 4 ? sure : likely;
  return null;
}

export interface FindText {
  /** Formats money compactly (₹3.02L) and exactly (₹75,000). */
  money: (minor: number) => string;
  exact: (minor: number) => string;
  /** "21 Dec". */
  date: (at: number) => string;
  /** This month's name ("December") and its short form ("Dec"). */
  month: string;
  monthShort: string;
  earnedMinor: number;
  owedMinor: number;
  agreedMinor: number;
}

const who = (find: ReadyFind) => (find.kind === "agreed" ? displayName(find.thread.participant, find.thread.handle) : brandOf(find.deal));

/** The row's title, in the creator's words. */
export function findTitle(find: ReadyFind, text: Pick<FindText, "exact">, usageText?: string, resultsText?: string): string {
  switch (find.kind) {
    case "agreed":
      if (find.paid) return find.amountMinor ? `${who(find)} paid you ${text.exact(find.amountMinor)}` : `${who(find)} says they paid`;
      return find.amountMinor ? `${who(find)} agreed to ${text.exact(find.amountMinor)}` : `${who(find)} said yes`;
    case "payment":
      return find.hint.amountMinor !== null ? `${text.exact(find.hint.amountMinor + (find.hint.tdsMinor ?? 0))} from ${who(find)} looks paid` : `${who(find)} says they paid`;
    case "post":
      return `Is this ${shortPieceName(find.item.label)} for ${who(find)}?`;
    case "brand": {
      const first = find.link.decidedBy?.trim().split(/\s+/)[0] ?? who(find);
      return `${first} ${find.link.status === "approved" ? "approved" : "asked for changes to"} ${shortPieceName(find.item.label)}`;
    }
    case "invoice": {
      const what = find.invoiceKind === "advance" ? `the ${find.deal.terms.advancePercent ?? 0}% advance` : find.invoiceKind === "balance" ? "the balance" : "the fee";
      return `Invoice ${what} · ${who(find)}`;
    }
    case "usage":
      return usageText ?? `${who(find)}'s usage rights end soon`;
    case "results":
      return resultsText ?? `Add results for ${who(find)}`;
  }
}

/** One line on why Docky thinks so, under the evidence. */
export function findReason(find: ReadyFind, text: Pick<FindText, "exact">): string {
  switch (find.kind) {
    case "agreed": return find.thread.rationale?.trim() || "They said yes in your conversation.";
    case "payment":
      if (find.hint.invoiceId && find.invoice) {
        const tds = find.hint.tdsMinor ?? 0;
        if (tds > 0 && find.hint.amountMinor !== null) {
          const percent = find.invoice.subtotalMinor > 0 ? Math.round((tds / find.invoice.subtotalMinor) * 100) : 0;
          return `${text.exact(find.hint.amountMinor)} + ${percent}% TDS (${text.exact(tds)}) = invoice ${find.invoice.number}`;
        }
        return find.invoice.taxMinor > 0 ? `${text.exact(find.invoice.subtotalMinor)} + ${text.exact(find.invoice.taxMinor)} tax: exactly invoice ${find.invoice.number}.` : `Exactly invoice ${find.invoice.number}.`;
      }
      if (find.hint.amountMinor !== null && find.hint.amountMinor === dealOwedMinor(find.deal)) return `Exactly what ${who(find)} owes.`;
      return find.hint.sameThread ? `${who(find)} said it in your conversation.` : "It names the brand and an amount.";
    case "post": return matchReasonText(find.suggestion.reasons) || "It looks like this deliverable.";
    case "brand": return find.link.status === "approved" ? "Their answer on your approval link." : `Their note on your approval link.`;
    case "invoice": return find.invoiceKind === "advance" ? "The terms say to invoice the advance before work starts." : "Everything on this deal is delivered. The invoice is next.";
    case "usage": return "Renew them or ask them to stop.";
    case "results": return "Type them from the post's insights. They go on the invoice.";
  }
}

/** The fee this invoice asks for: the advance's share, or what's still owed. Before tax. */
function invoicePartMinor(find: Extract<ReadyFind, { kind: "invoice" }>): number {
  return find.invoiceKind === "advance" ? Math.round((find.deal.amountMinor * (find.deal.terms.advancePercent ?? 0)) / 100) : dealOwedMinor(find.deal);
}

/** The chip beside the title: money in green only when this month's revenue moves. */
export function deltaChip(find: ReadyFind, text: Pick<FindText, "money" | "monthShort" | "date">): { text: string; money: boolean } {
  const revenue = revenueDelta(find);
  if (revenue > 0) return { text: `+${text.money(revenue)} ${text.monthShort}`, money: true };
  switch (find.kind) {
    case "agreed": return { text: find.amountMinor ? `${text.money(find.amountMinor)} agreed` : "New deal", money: false };
    case "payment": return { text: "Paid", money: false };
    case "post": {
      const { delivered, total } = dealProgress(find.deal);
      return { text: total > 1 ? `${Math.min(total, delivered + 1)} of ${total} delivered` : "Live", money: false };
    }
    case "brand": return { text: find.link.status === "approved" ? "Ready to post" : "Changes asked", money: false };
    case "invoice": return { text: `${text.money(invoicePartMinor(find))} to invoice`, money: false };
    case "usage": {
      const ends = Date.parse(find.deal.terms.usageEndsAt ?? "");
      return { text: Number.isFinite(ends) ? `Ends ${text.date(ends)}` : "Ending", money: false };
    }
    case "results": return { text: "Results due", money: false };
  }
}

export interface ChangeTile {
  label: string;
  /** Shown struck through, before the arrow; absent for something new. */
  before?: string;
  after: string;
  /** This month's earned money moves: emerald. */
  money?: boolean;
  sub: string;
}

/**
 * What applying a find changes, as two tiles (Today guide 06 · B): what it records or moves, then what follows from it.
 * Emerald only where this month's revenue moves.
 */
export function changeTiles(find: ReadyFind, text: FindText, now: number): [ChangeTile, ChangeTile] {
  const revenue = revenueDelta(find);
  const month = (sub: string): ChangeTile => ({ label: `${text.month} revenue`, before: text.exact(text.earnedMinor), after: text.exact(text.earnedMinor + revenue), money: true, sub });
  const days = (item: DealDeliverable) => (isStoryDeliverable(item.label) ? STORY_RESULTS_AFTER_DAYS : RESULTS_AFTER_DAYS);
  switch (find.kind) {
    case "agreed": {
      const records = (sub: string): ChangeTile => ({ label: "Records", after: `A deal \u00b7 ${who(find)}`, sub });
      if (revenue > 0) return [records(`${text.exact(revenue)} \u00b7 paid`), month("fees only")];
      if (find.amountMinor) return [records(text.exact(find.amountMinor)), { label: "Agreed, in progress", before: text.money(text.agreedMinor), after: text.money(text.agreedMinor + find.amountMinor), sub: "on Today and Deals" }];
      return [records("you check the terms first"), { label: "Amount", after: "You type it", sub: "the message doesn\u2019t say" }];
    }
    case "payment": {
      const kind = find.invoice?.kind === "advance" ? "Advance" : find.invoice?.kind === "balance" ? "Balance" : "Invoice";
      const due = Date.parse(find.invoice?.dueAt ?? "");
      const marks: ChangeTile = find.invoice
        ? { label: "Marks paid", after: `${kind} ${find.invoice.number ?? ""}`.trim(), sub: Number.isFinite(due) ? `${due < now ? "was due" : "due"} ${text.date(due)}` : "open until now" }
        : { label: "Marks paid", after: find.deal.title, sub: `${text.exact(dealOwedMinor(find.deal))} owed` };
      return [marks, revenue > 0 ? month(`the ${text.exact(revenue)} fee`) : { label: "Owed to you", after: "Goes down", sub: "by what arrived" }];
    }
    case "post": {
      const posted = Date.parse(find.suggestion.postedAt ?? "");
      const after = (Number.isFinite(posted) ? posted : now) + days(find.item) * 86_400_000;
      return [
        { label: shortPieceName(find.item.label), before: deliverableStageText(find.item), after: "Live", sub: "link saved for the invoice" },
        { label: "Results", after: `Due ${text.date(after)}`, sub: `${days(find.item)} ${pluralize(days(find.item), "day")} after it went live` },
      ];
    }
    case "brand": {
      const approved = find.link.status === "approved";
      return [
        { label: shortPieceName(find.item.label), before: "With the brand", after: approved ? "Ready to post" : "Changes asked", sub: "already updated" },
        approved ? { label: "Next", after: "Before you post", sub: "the checks for this piece" } : { label: "Next", after: `Share v${find.link.round + 1}`, sub: "when the changes are made" },
      ];
    }
    case "invoice": {
      const percent = find.deal.terms.advancePercent ?? 0;
      const fee = find.deal.amountMinor;
      const part = find.invoiceKind === "advance" ? invoicePartMinor(find) : null;
      return [
        { label: "Creates", after: find.invoiceKind === "advance" ? "The advance invoice" : find.invoiceKind === "balance" ? "The balance invoice" : "The invoice", sub: part !== null ? `${percent}% of ${text.exact(fee)}` : `the ${text.exact(fee)} fee` },
        { label: "Owed to you", after: "Counts it", sub: "once you issue it" },
      ];
    }
    case "usage":
      return [{ label: "Drafts", after: "A renewal message", sub: "you copy or send it" }, { label: "If they stop", after: "Nothing changes", sub: "the deal stays paid" }];
    case "results":
      return [
        { label: "Results", after: `Saved on ${find.due.length === 1 ? shortPieceName(find.due[0]!.label) : `${find.due.length} posts`}`, sub: "shown as proof on the invoice" },
        { label: "Next up", after: "Copy results", sub: `for ${who(find)}` },
      ];
  }
}

/** What opening a find asks, in two or three words, after its title in a one-line row. */
export function findAsk(find: ReadyFind): string {
  switch (find.kind) {
    case "agreed": return find.paid ? "record the deal" : "record what you agreed";
    case "payment": return "mark it paid";
    case "post": return "say if it\u2019s the one";
    case "brand": return find.link.status === "approved" ? "ready to post" : "read their note";
    case "invoice": return find.invoiceKind === "advance" ? "before work starts" : "it\u2019s all delivered";
    case "usage": return "draft a renewal";
    case "results": return "add the numbers";
  }
}

/* ── Counts, shared by every place that shows them ─────────────────────── */

/** One-line rows shown beside the open find on Today before "See all". */
export const ALSO_READY = 3;

/**
 * Everything Docky found, counted once for every place that shows the number: the finds card's
 * heading, Today's sentence, Docky's page and his badge in the rail. Ready to apply, drafted for you (comment
 * replies and pitches), and the messages he'd like to learn from.
 */
export function findsTotal(input: { ready: number; leads: number; renewals: number; review: number }): number {
  return input.ready + input.leads + input.renewals + input.review;
}

/** The header's quiet counts: "3 ready · 5 drafted · 5 to teach me", only the groups that exist. */
export function digestCounts(input: { ready: number; news?: number; drafted: number; teach: number }): string {
  const news = input.news ?? 0;
  return [
    input.ready > 0 && `${input.ready} ready`,
    news > 0 && `${news} ${news === 1 ? "update" : "updates"}`,
    input.drafted > 0 && `${input.drafted} drafted`,
    input.teach > 0 && `${input.teach} to teach me`,
  ].filter(Boolean).join(" · ");
}
