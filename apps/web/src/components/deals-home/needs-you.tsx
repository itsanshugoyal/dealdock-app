"use client";

import { useRouter } from "next/navigation";
import { Check, ChevronRight, Clock, Copy, FileText, Link2, ListChecks, Pencil, RefreshCw, ChartNoAxesCombined } from "lucide-react";
import type { DealDto, NextUpItem, PieceTab } from "@dealdock/core";
import { dealWith } from "../../lib/deals";
import type { MoneyWordsContext } from "../../lib/deal-words";
import { nextUpRows, type NextUpAction } from "../../lib/next-up-rows";
import { useFeature } from "../../lib/use-demo";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { CoverTile } from "../deal/cover-tile";
import { DateChip } from "../deal/date-chip";
import { useNextUpActions } from "../deal/next-up-actions";

const ICON: Record<NextUpAction, typeof Copy> = {
  reminder: Pencil, share: Link2, copy_review_link: Copy, share_next: Link2, checklist: ListChecks, create_invoice: FileText,
  copy_results: Copy, save_numbers: ChartNoAxesCombined, mark_done: Check, open_piece: ChevronRight, pitch: RefreshCw,
};
const SHOWN = 4;

function NeedsRow({ deal, item, ctx, taxPercent, first }: { deal: DealDto; item: NextUpItem; ctx: MoneyWordsContext; taxPercent: number; first: boolean }) {
  const router = useRouter();
  const brandReview = useFeature("brandReview");
  const [row] = nextUpRows(deal, [item], { now: ctx.now, timeZone: ctx.timeZone, locale: ctx.locale, money: ctx.money, taxPercent, brandReview });
  const { run, sheets } = useNextUpActions(deal, ctx, { onOpenPiece: (pieceId, tab?: PieceTab) => router.push(`/deals/${encodeURIComponent(deal.id)}?piece=${encodeURIComponent(pieceId)}${tab ? `&tab=${tab}` : ""}`) });
  if (!row) return null;
  const piece = deal.terms.deliverables.find((entry) => entry.id === row.pieceId) ?? null;
  const Icon = row.action ? ICON[row.action.id] : null;
  const money = row.kind === "payment_late";
  return (
    <li data-testid="needs-row" className={cx("flex flex-col gap-2.5 px-5 py-4", !first && "border-t border-hairline")}>
      <div className="flex items-start gap-3">
        {piece
          ? <CoverTile item={piece} index={Math.max(0, deal.terms.deliverables.indexOf(piece))} size={40} />
          : <span aria-hidden className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", money ? "bg-waiting-tint text-waiting" : "bg-inset text-ink-2")}>{money ? <Clock size={18} /> : <FileText size={18} />}</span>}
        <div className="min-w-0">
          <p className="text-[15px] font-semibold leading-5 text-ink">{row.title}</p>
          <p className="mt-0.5 text-[13.5px] leading-5 text-ink-2">{dealWith(deal)}{row.detail ? ` · ${row.detail}` : ""}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-[52px]">
        {row.chip && <DateChip words={row.chip.words} tone={row.chip.tone} />}
        {row.action && Icon && <Button size="sm" variant={first ? "primary" : "secondary"} icon={Icon} onClick={() => void run(row)}>{row.action.label}</Button>}
      </div>
      {sheets}
    </li>
  );
}

/**
 * Needs you (01 · B): the things on any deal that wait on the person, the most urgent first. Each row has a date chip
 * and one button that does its own action; nothing here sends a message.
 */
export function NeedsYou({ rows, ctx, taxPercent, nextLine }: { rows: ReadonlyArray<{ deal: DealDto; item: NextUpItem }>; ctx: MoneyWordsContext; taxPercent: number; nextLine: string | null }) {
  return (
    <section aria-labelledby="needs-heading" className="flex min-w-0 flex-col rounded-card bg-surface shadow-card">
      <div className="flex items-center justify-between gap-3 px-5 pt-4">
        <h2 id="needs-heading" className="flex items-center gap-2 text-[17px] font-semibold text-ink">Needs you <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-inset px-1.5 text-label font-semibold text-ink-2">{rows.length}</span></h2>
        {rows.length > 1 && <span className="text-label text-ink-3">Oldest first</span>}
      </div>
      {rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center gap-2 px-6 py-8 text-center">
          <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl bg-money-tint text-recovered"><Check size={18} /></span>
          <p className="text-[15px] font-semibold text-ink">Nothing needs you</p>
          {nextLine && <p className="max-w-[34ch] text-[13.5px] text-ink-2">{nextLine}</p>}
        </div>
      ) : (
        <ul className="mt-2">{rows.slice(0, SHOWN).map(({ deal, item }, index) => <NeedsRow key={`${deal.id}:${item.kind}:${item.pieceId ?? item.invoiceId ?? index}`} deal={deal} item={item} ctx={ctx} taxPercent={taxPercent} first={index === 0} />)}</ul>
      )}
      {rows.length > SHOWN && <p className="border-t border-hairline px-5 py-3 text-[13.5px] text-ink-3">{rows.length - SHOWN} more waiting on the deal pages.</p>}
    </section>
  );
}
