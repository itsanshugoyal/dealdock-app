"use client";

import { useRef, type KeyboardEvent } from "react";
import { ChartNoAxesColumn, Clapperboard, Clock, Eye, Flag, ListChecks, Mic, Plus, Repeat2, UsersRound } from "lucide-react";
import { pieceStage, isContentDeliverable, type DealDeliverable, type DealDto, type PieceStage, type PieceTab } from "@dealdock/core";
import { dropped, inDaysWords, labelKind, pieceFacts, pieceStateWords, piecesSummary, reviewRound, weekdayDate, weekdayDateTime, type MoneyWordsContext } from "../../lib/deal-words";
import { pieceSteps } from "../../lib/piece-steps";
import { pieceTabLabels } from "../../lib/piece-tabs";
import { latestReview } from "../brand-review";
import { useFeature } from "../../lib/use-demo";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { CoverTile } from "./cover-tile";
import { PieceActionBar, useInView } from "./piece-action-bar";
import { PieceStepper } from "./piece-stepper";
import { Segmented } from "./segmented";
import { SectionHead } from "./section-head";
import { TabBeforePost } from "./tab-before-post";
import { TabBrandReview } from "./tab-brand-review";
import { TabResults } from "./tab-results";

const DOT = { neutral: "bg-ink-3", waiting: "bg-waiting", review: "bg-review", info: "bg-info", ink: "bg-primary" } as const;
const PILL = {
  neutral: "bg-inset text-ink-2", waiting: "bg-waiting-tint text-waiting", review: "bg-review-tint text-review", info: "bg-info-tint text-info", ink: "bg-primary text-on-primary",
} as const;
const TAB_ICON: Record<PieceTab, typeof Eye> = { review: Eye, post: ListChecks, results: ChartNoAxesColumn };
const FACT_ICON = { deadline: Flag, revision: Repeat2, collab: UsersRound, late: Clock } as const;
const ORDER: Record<PieceStage, number> = { with_brand: 0, ready_to_post: 1, to_make: 2, live: 3, done: 4 };
const TAB_SHORT: Record<PieceTab, string> = { review: "Review", post: "Checklist", results: "Results" };
const PILL_TONE = { review: "bg-review-tint text-review", neutral: "bg-inset text-ink-2", waiting: "bg-waiting-tint text-waiting", money: "bg-money-tint text-recovered" } as const;

/** "REEL 2 OF 2 · INSTAGRAM": which of its kind this piece is. */
function kicker(deal: DealDto, item: DealDeliverable): string {
  const kind = labelKind(item.label);
  const same = kind ? deal.terms.deliverables.filter((entry) => labelKind(entry.label) === kind) : [item];
  const place = same.indexOf(item) + 1;
  const name = kind ? kind.toUpperCase() : "SESSION";
  return `${name} ${place} OF ${same.length} · ${isContentDeliverable(item) ? "INSTAGRAM" : "IN PERSON"}`;
}

/**
 * Pieces (06 · 3–4, 08): a sentence about where each piece stands, the switcher, and the open piece with its steps,
 * facts and three tabs. Selecting a piece or a tab is the page's URL state; this draws it.
 */
export function Pieces({ deal, now, ctx, taxPercent = 0, pieceId, tab, onSelect, onTab, onAddPiece }: {
  deal: DealDto;
  now: number;
  ctx: MoneyWordsContext;
  taxPercent?: number;
  pieceId: string | null;
  tab: PieceTab;
  onSelect: (pieceId: string) => void;
  onTab: (tab: PieceTab) => void;
  onAddPiece: () => void;
}) {
  const brandReview = useFeature("brandReview");
  const locale = ctx.locale ?? "en-IN";
  const pieces = deal.terms.deliverables;
  const item = pieces.find((entry) => entry.id === pieceId) ?? null;
  const index = item ? pieces.indexOf(item) : 0;
  const settled = deal.stage === "cancelled";
  const itemDropped = item ? dropped(deal, pieceStage(deal, item)) : false;
  const sentences = piecesSummary(deal, now, ctx);
  const tabs = item ? pieceTabLabels(deal, item, ctx, brandReview) : [];
  const activeTab = tabs.find((entry) => entry.id === tab)?.id ?? tabs[0]?.id ?? "post";
  const tablist = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelInView = useInView(panel);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = [...(tablist.current?.querySelectorAll<HTMLButtonElement>("[role=tab]") ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const to = event.key === "ArrowRight" ? at + 1 : event.key === "ArrowLeft" ? at - 1 : event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : null;
    if (to === null) return;
    event.preventDefault();
    const target = buttons[(to + buttons.length) % buttons.length];
    target?.focus();
    target?.click();
  };

  const header = (piece: DealDeliverable) => {
    const stage = pieceStage(deal, piece);
    const state = pieceStateWords(deal, piece, now, ctx);
    const link = brandReview ? latestReview(deal, piece.id) : null;
    const round = reviewRound(deal, piece.id);
    const goes = piece.goLiveAt ?? piece.dueAt;
    const posted = stage === "live" || stage === "done";
    const blocked = stage === "with_brand" ? (link?.status === "changes" ? "changes asked" : "needs approval first") : stage === "to_make" ? "needs a draft first" : "";
    return (
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-eyebrow uppercase text-ink-3">{isContentDeliverable(piece) ? <Clapperboard aria-hidden size={12} /> : <Mic aria-hidden size={12} />}{kicker(deal, piece)}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 className="min-w-0 break-words text-[18px] font-bold leading-6 tracking-[-0.02em] text-ink">{piece.label}</h3>
            <span data-testid="piece-pill" className={cx("inline-flex h-[22px] items-center gap-[5px] rounded-full px-[9px] text-[12px] font-semibold", PILL[state.tone])}>
              <span aria-hidden className={cx("h-1.5 w-1.5 rounded-full", stage === "live" || stage === "done" ? "bg-current" : DOT[state.tone])} />
              {state.text.split(" · ")[0]}{stage === "with_brand" && round > 0 ? ` · round ${round}` : ""}
            </span>
          </div>
        </div>
        {goes && !settled && (
          <div className="text-right max-sm:text-left">
            <p className="text-[14.5px] font-[650] leading-5 tracking-[-0.01em] text-ink">{!isContentDeliverable(piece) ? (posted ? "Done" : "Happens") : posted ? "Went live" : "Goes live"} {weekdayDateTime(posted ? piece.postedAt ?? goes : goes, locale, ctx.timeZone)}</p>
            {!posted && <p className={cx("text-[12.5px] leading-[18px]", blocked ? "font-semibold text-waiting" : "text-ink-3")}>{inDaysWords(goes, now, ctx.timeZone)}{blocked ? ` · ${blocked}` : ""}</p>}
          </div>
        )}
      </div>
    );
  };

  return (
    <section id="pieces" aria-labelledby="pieces-heading" className="scroll-mt-28">
      <SectionHead
        id="pieces-heading"
        title="Pieces"
        count={pieces.length}
        summary={pieces.length === 0 ? "This deal lists no pieces yet." : sentences.map((sentence) => <span key={sentence.pieceId}><b className="font-semibold text-ink">{sentence.name}</b> {sentence.rest} </span>)}
      />
      <div className="rounded-card bg-surface p-3 shadow-card md:p-[18px]">
        {pieces.length === 0 ? (
          <div className="flex flex-col items-start gap-2 px-2 py-3">
            <p className="text-[14px] text-ink-2">Add each reel, story or session the deal covers to follow it from draft to results.</p>
            <Button variant="secondary" icon={Plus} onClick={onAddPiece}>Add a piece</Button>
          </div>
        ) : (
          <>
            <Segmented
              items={[...pieces].sort((a, b) => ORDER[pieceStage(deal, a)] - ORDER[pieceStage(deal, b)]).map((piece) => {
                const state = pieceStateWords(deal, piece, now, ctx);
                return {
                  id: piece.id,
                  label: `${piece.label}, ${state.text}`,
                  node: (
                    <>
                      <CoverTile item={piece} index={pieces.indexOf(piece)} seed={deal.id} size={30} height={42} muted={settled} />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-[650] leading-[18px] text-ink-2 group-aria-pressed/seg:text-ink">{piece.label}</span>
                        <span className={cx("mt-px flex items-center gap-[5px] truncate text-[11.8px] leading-4", state.tone === "waiting" ? "font-semibold text-waiting" : "text-ink-3")}>
                          <span aria-hidden className={cx("h-[7px] w-[7px] shrink-0 rounded-full", DOT[state.tone])} />
                          <span className="truncate">{state.text}</span>
                        </span>
                      </span>
                    </>
                  ),
                };
              })}
              value={item?.id ?? null}
              onChange={onSelect}
              overflowLabel="more"
              trailing={settled ? undefined : <button type="button" onClick={onAddPiece} className="dd-press inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-[12.5px] font-semibold text-ink-2 hover:bg-fill hover:text-ink"><Plus aria-hidden size={14} />Add a piece</button>}
            />
            {item && (
              <div ref={panel} className="mt-[18px] flex flex-col gap-4" data-testid="piece-panel">
                {header(item)}
                <PieceStepper steps={pieceSteps(deal, item, { timeZone: ctx.timeZone, locale, now })} stage={pieceStage(deal, item)} />
                {(() => {
                  const facts = pieceFacts(item, deal, ctx.timeZone, now, locale);
                  return facts.length > 0 ? (
                    <ul aria-label="Facts" className="flex flex-wrap gap-1.5 text-[12.5px]">
                      {facts.map((fact) => { const Icon = FACT_ICON[fact.icon]; return <li key={fact.text} className={cx("inline-flex min-h-[26px] items-center gap-1.5 rounded-lg px-2 py-0.5", fact.tone === "waiting" ? "bg-waiting-tint font-semibold text-waiting" : "bg-inset text-ink-2")}><Icon aria-hidden size={12} className="shrink-0" />{fact.text}</li>; })}
                    </ul>
                  ) : null;
                })()}
                {itemDropped ? (
                  <p className="rounded-xl bg-inset px-3.5 py-3 text-[13.5px] leading-5 text-ink-2">Dropped when the deal was cancelled{deal.cancelledAt ? ` on ${weekdayDate(deal.cancelledAt, locale, ctx.timeZone)}` : ""}. Nothing is asked of you here; its history stays on the deal.</p>
                ) : (
                <div>
                  <div ref={tablist} role="tablist" aria-label={`${item.label} tabs`} onKeyDown={onKeyDown} className="flex gap-6 overflow-x-auto overflow-y-hidden [scrollbar-width:none] max-xl:gap-4 border-b border-hairline max-sm:grid max-sm:auto-cols-fr max-sm:grid-flow-col max-sm:gap-0.5 max-sm:overflow-visible max-sm:rounded-xl max-sm:border-0 max-sm:bg-inset max-sm:p-1">
                    {tabs.map((entry) => {
                      const Icon = TAB_ICON[entry.id];
                      const selected = entry.id === activeTab;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          role="tab"
                          id={`tab-${entry.id}`}
                          aria-selected={selected}
                          aria-controls={`panel-${entry.id}`}
                          tabIndex={selected ? 0 : -1}
                          aria-label={entry.pill ? `${entry.label}, ${entry.pill.text}` : entry.label}
                          onClick={() => onTab(entry.id)}
                          className={cx("dd-press relative -mb-px flex shrink-0 items-center gap-[7px] border-b-2 px-0 py-2.5 text-[13.5px] max-sm:mb-0 max-sm:justify-center max-sm:gap-1 max-sm:rounded-lg max-sm:border-0 max-sm:px-1 max-sm:py-2 max-sm:text-[13.5px]", selected ? "border-primary font-semibold text-ink max-sm:bg-surface max-sm:shadow-raised" : "border-transparent font-medium text-ink-2 hover:text-ink")}
                        >
                          <Icon aria-hidden size={15} className={cx("max-sm:hidden", selected ? "text-ink" : "text-ink-3")} />
                          <span aria-hidden className="sm:hidden">{entry.label === "Approval" ? "Approval" : TAB_SHORT[entry.id]}</span>
                          <span className="max-sm:hidden">{entry.label}</span>
                          {entry.pill && <span className={cx("inline-flex h-5 items-center whitespace-nowrap rounded-full px-[7px] text-[11px] font-semibold", entry.pill.text.length > 8 && "max-sm:hidden", PILL_TONE[entry.pill.tone])}>{entry.pill.text}</span>}
                        </button>
                      );
                    })}
                  </div>
                  <div role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`} className="pt-4">
                    {activeTab === "review" && <TabBrandReview deal={deal} item={item} now={now} ctx={ctx} onTab={onTab} />}
                    {activeTab === "post" && <TabBeforePost deal={deal} item={item} now={now} timeZone={ctx.timeZone} locale={locale} />}
                    {activeTab === "results" && <TabResults deal={deal} item={item} now={now} ctx={ctx} index={index} />}
                  </div>
                </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
      {item && !settled && <PieceActionBar deal={deal} item={item} ctx={ctx} taxPercent={taxPercent} visible={panelInView} onOpenPiece={(target, targetTab) => { onSelect(target); if (targetTab) onTab(targetTab); }} />}
    </section>
  );
}
