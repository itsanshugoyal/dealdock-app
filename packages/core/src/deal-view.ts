import type { DealDeliverable, DealDto, InvoiceDto, InvoiceKind } from "./api-types";
import type { ReviewLinkDto } from "./brand-review";
import { dayIn, daysApart } from "./calendar-days";
import { deliverableStatus, isContentDeliverable } from "./deal-work";
import { DELIVERABLE_STATUSES, RESULTS_AFTER_DAYS, STORY_RESULTS_AFTER_DAYS, dealPaymentsMinor, isDealOpen, isDealOverdue, isStoryDeliverable } from "./deals";

/**
 * The rules the opened deal and the Deals home are drawn from (design guide 07
 * · A and A2): the deal's pill, the order of Next up, and the piece and tab to
 * open first. Pure, so the API, the web app and the demo store agree.
 */

const DAY_MS = 86_400_000;
const ms = (at: string | number): number => (typeof at === "number" ? at : Date.parse(at));
/**
 * On or before the end of the calendar day `days` days after `now`'s, in the workspace's time zone: "in 3 days"
 * here means what the deal page says, so a post at 6 pm three days on counts at any hour (UTC days were a day
 * behind India until 5:30 am).
 */
const withinDays = (at: string, now: number, days: number, timeZone = "UTC") => Number.isFinite(ms(at)) && daysApart(dayIn(now, timeZone), dayIn(ms(at), timeZone)) <= days;

export type DealPill = "to_make" | "with_brand" | "ready_to_post" | "live" | "waiting_payment" | "payment_late" | "paid" | "cancelled" | "done";

export const DEAL_PILL_TEXT: Record<DealPill, string> = {
  to_make: "To make",
  with_brand: "With the brand",
  ready_to_post: "Ready to post",
  live: "Live",
  waiting_payment: "Waiting for payment",
  payment_late: "Payment late",
  paid: "Paid",
  cancelled: "Cancelled",
  done: "Done",
};

export const DEAL_PILL_TONE: Record<DealPill, "neutral" | "review" | "info" | "ink" | "waiting" | "money"> = {
  to_make: "neutral",
  with_brand: "review",
  ready_to_post: "info",
  live: "ink",
  waiting_payment: "neutral",
  payment_late: "waiting",
  paid: "money",
  cancelled: "neutral",
  done: "neutral",
};

export type PieceStage = "to_make" | "with_brand" | "ready_to_post" | "live" | "done";

/** Highest first: the stage a deal's pill shows while its pieces are still in progress. */
const PILL_PRIORITY: ReadonlyArray<Exclude<PieceStage, "done">> = ["with_brand", "ready_to_post", "to_make", "live"];

const statusRank = (status: string) => DELIVERABLE_STATUSES.indexOf(status as (typeof DELIVERABLE_STATUSES)[number]);

/** The newest review link for a piece that hasn't been revoked, or null. */
export function latestReview(deal: Pick<DealDto, "reviews">, pieceId: string): ReviewLinkDto | null {
  const links = (deal.reviews ?? []).filter((link) => link.deliverableId === pieceId && link.status !== "revoked");
  links.sort((a, b) => a.round - b.round || ms(a.createdAt) - ms(b.createdAt));
  return links[links.length - 1] ?? null;
}

/** Where a piece is, in the five stages the board and the pill use. */
export function pieceStage(deal: Pick<DealDto, "reviews">, item: DealDeliverable): PieceStage {
  const status = deliverableStatus(item);
  if (!isContentDeliverable(item)) return statusRank(status) >= statusRank("posted") || item.done ? "done" : "to_make";
  switch (status) {
    case "todo":
    case "drafting":
      return latestReview(deal, item.id)?.status === "changes" ? "with_brand" : "to_make";
    case "approval":
      return "with_brand";
    case "approved":
      return "ready_to_post";
    case "posted":
      return "live";
    default:
      return "done";
  }
}

type PaymentLike = { receivedMinor: number; tdsMinor: number | null };
type InvoiceMoney = Pick<InvoiceDto, "status" | "totalMinor" | "receivedMinor" | "tdsMinor"> & { payments?: readonly PaymentLike[]; paidGrossMinor?: number };

/**
 * What reached an invoice so far: what arrived, TDS held, and the two together
 * (the "paid gross" it is settled by). An invoice can hold several payments.
 */
export function invoicePaymentTotals(invoice: InvoiceMoney): { grossMinor: number; receivedMinor: number; tdsMinor: number } {
  const parts: readonly PaymentLike[] =
    invoice.payments && invoice.payments.length > 0
      ? invoice.payments
      : invoice.status === "paid"
        ? [{ receivedMinor: invoice.receivedMinor ?? Math.max(0, invoice.totalMinor - (invoice.tdsMinor ?? 0)), tdsMinor: invoice.tdsMinor }]
        : [];
  const receivedMinor = parts.reduce((sum, part) => sum + part.receivedMinor, 0);
  const tdsMinor = parts.reduce((sum, part) => sum + (part.tdsMinor ?? 0), 0);
  return { grossMinor: invoice.paidGrossMinor ?? receivedMinor + tdsMinor, receivedMinor, tdsMinor };
}

/** The paid gross of an invoice: what reached the bank plus TDS, across its payments. */
export function invoicePaidGrossMinor(invoice: InvoiceMoney): number {
  return invoicePaymentTotals(invoice).grossMinor;
}

/** Invoices that count: everything not void. */
export function liveInvoices(deal: Pick<DealDto, "invoices">): InvoiceDto[] {
  return (deal.invoices ?? []).filter((invoice) => invoice.status !== "void");
}

/** Issued, past due and not paid in full. */
export function isInvoiceLate(invoice: InvoiceDto, now: number): boolean {
  return invoice.status === "issued" && ms(invoice.dueAt) < now && invoicePaidGrossMinor(invoice) < invoice.totalMinor;
}

export function lateInvoices(deal: Pick<DealDto, "invoices">, now: number): InvoiceDto[] {
  return liveInvoices(deal).filter((invoice) => isInvoiceLate(invoice, now));
}

/** Money is late: a late invoice, or (with no invoices) an invoiced deal past its due date. */
export function isMoneyLate(deal: DealDto, now: number): boolean {
  if (deal.stage === "paid") return false;
  if (lateInvoices(deal, now).length > 0) return true;
  if (deal.stage === "cancelled") return false;
  return liveInvoices(deal).length === 0 && deal.stage === "invoiced" && isDealOverdue(deal, now);
}

/** The deal's pill. Worked out, never typed. The first match wins. */
export function dealPill(deal: DealDto, now: number): DealPill {
  if (deal.stage === "cancelled") return "cancelled";
  if (isMoneyLate(deal, now)) return "payment_late";
  if (deal.stage === "paid") return "paid";
  const stages = deal.terms.deliverables.map((item) => pieceStage(deal, item)).filter((stage) => stage !== "done");
  for (const stage of PILL_PRIORITY) if (stages.includes(stage)) return stage;
  return deal.amountMinor === 0 ? "done" : "waiting_payment";
}

export type NextUpKind = "payment_late" | "piece_due" | "changes_asked" | "approval_blocks_post" | "post_soon" | "invoice_to_create" | "next_step" | "nothing";

export interface NextUpItem {
  kind: NextUpKind;
  rank: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  /** The date the item is about (ISO). */
  at: string | null;
  pieceId: string | null;
  invoiceId: string | null;
  /** invoice_to_create only. */
  invoiceKind: InvoiceKind | null;
  step: "draft" | "share" | "approve" | "post" | "results" | "do" | null;
}

export interface DealViewFlags {
  invoices: boolean;
  brandReview: boolean;
  /** The workspace's time zone, for "due today" and "in 3 days"; UTC when not given. */
  timeZone?: string;
}

/** When a posted piece's results are due: its post date plus the deal's results days (a story 1 day), null while it isn't posted. */
export function resultsDueAt(deal: Pick<DealDto, "terms">, item: DealDeliverable): string | null {
  const posted = item.postedAt ? ms(item.postedAt) : NaN;
  if (!Number.isFinite(posted)) return null;
  const days = deal.terms.resultsDueDays ?? (isStoryDeliverable(item.label) ? STORY_RESULTS_AFTER_DAYS : RESULTS_AFTER_DAYS);
  return new Date(posted + days * DAY_MS).toISOString();
}

type PieceStep = NonNullable<NextUpItem["step"]>;

/** The step a piece in progress is at, with its date. Null when there is nothing dated. */
function currentStep(deal: DealDto, item: DealDeliverable, stage: PieceStage): { at: string; step: PieceStep } | null {
  if (stage === "to_make") {
    const at = item.draftDueAt ?? item.dueAt;
    return at ? { at, step: isContentDeliverable(item) ? "draft" : "do" } : null;
  }
  if (stage === "with_brand") {
    const at = item.goLiveAt ?? item.dueAt;
    return at ? { at, step: "approve" } : null;
  }
  if (stage === "ready_to_post") {
    const at = item.goLiveAt ?? item.dueAt;
    return at ? { at, step: "post" } : null;
  }
  if (stage === "live") {
    const at = resultsDueAt(deal, item);
    return at ? { at, step: "results" } : null;
  }
  return null;
}

const RANK: Record<NextUpKind, NextUpItem["rank"]> = {
  payment_late: 1,
  piece_due: 2,
  changes_asked: 3,
  approval_blocks_post: 4,
  post_soon: 5,
  invoice_to_create: 6,
  next_step: 7,
  nothing: 8,
};

const entry = (kind: NextUpKind, patch: Partial<NextUpItem> = {}): NextUpItem => ({ kind, rank: RANK[kind], at: null, pieceId: null, invoiceId: null, invoiceKind: null, step: null, ...patch });

/** Rank first, then the earlier date; no date last. */
const byRankThenDate = (a: NextUpItem, b: NextUpItem) => {
  if (a.rank !== b.rank) return a.rank - b.rank;
  if (a.at === b.at) return 0;
  if (a.at === null) return 1;
  if (b.at === null) return -1;
  return ms(a.at) - ms(b.at);
};

/**
 * What the person should do next on this deal, at most three rows. Each piece
 * and each invoice appears once, under its lowest rank. Nothing to do still
 * returns one row; a cancelled deal returns none (07 · A2), unless an invoice
 * kept open on it is late.
 */
export function nextUp(deal: DealDto, now: number, opts: DealViewFlags): NextUpItem[] {
  if (deal.stage === "cancelled") return lateInvoices(deal, now).map((invoice) => entry("payment_late", { at: invoice.dueAt, invoiceId: invoice.id })).sort(byRankThenDate).slice(0, 3);
  const items: NextUpItem[] = [];
  const reviewDeal = { reviews: opts.brandReview ? deal.reviews : undefined };

  // 1. Payment late.
  const late = lateInvoices(deal, now);
  for (const invoice of late) items.push(entry("payment_late", { at: invoice.dueAt, invoiceId: invoice.id }));
  if (late.length === 0 && isMoneyLate(deal, now)) items.push(entry("payment_late", { at: deal.dueAt }));

  // 2–5, 7. One entry per piece, under its lowest rank.
  for (const item of deal.terms.deliverables) {
    const stage = pieceStage(reviewDeal, item);
    if (stage === "done") continue;
    const step = currentStep(deal, item, stage);
    const link = latestReview(reviewDeal, item.id);
    const candidates: NextUpItem[] = [];
    if (step && (stage === "to_make" || stage === "ready_to_post" || stage === "live") && withinDays(step.at, now, 0, opts.timeZone)) {
      candidates.push(entry("piece_due", { at: step.at, pieceId: item.id, step: step.step }));
    }
    if (link?.status === "changes" && statusRank(deliverableStatus(item)) < statusRank("approved")) {
      candidates.push(entry("changes_asked", { at: link.decidedAt, pieceId: item.id, step: "share" }));
    }
    if (stage === "with_brand" && item.goLiveAt && withinDays(item.goLiveAt, now, 3, opts.timeZone)) {
      candidates.push(entry("approval_blocks_post", { at: item.goLiveAt, pieceId: item.id, step: "approve" }));
    }
    if (stage === "ready_to_post" && item.goLiveAt && withinDays(item.goLiveAt, now, 7, opts.timeZone)) {
      candidates.push(entry("post_soon", { at: item.goLiveAt, pieceId: item.id, step: "post" }));
    }
    if (step) candidates.push(entry("next_step", { at: step.at, pieceId: item.id, step: step.step }));
    candidates.sort(byRankThenDate);
    if (candidates[0]) items.push(candidates[0]);
  }

  // 6. An invoice the terms say to create.
  if (opts.invoices && isDealOpen(deal) && deal.amountMinor > 0) {
    const invoices = liveInvoices(deal);
    const advance = deal.terms.advancePercent ?? 0;
    // An advance paid straight to the creator needs no advance invoice.
    const direct = dealPaymentsMinor(deal);
    if (advance > 0 && direct === 0 && !invoices.some((invoice) => invoice.kind === "advance" || invoice.kind === "full")) {
      items.push(entry("invoice_to_create", { at: deal.agreedAt, invoiceKind: "advance" }));
    } else if (deal.terms.deliverables.length > 0) {
      const stages = deal.terms.deliverables.map((item) => pieceStage(reviewDeal, item));
      const invoiced = invoices.reduce((sum, invoice) => sum + invoice.subtotalMinor, 0) + direct;
      if (stages.every((stage) => stage === "live" || stage === "done") && invoiced < deal.amountMinor) {
        const posted = deal.terms.deliverables.map((item) => item.postedAt).filter((at): at is string => Boolean(at)).sort((a, b) => ms(b) - ms(a))[0] ?? null;
        items.push(entry("invoice_to_create", { at: posted, invoiceKind: invoices.length === 0 && direct === 0 ? "full" : "balance" }));
      }
    }
  }

  items.sort(byRankThenDate);
  const top = items.slice(0, 3);
  return top.length > 0 ? top : [entry("nothing")];
}

export type PieceTab = "review" | "post" | "results";

/** The tab a piece opens on, from its stage (the guide's "which tab opens first"). */
export function pieceTab(deal: Pick<DealDto, "reviews">, item: DealDeliverable, brandReview: boolean): PieceTab {
  const stage = pieceStage(deal, item);
  const content = isContentDeliverable(item);
  // With the brand: the tab where "Brand approved" is marked, by hand when the review link is off.
  if (stage === "with_brand") return "review";
  if (stage === "to_make") return brandReview && content ? "review" : "post";
  if (stage === "ready_to_post") return "post";
  return content ? "results" : "post";
}

/** The piece to open on and its tab: the one the lead to-do is about, else the first in progress, else the last. */
export function openPiece(deal: DealDto, now: number, opts: DealViewFlags): { pieceId: string | null; tab: PieceTab } {
  const pieces = deal.terms.deliverables;
  if (pieces.length === 0) return { pieceId: null, tab: "post" };
  const reviewDeal = { reviews: opts.brandReview ? deal.reviews : undefined };
  const lead = nextUp(deal, now, opts).find((item) => item.pieceId !== null);
  let piece = lead ? pieces.find((item) => item.id === lead.pieceId) : undefined;
  if (!piece) {
    for (const stage of PILL_PRIORITY) {
      piece = pieces.find((item) => pieceStage(reviewDeal, item) === stage);
      if (piece) break;
    }
  }
  piece ??= pieces[pieces.length - 1]!;
  return { pieceId: piece.id, tab: pieceTab(reviewDeal, piece, opts.brandReview) };
}
