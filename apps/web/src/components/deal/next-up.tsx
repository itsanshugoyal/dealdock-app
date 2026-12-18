"use client";

import { useState } from "react";
import { ChartNoAxesCombined, ChevronRight, CircleCheck, Copy, FileText, Link2, ListChecks, MessageSquareText, RefreshCw } from "lucide-react";
import { nextUp, type DealDto, type PieceTab } from "@dealdock/core";
import type { MoneyWordsContext } from "../../lib/deal-words";
import { nextUpRows, nextUpSummary, type NextUpAction, type NextUpRow } from "../../lib/next-up-rows";
import { postChecks } from "../../lib/post-checks";
import { pluralize } from "../../lib/format";
import { useFeature } from "../../lib/use-demo";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { useNextUpActions } from "./next-up-actions";
import { DateChip } from "./date-chip";
import { SectionHead } from "./section-head";

const ICON: Record<NextUpAction, typeof Copy> = {
  reminder: MessageSquareText, share: Link2, copy_review_link: Copy, share_next: Link2, checklist: ListChecks, create_invoice: FileText,
  copy_results: Copy, save_numbers: ChartNoAxesCombined, mark_done: CircleCheck, open_piece: ChevronRight, pitch: RefreshCw,
};
const BAR: Record<NextUpRow["tone"], string> = { waiting: "bg-waiting", review: "bg-review", info: "bg-info", neutral: "bg-transparent" };
const KICKER: Record<NextUpRow["tone"], string> = { waiting: "text-waiting", review: "text-review", info: "text-info", neutral: "text-ink-3" };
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
  const [all, setAll] = useState(false);
  const { run, sheets } = useNextUpActions(deal, ctx, { onOpenPiece, onReminder });
  const rows = nextUpRows(deal, nextUp(deal, now, { invoices, brandReview }), {
    now, timeZone: ctx.timeZone, locale: ctx.locale, money: ctx.money, taxPercent, brandReview,
    checksLeft: (pieceId) => { const item = deal.terms.deliverables.find((entry) => entry.id === pieceId); if (!item) return null; const { done, total } = postChecks(deal, item); return total - done; },
  });
  const shown = all ? rows : rows.slice(0, SHOWN);
  const real = rows.filter((row) => row.kind !== "nothing").length;

  return (
    <section id="next-up" aria-labelledby="next-up-heading" className="scroll-mt-28">
      <SectionHead id="next-up-heading" title="Next up" count={real} summary={nextUpSummary(deal, rows, ctx)} />
      <ul className="overflow-hidden rounded-card bg-surface shadow-card">
        {shown.map((row, index) => {
          const Icon = row.action ? ICON[row.action.id] : null;
          return (
            <li key={row.key} data-testid="next-up-row" className={cx("relative flex flex-wrap items-center gap-x-4 gap-y-3 py-4 pl-6 pr-5", index > 0 && "border-t border-hairline")}>
              {index === 0 && row.tone !== "neutral" && <span aria-hidden className={cx("absolute inset-y-0 left-0 w-1", BAR[row.tone])} />}
              <div className="min-w-0 flex-1 basis-64">
                {row.eyebrow && <p className={cx("text-eyebrow uppercase tracking-[0.08em]", KICKER[row.tone])}>{row.eyebrow}</p>}
                <p className="text-[16px] font-semibold leading-6 text-ink">{row.title}</p>
                {row.detail && <p className="mt-0.5 text-[14px] leading-5 text-ink-2">{row.detail}</p>}
              </div>
              {row.chip && <DateChip words={row.chip.words} tone={row.chip.tone} />}
              {row.action && Icon && <Button variant={index === 0 ? "primary" : "secondary"} icon={Icon} onClick={() => void run(row)}>{row.action.label}</Button>}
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
