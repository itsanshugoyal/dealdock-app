import {
  brandAnswers, dealOwedMinor, dealProgress, deliverableStageText, isDealOpen, isStoryDeliverable, matchReasonText, nextUp, paymentSignal, planInvoicePayment, resultsDue,
  RESULTS_AFTER_DAYS, STORY_RESULTS_AFTER_DAYS, usageReminderDue,
  type DealDeliverable, type DealDto, type InvoiceDto, type InvoiceKind, type PaymentHintDto, type PostSuggestionDto, type ReviewLinkDto,
} from "@dealdock/core";
import { shortPieceName } from "./deal-words";
import { dealWith, deliverableName, openInvoice } from "./deals";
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

/** Money Docky found that confirming would add to this month: the money card's dashed marker. */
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
  /** This month's name ("December"). */
  month: string;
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

/** The end of the source line: what applying records, or why Docky thinks so. */
export function findEffect(find: ReadyFind): string {
  switch (find.kind) {
    case "agreed": return find.paid ? "records the deal as paid" : "records the deal";
    case "payment": return find.invoice ? `marks ${find.invoice.number} paid` : "marks the deal paid";
    case "post": return matchReasonText(find.suggestion.reasons).replace(/\.$/, "").toLowerCase() || "sets it live";
    case "brand": return find.link.status === "approved" ? "it's ready to post" : "it's back to make";
    case "invoice": {
      if (find.invoiceKind === "advance") return "the terms say before work starts";
      const { total } = dealProgress(find.deal);
      return total === 1 ? "it's delivered" : `all ${total} delivered`;
    }
    case "usage": return "renew them or ask them to stop";
    case "results": return "they go on the invoice";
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

/** The chip beside the title: money in green only when this month's revenue moves. */
export function deltaChip(find: ReadyFind, text: Pick<FindText, "money" | "month" | "date">): { text: string; money: boolean } {
  const revenue = revenueDelta(find);
  if (revenue > 0) return { text: `+${text.money(revenue)} ${text.month}`, money: true };
  switch (find.kind) {
    case "agreed": return { text: find.amountMinor ? `${text.money(find.amountMinor)} agreed` : "New deal", money: false };
    case "payment": return { text: "Paid", money: false };
    case "post": {
      const { delivered, total } = dealProgress(find.deal);
      return { text: total > 1 ? `${Math.min(total, delivered + 1)} of ${total} delivered` : "Live", money: false };
    }
    case "brand": return { text: find.link.status === "approved" ? "Ready to post" : "Changes asked", money: false };
    case "invoice": return { text: `${text.money(dealOwedMinor(find.deal))} to invoice`, money: false };
    case "usage": {
      const ends = Date.parse(find.deal.terms.usageEndsAt ?? "");
      return { text: Number.isFinite(ends) ? `Ends ${text.date(ends)}` : "Ending", money: false };
    }
    case "results": return { text: "Results due", money: false };
  }
}

export interface ChangeRow {
  label: string;
  /** Shown struck through, before the arrow; absent for something new. */
  before?: string;
  after: string;
  /** Confirmed money after: emerald. */
  money?: boolean;
}

/**
 * The expanded row's box: exactly what applying changes, before → after.
 * `title` says whether it will happen ("Will update"), already did (a
 * brand's answer) or is the next step; `money` tints it green.
 */
export function changeBox(find: ReadyFind, text: FindText, now: number): { title: string; money: boolean; rows: ChangeRow[] } {
  const revenue = revenueDelta(find);
  const monthRow = (): ChangeRow => ({ label: text.month, before: text.money(text.earnedMinor), after: text.money(text.earnedMinor + revenue), money: true });
  switch (find.kind) {
    case "agreed": {
      const rows: ChangeRow[] = [{ label: "New deal", after: who(find) }];
      if (revenue > 0) rows.push(monthRow());
      else if (find.amountMinor) rows.push({ label: "Agreed, in progress", before: text.money(text.agreedMinor), after: text.money(text.agreedMinor + find.amountMinor) });
      else rows.push({ label: "Amount", after: "From the conversation" });
      return { title: "Will update", money: revenue > 0, rows };
    }
    case "payment": {
      const gross = find.hint.amountMinor === null ? null : find.hint.amountMinor + (find.hint.tdsMinor ?? 0);
      const left = find.invoice ? Math.max(0, find.invoice.totalMinor - (find.invoice.paidGrossMinor ?? 0)) : dealOwedMinor(find.deal);
      const owedDrop = Math.min(dealOwedMinor(find.deal), gross === null ? left : Math.min(left, gross));
      return {
        title: "Will update",
        money: true,
        rows: [
          find.invoice ? { label: find.invoice.number ?? "Invoice", before: "Sent", after: "Paid" } : { label: "Deal", before: "Waiting", after: "Paid" },
          { label: "Owed to you", before: text.money(text.owedMinor), after: text.money(Math.max(0, text.owedMinor - owedDrop)) },
          monthRow(),
        ],
      };
    }
    case "post": {
      const posted = Date.parse(find.suggestion.postedAt ?? "");
      const after = (Number.isFinite(posted) ? posted : now) + (isStoryDeliverable(find.item.label) ? STORY_RESULTS_AFTER_DAYS : RESULTS_AFTER_DAYS) * 86_400_000;
      return {
        title: "Will update",
        money: false,
        rows: [
          { label: deliverableName(find.item.label), before: deliverableStageText(find.item), after: "Live" },
          { label: "Results", after: `Asked for on ${text.date(after)}` },
          { label: "Proof", after: "Post link saved for the invoice" },
        ],
      };
    }
    case "brand":
      return {
        title: "Already updated",
        money: false,
        rows: find.link.status === "approved"
          ? [{ label: deliverableName(find.item.label), before: "With the brand", after: "Ready to post" }, { label: "Next", after: "Post it" }]
          : [{ label: deliverableName(find.item.label), before: "With the brand", after: "To make" }, { label: "Next", after: "Send the new draft" }],
      };
    case "invoice": {
      if (find.invoiceKind === "advance") return { title: "What's next", money: false, rows: [{ label: "Creates", after: `An advance invoice (${find.deal.terms.advancePercent ?? 0}%)` }, { label: "Fee", after: text.exact(find.deal.amountMinor) }] };
      const { total } = dealProgress(find.deal);
      return { title: "What's next", money: false, rows: [{ label: "Delivered", after: total === 1 ? "It's delivered" : `All ${total}` }, { label: "To invoice", after: text.exact(dealOwedMinor(find.deal)) }] };
    }
    case "usage": {
      const ends = Date.parse(find.deal.terms.usageEndsAt ?? "");
      return { title: "What's next", money: false, rows: [{ label: "Usage rights", after: Number.isFinite(ends) ? `${ends < now ? "Ended" : "End"} ${text.date(ends)}` : "Ending" }, { label: "Next", after: "Renew them, or ask them to stop" }] };
    }
    case "results":
      return { title: "What's next", money: false, rows: [{ label: "Results", after: `${find.due.length} ${pluralize(find.due.length, "post")} to add` }, { label: "Invoice", after: "Shows them as proof" }] };
  }
}

/* ── The digest: three rows, then the rest behind See all ─────────────── */

/** Ready rows shown before See all. */
export const DIGEST_LIMIT = 3;

/**
 * What the digest shows: at most three ready rows until See all, then the
 * rest, the drafts and the messages to teach. With nothing ready, the
 * drafts and teach-me rows show straight away and there is no toggle; with
 * nothing more to show, there is no summary line either.
 */
export function digestView(input: { ready: number; drafted: number; teach: number; expanded: boolean; limit?: number }): {
  shownReady: number;
  extraReady: number;
  showGroups: boolean;
  /** The "Also: …" line with See all / Show less. */
  showSummary: boolean;
} {
  const limit = input.limit ?? DIGEST_LIMIT;
  const extraReady = Math.max(0, input.ready - limit);
  const openByDefault = input.ready === 0;
  const expanded = input.expanded || openByDefault;
  const more = extraReady > 0 || input.drafted > 0 || input.teach > 0;
  return {
    shownReady: expanded ? input.ready : Math.min(limit, input.ready),
    extraReady,
    showGroups: expanded && (input.drafted > 0 || input.teach > 0),
    showSummary: !openByDefault && more,
  };
}

/**
 * Everything Docky found, counted once for every place that shows the number: the finds card's
 * heading, Today's sentence and Docky's badge in the rail. Ready to apply, drafted for you (comment
 * replies and pitches), and the messages he'd like to learn from.
 */
export function findsTotal(input: { ready: number; leads: number; renewals: number; review: number }): number {
  return input.ready + input.leads + input.renewals + input.review;
}

/** The header's quiet counts: "3 ready · 5 drafted · 5 to teach me", only the groups that exist. */
export function digestCounts(input: { ready: number; drafted: number; teach: number }): string {
  return [
    input.ready > 0 && `${input.ready} ready`,
    input.drafted > 0 && `${input.drafted} drafted`,
    input.teach > 0 && `${input.teach} to teach me`,
  ].filter(Boolean).join(" · ");
}

/** The summary line after "Also:": "2 more ready, 5 drafts waiting for your send and 5 messages to teach me". */
export function digestSummary(input: { extraReady: number; drafted: number; teach: number; /** Of the drafts, how many are comment replies (the rest are pitches). */ comments?: number }): string {
  // Named for what they are, so they don't read as the conversation drafts Reply next counts.
  const comments = Math.min(input.comments ?? 0, input.drafted);
  const pitches = input.drafted - comments;
  const drafts = input.comments === undefined
    ? [input.drafted > 0 && `${input.drafted} ${pluralize(input.drafted, "draft")}`]
    : [comments > 0 && `${comments} comment ${pluralize(comments, "reply", "replies")}`, pitches > 0 && `${pitches} ${pluralize(pitches, "pitch", "pitches")}`];
  const drafted = drafts.filter((part): part is string => Boolean(part));
  const parts = [
    input.extraReady > 0 && `${input.extraReady} more ready`,
    drafted.length > 0 && `${drafted.join(" and ")} waiting for your send`,
    input.teach > 0 && `${input.teach} ${pluralize(input.teach, "message")} to teach me`,
  ].filter((part): part is string => Boolean(part));
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0] ?? "";
}
