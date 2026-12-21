"use client";

import { useEffect, useState, type RefObject } from "react";
import { Copy } from "lucide-react";
import { nextUp, pieceStage, type DealDeliverable, type DealDto, type PieceTab } from "@dealdock/core";
import type { MoneyWordsContext } from "../../lib/deal-words";
import { nextUpRows } from "../../lib/next-up-rows";
import { useFeature } from "../../lib/use-demo";
import { Button } from "../ui/button";
import { BrandApprovedButton } from "./brand-approved";
import { useNextUpActions } from "./next-up-actions";

/** True while any part of `target` is on screen. */
export function useInView(target: RefObject<Element | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = target.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => setSeen(entries.some((entry) => entry.isIntersecting)), { threshold: 0 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [target]);
  return seen;
}

/**
 * The open piece's main action on a phone (12 · A4): a bar above the tab bar that stays while the piece is on screen,
 * so the one thing to do next is always under the thumb. With the brand it is "Copy review link" and "Brand approved".
 * Nothing here sends anything; the button does what the same button in Next up does.
 */
export function PieceActionBar({ deal, item, ctx, taxPercent, visible, onOpenPiece }: {
  deal: DealDto;
  item: DealDeliverable;
  ctx: MoneyWordsContext;
  taxPercent: number;
  visible: boolean;
  onOpenPiece: (pieceId: string, tab?: PieceTab) => void;
}) {
  const invoices = useFeature("invoices");
  const brandReview = useFeature("brandReview");
  const { run, sheets } = useNextUpActions(deal, ctx, { onOpenPiece });
  const row = nextUpRows(deal, nextUp(deal, ctx.now, { invoices, brandReview, timeZone: ctx.timeZone }), { now: ctx.now, timeZone: ctx.timeZone, locale: ctx.locale, money: ctx.money, taxPercent, brandReview })
    .find((entry) => entry.pieceId === item.id && entry.kind !== "nothing" && entry.action);
  const withBrand = pieceStage(deal, item) === "with_brand";
  if (!row?.action && !withBrand) return null;
  return (
    <>
      {visible && (
        <div data-testid="piece-action-bar" className="dd-glass fixed inset-x-0 bottom-[calc(var(--dd-tabbar-h)+env(safe-area-inset-bottom))] z-30 border-t border-hairline px-4 py-2.5 md:hidden">
          <div className="mx-auto flex max-w-lg items-center gap-2">
            {row?.action && <Button variant="primary" icon={row.action.id === "copy_review_link" ? Copy : undefined} onClick={() => void run(row)} className="min-w-0 flex-1">{row.action.label}</Button>}
            {withBrand && <div className="min-w-0 flex-1 [&>button]:w-full"><BrandApprovedButton deal={deal} item={item} variant={row?.action ? "secondary" : "primary"} /></div>}
          </div>
        </div>
      )}
      {sheets}
    </>
  );
}
