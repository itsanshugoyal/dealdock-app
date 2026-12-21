import { dealPill, isContentDeliverable, pieceStage, type DealDeliverable, type DealDto, type DeliverableStatus, type PieceStage } from "@dealdock/core";
import { nextStep } from "./deal-work";
import { daysFrom, inDaysWords, weekdayDate, weekdayDay } from "./deal-words";
import { compactCount, formatTime, pluralize } from "./format";

/*
 * The Deals board (sheet 02), no React: the five columns are the five piece stages, and a card is a piece. Moving a card
 * changes the stage in DealDock only; nothing is sent to a brand. Pure, so the columns and the move rules are tested.
 */

export const BOARD_STAGES: ReadonlyArray<{ id: PieceStage; label: string; hint: string }> = [
  { id: "to_make", label: "To make", hint: "Filming or editing" },
  { id: "with_brand", label: "With the brand", hint: "Waiting for approval" },
  { id: "ready_to_post", label: "Ready to post", hint: "Approved, not live yet" },
  { id: "live", label: "Live", hint: "Posted · results to send" },
  { id: "done", label: "Done", hint: "Results sent or no post" },
];

export interface BoardCard { deal: DealDto; item: DealDeliverable; index: number; stage: PieceStage }
export interface BoardColumn { stage: PieceStage; label: string; hint: string; cards: BoardCard[] }

const dateOf = (item: DealDeliverable): number => {
  const at = item.goLiveAt ?? item.draftDueAt ?? item.dueAt ?? null;
  return at ? Date.parse(at) : Infinity;
};

/** The five columns of pieces. Cancelled deals never show; paid deals show only when `hidePaid` is off. */
export function boardColumns(deals: readonly DealDto[], opts: { hidePaid: boolean; now: number; reviews?: boolean }): { columns: BoardColumn[]; hiddenPaid: DealDto[] } {
  const columns: BoardColumn[] = BOARD_STAGES.map(({ id, label, hint }) => ({ stage: id, label, hint, cards: [] }));
  const hiddenPaid: DealDto[] = [];
  for (const deal of deals) {
    const pill = dealPill(deal, opts.now);
    if (pill === "cancelled") continue;
    if (opts.hidePaid && pill === "paid") { hiddenPaid.push(deal); continue; }
    const reviewDeal = { reviews: opts.reviews === false ? undefined : deal.reviews };
    deal.terms.deliverables.forEach((item, index) => {
      const stage = pieceStage(reviewDeal, item);
      columns.find((column) => column.stage === stage)!.cards.push({ deal, item, index, stage });
    });
  }
  for (const column of columns) column.cards.sort((a, b) => dateOf(a.item) - dateOf(b.item) || (a.deal.id < b.deal.id ? -1 : 1));
  return { columns, hiddenPaid };
}

/** "Cards are Deals": one card per deal in the column its pill belongs to; the money states sit in Done. */
export function boardDealColumns(deals: readonly DealDto[], opts: { hidePaid: boolean; now: number }): { columns: Array<{ stage: PieceStage; label: string; hint: string; deals: DealDto[] }>; hiddenPaid: DealDto[] } {
  const columns = BOARD_STAGES.map(({ id, label, hint }) => ({ stage: id, label, hint, deals: [] as DealDto[] }));
  const hiddenPaid: DealDto[] = [];
  for (const deal of deals) {
    const pill = dealPill(deal, opts.now);
    if (pill === "cancelled") continue;
    if (opts.hidePaid && pill === "paid") { hiddenPaid.push(deal); continue; }
    const stage: PieceStage = pill === "to_make" || pill === "with_brand" || pill === "ready_to_post" || pill === "live" ? pill : "done";
    columns.find((column) => column.stage === stage)!.deals.push(deal);
  }
  return { columns, hiddenPaid };
}

/** The Done column groups its pieces under their deal, with how many of the deal's pieces are there. */
export function doneGroups(cards: readonly BoardCard[]): Array<{ deal: DealDto; cards: BoardCard[]; of: number }> {
  const groups = new Map<string, { deal: DealDto; cards: BoardCard[]; of: number }>();
  for (const card of cards) {
    const group = groups.get(card.deal.id) ?? { deal: card.deal, cards: [], of: card.deal.terms.deliverables.length };
    group.cards.push(card);
    groups.set(card.deal.id, group);
  }
  return [...groups.values()];
}

export type BoardMove =
  | { kind: "none" }
  | { kind: "blocked"; reason: string }
  | { kind: "status"; status: DeliverableStatus; said: string }
  /** Open the share-draft sheet: the brand's approval link is made there. */
  | { kind: "share" }
  /** Open "Brand approved": where did they say so. */
  | { kind: "approved" }
  /** Ask for the post link (optional), then mark it posted. */
  | { kind: "live" };

/**
 * What dragging (or "Move to…") a card to a column does. Moves that need something from the creator open the step the
 * deal page uses for it; a finished piece stays finished.
 */
export function moveTarget(card: Pick<BoardCard, "item" | "stage">, to: PieceStage, opts: { brandReview: boolean }): BoardMove {
  if (to === card.stage) return { kind: "none" };
  if (card.stage === "done") return { kind: "blocked", reason: "A finished piece stays finished. Open it to change it." };
  if (!isContentDeliverable(card.item)) {
    if (to === "done") return { kind: "status", status: nextStep(card.item)?.status ?? "posted", said: "done" };
    return { kind: "blocked", reason: "A session goes from To make straight to Done." };
  }
  switch (to) {
    case "to_make": return { kind: "status", status: "drafting", said: "back to make" };
    case "with_brand": return opts.brandReview ? { kind: "share" } : { kind: "status", status: "approval", said: "with the brand" };
    case "ready_to_post": return { kind: "approved" };
    case "live": return { kind: "live" };
    case "done":
      return card.stage === "live" ? { kind: "status", status: "results", said: "done" } : { kind: "blocked", reason: "Post it first. A piece is done once it's live and its results are sent." };
  }
}

/* ── What a card says ──────────────────────────────────────────────────── */

export interface CardLine { icon: "date" | "waiting" | "clock" | "results" | "asked" | "pen"; text: string; tone: "neutral" | "waiting" | "review" | "info" }
export interface CardFacts {
  lines: CardLine[];
  /** Short facts under the lines: views, saves, revisions used, no invoice yet. */
  chips: string[];
  /** What the brand said about the last draft, and whether a newer one has gone out since. */
  note: { who: string; round: number; text: string; fixedIn: number | null } | null;
  /** The round, on the cover's corner ("v2"). */
  corner: string | null;
}

const DAY = 86_400_000;

/** A board card's lines (02 · B): where the piece is, its next date and how close that is, then the facts worth a glance. */
export function cardFacts(card: Pick<BoardCard, "deal" | "item" | "stage">, ctx: { now: number; timeZone: string; locale?: string; invoices?: boolean }): CardFacts {
  const { deal, item, stage } = card;
  const locale = ctx.locale ?? "en-IN";
  const day = (at: string) => weekdayDate(at, locale, ctx.timeZone);
  const soon = (at: string) => { const days = daysFrom(at, ctx.now, ctx.timeZone); return { late: days < 0, words: `${day(at)} · ${days < 0 ? `${-days} ${pluralize(-days, "day")} late` : inDaysWords(at, ctx.now, ctx.timeZone)}`, near: days <= 3 }; };
  const links = (deal.reviews ?? []).filter((link) => link.deliverableId === item.id && link.status !== "revoked").sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const latest = links.at(-1) ?? null;
  const round = links.length;
  const content = isContentDeliverable(item);
  const lines: CardLine[] = [];
  const chips: string[] = [];
  if (stage === "to_make") {
    if (item.draftDueAt) { const when = soon(item.draftDueAt); lines.push({ icon: when.late ? "clock" : "pen", text: `Draft ${when.words}`, tone: when.late ? "waiting" : "neutral" }); }
    if (item.goLiveAt) lines.push({ icon: "date", text: content ? `Goes live ${day(item.goLiveAt)}` : `${day(item.goLiveAt)} · ${formatTime(item.goLiveAt, locale, ctx.timeZone).toLowerCase()}`, tone: "neutral" });
    else if (item.dueAt) { const when = soon(item.dueAt); lines.push({ icon: when.late ? "clock" : "date", text: `Due ${when.words}`, tone: when.late ? "waiting" : "neutral" }); }
    if (!lines.length) lines.push({ icon: "date", text: "No date yet", tone: "neutral" });
    if (ctx.invoices && deal.amountMinor > 0 && (deal.invoices ?? []).every((invoice) => invoice.status === "void")) chips.push("No invoice yet");
  } else if (stage === "with_brand") {
    if (latest?.status === "changes") lines.push({ icon: "asked", text: "They asked for a change", tone: "waiting" });
    else if (latest) lines.push({ icon: "waiting", text: `Round ${round} · waiting since ${weekdayDay(latest.createdAt, locale, ctx.timeZone)}`, tone: "review" });
    else lines.push({ icon: "waiting", text: "Waiting for their go-ahead", tone: "review" });
    if (item.goLiveAt) { const when = soon(item.goLiveAt); lines.push({ icon: when.near ? "clock" : "date", text: `Goes live ${when.words}`, tone: when.near ? "waiting" : "neutral" }); }
    const used = Math.max(0, round - 1);
    if (used > 0) chips.push(`${used} ${pluralize(used, "revision")} used`);
  } else if (stage === "ready_to_post") {
    lines.push({ icon: "date", text: item.goLiveAt ? `Posts ${soon(item.goLiveAt).words}` : "No posting date yet", tone: item.goLiveAt && soon(item.goLiveAt).late ? "waiting" : "info" });
  } else if (stage === "live") {
    if (item.postedAt) {
      lines.push({ icon: "date", text: `Live since ${day(item.postedAt)}`, tone: "neutral" });
      const due = new Date(Date.parse(item.postedAt) + (deal.terms.resultsDueDays ?? 7) * DAY).toISOString();
      const late = daysFrom(due, ctx.now, ctx.timeZone) < 0;
      lines.push({ icon: late ? "clock" : "results", text: `Results ${late ? "were due" : "due"} ${day(due)}`, tone: late ? "waiting" : "neutral" });
    } else lines.push({ icon: "date", text: "Posted, no link yet", tone: "neutral" });
  }
  if (stage === "live" || stage === "done") {
    if (item.metrics?.views) chips.push(`${compactCount(item.metrics.views, locale)} views`);
    if (item.metrics?.saves) chips.push(`${compactCount(item.metrics.saves, locale)} saves`);
  }
  const asked = [...links].reverse().find((link) => link.status === "changes" && link.decisionNote?.trim()) ?? null;
  const askedRound = asked ? links.indexOf(asked) + 1 : 0;
  return {
    lines, chips,
    note: asked && (stage === "with_brand" || stage === "to_make")
      ? { who: asked.decidedBy?.trim().split(/\s+/)[0] ?? "The brand", round: askedRound, text: asked.decisionNote!.trim(), fixedIn: round > askedRound ? round : null }
      : null,
    corner: round > 1 ? `v${round}` : null,
  };
}

/** The one line under a finished piece. */
export function doneWords(item: DealDeliverable, ctx: { timeZone: string; locale?: string }): string {
  const locale = ctx.locale ?? "en-IN";
  if (!isContentDeliverable(item)) { const on = item.postedAt ?? item.goLiveAt ?? item.dueAt; return on ? `${weekdayDate(on, locale, ctx.timeZone)} · no post to make` : "No post to make"; }
  const at = item.postedAt ? `Live ${weekdayDate(item.postedAt, locale, ctx.timeZone)}` : "Posted";
  return `${at} · ${item.status === "results" ? "results sent" : item.metricsAt ? "numbers saved" : "no results"}`;
}
