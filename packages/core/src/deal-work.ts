import type { DealDeliverable, DealDto, DeliverableStatus } from "./api-types";
import { DELIVERABLE_STATUSES } from "./deals";

/**
 * The deals workspace (flag dealsWorkspace): where each deliverable is, what
 * a deal waits on, and what is due this week. Derived from the deal's terms,
 * so deals saved before deliverables had a status read the same everywhere.
 */

const DAY_MS = 86_400_000;
const ms = (at: string | number | Date) => (typeof at === "number" ? at : typeof at === "string" ? Date.parse(at) : at.getTime());

/**
 * The four stages a creator sees. The six stored statuses stay, so older deals
 * read the same: "making it" is still to make, and results sent is still live.
 */
export const DELIVERABLE_STAGES = ["make", "brand", "ready", "live"] as const;
export type DeliverableStage = (typeof DELIVERABLE_STAGES)[number];

export const DELIVERABLE_STAGE_TEXT: Record<DeliverableStage, string> = {
  make: "To make",
  brand: "With the brand",
  ready: "Ready to post",
  live: "Live",
};

const STAGE_OF: Record<DeliverableStatus, DeliverableStage> = {
  todo: "make", drafting: "make", approval: "brand", approved: "ready", posted: "live", results: "live",
};

/** The status a stage is saved as when the creator picks it. */
export const STAGE_STATUS: Record<DeliverableStage, DeliverableStatus> = { make: "todo", brand: "approval", ready: "approved", live: "posted" };

/** Each stored status in the creator's words: its stage's. */
export const DELIVERABLE_STATUS_TEXT: Record<DeliverableStatus, string> = {
  todo: DELIVERABLE_STAGE_TEXT.make,
  drafting: DELIVERABLE_STAGE_TEXT.make,
  approval: DELIVERABLE_STAGE_TEXT.brand,
  approved: DELIVERABLE_STAGE_TEXT.ready,
  posted: DELIVERABLE_STAGE_TEXT.live,
  results: DELIVERABLE_STAGE_TEXT.live,
};

const rank = (status: DeliverableStatus) => DELIVERABLE_STATUSES.indexOf(status);

/**
 * Where a deliverable is: its status, unless what it records is further on (marked posted from the
 * posts sheet). Numbers alone don't make the results sent: that is the person's own "Mark sent". An
 * older deal without statuses has no such mark, so there the numbers stand for it.
 */
export function deliverableStatus(item: Pick<DealDeliverable, "status" | "done" | "metrics">): DeliverableStatus {
  const counted = item.metrics != null && Object.values(item.metrics).some((value) => value !== null);
  const recorded: DeliverableStatus = counted ? (item.status ? "posted" : "results") : item.done ? "posted" : "todo";
  return item.status && rank(item.status) >= rank(recorded) ? item.status : recorded;
}

const CONTENT_FORMATS = new Set(["reel", "story", "post", "carousel", "video", "short", "ugc"]);
const CONTENT_WORDS = /\b(reels?|stor(y|ies)|posts?|carousels?|videos?|shorts?|youtube|ugc|tiktoks?|blogs?|tweets?|photos?|static)\b/i;

/**
 * Content (a reel, a post, a story) goes to the brand for approval and then
 * gets posted. Anything else (a session, an event, a live) is simply done.
 */
export function isContentDeliverable(item: Pick<DealDeliverable, "label" | "format">): boolean {
  if (item.format && item.format !== "other") return CONTENT_FORMATS.has(item.format);
  return CONTENT_WORDS.test(item.label);
}

/** A deliverable's stage in words: "To do" and "Done" for a service, the four stages for content. */
export function deliverableStageText(item: Pick<DealDeliverable, "status" | "done" | "metrics" | "label" | "format">): string {
  const stage = deliverableStage(item);
  if (!isContentDeliverable(item) && (stage === "make" || stage === "live")) return stage === "make" ? "To do" : "Done";
  return DELIVERABLE_STAGE_TEXT[stage];
}

/** The one-tap next status for a deliverable: a service goes straight to done; content takes the next stage. */
export function nextStatusFor(item: Pick<DealDeliverable, "status" | "done" | "metrics" | "label" | "format">): DeliverableStatus | null {
  const stage = deliverableStage(item);
  if (!isContentDeliverable(item)) return stage === "live" ? null : "posted";
  return nextStatus(deliverableStatus(item));
}

/** The stage a deliverable is at. */
export function deliverableStage(item: Pick<DealDeliverable, "status" | "done" | "metrics">): DeliverableStage {
  return STAGE_OF[deliverableStatus(item)];
}

/** Live (posted, or results sent). */
export function isDelivered(item: Pick<DealDeliverable, "status" | "done" | "metrics">): boolean {
  return rank(deliverableStatus(item)) >= rank("posted");
}

/** The deliverable moved to `status`: done follows it, and posting stamps when if no date was given. */
export function withStatus(item: DealDeliverable, status: DeliverableStatus, now: Date | number): DealDeliverable {
  const live = rank(status) >= rank("posted");
  return { ...item, status, done: live, ...(live && !item.postedAt ? { postedAt: new Date(ms(now)).toISOString() } : {}) };
}

/** The status of the stage after `status`'s (null once it's live: results sent is recorded, not a step). */
export function nextStatus(status: DeliverableStatus): DeliverableStatus | null {
  const next = DELIVERABLE_STAGES[DELIVERABLE_STAGES.indexOf(STAGE_OF[status]) + 1];
  return next ? STAGE_STATUS[next] : null;
}

/** The date that matters next for a deliverable: the draft date while it's being made, then go-live, then its due date. */
export function deliverableDate(item: DealDeliverable): { at: string; kind: "draft" | "live" | "due" } | null {
  const status = deliverableStatus(item);
  if (rank(status) >= rank("posted")) return null;
  if ((status === "todo" || status === "drafting") && item.draftDueAt) return { at: item.draftDueAt, kind: "draft" };
  if (item.goLiveAt) return { at: item.goLiveAt, kind: "live" };
  return item.dueAt ? { at: item.dueAt, kind: "due" } : null;
}

export type DealWorkStage = "to_make" | "approval" | "to_post" | "to_invoice" | "awaiting_payment" | "done";

/** The deals page's groups, in order. */
export const DEAL_WORK_STAGES: ReadonlyArray<{ id: DealWorkStage; label: string }> = [
  { id: "to_make", label: "To make" },
  { id: "approval", label: "With the brand" },
  { id: "to_post", label: "Ready to post" },
  { id: "to_invoice", label: "To invoice" },
  { id: "awaiting_payment", label: "Waiting for payment" },
  { id: "done", label: "Done" },
];

type WorkDeal = Pick<DealDto, "stage" | "terms" | "invoices">;

/**
 * What a deal waits on. Anything still to make comes first, then the brand's
 * approval, then posting; once everything is live, the money: to invoice
 * while nothing is billed, then waiting for payment. Paid is done; a
 * cancelled deal has no stage here.
 */
export function dealWorkStage(deal: WorkDeal): DealWorkStage | null {
  if (deal.stage === "cancelled") return null;
  if (deal.stage === "paid") return "done";
  const open = deal.terms.deliverables.filter((item) => !isDelivered(item)).map(deliverableStatus);
  if (open.some((status) => status === "todo" || status === "drafting")) return "to_make";
  if (open.includes("approval")) return "approval";
  if (open.length > 0) return "to_post";
  const billed = deal.stage === "invoiced" || (deal.invoices ?? []).some((invoice) => invoice.status === "issued");
  return billed ? "awaiting_payment" : "to_invoice";
}

/** "In production": agreed, with deliverables still to go live. */
export function isInProduction(deal: WorkDeal): boolean {
  const stage = dealWorkStage(deal);
  return deal.stage === "agreed" && (stage === "to_make" || stage === "approval" || stage === "to_post");
}

/** Delivered of total, for "2 of 4 delivered". */
export function dealProgress(deal: Pick<DealDto, "terms">): { delivered: number; total: number } {
  const items = deal.terms.deliverables;
  return { delivered: items.filter(isDelivered).length, total: items.length };
}

export interface DueItem<D> {
  deal: D;
  item: DealDeliverable;
  at: string;
  kind: "draft" | "live" | "due";
  overdue: boolean;
}

/**
 * Every deliverable whose next date falls within `days` (overdue ones too),
 * soonest first, on open deals only.
 */
export function dueWithin<D extends Pick<DealDto, "stage" | "terms">>(deals: readonly D[], now: Date | number, days = 7): Array<DueItem<D>> {
  const at = ms(now);
  const until = at + days * DAY_MS;
  const due: Array<DueItem<D>> = [];
  for (const deal of deals) {
    if (deal.stage === "cancelled" || deal.stage === "paid") continue;
    for (const item of deal.terms.deliverables) {
      const next = deliverableDate(item);
      const when = next ? ms(next.at) : NaN;
      if (!next || !Number.isFinite(when) || when > until) continue;
      due.push({ deal, item, at: next.at, kind: next.kind, overdue: when < at });
    }
  }
  return due.sort((a, b) => ms(a.at) - ms(b.at));
}
