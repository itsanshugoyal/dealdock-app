"use client";

import { useState } from "react";
import { Check, CircleX, Clock, FilePlus2, Hourglass } from "lucide-react";
import { nextUp, type DealDto, type PieceTab } from "@dealdock/core";
import type { MoneyWordsContext } from "../../lib/deal-words";
import { cancelledRows, nextUpRows, nextUpSummary, type NextUpRow } from "../../lib/next-up-rows";
import { postChecks } from "../../lib/post-checks";
import { pluralize } from "../../lib/format";
import { useFeature } from "../../lib/use-demo";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { ACTION_ICON } from "./action-icon";
import { CoverTile } from "./cover-tile";
import { useNextUpActions } from "./next-up-actions";
import { DateChip } from "./date-chip";
import { SectionHead } from "./section-head";

const BAR: Record<NextUpRow["tone"], string> = { waiting: "bg-waiting", review: "bg-review", info: "bg-info", neutral: "bg-transparent" };
const KICKER: Record<NextUpRow["tone"], string> = { waiting: "text-waiting", review: "text-review", info: "text-info", neutral: "text-ink-3" };
const LEAD: Record<NextUpRow["tone"], string> = {
  waiting: "bg-[linear-gradient(90deg,color-mix(in_oklab,var(--dd-waiting-tint)_55%,var(--dd-surface)),var(--dd-surface)_62%)]",
  review: "bg-[linear-gradient(90deg,color-mix(in_oklab,var(--dd-review-tint)_55%,var(--dd-surface)),var(--dd-surface)_62%)]",
  info: "bg-[linear-gradient(90deg,color-mix(in_oklab,var(--dd-info-tint)_55%,var(--dd-surface)),var(--dd-surface)_62%)]",
  neutral: "",
};
const SHOWN = 3;

/**
 * Next up (06 · 2, 07 · A): the to-dos on this deal, most blocking first, in words. Up to three rows, one button
 * each (only the first is filled); the rest sit behind "N more". Nothing here sends anything: a button copies, opens
 * a sheet or changes the deal.
 */
export function NextUp({ deal, now, ctx, taxPercent, onOpenPiece, onReminder }: {
  deal: DealDto;
  now: number;
  ctx: MoneyWordsContext;
  taxPercent: number;
  onOpenPiece: (pieceId: string, tab?: PieceTab) => void;
  onReminder: (invoiceId: string | null) => void;
}) {
  const invoices = useFeature("invoices");
  const brandReview = useFeature("brandReview");
  const invoiceLinks = useFeature("invoiceLinks") && invoices;
  const [all, setAll] = useState(false);
  const { run, sheets } = useNextUpActions(deal, ctx, { onOpenPiece, onReminder });
  const rows = (deal.stage === "cancelled" ? cancelledRows : nextUpRows)(deal, nextUp(deal, now, { invoices, brandReview, timeZone: ctx.timeZone }), {
    now, invoiceLinks, timeZone: ctx.timeZone, locale: ctx.locale, money: ctx.money, taxPercent, brandReview,
    checksLeft: (pieceId) => { const item = deal.terms.deliverables.find((entry) => entry.id === pieceId); if (!item) return null; const { done, total } = postChecks(deal, item); return total - done; },
  });
  const shown = all ? rows : rows.slice(0, SHOWN);
  const real = rows.filter((row) => row.kind !== "nothing").length;

  return (
    <section id="next-up" aria-labelledby="next-up-heading" className="scroll-mt-28">
      <SectionHead id="next-up-heading" title="Next up" count={real > 0 ? real : null} summary={nextUpSummary(deal, rows, ctx)} />
      <ul className="overflow-hidden rounded-card bg-surface shadow-card">
        {shown.map((row, index) => {
          const Icon = row.action ? ACTION_ICON[row.action.id] : null;
          const lead = index === 0 && row.tone !== "neutral" && row.kind !== "nothing";
          const piece = deal.terms.deliverables.find((entry) => entry.id === row.pieceId) ?? null;
          return (
            <li key={row.key} data-testid="next-up-row" className={cx("relative flex flex-wrap items-center gap-x-4 gap-y-2.5 px-[18px] py-3", lead && LEAD[row.tone], index > 0 && "border-t border-hairline")}>
              {lead && <span aria-hidden className={cx("absolute inset-y-0 left-0 w-[3px]", BAR[row.tone])} />}
              {row.kind === "nothing" ? (
                <span aria-hidden className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]", row.eyebrow === "ALL DONE" ? "bg-money-tint text-recovered" : "bg-inset text-ink-3")}>
                  {row.eyebrow === "ALL DONE" ? <Check size={17} /> : row.eyebrow === "CANCELLED" ? <CircleX size={17} /> : <Hourglass size={17} />}
                </span>
              ) : (piece
                ? <CoverTile item={piece} index={Math.max(0, deal.terms.deliverables.indexOf(piece))} seed={deal.id} size={36} height={50} badge={row.tone === "review" ? "brand" : row.action?.id === "copy_results" || row.action?.id === "save_numbers" ? "live" : row.tone === "info" ? "ready" : "make"} />
                : <span aria-hidden className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]", row.kind === "payment_late" ? "bg-waiting-tint text-waiting" : "bg-inset text-ink-2")}>{row.kind === "payment_late" ? <Clock size={17} /> : <FilePlus2 size={17} />}</span>)}
              <div className="min-w-0 flex-1 basis-56">
                {row.eyebrow && <p className={cx("text-eyebrow uppercase", KICKER[row.tone])}>{row.eyebrow}</p>}
                <p className="text-[14.5px] font-[650] leading-5 tracking-[-0.01em] text-ink">{row.title}</p>
                {row.detail && <p className="mt-0.5 text-[12.5px] leading-[18px] text-ink-3">{row.detail}</p>}
              </div>
              {row.chip && <span className="md:w-[118px]"><DateChip words={row.chip.words} tone={row.chip.tone} /></span>}
              {row.action && Icon && <Button variant={index === 0 && row.kind !== "nothing" ? "primary" : "secondary"} icon={Icon} onClick={() => void run(row)} className="max-md:flex-1 md:min-w-[172px]">{row.action.label}</Button>}
            </li>
          );
        })}
      </ul>
      {rows.length > SHOWN && (
        <button type="button" onClick={() => setAll((value) => !value)} className="dd-press mt-2 rounded-lg px-2 py-1 text-label font-semibold text-ink-2 hover:text-ink">
          {all ? "Show fewer" : `${rows.length - SHOWN} more ${pluralize(rows.length - SHOWN, "thing")}`}
        </button>
      )}
      {sheets}
    </section>
  );
}
