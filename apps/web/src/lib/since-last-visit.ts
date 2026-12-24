import type { DealDto } from "@dealdock/core";
import { isCommerceLabel } from "./format";
import type { DemoThread } from "./types";

/**
 * Today's opening line: what changed since the creator last opened Today.
 * The visit time is kept in this browser per workspace (a UI preference,
 * never data), so a new device just starts from now.
 */
export interface SinceLastVisit {
  /** Money conversations with a new message from the other side. */
  messages: number;
  /** Money that reached the bank (without any TDS the brand held, so less than the fee it counts as), and on how many payments. */
  paidMinor: number;
  payments: number;
  /** Drafts a brand approved on their review link. */
  approved: number;
  /** Deliverables that went live. */
  live: number;
}

const after = (value: string | null | undefined, since: number) => Boolean(value && Date.parse(value) > since);

export function sinceLastVisit(threads: readonly DemoThread[], deals: readonly DealDto[], since: number): SinceLastVisit {
  const messages = threads.filter((thread) => thread.routedTo === "inbox" && isCommerceLabel(thread.topLabel) && thread.lastInboundAt !== null && thread.lastInboundAt > since).length;
  let paidMinor = 0;
  let payments = 0;
  let approved = 0;
  let live = 0;
  for (const deal of deals) {
    const paidInvoices = (deal.invoices ?? []).filter((invoice) => invoice.status === "paid" && after(invoice.paidAt, since));
    if (paidInvoices.length) {
      for (const invoice of paidInvoices) paidMinor += invoice.receivedMinor ?? invoice.totalMinor;
      payments += paidInvoices.length;
    } else if (!(deal.invoices ?? []).some((invoice) => invoice.status === "paid") && deal.stage === "paid" && after(deal.paidAt, since)) {
      paidMinor += deal.receivedMinor ?? deal.amountMinor;
      payments += 1;
    }
    approved += (deal.reviews ?? []).filter((review) => review.status === "approved" && after(review.decidedAt, since)).length;
    live += deal.terms.deliverables.filter((item) => after(item.postedAt, since)).length;
  }
  return { messages, paidMinor, payments, approved, live };
}

export function nothingNew(change: SinceLastVisit): boolean {
  return change.messages === 0 && change.payments === 0 && change.approved === 0 && change.live === 0;
}

const KEY = "dealdock.todayVisitedAt";
const visits = new Map<string, number | null>();

/**
 * When Today was last opened in this workspace, read once per page load so
 * the line stays put while the creator works, then moved to now.
 */
export function lastVisit(orgId: string, now: number): number | null {
  if (typeof window === "undefined") return null;
  if (visits.has(orgId)) return visits.get(orgId)!;
  let previous: number | null = null;
  try {
    const stored = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Record<string, number>;
    previous = typeof stored[orgId] === "number" && stored[orgId]! < now ? stored[orgId]! : null;
    window.localStorage.setItem(KEY, JSON.stringify({ ...stored, [orgId]: now }));
  } catch {
    // Storage unavailable: no line, nothing breaks.
  }
  visits.set(orgId, previous);
  return previous;
}
