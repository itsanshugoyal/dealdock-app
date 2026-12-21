"use client";

import Link from "next/link";
import { forwardRef } from "react";
import { Ban, ChevronDown, ChevronLeft, ChevronUp, CircleX, Link2, Pencil, Sparkles, Trash2 } from "lucide-react";
import { pieceStage, type DealDto, type DealMoneyFact, type DealPill as Pill, type PieceStage } from "@dealdock/core";
import { dealWith } from "../../lib/deals";
import { moneyHeadline, moneyLineWords, nextPostWords, pieceStateWords, shortPieceName, weekdayDate, type MoneyWordsContext } from "../../lib/deal-words";
import { copyText } from "../../lib/clipboard";
import { atHandle } from "../../lib/format";
import { Avatar } from "../ui/sender";
import { Button, IconButton } from "../ui/button";
import { Menu } from "../ui/menu";
import { cx } from "../ui/cx";
import { CoverTile, type CoverBadge } from "./cover-tile";
import { DealPill } from "./deal-pill";
import { MoneyBar } from "./money-bar";

const STAGE_BADGE: Record<PieceStage, CoverBadge> = { done: "done", live: "done", with_brand: "brand", ready_to_post: "ready", to_make: "make" };
const Dot = () => <span aria-hidden className="text-ink-3">·</span>;
const DOT: Record<string, string> = { neutral: "bg-ink-3", waiting: "bg-waiting", review: "bg-review", info: "bg-info", ink: "bg-primary" };

/** The three facts under a deal's name: money, the next post and the pieces (06 · 1). Also the deal folded bar's source of words. */
export const DealCard = forwardRef<HTMLElement, {
  deal: DealDto;
  pill: Pill;
  fact: DealMoneyFact;
  ctx: MoneyWordsContext;
  creator: string | null;
  position: { index: number; total: number; previous: DealDto | null; next: DealDto | null } | null;
  looksPaid: boolean;
  onOpenDeal: (id: string) => void;
  onOpenPiece: (pieceId: string) => void;
  onEdit: () => void;
  onCancel: () => void;
  onDelete: () => void;
}>(function DealCard({ deal, pill, fact, ctx, creator, position, looksPaid, onOpenDeal, onOpenPiece, onEdit, onCancel, onDelete }, ref) {
  const locale = ctx.locale ?? "en-IN";
  const headline = moneyHeadline(fact, ctx);
  const line = moneyLineWords(fact, deal, ctx);
  const next = nextPostWords(deal, ctx.now, ctx);
  const pieces = deal.terms.deliverables;
  const nextPiece = next ? pieces.find((item) => item.id === next.pieceId) : null;
  const doneCount = pieces.filter((item) => ["done", "live"].includes(pieceStage(deal, item))).length;
  const settled = deal.stage === "paid" || deal.stage === "cancelled";
  const agreed = `Agreed ${weekdayDate(deal.agreedAt, locale, ctx.timeZone)}`;
  const late = fact.state === "late";
  const menuItems = [
    { label: "Copy deal link", icon: Link2, onSelect: () => void copyText(`${window.location.origin}/deals/${encodeURIComponent(deal.id)}`, "Deal link copied. It opens for people in your workspace.") },
    ...(deal.stage !== "cancelled" && deal.stage !== "paid" ? [{ label: "Cancel deal", icon: Ban, onSelect: onCancel, destructive: true }] : []),
    { label: "Delete deal", icon: Trash2, onSelect: onDelete, destructive: true },
  ];
  return (
    <div className="min-w-0">
    {/* On a phone the way back, the deal-to-deal arrows and the menu sit above the card, so the name keeps its width (12 · A). */}
    <div className="mb-3 flex items-center gap-2 sm:hidden">
      <Link href="/deals" className="dd-press dd-hit mr-auto inline-flex items-center gap-0.5 text-label font-semibold text-ink-2"><ChevronLeft aria-hidden size={16} />Deals</Link>
      {position && position.total > 1 && (
        <>
          <IconButton label="Previous deal" icon={ChevronUp} variant="secondary" disabled={!position.previous} onClick={() => position.previous && onOpenDeal(position.previous.id)} />
          <IconButton label="Next deal" icon={ChevronDown} variant="secondary" disabled={!position.next} onClick={() => position.next && onOpenDeal(position.next.id)} />
        </>
      )}
      <Menu label={`More actions for ${dealWith(deal)}`} items={[{ label: "Edit deal", icon: Pencil, onSelect: onEdit }, ...menuItems]} />
    </div>
    <section ref={ref} aria-labelledby="deal-title" data-testid="deal-card" className="overflow-hidden rounded-card bg-surface shadow-card">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3 px-5 pb-4 pt-[18px]">
        <Avatar handle={deal.counterpartyHandle} name={deal.counterpartyName} size={52} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 id="deal-title" className="min-w-0 truncate text-[24px] font-bold leading-[30px] tracking-[-0.035em] text-ink"><bdi>{dealWith(deal)}</bdi></h1>
            <DealPill pill={pill} />
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] leading-5 text-ink-3">
            <span className="min-w-0 truncate font-medium text-ink-2">{deal.title}</span>
            {deal.threadId && deal.counterpartyName?.trim() && <><Dot /><span className="min-w-0 truncate">{atHandle(deal.counterpartyHandle)}</span></>}
            {creator && <><Dot /><span className="inline-flex items-center gap-1.5"><Avatar handle={creator} size={18} />{atHandle(creator)}</span></>}
            <Dot /><span>{deal.dealType === "brand" ? "Brand deal" : deal.dealType.charAt(0).toUpperCase() + deal.dealType.slice(1)}</span>
            <Dot /><span>{agreed}</span>
            <Dot />
            {deal.threadId
              ? <Link href={`/thread/${encodeURIComponent(deal.threadId)}`} className="font-semibold text-ink underline-offset-2 hover:underline">Open the conversation</Link>
              : <span>No conversation in DealDock</span>}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2 max-sm:hidden">
          {position && position.total > 1 && (
            <>
              <span className="hidden text-[13px] text-ink-3 sm:inline">{position.index} of {position.total} active</span>
              <IconButton label="Previous deal" icon={ChevronUp} variant="secondary" disabled={!position.previous} onClick={() => position.previous && onOpenDeal(position.previous.id)} />
              <IconButton label="Next deal" icon={ChevronDown} variant="secondary" disabled={!position.next} onClick={() => position.next && onOpenDeal(position.next.id)} />
            </>
          )}
          <Button variant="secondary" icon={Pencil} onClick={onEdit}>Edit deal</Button>
          <Menu label={`More actions for ${dealWith(deal)}`} items={menuItems} />
        </div>
      </div>

      <div className="grid grid-cols-2 border-t border-hairline bg-inset/30 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)] md:divide-x md:divide-hairline">
        {/* Money */}
        <div data-testid="fact-money" className="col-span-2 flex min-w-0 flex-col gap-[7px] px-5 pb-4 pt-3.5 md:col-span-1">
          <h2 className="text-eyebrow uppercase text-ink-3">Money</h2>
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className={cx("money text-[22px] font-bold leading-7 tracking-[-0.035em]", headline.amountMinor && headline.amountMinor > 0 ? "text-recovered" : "text-ink")}>{headline.text}</span>
            {headline.of && <span className="text-[13px] text-ink-3">{headline.of}</span>}
          </p>
          <MoneyBar fact={fact} />
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] leading-5">
            <span className={cx(late ? "font-semibold text-waiting" : "text-ink-2")}>{line}</span>
            {looksPaid && <span className="inline-flex h-[22px] items-center gap-1 rounded-md bg-docky-tint px-[7px] text-[11.5px] font-[650] text-docky-ink"><Sparkles aria-hidden size={12} />Looks paid</span>}
          </p>
        </div>

        {/* Next post */}
        <div data-testid="fact-next-post" className="flex min-w-0 flex-col gap-1.5 border-t border-hairline px-4 pb-4 pt-3.5 md:border-t-0 md:px-5">
          <h2 className="text-eyebrow uppercase text-ink-3">Next post</h2>
          {next && nextPiece ? (
            <button type="button" onClick={() => onOpenPiece(next.pieceId)} className="dd-press flex min-w-0 items-center gap-3 rounded-xl text-left hover:bg-inset">
              <CoverTile item={nextPiece} index={pieces.indexOf(nextPiece)} seed={deal.id} size={34} height={48} />
              <span className="min-w-0">
                <span className="block text-[14.5px] font-[650] leading-5 text-ink max-md:line-clamp-2 md:truncate">{next.title}</span>
                <span className={cx("block text-[12.5px] leading-[18px] max-md:line-clamp-2 md:truncate", next.tone === "waiting" ? "font-semibold text-waiting" : "text-ink-3")}>{next.sub}</span>
              </span>
            </button>
          ) : (
            <p className="text-[13.5px] text-ink-2">{settled ? "Nothing left to post." : pieces.length === 0 ? "No pieces listed yet." : "Nothing scheduled."}</p>
          )}
        </div>

        {/* Pieces */}
        <div data-testid="fact-pieces" className="flex min-w-0 flex-col gap-1.5 border-t border-hairline px-4 pb-4 pt-3.5 max-md:border-l md:border-t-0 md:px-5">
          <h2 className="text-eyebrow uppercase text-ink-3">Pieces</h2>
          {pieces.length === 0 ? <p className="text-[13.5px] text-ink-2">No pieces listed yet.</p> : (
            <>
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                <span className="flex flex-wrap gap-2.5 pb-1.5 pr-1">
                  {pieces.map((item, index) => <button key={item.id} type="button" aria-label={`Open ${item.label}`} onClick={() => onOpenPiece(item.id)} className="dd-press dd-hit rounded-md"><CoverTile item={item} index={index} seed={deal.id} size={20} height={36} badge={STAGE_BADGE[pieceStage(deal, item)]} /></button>)}
                </span>
                <span className="text-[15px] font-bold tracking-[-0.02em] text-ink">{doneCount} of {pieces.length} done</span>
              </div>
              <ul className="flex flex-wrap gap-x-2.5 gap-y-1 text-[12px] leading-4 text-ink-3 max-md:hidden">
                {pieces.map((item) => {
                  const state = pieceStateWords(deal, item, ctx.now, ctx);
                  const short = state.text.split(" · ")[0]!.toLowerCase();
                  return <li key={item.id} className="inline-flex items-center gap-1.5"><span aria-hidden className={cx("h-[7px] w-[7px] rounded-full", DOT[state.tone])} />{shortPieceName(item.label)} {short.replace(/^with the brand$/, "with the brand")}</li>;
                })}
              </ul>
            </>
          )}
        </div>
      </div>
      {deal.stage === "cancelled" && (
        // 07 · B12: when and why, kept on the deal. The reason is private.
        <p data-testid="deal-cancelled" className="flex items-start gap-2 border-t border-hairline bg-inset/60 px-5 py-2.5 text-[12.5px] leading-[18px] text-ink-2">
          <CircleX aria-hidden size={14} className="mt-0.5 shrink-0 text-ink-3" />
          <span>{deal.cancelledAt ? `Cancelled ${weekdayDate(deal.cancelledAt, locale, ctx.timeZone)}` : "Cancelled"}{deal.cancelReason?.trim() ? <> · “{deal.cancelReason.trim()}” <span className="text-ink-3">(only you see this)</span></> : null}</span>
        </p>
      )}
    </section>
    </div>
  );
});
