"use client";

import Link from "next/link";
import type { DealDto } from "@dealdock/core";
import type { HomeFigures } from "../../lib/deals-home";
import { weekdayDateTime, shortPieceName, type MoneyWordsContext } from "../../lib/deal-words";
import { dealWith } from "../../lib/deals";
import { CoverTile } from "../deal/cover-tile";
import { cx } from "../ui/cx";
import { FIGURE_LABEL } from "../ui/card-head";
import { MoneyValue } from "../ui/money-value";

/**
 * The four figures (01 · A): owed, earned this month (fees only, as Revenue counts it), the next post and the
 * conversations still talking. One card, four cells; a cell that has nothing to say says what comes next.
 */
export function FiguresCard({ figures, deals, ctx, couldBe }: { figures: HomeFigures; deals: readonly DealDto[]; ctx: MoneyWordsContext; couldBe: { minMinor: number; maxMinor: number } | null }) {
  const post = figures.nextPost;
  const postDeal = post ? deals.find((deal) => deal.id === post.dealId) ?? null : null;
  const postItem = postDeal?.terms.deliverables.find((item) => item.id === post?.pieceId) ?? null;
  // On a phone each figure is its own card in a row that scrolls sideways; from tablets up they share one card.
  const cell = "min-w-0 w-[188px] shrink-0 snap-start rounded-card bg-surface px-4 py-3.5 shadow-card sm:w-auto sm:rounded-none sm:px-5 sm:pb-4 sm:pt-3.5 sm:shadow-none";
  const label = FIGURE_LABEL;
  const value = "mt-1 text-[24px] font-bold leading-[30px] tracking-[-0.035em]";
  const note = "mt-[3px] text-[12.5px] leading-[18px] text-ink-3";
  return (
    <section aria-label="Your deals in four figures" className="-mx-4 flex scroll-px-4 snap-x gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:gap-0 sm:overflow-hidden sm:rounded-card sm:bg-surface sm:p-0 sm:shadow-card lg:grid-cols-[1fr_1fr_1.25fr_1fr] lg:divide-x lg:divide-hairline">
      <div className={cell} data-testid="figure-owed">
        <p className={label}>Owed to you</p>
        <p className={cx(value, "text-ink")}><MoneyValue minor={figures.owedMinor} mode="exact" /></p>
        <p className={note}>
          {figures.lateMinor > 0
            ? <><span className="font-semibold text-waiting"><MoneyValue minor={figures.lateMinor} mode="exact" /> late</span>{figures.lateBrand ? <> · {figures.lateBrand}</> : null}</>
            : figures.owedMinor > 0 ? "Nothing is late" : "Nothing is owed right now"}
        </p>
      </div>
      <div className={cell} data-testid="figure-earned">
        <p className={label}>Earned in {figures.monthLabel}</p>
        <p className={cx(value, figures.earnedThisMonthMinor > 0 ? "text-recovered" : "text-ink")}><MoneyValue minor={figures.earnedThisMonthMinor} mode="exact" /></p>
        <p className={note}>{figures.earnedPayments} {figures.earnedPayments === 1 ? "payment" : "payments"} · fees only, without GST</p>
      </div>
      <div className={cx(cell, "w-[260px] sm:w-auto")} data-testid="figure-next-post">
        <p className={label}>Next post</p>
        {post && postDeal && postItem ? (
          <Link href={`/deals/${encodeURIComponent(postDeal.id)}?piece=${encodeURIComponent(postItem.id)}`} className="dd-press mt-1.5 flex items-center gap-3 rounded-xl">
            <CoverTile item={postItem} index={Math.max(0, postDeal.terms.deliverables.indexOf(postItem))} seed={postDeal.id} size={30} height={42} />
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-[650] leading-5 tracking-[-0.01em] text-ink">{shortPieceName(postItem.label)} · {weekdayDateTime(post.at, ctx.locale ?? "en-IN", ctx.timeZone)}</span>
              <span className="mt-px block truncate text-[12.5px] leading-[18px] text-ink-3">{dealWith(postDeal)} · <span className={post.approved ? "text-info" : "font-semibold text-waiting"}>{post.approved ? "approved" : "not approved yet"}</span></span>
            </span>
          </Link>
        ) : <p className={note}>No post is scheduled. Add a go-live date to a piece and it shows here.</p>}
      </div>
      <div className={cell} data-testid="figure-talks">
        <p className={label}>In talks</p>
        <p className={cx(value, "text-ink")}>{figures.inTalks} <span className="text-[15px] tracking-[-0.01em]">{figures.inTalks === 1 ? "conversation" : "conversations"}</span></p>
        {couldBe && couldBe.maxMinor > 0 && <p className={note}>could be <MoneyValue minor={couldBe.minMinor} maxMinor={couldBe.maxMinor} mode="range" /></p>}
      </div>
    </section>
  );
}
