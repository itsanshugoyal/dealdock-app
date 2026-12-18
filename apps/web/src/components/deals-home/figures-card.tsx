"use client";

import Link from "next/link";
import type { DealDto } from "@dealdock/core";
import type { HomeFigures } from "../../lib/deals-home";
import { weekdayDateTime, shortPieceName, type MoneyWordsContext } from "../../lib/deal-words";
import { dealWith } from "../../lib/deals";
import { CoverTile } from "../deal/cover-tile";
import { cx } from "../ui/cx";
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
  const cell = "min-w-0 w-[188px] shrink-0 snap-start rounded-card bg-surface px-4 py-3.5 shadow-card sm:w-auto sm:rounded-none sm:px-5 sm:py-4 sm:shadow-none md:px-6 md:py-5";
  const label = "text-eyebrow uppercase tracking-[0.08em] text-ink-3";
  return (
    <section aria-label="Your deals in four figures" className="-mx-4 flex scroll-px-4 snap-x gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:gap-0 sm:overflow-hidden sm:rounded-card sm:bg-surface sm:p-0 sm:shadow-card lg:grid-cols-4 lg:divide-x lg:divide-hairline">
      <div className={cell} data-testid="figure-owed">
        <p className={label}>Owed to you</p>
        <p className="mt-1.5 text-[28px] font-bold leading-8 tracking-[-0.02em] text-ink"><MoneyValue minor={figures.owedMinor} mode="exact" kind="neutral" /></p>
        <p className="mt-2 text-[13.5px] text-ink-2">
          {figures.lateMinor > 0
            ? <><span className="font-semibold text-waiting"><MoneyValue minor={figures.lateMinor} mode="exact" kind="neutral" /> late</span>{figures.lateBrand ? <> · {figures.lateBrand}</> : null}</>
            : figures.owedMinor > 0 ? "Nothing is late" : "Nothing is owed right now"}
        </p>
      </div>
      <div className={cell} data-testid="figure-earned">
        <p className={label}>Earned in {figures.monthLabel}</p>
        <p className="mt-1.5 text-[28px] font-bold leading-8 tracking-[-0.02em] text-recovered"><MoneyValue minor={figures.earnedThisMonthMinor} mode="exact" kind="neutral" /></p>
        <p className="mt-2 text-[13.5px] text-ink-2">{figures.earnedPayments} {figures.earnedPayments === 1 ? "payment" : "payments"} · fees only, without GST</p>
      </div>
      <div className={cx(cell, "w-[260px] sm:w-auto")} data-testid="figure-next-post">
        <p className={label}>Next post</p>
        {post && postDeal && postItem ? (
          <Link href={`/deals/${encodeURIComponent(postDeal.id)}?piece=${encodeURIComponent(postItem.id)}`} className="dd-press mt-1.5 flex items-center gap-3 rounded-xl">
            <CoverTile item={postItem} index={Math.max(0, postDeal.terms.deliverables.indexOf(postItem))} size={40} />
            <span className="min-w-0">
              <span className="block truncate text-[16px] font-semibold text-ink">{shortPieceName(postItem.label)} · {weekdayDateTime(post.at, ctx.locale ?? "en-IN", ctx.timeZone)}</span>
              <span className="block truncate text-[13.5px] text-ink-2">{dealWith(postDeal)} · <span className={post.approved ? "text-info" : "font-semibold text-waiting"}>{post.approved ? "approved" : "not approved yet"}</span></span>
            </span>
          </Link>
        ) : <p className="mt-2 text-[14px] text-ink-2">No post is scheduled. Add a go-live date to a piece and it shows here.</p>}
      </div>
      <div className={cell} data-testid="figure-talks">
        <p className={label}>In talks</p>
        <p className="mt-1.5 text-[28px] font-bold leading-8 tracking-[-0.02em] text-ink">{figures.inTalks} {figures.inTalks === 1 ? "brand" : "brands"}</p>
        {couldBe && couldBe.maxMinor > 0 && <p className="mt-2 text-[13.5px] text-ink-2">could be <MoneyValue minor={couldBe.minMinor} maxMinor={couldBe.maxMinor} mode="range" kind="neutral" /></p>}
      </div>
    </section>
  );
}
