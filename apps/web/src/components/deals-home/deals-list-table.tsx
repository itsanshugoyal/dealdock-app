"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { dealMoneyFact, dealPill, nextUp, pieceStage, type DealDto } from "@dealdock/core";
import { dealRowWords, type DealListGroups } from "../../lib/deals-list";
import type { DealEvent } from "../../lib/deals-home";
import type { MoneyWordsContext } from "../../lib/deal-words";
import { nextUpRows, type NextUpRow } from "../../lib/next-up-rows";
import { dealWith } from "../../lib/deals";
import { useFeature } from "../../lib/use-demo";
import { ACTION_ICON } from "../deal/action-icon";
import { CoverTile, type CoverBadge } from "../deal/cover-tile";
import { DealPill } from "../deal/deal-pill";
import { MoneyBar } from "../deal/money-bar";
import { useNextUpActions } from "../deal/next-up-actions";
import { DockyMark } from "../docky";
import { Avatar } from "../ui/sender";
import { Button } from "../ui/button";
import { Count } from "../ui/card-head";
import { MoneyValue } from "../ui/money-value";
import { cx } from "../ui/cx";

const BADGE: Record<string, CoverBadge> = { done: "done", live: "live", with_brand: "brand", ready_to_post: "ready", to_make: "make" };

/** The columns every row and the header share: Deal, Pieces, Next date, Paid of total, Stage, Next step. */
export const LIST_GRID = "lg:grid lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.5fr)_minmax(0,1.45fr)_minmax(0,1.35fr)_minmax(0,1.05fr)_minmax(0,1.25fr)] lg:items-center lg:gap-4";

function DealRow({ deal, nextEvent, ctx, taxPercent, creator, dockyFind }: { deal: DealDto; nextEvent: DealEvent | null; ctx: MoneyWordsContext; taxPercent: number; creator: string | null; dockyFind: boolean }) {
  const router = useRouter();
  const invoices = useFeature("invoices");
  const brandReview = useFeature("brandReview");
  const fact = dealMoneyFact(deal, ctx.now, taxPercent);
  const pill = dealPill(deal, ctx.now);
  const words = dealRowWords(deal, fact, nextEvent, ctx);
  const first = nextUpRows(deal, nextUp(deal, ctx.now, { invoices, brandReview, timeZone: ctx.timeZone }).slice(0, 1), { now: ctx.now, timeZone: ctx.timeZone, locale: ctx.locale, money: ctx.money, taxPercent, brandReview })[0];
  const paid = pill === "paid";
  // Paid deals offer "Pitch again"; the rest, the one step the deal page's Next up says comes first.
  const row: NextUpRow | null = paid
    ? { key: "pitch", kind: "next_step", tone: "neutral", eyebrow: null, title: "", detail: null, chip: null, action: { id: "pitch", label: "Pitch again" }, pieceId: null, invoiceId: null, invoiceKind: null }
    : first && first.kind !== "nothing" && first.action ? first : null;
  const { run, sheets } = useNextUpActions(deal, ctx, { onOpenPiece: (pieceId, tab) => router.push(`/deals/${encodeURIComponent(deal.id)}?piece=${encodeURIComponent(pieceId)}${tab ? `&tab=${tab}` : ""}`) });
  const name = deal.counterpartyName?.trim() || dealWith(deal);
  return (
    <li data-testid="deal-row" className="group relative border-t border-hairline px-4 py-3.5 hover:bg-inset/60 md:px-[18px] lg:flex lg:min-h-[72px] lg:flex-col lg:justify-center lg:py-2.5">
      <Link href={`/deals/${encodeURIComponent(deal.id)}`} aria-label={`Open ${name}: ${deal.title}`} className="absolute inset-0 z-0 focus-visible:ring-2 focus-visible:ring-focus" />
      <div className={cx("pointer-events-none relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2.5", LIST_GRID)}>
        <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-3 lg:col-auto lg:row-auto">
          <span className="relative shrink-0">
            <Avatar handle={deal.counterpartyHandle} name={name} size={40} />
            {dockyFind && <span role="img" aria-label="Docky found something for this deal" className="absolute -bottom-1.5 -right-1.5 flex rounded-full ring-2 ring-surface"><DockyMark size={18} /></span>}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[14px] font-[650] leading-5 text-ink">{name}</p>
            <p className="truncate text-[12.5px] leading-[18px] text-ink-3">{deal.title}{creator ? ` · @${creator}` : ""}</p>
          </div>
        </div>
        <div className="col-start-1 row-start-2 flex min-w-0 items-center gap-2.5 lg:col-auto lg:row-auto">
          <span className="flex shrink-0 items-center gap-2.5 pb-[5px] pr-1.5">
            {deal.terms.deliverables.slice(0, 3).map((item, index) => <CoverTile key={item.id} item={item} index={index} seed={deal.id} size={24} badge={BADGE[pieceStage(deal, item)] ?? null} />)}
          </span>
          <span className="whitespace-nowrap text-[12px] text-ink-3">{words.pieces}</span>
        </div>
        <div className="col-start-1 row-start-4 min-w-0 self-center lg:col-auto lg:row-auto">
          <p className={cx("text-[13.5px] font-semibold leading-5", words.dateTone === "late" ? "text-waiting" : "text-ink")}>{words.date}</p>
          {words.dateNote && <p className={cx("text-[12.5px] leading-[18px] lg:truncate", words.dateTone === "late" ? "font-medium text-ink-2" : "text-ink-3")}>{words.dateNote}</p>}
        </div>
        <div className="contents lg:block lg:min-w-0">
          <p className="col-start-2 row-start-2 self-center text-right text-[13.5px] leading-5 lg:col-auto lg:row-auto lg:text-left"><span className={cx("font-[650] tabular-nums", fact.paidMinor > 0 ? "text-recovered" : "text-ink")}>{words.moneyMain}</span> <span className="text-[12.5px] text-ink-3">{words.moneyRest}</span></p>
          <MoneyBar fact={fact} className="col-span-2 row-start-3 max-w-none lg:col-auto lg:row-auto lg:mt-1.5" />
        </div>
        <div className="col-start-2 row-start-1 self-center justify-self-end lg:col-auto lg:row-auto lg:justify-self-auto"><DealPill pill={pill} /></div>
        <div className="col-start-2 row-start-4 self-center justify-self-end lg:col-auto lg:row-auto lg:justify-self-start">
          {row?.action && <span className="pointer-events-auto relative z-10 inline-flex"><Button size="sm" variant={paid ? "ghost" : "secondary"} icon={ACTION_ICON[row.action.id]} className={cx(paid && "lg:-ml-2.5")} onClick={() => void run(row)}>{row.action.label}</Button></span>}
        </div>
      </div>
      {sheets}
    </li>
  );
}

function GroupHead({ title, count, right }: { title: string; count: number; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 min-h-[38px] border-t border-hairline bg-inset/45 px-4 py-1.5 md:px-[18px]">
      <h3 className="flex items-center gap-2 text-[12.8px] font-[650] text-ink">{title} <Count>{count}</Count></h3>
      {right && <p className="text-[12.5px] text-ink-3">{right}</p>}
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
  // Invoices kept open when their deal was cancelled are still owed, so the folded group says so.
  const kept = groups.cancelled.reduce((sum, deal) => { const fact = dealMoneyFact(deal, ctx.now, taxPercent); return { owed: sum.owed + fact.owedMinor, late: sum.late + fact.lateMinor }; }, { owed: 0, late: 0 });
  const owedLine = (owed: number, late: number) => (owed > 0 ? <>Owed <MoneyValue minor={owed} mode="exact" className="font-[650] text-ink" />{late > 0 ? <> · late <MoneyValue minor={late} mode="exact" className="font-[650] text-waiting" /></> : null}</> : undefined);
  const paidShown = allPaid || searching ? groups.paid : groups.paid.slice(0, PAID_SHOWN);
  return (
    <div role="presentation">
      <div aria-hidden className={cx("hidden h-9 border-t border-hairline bg-inset/45 px-[18px] text-[12px] font-semibold text-ink-3", LIST_GRID)}>
        <span>Deal</span><span>Pieces</span><span>Next date</span><span>Paid of total, with GST</span><span>Stage</span><span>Next step</span>
      </div>
      {groups.active.length > 0 && (
        <>
          <GroupHead title="Active" count={groups.active.length} right={owedLine(owedMinor, lateMinor)} />
          <ul>{groups.active.map(row)}</ul>
        </>
      )}
      {groups.paid.length > 0 && (
        <>
          <GroupHead title="Paid" count={groups.paid.length} right={earnedThisYearMinor > 0 ? <>Earned <MoneyValue minor={earnedThisYearMinor} mode="exact" className="font-[650] text-recovered" /> this year · fees only</> : undefined} />
          <ul>{paidShown.map(row)}</ul>
          {groups.paid.length > PAID_SHOWN && !searching && (
            <div className="flex items-center justify-between border-t border-hairline px-4 py-2.5 text-[12.5px] md:px-[18px]">
              <button type="button" onClick={() => setAllPaid((value) => !value)} className="dd-press font-semibold text-ink-2 hover:text-ink">{allPaid ? "Show fewer" : `Show ${groups.paid.length - PAID_SHOWN} more`}</button>
              <Link href="/ledger" className="font-semibold text-ink-2 hover:text-ink">See all on Revenue</Link>
            </div>
          )}
        </>
      )}
      {groups.cancelled.length > 0 && (
        <>
          <button type="button" onClick={() => setShowCancelled((value) => !value)} aria-expanded={showCancelled} className="dd-press flex w-full items-center gap-2 border-t border-hairline bg-inset/45 px-4 py-2.5 text-left text-[12.8px] font-[650] text-ink md:px-[18px]">
            {showCancelled ? <ChevronDown aria-hidden size={15} /> : <ChevronRight aria-hidden size={15} />}Cancelled <Count>{groups.cancelled.length}</Count>
            {kept.owed > 0 && <span className="ml-auto text-[12.5px] font-normal text-ink-3">{owedLine(kept.owed, kept.late)}</span>}
          </button>
          {(showCancelled || searching) && <ul>{groups.cancelled.map(row)}</ul>}
        </>
      )}
    </div>
  );
}
