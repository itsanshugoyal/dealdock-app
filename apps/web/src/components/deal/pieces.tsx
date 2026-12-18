"use client";

import { useRef, type KeyboardEvent } from "react";
import { Eye, ListChecks, Plus, ChartNoAxesCombined } from "lucide-react";
import { pieceStage, isContentDeliverable, type DealDeliverable, type DealDto, type PieceStage, type PieceTab } from "@dealdock/core";
import { inDaysWords, pieceFacts, pieceStateWords, piecesSummary, reviewRound, weekdayDateTime, type MoneyWordsContext } from "../../lib/deal-words";
import { pieceSteps } from "../../lib/piece-steps";
import { pieceTabLabels } from "../../lib/piece-tabs";
import { latestReview } from "../brand-review";
import { useFeature } from "../../lib/use-demo";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { CoverTile, type CoverBadge } from "./cover-tile";
import { PieceActionBar, useInView } from "./piece-action-bar";
import { PieceStepper } from "./piece-stepper";
import { Segmented } from "./segmented";
import { SectionHead } from "./section-head";
import { TabBeforePost } from "./tab-before-post";
import { TabBrandReview } from "./tab-brand-review";
import { TabResults } from "./tab-results";

const BADGE: Record<PieceStage, CoverBadge> = { done: "done", live: "done", with_brand: "brand", ready_to_post: "ready", to_make: null };
const DOT = { neutral: "bg-ink-3", waiting: "bg-waiting", review: "bg-review", info: "bg-info", ink: "bg-primary" } as const;
const PILL = {
  neutral: "bg-inset text-ink-2", waiting: "bg-waiting-tint text-waiting", review: "bg-review-tint text-review", info: "bg-info-tint text-info", ink: "bg-primary text-on-primary",
} as const;
const TAB_ICON: Record<PieceTab, typeof Eye> = { review: Eye, post: ListChecks, results: ChartNoAxesCombined };
const TAB_SHORT: Record<PieceTab, string> = { review: "Review", post: "Checklist", results: "Results" };
const PILL_TONE = { neutral: "bg-inset text-ink-2", waiting: "bg-waiting-tint text-waiting", money: "bg-money-tint text-recovered" } as const;

/** "REEL 2 OF 2 · INSTAGRAM": which of its kind this piece is. */
function kicker(deal: DealDto, item: DealDeliverable): string {
  const kind = (/^\s*(?:\d+\s+|one\s+|an?\s+)?(reel|story|post|carousel|video|short)s?\b/i.exec(item.label)?.[1] ?? "").toLowerCase();
  const same = kind ? deal.terms.deliverables.filter((entry) => new RegExp(`\\b${kind}`, "i").test(entry.label)) : [item];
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
          <p className="text-eyebrow uppercase tracking-[0.08em] text-ink-3">{kicker(deal, piece)}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="min-w-0 break-words text-[22px] font-semibold leading-7 tracking-[-0.015em] text-ink">{piece.label}</h3>
            <span data-testid="piece-pill" className={cx("inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-caption font-semibold", PILL[state.tone])}>
              <span aria-hidden className={cx("h-1.5 w-1.5 rounded-full", DOT[state.tone])} />
              {state.text.split(" · ")[0]}{stage === "with_brand" && round > 0 ? ` · round ${round}` : ""}
            </span>
          </div>
        </div>
        {goes && !settled && (
          <div className="text-right max-sm:text-left">
            <p className="text-[15px] font-semibold text-ink">{posted ? "Went live" : "Goes live"} {weekdayDateTime(posted ? piece.postedAt ?? goes : goes, locale, ctx.timeZone)}</p>
            {!posted && <p className={cx("text-[14px]", blocked ? "font-semibold text-waiting" : "text-ink-2")}>{inDaysWords(goes, now, ctx.timeZone)}{blocked ? ` · ${blocked}` : ""}</p>}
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
      <div className="rounded-card bg-surface p-3 shadow-card md:p-4">
        {pieces.length === 0 ? (
          <div className="flex flex-col items-start gap-2 px-2 py-3">
            <p className="text-[14px] text-ink-2">Add each reel, story or session the deal covers to follow it from draft to results.</p>
            <Button variant="secondary" icon={Plus} onClick={onAddPiece}>Add a piece</Button>
          </div>
        ) : (
          <>
            <Segmented
              items={pieces.map((piece, position) => {
                const stage = pieceStage(deal, piece);
                const state = pieceStateWords(deal, piece, now, ctx);
                return {
                  id: piece.id,
                  label: `${piece.label}, ${state.text}`,
                  node: (
                    <>
                      <CoverTile item={piece} index={position} size={40} badge={BADGE[stage]} />
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-semibold text-ink">{piece.label}</span>
                        <span className={cx("flex items-center gap-1.5 truncate text-[13px]", state.tone === "waiting" ? "font-semibold text-waiting" : "text-ink-2")}>
                          <span aria-hidden className={cx("h-1.5 w-1.5 shrink-0 rounded-full", DOT[state.tone])} />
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
              trailing={<button type="button" onClick={onAddPiece} className="dd-press inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-label font-semibold text-ink-2 hover:bg-fill hover:text-ink"><Plus aria-hidden size={14} />Add a piece</button>}
            />
            {item && (
              <div ref={panel} className="mt-5 flex flex-col gap-5 px-1 md:px-2" data-testid="piece-panel">
                {header(item)}
                <PieceStepper steps={pieceSteps(deal, item, { timeZone: ctx.timeZone, locale, now })} stage={pieceStage(deal, item)} />
                {(() => {
                  const facts = pieceFacts(item, deal, ctx.timeZone, now, locale);
                  return facts.length > 0 ? (
                    <ul aria-label="Facts" className="flex flex-wrap gap-x-5 gap-y-1 text-[14px]">
                      {facts.map((fact) => <li key={fact.text} className={fact.tone === "waiting" ? "font-semibold text-waiting" : "text-ink-2"}>{fact.text}</li>)}
                    </ul>
                  ) : null;
                })()}
                <div>
                  <div ref={tablist} role="tablist" aria-label={`${item.label} tabs`} onKeyDown={onKeyDown} className="flex gap-1 overflow-x-auto border-b border-hairline max-sm:grid max-sm:auto-cols-fr max-sm:grid-flow-col max-sm:gap-0.5 max-sm:overflow-visible max-sm:rounded-xl max-sm:border-0 max-sm:bg-inset max-sm:p-1">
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
                          className={cx("dd-press relative -mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-[15px] max-sm:mb-0 max-sm:justify-center max-sm:gap-1 max-sm:rounded-lg max-sm:border-0 max-sm:px-1 max-sm:py-2 max-sm:text-[13.5px]", selected ? "border-primary font-semibold text-ink max-sm:bg-surface max-sm:shadow-raised" : "border-transparent font-medium text-ink-2 hover:text-ink")}
                        >
                          <Icon aria-hidden size={16} className="text-ink-3 max-sm:hidden" />
                          <span aria-hidden className="sm:hidden">{entry.label === "Approval" ? "Approval" : TAB_SHORT[entry.id]}</span>
                          <span className="max-sm:hidden">{entry.label}</span>
                          {entry.pill && <span className={cx("inline-flex h-5 items-center whitespace-nowrap rounded-md px-1.5 text-label font-semibold", entry.pill.text.length > 8 && "max-sm:hidden", PILL_TONE[entry.pill.tone])}>{entry.pill.text}</span>}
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
              </div>
            )}
          </>
        )}
      </div>
      {item && <PieceActionBar deal={deal} item={item} ctx={ctx} taxPercent={taxPercent} visible={panelInView} onOpenPiece={(target, targetTab) => { onSelect(target); if (targetTab) onTab(targetTab); }} />}
    </section>
  );
}
