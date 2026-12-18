import { dealPill, isContentDeliverable, pieceStage, type DealDeliverable, type DealDto, type DeliverableStatus, type PieceStage } from "@dealdock/core";
import { nextStep } from "./deal-work";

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

const isHidden = (deal: DealDto, hidePaid: boolean, now: number) => dealPill(deal, now) === "cancelled" || (hidePaid && dealPill(deal, now) === "paid");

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
