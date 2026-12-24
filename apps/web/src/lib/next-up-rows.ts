import { dealOwedMinor, dealPaymentsMinor, formatMoneyExact, isDealOpen, latestReview, liveInvoices, percentOfMinor, type DealDto, type InvoiceKind, type MoneyContext, type NextUpItem } from "@dealdock/core";
import { contactNameOf, dateChipWords, daysFrom, nextPostWords, reviewRound, shortPieceName, weekdayDate, weekdayDateTime, weekdayDay } from "./deal-words";
import { pluralize } from "./format";

/**
 * Next up's rows in words (06 · 2, 07 · A2): the core rules say which to-dos lead and in what order; this says
 * what each row reads, which button it carries and how it's coloured. Pure, so the sheet's wording is testable.
 */

export type NextUpAction = "reminder" | "share" | "copy_review_link" | "share_next" | "checklist" | "create_invoice" | "copy_results" | "save_numbers" | "mark_done" | "open_piece" | "add_dates" | "pitch" | "copy_invoice_link";

export interface NextUpRow {
  key: string;
  kind: NextUpItem["kind"];
  tone: "waiting" | "review" | "info" | "neutral";
  /** Small caps over the title: "BLOCKS SATURDAY'S POST". */
  eyebrow: string | null;
  title: string;
  detail: string | null;
  chip: { words: string; tone: "neutral" | "waiting" } | null;
  action: { id: NextUpAction; label: string } | null;
  pieceId: string | null;
  invoiceId: string | null;
  invoiceKind: InvoiceKind | null;
}

export interface NextUpContext {
  now: number;
  timeZone: string;
  locale?: string;
  money: MoneyContext;
  taxPercent: number;
  /** Brand approvals on a private link (flag brandReview). Off: the share and copy-link buttons give way to opening the piece. Defaults to on. */
  brandReview?: boolean;
  /** Invoices have a link of their own (flag invoiceLinks): "Copy invoice link" while money is due and nothing is late. */
  invoiceLinks?: boolean;
  /** "4 checks left" for the posting row; null when the page doesn't know. */
  checksLeft?: (pieceId: string) => number | null;
}

export function nextUpRows(deal: DealDto, items: readonly NextUpItem[], ctx: NextUpContext): NextUpRow[] {
  const locale = ctx.locale ?? "en-IN";
  const money = (minor: number) => formatMoneyExact(minor, ctx.money);
  const who = contactNameOf(deal) ?? "the brand";
  const piece = (id: string | null) => deal.terms.deliverables.find((item) => item.id === id) ?? null;
  const reviewOn = ctx.brandReview !== false;
  const weekdayCaps = (at: string) => new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: ctx.timeZone }).format(new Date(at)).toUpperCase();

  return items.map((item, index): NextUpRow => {
    const key = `${item.kind}:${item.pieceId ?? item.invoiceId ?? index}`;
    const base = { key, kind: item.kind, pieceId: item.pieceId, invoiceId: item.invoiceId, invoiceKind: item.invoiceKind, eyebrow: null, detail: null, chip: null, action: null } as const;
    const target = piece(item.pieceId);
    const short = target ? shortPieceName(target.label) : "";

    switch (item.kind) {
      case "payment_late": {
        const invoice = (deal.invoices ?? []).find((entry) => entry.id === item.invoiceId);
        const days = item.at ? Math.max(1, -daysFrom(item.at, ctx.now, ctx.timeZone)) : 1;
        const owed = invoice ? Math.max(0, invoice.totalMinor - invoice.paidGrossMinor) : null;
        return {
          ...base, tone: "waiting",
          title: `Payment is ${days} ${pluralize(days, "day")} late`,
          detail: `${owed === null ? "" : `${money(owed)} · `}${invoice ? `${invoice.number} ` : ""}was due ${item.at ? weekdayDate(item.at, locale, ctx.timeZone) : "earlier"}${invoice?.lastRemindedAt ? ` · you reminded them ${weekdayDay(invoice.lastRemindedAt, locale, ctx.timeZone)}` : ""}`,
          chip: item.at ? { words: dateChipWords(item.at, ctx.now, ctx.timeZone, "late", locale), tone: "waiting" } : null,
          action: { id: "reminder", label: "Draft a reminder" },
        };
      }
      case "piece_due":
      case "next_step": {
        const days = item.at ? daysFrom(item.at, ctx.now, ctx.timeZone) : null;
        const late = days !== null && days < 0;
        const today = days === 0;
        const dateWords = item.at ? weekdayDay(item.at, locale, ctx.timeZone) : null;
        const when = late ? `was due ${dateWords}` : today ? "due today" : dateWords ? `due ${dateWords}` : "due";
        const chip = item.at ? { words: late ? dateChipWords(item.at, ctx.now, ctx.timeZone, "late", locale) : today ? "today" : dateChipWords(item.at, ctx.now, ctx.timeZone, "by", locale), tone: late ? "waiting" as const : "neutral" as const } : null;
        const tone = late ? "waiting" as const : "neutral" as const;
        if (item.step === "draft") return { ...base, tone, title: `Share ${short}'s draft with ${who}`, detail: `The draft ${when}`, chip, action: reviewOn ? { id: "share", label: "Share for review" } : { id: "open_piece", label: "Open the piece" } };
        if (item.step === "results") {
          const story = /stor/i.test(target?.label ?? "");
          const days = deal.terms.resultsDueDays ?? 7;
          return { ...base, tone, title: story ? `Save ${short}'s numbers before they expire` : `Send ${short}'s results to ${who}`, detail: story ? "Instagram keeps story numbers for 24 hours" : `${days} ${pluralize(days, "day")} after it went live, as agreed · the message is written`, chip, action: story ? { id: "save_numbers", label: "Save numbers" } : { id: "copy_results", label: "Copy results" } };
        }
        if (item.step === "post") return { ...base, tone: late ? "waiting" : "info", title: `Post ${short}${item.at ? ` on ${weekdayDateTime(item.at, locale, ctx.timeZone)}` : ""}`, detail: null, chip, action: { id: "checklist", label: "Open checklist" } };
        if (item.step === "approve") return { ...base, tone: "review", title: `Waiting for ${who} to approve ${short}`, detail: item.at ? `It goes live ${weekdayDate(item.at, locale, ctx.timeZone)}` : null, chip: null, action: reviewOn ? { id: "copy_review_link", label: "Copy review link" } : { id: "open_piece", label: "Open the piece" } };
        return { ...base, tone, title: target?.label ?? short, detail: when.charAt(0).toUpperCase() + when.slice(1), chip, action: { id: "mark_done", label: "Mark done" } };
      }
      case "changes_asked": {
        const link = target ? latestReview(deal, target.id) : null;
        const round = target ? reviewRound(deal, target.id) : 1;
        const included = deal.terms.revisionsUnlimited ? "no limit" : deal.terms.revisionsIncluded === null ? "no agreed limit" : `${deal.terms.revisionsIncluded}`;
        return {
          ...base, tone: "review", eyebrow: `${(link?.decidedBy?.trim().split(/\s+/)[0] ?? who).toUpperCase()} ASKED FOR A CHANGE`,
          title: link?.decisionNote?.trim() || `Changes asked on ${short}`,
          detail: `Fix it, then share v${round + 1} · round ${round} of ${included}`,
          chip: null, action: { id: "share_next", label: `Share v${round + 1}` },
        };
      }
      case "approval_blocks_post": {
        const link = target ? latestReview(deal, target.id) : null;
        const round = target ? Math.max(1, reviewRound(deal, target.id)) : 1;
        const open = link?.status === "open";
        const waitingDays = link ? Math.max(0, daysFrom(ctx.now, Date.parse(link.createdAt), ctx.timeZone)) : 0;
        const detail = !reviewOn ? "Waiting for their go-ahead · mark it approved when they say yes"
          : open && link
          ? `Shared ${weekdayDate(link.createdAt, locale, ctx.timeZone)} · waiting ${waitingDays === 0 ? "since today" : `${waitingDays} ${pluralize(waitingDays, "day")}`} · the link is open until ${weekdayDate(link.expiresAt, locale, ctx.timeZone)}`
          : link?.status === "changes" ? "They asked for changes" : "Not shared yet · share a draft first";
        return {
          ...base, tone: "review", eyebrow: item.at ? `BLOCKS ${weekdayCaps(item.at)}'S POST` : null,
          title: `Get ${who}'s approval on ${short}, round ${round}`, detail,
          chip: item.at ? { words: dateChipWords(item.at, ctx.now, ctx.timeZone, "before", locale), tone: "waiting" } : null,
          action: !reviewOn ? { id: "open_piece", label: "Open the piece" } : open ? { id: "copy_review_link", label: "Copy review link" } : { id: "share", label: "Share for review" },
        };
      }
      case "post_soon": {
        const left = target && ctx.checksLeft ? ctx.checksLeft(target.id) : null;
        return {
          ...base, tone: "info", eyebrow: item.at ? `POSTS ${weekdayCaps(item.at)}` : null,
          title: `Post ${short} on ${item.at ? weekdayDateTime(item.at, locale, ctx.timeZone) : "the day"}`,
          detail: left === null ? "Run the checklist before you post" : left === 0 ? "Every check is done" : `${left} ${pluralize(left, "check")} left before you post`,
          chip: null, action: { id: "checklist", label: "Open checklist" },
        };
      }
      case "invoice_to_create": {
        const kind = item.invoiceKind ?? "full";
        const invoicedFee = liveInvoices(deal).reduce((sum, invoice) => sum + invoice.subtotalMinor, 0) + dealPaymentsMinor(deal);
        const fee = kind === "advance" ? percentOfMinor(deal.amountMinor, deal.terms.advancePercent ?? 0) : Math.max(0, deal.amountMinor - invoicedFee);
        const withTax = fee + percentOfMinor(fee, ctx.taxPercent);
        const title = kind === "advance" ? `Invoice the ${deal.terms.advancePercent}% advance` : kind === "balance" ? "Invoice the balance" : "Invoice the fee";
        const why = kind === "advance" ? "terms say before work starts" : "terms say after the last piece";
        return { ...base, tone: "neutral", title, detail: `${money(withTax)}${ctx.taxPercent > 0 ? " with GST" : ""} · ${why}`, chip: null, action: { id: "create_invoice", label: "Create invoice" } };
      }
      case "nothing": {
        // 07 · B11: paid in full says what the deal came to, and offers the next pitch.
        if (deal.stage === "paid") {
          const pieces = deal.terms.deliverables.length;
          const days = deal.paidAt ? Math.max(0, Math.round((Date.parse(deal.paidAt) - Date.parse(deal.agreedAt)) / 86_400_000)) : null;
          const detail = [`Earned ${money(deal.amountMinor)}`, pieces ? `${pieces} ${pluralize(pieces, "piece")}` : null, days !== null ? `${days} ${pluralize(days, "day")} from yes to paid` : null].filter(Boolean).join(" · ");
          return { ...base, tone: "neutral", eyebrow: "ALL DONE", title: "Nothing left on this deal", detail, chip: null, action: { id: "pitch", label: "Pitch again" } };
        }
        // 07 · B8: every piece done and the money invoiced but not due yet: say when it's due.
        const owed = dueNext(deal);
        if (owed && isDealOpen(deal)) {
          return { ...base, tone: "neutral", eyebrow: "NOTHING TO DO", title: `${money(owed.totalMinor - owed.paidGrossMinor)} is due ${weekdayDate(owed.dueAt, locale, ctx.timeZone)}`, detail: "Today reminds you if it's late.", chip: null, invoiceId: owed.id, action: ctx.invoiceLinks ? COPY_INVOICE_LINK : null };
        }
        const next = nextPostWords(deal, ctx.now, ctx);
        const advance = deal.terms.advancePercent && !deal.paidMinor && liveInvoices(deal).length === 0 ? percentOfMinor(deal.amountMinor, deal.terms.advancePercent) : 0;
        const left = dealPaymentsMinor(deal) > 0 ? dealOwedMinor(deal) : 0;
        const waitingFor = advance > 0 ? `Waiting for the ${money(advance)} advance` : left > 0 ? `Waiting for the last ${money(left)}` : "Waiting for the money to arrive";
        // Pieces still to make with no date are something to do: nothing can be late, or reminded about, until they have one.
        const undated = next || !isDealOpen(deal) ? [] : undatedPieces(deal);
        if (undated.length > 0) {
          const names = undated.map((item) => shortPieceName(item.label));
          return { ...base, tone: "neutral", eyebrow: "NO DATES YET", title: `Add dates for ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]}`, detail: advance > 0 ? waitingFor : "Then DealDock can remind you in time", chip: null, action: { id: "add_dates", label: "Add dates" } };
        }
        const detail = isDealOpen(deal) ? (next ? `Next: ${next.title}` : waitingFor) : null;
        return { ...base, tone: "neutral", eyebrow: "NOTHING TO DO", title: "Nothing to do right now", detail, chip: null, action: null };
      }
    }
  });
}

/** Pieces not posted yet that have no draft, go-live or due date. */
const undatedPieces = (deal: DealDto) => deal.terms.deliverables.filter((item) => !item.done && !item.postedAt && !item.draftDueAt && !item.goLiveAt && !item.dueAt);

const COPY_INVOICE_LINK = { id: "copy_invoice_link", label: "Copy invoice link" } as const;

/** The unpaid invoice due first. */
const dueNext = (deal: Pick<DealDto, "invoices">) => (deal.invoices ?? [])
  .filter((invoice) => invoice.status === "issued" && invoice.totalMinor > invoice.paidGrossMinor)
  .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))[0] ?? null;

/**
 * 07 · B12: a cancelled deal asks nothing more, keeps what happened, and offers the next pitch. An invoice kept open
 * says when it's due until it's late; then the late payment is the row (nextUp). Only the deal page shows this.
 */
export function cancelledRows(deal: DealDto, items: readonly NextUpItem[], ctx: NextUpContext): NextUpRow[] {
  if (items.length > 0) return nextUpRows(deal, items, ctx);
  const base = { key: `nothing:${deal.id}`, kind: "nothing", tone: "neutral", eyebrow: "CANCELLED", chip: null, pieceId: null, invoiceId: null, invoiceKind: null } as const;
  const owed = dueNext(deal);
  if (owed) {
    const left = formatMoneyExact(owed.totalMinor - owed.paidGrossMinor, ctx.money);
    return [{ ...base, title: `${left} is still due ${weekdayDate(owed.dueAt, ctx.locale ?? "en-IN", ctx.timeZone)}`, detail: `You kept ${owed.number} open. Today reminds you if it's late.`, invoiceId: owed.id, action: ctx.invoiceLinks ? COPY_INVOICE_LINK : null }];
  }
  return [{ ...base, title: "Nothing to do on this deal", detail: "Its history, invoices and results stay here.", action: { id: "pitch", label: "Pitch again" } }];
}

const COUNT = ["No things", "One thing", "Two things", "Three things", "Four things", "Five things"];

/** The line under "Next up" (06 · 2): how many things wait on the person, and what the first one decides. */
export function nextUpSummary(deal: DealDto, rows: readonly NextUpRow[], ctx: { timeZone: string; locale?: string }): string {
  const real = rows.filter((row) => row.kind !== "nothing");
  if (real.length === 0) return rows[0]?.action?.id === "add_dates" ? "No piece has a date yet, so DealDock can't remind you." : "Nothing waits on you right now.";
  const count = `${COUNT[real.length] ?? `${real.length} things`} for you on this deal.`;
  const lead = real[0]!;
  const piece = deal.terms.deliverables.find((item) => item.id === lead.pieceId);
  if (real.length > 1 && lead.kind === "approval_blocks_post" && piece) return `${count} The first one decides whether ${shortPieceName(piece.label)} can go live${piece.goLiveAt ? ` on ${new Intl.DateTimeFormat(ctx.locale ?? "en-IN", { weekday: "long", timeZone: ctx.timeZone }).format(new Date(piece.goLiveAt))}` : ""}.`;
  return count;
}
