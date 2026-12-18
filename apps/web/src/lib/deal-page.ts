import { byDealUrgency, isContentDeliverable, isDealOpen, openPiece, type DealDto, type DealViewFlags, type PieceTab } from "@dealdock/core";

/** The tabs under a piece, in the order they show. */
export const PIECE_TABS: readonly PieceTab[] = ["review", "post", "results"];

const isTab = (value: string | null): value is PieceTab => value !== null && (PIECE_TABS as readonly string[]).includes(value);

/**
 * The page's `?piece=&tab=` state. A missing or unknown piece id falls back to the piece the lead to-do is
 * about (core's openPiece); a tab that doesn't belong to the piece (Brand review on a session) is ignored.
 * A tab alone keeps the open piece; a piece alone opens on its own tab.
 */
export function pieceAndTabFromSearch(params: { get(name: string): string | null }, deal: DealDto, now: number, flags: DealViewFlags): { pieceId: string | null; tab: PieceTab } {
  const open = openPiece(deal, now, flags);
  const asked = params.get("piece");
  const pieces = deal.terms.deliverables;
  const piece = asked ? pieces.find((item) => item.id === asked) : undefined;
  const pieceId = piece?.id ?? open.pieceId;
  const item = pieces.find((entry) => entry.id === pieceId);
  const tabAsked = params.get("tab");
  const tab = isTab(tabAsked) && (tabAsked !== "review" || (item !== undefined && isContentDeliverable(item))) ? tabAsked : piece ? tabFor(deal, piece.id, now, flags) : open.tab;
  return { pieceId, tab };
}

/** The tab a given piece opens on (the same rule as the page's first open). */
function tabFor(deal: DealDto, pieceId: string, now: number, flags: DealViewFlags): PieceTab {
  const opened = openPiece({ ...deal, terms: { ...deal.terms, deliverables: deal.terms.deliverables.filter((item) => item.id === pieceId) } }, now, flags);
  return opened.tab;
}

/** The query string for a piece and tab, for router.replace. */
export function searchFor(pieceId: string | null, tab: PieceTab): string {
  const params = new URLSearchParams();
  if (pieceId) params.set("piece", pieceId);
  params.set("tab", tab);
  return `?${params.toString()}`;
}

/** Open deals in the order the home list shows them: soonest due first, then newest. */
export function activeDeals(deals: readonly DealDto[]): DealDto[] {
  return deals.filter((deal) => isDealOpen(deal)).sort(byDealUrgency);
}

/** Where a deal sits among the active ones: "2 of 3", and its neighbours for the arrows. */
export function dealPosition(deals: readonly DealDto[], dealId: string): { index: number; total: number; previous: DealDto | null; next: DealDto | null } | null {
  const active = activeDeals(deals);
  const index = active.findIndex((deal) => deal.id === dealId);
  if (index < 0) return null;
  return { index: index + 1, total: active.length, previous: active[index - 1] ?? null, next: active[index + 1] ?? null };
}
