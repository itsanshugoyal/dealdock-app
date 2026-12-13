import type { DealDeliverable, DealDto, DeliverableStatus } from "./api-types";
import { DELIVERABLE_STATUSES } from "./deals";

/**
 * The deals workspace (flag dealsWorkspace): where each deliverable is, what
 * a deal waits on, and what is due this week. Derived from the deal's terms,
 * so deals saved before deliverables had a status read the same everywhere.
 */

const DAY_MS = 86_400_000;
const ms = (at: string | number | Date) => (typeof at === "number" ? at : typeof at === "string" ? Date.parse(at) : at.getTime());

export const DELIVERABLE_STATUS_TEXT: Record<DeliverableStatus, string> = {
  todo: "To make",
  drafting: "Making it",
  approval: "Sent for approval",
  approved: "Approved",
  posted: "Posted",
  results: "Results sent",
};

const rank = (status: DeliverableStatus) => DELIVERABLE_STATUSES.indexOf(status);

/**
 * Where a deliverable is: its status, unless what it records is further on (marked posted, or
 * results added, from the posts sheet); an older deal without statuses reads from those alone.
 */
export function deliverableStatus(item: Pick<DealDeliverable, "status" | "done" | "metrics">): DeliverableStatus {
  const recorded: DeliverableStatus = item.metrics && Object.values(item.metrics).some((value) => value !== null) ? "results" : item.done ? "posted" : "todo";
  return item.status && rank(item.status) >= rank(recorded) ? item.status : recorded;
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

/** The next step after `status` (null once results are sent). */
export function nextStatus(status: DeliverableStatus): DeliverableStatus | null {
  return DELIVERABLE_STATUSES[rank(status) + 1] ?? null;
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
  { id: "approval", label: "Waiting on brand approval" },
  { id: "to_post", label: "To post" },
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
