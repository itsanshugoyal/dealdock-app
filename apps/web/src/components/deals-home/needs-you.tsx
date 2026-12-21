"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Clock, FilePlus2 } from "lucide-react";
import type { DealDto, NextUpItem, PieceTab } from "@dealdock/core";
import { dealWith } from "../../lib/deals";
import type { MoneyWordsContext } from "../../lib/deal-words";
import { nextUpRows, type NextUpRow } from "../../lib/next-up-rows";
import { useFeature } from "../../lib/use-demo";
import { Button } from "../ui/button";
import { CardHead } from "../ui/card-head";
import { cx } from "../ui/cx";
import { ACTION_ICON } from "../deal/action-icon";
import { CoverTile } from "../deal/cover-tile";
import { DateChip } from "../deal/date-chip";
import { useNextUpActions } from "../deal/next-up-actions";

const SHOWN = 4;

/** A row here stands away from its deal, so it names the brand and the money, and keeps the date short (01 · B). */
function homeWords(row: NextUpRow, brand: string): { title: string; detail: string } {
  const detail = row.detail ?? "";
  if (row.kind === "payment_late") {
    const [owed, ...rest] = detail.split(" · ");
    return rest.length ? { title: `${owed} from ${brand} is ${row.chip?.words ?? "late"}`, detail: `Invoice ${rest.join(" · ")}` } : { title: `${brand}'s payment is ${row.chip?.words ?? "late"}`, detail: detail.charAt(0).toUpperCase() + detail.slice(1) };
  }
  if (row.kind === "approval_blocks_post") return { title: row.title, detail: `${brand} · ${detail.split(" · ").slice(0, 2).join(" · ")}` };
  return { title: row.title, detail: detail ? `${brand} · ${detail}` : brand };
}

function NeedsRow({ deal, item, ctx, taxPercent, first }: { deal: DealDto; item: NextUpItem; ctx: MoneyWordsContext; taxPercent: number; first: boolean }) {
  const router = useRouter();
  const brandReview = useFeature("brandReview");
  const [row] = nextUpRows(deal, [item], { now: ctx.now, timeZone: ctx.timeZone, locale: ctx.locale, money: ctx.money, taxPercent, brandReview });
  const { run, sheets } = useNextUpActions(deal, ctx, { onOpenPiece: (pieceId, tab?: PieceTab) => router.push(`/deals/${encodeURIComponent(deal.id)}?piece=${encodeURIComponent(pieceId)}${tab ? `&tab=${tab}` : ""}`) });
  if (!row) return null;
  const piece = deal.terms.deliverables.find((entry) => entry.id === row.pieceId) ?? null;
  const Icon = row.action ? ACTION_ICON[row.action.id] : null;
  const money = row.kind === "payment_late";
  const words = homeWords(row, dealWith(deal));
  return (
    <li data-testid="needs-row" className={cx("flex flex-col gap-2 px-4 py-3", !first && "border-t border-hairline")}>
      <div className="flex items-start gap-3">
        {piece
          ? <CoverTile item={piece} index={Math.max(0, deal.terms.deliverables.indexOf(piece))} seed={deal.id} size={30} height={42} badge={row.tone === "review" ? "brand" : row.action?.id === "copy_results" || row.action?.id === "save_numbers" ? "live" : row.tone === "info" ? "ready" : "make"} />
          : <span aria-hidden className={cx("flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px]", money ? "bg-waiting-tint text-waiting" : "bg-inset text-ink-2")}>{money ? <Clock size={15} /> : <FilePlus2 size={15} />}</span>}
        <div className="min-w-0">
          <p className="text-[13.5px] font-[650] leading-[19px] text-ink">{words.title}</p>
          <p className="mt-px text-[12.5px] leading-[18px] text-ink-3">{words.detail}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-[42px]">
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
  const [all, setAll] = useState(false);
  return (
    <section aria-labelledby="needs-heading" className="flex min-w-0 flex-col rounded-card bg-surface shadow-card">
      <CardHead id="needs-heading" title="Needs you" count={rows.length} aside={rows.length > 1 ? "Most urgent first" : null} />
      {rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center gap-2 px-6 py-8 text-center">
          <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl bg-money-tint text-recovered"><Check size={18} /></span>
          <p className="text-[15px] font-semibold text-ink">Nothing needs you</p>
          {nextLine && <p className="max-w-[34ch] text-[13.5px] text-ink-2">{nextLine}</p>}
        </div>
      ) : (
        <ul>{(all ? rows : rows.slice(0, SHOWN)).map(({ deal, item }, index) => <NeedsRow key={`${deal.id}:${item.kind}:${item.pieceId ?? item.invoiceId ?? index}`} deal={deal} item={item} ctx={ctx} taxPercent={taxPercent} first={index === 0} />)}</ul>
      )}
      {rows.length > SHOWN && (
        <div className="mt-auto border-t border-hairline px-[18px] pb-3 pt-2.5">
          <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="dd-press dd-hit text-[12.5px] font-semibold leading-5 text-brand hover:text-brand-strong">{all ? "Show fewer" : `Show ${rows.length - SHOWN} more`}</button>
        </div>
      )}
    </section>
  );
}
