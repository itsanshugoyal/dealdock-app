import {
  DELIVERABLE_STATUS_TEXT, dealOwedMinor, dealProgress, deliverableDate, deliverableStatus, isDelivered, nextStatus,
  type DealDeliverable, type DealDto, type DeliverableStatus,
} from "@dealdock/core";
import { deliverableName, dueWords, openInvoice } from "./deals";

/**
 * Deals workspace words for the screens (flag dealsWorkspace, no React): a
 * deliverable's next date, the one-tap next step and the inbox row's chip.
 * The rules (status, stage, what's due) live in @dealdock/core.
 */

const DAY = 86_400_000;

/** "Draft due Thu", "Goes live tomorrow", "Due 18 Dec", "Draft was due Wed"; null once it's live or undated. */
export function deliverableWhen(item: DealDeliverable, now: number, locale: string, timeZone: string): { text: string; late: boolean } | null {
  const next = deliverableDate(item);
  if (!next) return null;
  const late = Date.parse(next.at) < now;
  const when = dueWords(next.at, now, locale, timeZone);
  if (next.kind === "draft") return { text: late ? `Draft was due ${when}` : `Draft due ${when}`, late };
  if (next.kind === "live") return { text: late ? `Was to go live ${when}` : `Goes live ${when}`, late };
  return { text: late ? `Was due ${when}` : `Due ${when}`, late };
}

/** The one-tap step on a deliverable: what it moves to, and the button's words. */
export function nextStep(item: DealDeliverable): { status: DeliverableStatus; label: string } | null {
  const status = nextStatus(deliverableStatus(item));
  if (!status) return null;
  const LABEL: Record<DeliverableStatus, string> = {
    todo: "Back to do",
    drafting: "Start making it",
    approval: "Sent for approval",
    approved: "Brand approved",
    posted: "Posted",
    results: "Results sent",
  };
  return { status, label: LABEL[status] };
}

/** The deal page's money line: what came in, what's still owed and when the next invoice is due. */
export function dealMoney(deal: DealDto): { receivedMinor: number; owedMinor: number; nextDueAt: string | null; invoiced: boolean; withTax: boolean } {
  const live = (deal.invoices ?? []).filter((invoice) => invoice.status !== "void");
  // Invoice totals carry GST, the fee doesn't: the line says so.
  const withTax = live.some((invoice) => invoice.totalMinor > invoice.subtotalMinor);
  // The fee received, as Revenue counts it (paid invoices add their GST on top).
  const receivedMinor = deal.paidMinor ?? live.filter((invoice) => invoice.status === "paid").reduce((sum, invoice) => sum + invoice.subtotalMinor, 0);
  return { receivedMinor, owedMinor: dealOwedMinor(deal), nextDueAt: openInvoice(deal)?.dueAt ?? null, invoiced: live.length > 0, withTax };
}

export function statusText(item: DealDeliverable): string {
  return DELIVERABLE_STATUS_TEXT[deliverableStatus(item)];
}

/**
 * The inbox row's deal chip: the soonest open deliverable with a date within
 * two weeks ("Reel due Fri"), else progress ("2/4 delivered"), else nothing.
 */
export function dealChip(deals: readonly DealDto[], now: number, locale: string, timeZone: string): { text: string; late: boolean } | null {
  const open = deals.filter((deal) => deal.stage === "agreed" || deal.stage === "invoiced");
  const dated = open
    .flatMap((deal) => deal.terms.deliverables.filter((item) => !isDelivered(item)).map((item) => ({ item, next: deliverableDate(item) })))
    .filter((entry): entry is { item: DealDeliverable; next: NonNullable<ReturnType<typeof deliverableDate>> } => entry.next !== null && Date.parse(entry.next.at) <= now + 14 * DAY)
    .sort((a, b) => Date.parse(a.next.at) - Date.parse(b.next.at))[0];
  if (dated) {
    const late = Date.parse(dated.next.at) < now;
    const what = dated.next.kind === "draft" ? `${deliverableName(dated.item.label)} draft` : deliverableName(dated.item.label);
    return { text: `${what} ${late ? "was due" : dated.next.kind === "live" ? "goes live" : "due"} ${dueWords(dated.next.at, now, locale, timeZone)}`, late };
  }
  const withItems = open.find((deal) => deal.terms.deliverables.length > 0);
  if (!withItems) return null;
  const { delivered, total } = dealProgress(withItems);
  return { text: `${delivered}/${total} delivered`, late: false };
}
