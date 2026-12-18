"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronDown, ChevronRight, RefreshCw } from "lucide-react";
import { dealMoneyFact, dealPill, nextUp, pieceStage, type DealDto } from "@dealdock/core";
import { dealRowWords, type DealListGroups } from "../../lib/deals-list";
import type { DealEvent } from "../../lib/deals-home";
import type { MoneyWordsContext } from "../../lib/deal-words";
import { nextUpRows, type NextUpRow } from "../../lib/next-up-rows";
import { dealWith } from "../../lib/deals";
import { useFeature } from "../../lib/use-demo";
import { CoverTile, type CoverBadge } from "../deal/cover-tile";
import { DealPill } from "../deal/deal-pill";
import { MoneyBar } from "../deal/money-bar";
import { useNextUpActions } from "../deal/next-up-actions";
import { Avatar } from "../ui/sender";
import { Button } from "../ui/button";
import { MoneyValue } from "../ui/money-value";
import { cx } from "../ui/cx";

const BADGE: Record<string, CoverBadge> = { done: "done", live: "live", with_brand: "brand", ready_to_post: "ready", to_make: null };

/** The columns every row and the header share: Deal, Pieces, Next date, Paid of total, Stage, Next step. */
export const LIST_GRID = "lg:grid lg:grid-cols-[minmax(190px,1.25fr)_minmax(150px,1fr)_minmax(150px,1fr)_minmax(180px,1.1fr)_minmax(120px,0.7fr)_minmax(150px,0.8fr)] lg:items-center lg:gap-4";

function DealRow({ deal, nextEvent, ctx, taxPercent, creator, dockyFind }: { deal: DealDto; nextEvent: DealEvent | null; ctx: MoneyWordsContext; taxPercent: number; creator: string | null; dockyFind: boolean }) {
  const router = useRouter();
  const invoices = useFeature("invoices");
  const brandReview = useFeature("brandReview");
  const fact = dealMoneyFact(deal, ctx.now, taxPercent);
  const pill = dealPill(deal, ctx.now);
  const words = dealRowWords(deal, fact, nextEvent, ctx);
  const first = nextUpRows(deal, nextUp(deal, ctx.now, { invoices, brandReview }).slice(0, 1), { now: ctx.now, timeZone: ctx.timeZone, locale: ctx.locale, money: ctx.money, taxPercent, brandReview })[0];
  const paid = pill === "paid";
  // Paid deals offer "Pitch again"; the rest, the one step the deal page's Next up says comes first.
  const row: NextUpRow | null = paid
    ? { key: "pitch", kind: "next_step", tone: "neutral", eyebrow: null, title: "", detail: null, chip: null, action: { id: "pitch", label: "Pitch again" }, pieceId: null, invoiceId: null, invoiceKind: null }
    : first && first.kind !== "nothing" && first.action ? first : null;
  const { run, sheets } = useNextUpActions(deal, ctx, { onOpenPiece: (pieceId, tab) => router.push(`/deals/${encodeURIComponent(deal.id)}?piece=${encodeURIComponent(pieceId)}${tab ? `&tab=${tab}` : ""}`) });
  const name = deal.counterpartyName?.trim() || dealWith(deal);
  return (
    <li data-testid="deal-row" className="group relative border-t border-hairline px-4 py-3.5 hover:bg-inset/60 md:px-5">
      <Link href={`/deals/${encodeURIComponent(deal.id)}`} aria-label={`Open ${name}: ${deal.title}`} className="absolute inset-0 z-0 focus-visible:ring-2 focus-visible:ring-focus" />
      <div className={cx("pointer-events-none relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2.5", LIST_GRID)}>
        <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-3 lg:col-auto lg:row-auto">
          <span className="relative shrink-0">
            <Avatar handle={deal.counterpartyHandle} name={name} size={40} />
            {dockyFind && <span role="img" aria-label="Docky found something for this deal" className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-docky ring-2 ring-surface" />}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold text-ink">{name}</p>
            <p className="truncate text-[13px] text-ink-2">{deal.title}{creator ? ` · @${creator}` : ""}</p>
          </div>
        </div>
        <div className="col-start-1 row-start-2 flex min-w-0 items-center gap-2.5 lg:col-auto lg:row-auto">
          <span className="flex shrink-0 -space-x-2.5">
            {deal.terms.deliverables.slice(0, 3).map((item, index) => <CoverTile key={item.id} item={item} index={index} size={28} badge={BADGE[pieceStage(deal, item)] ?? null} className="ring-2 ring-surface" />)}
          </span>
          <span className="truncate text-[13px] text-ink-2">{words.pieces}</span>
        </div>
        <div className="col-start-1 row-start-4 min-w-0 self-center lg:col-auto lg:row-auto">
          <p className={cx("text-[14px] font-semibold", words.dateTone === "late" ? "text-waiting" : "text-ink")}>{words.date}</p>
          {words.dateNote && <p className={cx("truncate text-[13px]", words.dateTone === "late" ? "font-semibold text-ink-2" : "text-ink-2")}>{words.dateNote}</p>}
        </div>
        <div className="contents lg:block lg:min-w-0">
          <p className="col-start-2 row-start-2 self-center text-right text-[14px] lg:col-auto lg:row-auto lg:text-left"><span className={cx("font-semibold", fact.paidMinor > 0 ? "text-recovered" : "text-ink")}>{words.moneyMain}</span> <span className="text-ink-2">{words.moneyRest}</span></p>
          <MoneyBar fact={fact} className="col-span-2 row-start-3 max-w-none lg:col-auto lg:row-auto lg:mt-1.5 lg:max-w-[190px]" />
        </div>
        <div className="col-start-2 row-start-1 self-center justify-self-end lg:col-auto lg:row-auto lg:justify-self-auto"><DealPill pill={pill} /></div>
        <div className="col-start-2 row-start-4 self-center justify-self-end lg:col-auto lg:row-auto lg:justify-self-start">
          {row?.action && <span className="pointer-events-auto relative z-10 inline-flex"><Button size="sm" variant={paid ? "ghost" : "secondary"} icon={paid ? RefreshCw : undefined} onClick={() => void run(row)}>{row.action.label}</Button></span>}
        </div>
      </div>
      {sheets}
    </li>
  );
}

function GroupHead({ title, count, right }: { title: string; count: number; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-hairline bg-inset/50 px-4 py-2.5 md:px-5">
      <h3 className="flex items-center gap-2 text-[14px] font-semibold text-ink">{title} <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-surface px-1.5 text-label font-semibold text-ink-2">{count}</span></h3>
      {right && <p className="text-[13px] text-ink-2">{right}</p>}
    </div>
  );
}

const PAID_SHOWN = 5;

/**
 * The deals as a table (01, 04): active first, then paid with its year line, then cancelled folded. The whole row opens
 * the deal; the row's button does its own action. A phone shows each row as a card.
 */
export function DealsListTable({ groups, ctx, taxPercent, nextEventOf, creatorOf, dockyDeals, earnedThisYearMinor, owedMinor, lateMinor, searching }: {
  groups: DealListGroups;
  ctx: MoneyWordsContext;
  taxPercent: number;
  nextEventOf: (deal: DealDto) => DealEvent | null;
  creatorOf: (deal: DealDto) => string | null;
  dockyDeals: ReadonlySet<string>;
  earnedThisYearMinor: number;
  owedMinor: number;
  lateMinor: number;
  searching: boolean;
}) {
  const [allPaid, setAllPaid] = useState(false);
  const [showCancelled, setShowCancelled] = useState(false);
  const row = (deal: DealDto) => <DealRow key={deal.id} deal={deal} nextEvent={nextEventOf(deal)} ctx={ctx} taxPercent={taxPercent} creator={creatorOf(deal)} dockyFind={dockyDeals.has(deal.id)} />;
  const paidShown = allPaid || searching ? groups.paid : groups.paid.slice(0, PAID_SHOWN);
  return (
    <div role="presentation">
      <div aria-hidden className={cx("hidden border-t border-hairline px-5 py-2 text-label font-semibold text-ink-3", LIST_GRID)}>
        <span>Deal</span><span>Pieces</span><span>Next date</span><span>Paid of total, with GST</span><span>Stage</span><span>Next step</span>
      </div>
      {groups.active.length > 0 && (
        <>
          <GroupHead title="Active" count={groups.active.length} right={owedMinor > 0 ? <>Owed <MoneyValue minor={owedMinor} mode="exact" kind="neutral" className="font-semibold text-ink" />{lateMinor > 0 ? <> · late <MoneyValue minor={lateMinor} mode="exact" kind="neutral" className="font-semibold text-waiting" /></> : null}</> : undefined} />
          <ul>{groups.active.map(row)}</ul>
        </>
      )}
      {groups.paid.length > 0 && (
        <>
          <GroupHead title="Paid" count={groups.paid.length} right={earnedThisYearMinor > 0 ? <>Earned <MoneyValue minor={earnedThisYearMinor} mode="exact" kind="neutral" className="font-semibold text-ink" /> this year · fees only</> : undefined} />
          <ul>{paidShown.map(row)}</ul>
          {groups.paid.length > PAID_SHOWN && !searching && (
            <div className="flex items-center justify-between border-t border-hairline px-5 py-2.5 text-[13px]">
              <button type="button" onClick={() => setAllPaid((value) => !value)} className="dd-press font-semibold text-ink-2 hover:text-ink">{allPaid ? "Show fewer" : `Show ${groups.paid.length - PAID_SHOWN} more`}</button>
              <Link href="/ledger" className="font-semibold text-ink-2 hover:text-ink">See all on Revenue</Link>
            </div>
          )}
        </>
      )}
      {groups.cancelled.length > 0 && (
        <>
          <button type="button" onClick={() => setShowCancelled((value) => !value)} aria-expanded={showCancelled} className="dd-press flex w-full items-center gap-2 border-t border-hairline bg-inset/50 px-4 py-2.5 text-left text-[14px] font-semibold text-ink md:px-5">
            {showCancelled ? <ChevronDown aria-hidden size={15} /> : <ChevronRight aria-hidden size={15} />}Cancelled <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-surface px-1.5 text-label font-semibold text-ink-2">{groups.cancelled.length}</span>
          </button>
          {(showCancelled || searching) && <ul>{groups.cancelled.map(row)}</ul>}
        </>
      )}
    </div>
  );
}
