import { dealOwedMinor, isDealOpen, isDealOverdue, isMoneyLate, isMoneyOpen, lateInvoices, nextUp, type DealDto, type InvoiceDto, type NextUpItem } from "@dealdock/core";
import { contactNameOf, daysFrom, shortPieceName } from "./deal-words";
import { dealWith } from "./deals";
import { REMINDED_DAYS, remindedRecently } from "./docky-brief";

/**
 * What Today takes from the deals (design guide rules 2–4), no React: which payments are late and
 * still owed, whether the person already chased one, and the one deal to-do that can't wait for the
 * Deals tab. Late means exactly what the deal's pill calls "payment late", so Today, Deals and
 * Revenue agree.
 */

export interface LatePayment { deal: DealDto; invoice: InvoiceDto | null; owedMinor: number; dueAt: string; daysLate: number }

const DAY = 86_400_000;

/** The brand as the Deals home names it: the name on the deal, else who it is with. */
export const brandOf = (deal: DealDto): string => deal.counterpartyName?.trim() || dealWith(deal);

/** A fee-less (gifted) deal with nothing invoiced owes nothing and never shows as money. A cancelled deal owes only an invoice kept open. */
const owesMoney = (deal: DealDto) => isMoneyOpen(deal) && (deal.amountMinor > 0 || (deal.invoices ?? []).some((invoice) => invoice.status !== "void"));

/**
 * Late payments, oldest due first. With invoices on, each late invoice is one payment (an invoice part
 * paid owes what is left). With invoices off, invoices are ignored: an invoiced deal past its due date
 * is late, with no invoice.
 */
export function latePayments(deals: readonly DealDto[], now: number, opts: { invoices: boolean; timeZone: string }): LatePayment[] {
  const out: LatePayment[] = [];
  const days = (dueAt: string) => Math.max(1, -daysFrom(dueAt, now, opts.timeZone));
  for (const deal of deals) {
    if (!owesMoney(deal)) continue;
    if (opts.invoices) {
      for (const invoice of lateInvoices(deal, now)) {
        out.push({ deal, invoice, owedMinor: Math.max(0, invoice.totalMinor - (invoice.paidGrossMinor ?? 0)), dueAt: invoice.dueAt, daysLate: days(invoice.dueAt) });
      }
      // No invoices at all: the deal-level rule, as the deal's pill reads it.
      if (!(deal.invoices ?? []).some((invoice) => invoice.status !== "void") && isMoneyLate(deal, now) && deal.dueAt) {
        out.push({ deal, invoice: null, owedMinor: dealOwedMinor(deal), dueAt: deal.dueAt, daysLate: days(deal.dueAt) });
      }
    } else if (deal.stage === "invoiced" && deal.dueAt && isDealOverdue(deal, now)) {
      out.push({ deal, invoice: null, owedMinor: dealOwedMinor(deal), dueAt: deal.dueAt, daysLate: days(deal.dueAt) });
    }
  }
  return out.sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
}

/**
 * True when this payment was chased in the last three days: the invoice's `lastRemindedAt` (set by Send
 * reminder and Mark reminded). With no invoice, the conversation rule: the creator's message was the last
 * one, sent after it fell due.
 */
export function remindedLately(late: LatePayment, threads: ReadonlyArray<{ id: string; previewOutbound: boolean; lastMessageAt: number }>, now: number): boolean {
  if (late.invoice) {
    const at = late.invoice.lastRemindedAt ? Date.parse(late.invoice.lastRemindedAt) : NaN;
    return Number.isFinite(at) && now - at >= 0 && now - at < REMINDED_DAYS * DAY;
  }
  return remindedRecently([late.deal], threads, now).has(late.deal.id);
}

/** Docky's line about deal work: only an approval that blocks a post is worth the hero's words ("Reel 2 needs Riya's approval before Saturday's post."). */
export function dealWorkSentence(todo: DealTodo | null, ctx: { timeZone: string; locale?: string }): string | null {
  if (!todo || todo.item.kind !== "approval_blocks_post" || !todo.item.at) return null;
  const piece = todo.deal.terms.deliverables.find((item) => item.id === todo.item.pieceId);
  if (!piece) return null;
  const weekday = new Intl.DateTimeFormat(ctx.locale ?? "en-IN", { weekday: "long", timeZone: ctx.timeZone }).format(new Date(todo.item.at));
  return `${shortPieceName(piece.label)} needs ${contactNameOf(todo.deal) ?? "the brand"}'s approval before ${weekday}'s post.`;
}

export interface DealTodo { deal: DealDto; item: NextUpItem }

/**
 * Across open deals, the Next up items of rank 2–4 (a piece due, changes asked, an approval that blocks a
 * post): the one with the earliest date, then the lowest rank. Null when none. The caller passes no deals
 * when dealsWorkspace is off. Gifted and cancelled deals never count.
 */
export function dealTodoForTonight(deals: readonly DealDto[], now: number, flags: { invoices: boolean; brandReview: boolean; timeZone?: string }): DealTodo | null {
  let best: DealTodo | null = null;
  const at = (todo: DealTodo) => (todo.item.at ? Date.parse(todo.item.at) : Infinity);
  for (const deal of deals) {
    if (!isDealOpen(deal) || deal.amountMinor === 0) continue;
    for (const item of nextUp(deal, now, flags)) {
      if (item.rank < 2 || item.rank > 4) continue;
      const todo = { deal, item };
      if (!best || at(todo) < at(best) || (at(todo) === at(best) && item.rank < best.item.rank)) best = todo;
    }
  }
  return best;
}
