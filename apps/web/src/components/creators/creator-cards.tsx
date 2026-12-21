"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { coverPieces, creatorHeadline, creatorHref, dayLong, monthText, nextWords, replyNote, type CreatorView, type WordsContext } from "../../lib/creators";
import { compactCount } from "../../lib/format";
import { cx } from "../ui/cx";
import { MoneyValue } from "../ui/money-value";
import { Avatar } from "../ui/sender";
import { CoverBand, GoalRing, NextButton } from "./parts";
import { EarnedNote, OwedNote } from "./creators-table";
import type { CreatorSheetState } from "./sheets";

/**
 * Phones and tablets: one card per creator, the one who needs the team first
 * at the front. On a phone the cards swipe, with the others' names below.
 */
export function CreatorCards({ views, ctx, onSheet }: { views: readonly CreatorView[]; ctx: WordsContext; onSheet: (state: CreatorSheetState) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const current = Math.min(at, views.length - 1);
  const show = (index: number) => {
    const node = track.current;
    const card = node?.children[index] as HTMLElement | undefined;
    if (node && card) node.scrollTo({ left: card.offsetLeft - node.offsetLeft - 16, behavior: "smooth" });
    setAt(index);
  };
  return (
    <div>
      <div
        ref={track}
        onScroll={(event) => { const node = event.currentTarget; const width = (node.firstElementChild as HTMLElement | null)?.offsetWidth ?? node.clientWidth; setAt(Math.round(node.scrollLeft / Math.max(1, width + 12))); }}
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 pt-1 [scrollbar-width:none] md:grid md:grid-cols-2 md:gap-5 md:overflow-visible md:px-8 [&::-webkit-scrollbar]:hidden"
      >
        {views.map((view) => <Card key={view.creator.id} view={view} ctx={ctx} alone={views.length === 1} onSheet={onSheet} />)}
      </div>
      {views.length > 1 && (
        <div className="md:hidden">
          <div aria-hidden className="mt-1 flex justify-center gap-1.5">
            {views.map((view, index) => <span key={view.creator.id} className={cx("h-1.5 rounded-full transition-all duration-200", index === current ? "w-5 bg-ink" : "w-1.5 bg-chart-muted")} />)}
          </div>
          <ul aria-label="Other creators" className="mt-4 grid grid-cols-2 gap-3 px-4">
            {views.map((view, index) => index === current ? null : (
              <li key={view.creator.id}>
                <button type="button" onClick={() => show(index)} className="dd-press flex w-full items-center gap-2.5 rounded-card bg-surface p-3 text-left shadow-card">
                  <Avatar handle={view.creator.handle} name={view.creator.name} size={36} />
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold text-ink">{view.first}</span>
                    <span className={cx("block truncate text-caption", view.creator.connected ? "text-ink-3" : "font-semibold text-waiting")}>{view.creator.connected ? `${view.reply.count} to reply` : "Disconnected"}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Card({ view, ctx, alone, onSheet }: { view: CreatorView; ctx: WordsContext; alone: boolean; onSheet: (state: CreatorSheetState) => void }) {
  const { creator } = view;
  const words = nextWords(view.next, view, ctx);
  const month = monthText(creator.earned.at(-1)?.month ?? "", ctx.locale);
  const followers = creator.numbers.followers === null ? null : `${compactCount(creator.numbers.followers, ctx.locale)} followers`;
  const line = [creator.niche ?? creatorHeadline(creator), creator.city, followers].filter((part, index, all) => part && all.indexOf(part) === index).join(" · ");
  const live = view.live[0];
  return (
    <article aria-label={`@${creator.handle}`} data-testid="creator-card" className={cx("relative flex shrink-0 snap-center flex-col overflow-hidden rounded-[20px] bg-surface shadow-card md:w-auto", alone ? "w-full" : "w-[calc(100vw-32px)]")}>
      <Link href={creatorHref(creator.id)} aria-label={`Open @${creator.handle}'s page`} className="block">
        <CoverBand handle={creator.handle} pieces={coverPieces(view.deals, 4)} count={4} muted={!creator.connected} className="h-[92px]" />
        <Avatar handle={creator.handle} name={creator.name} size={84} channel="instagram" className="-mt-10 ml-4 rounded-full bg-surface ring-4 ring-surface" />
      </Link>
      <div className="flex flex-1 flex-col gap-4 px-4 pb-4 pt-2.5">
        <div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="min-w-0 truncate text-[18px] font-semibold tracking-[-0.015em] text-ink"><Link href={creatorHref(creator.id)}>@{creator.handle}</Link></h2>
            <button type="button" onClick={() => onSheet({ kind: "who", id: creator.id })} aria-label={view.who ? `${view.who.name} looks after ${view.first}. Change` : `Assign someone to look after ${view.first}`} className="dd-press dd-hit flex shrink-0 items-center gap-1.5 text-caption font-semibold text-ink-2">
              {view.who ? <><Avatar handle={view.who.name} name={view.who.name} size={20} />{view.who.name.split(/\s+/)[0]}</> : "Assign someone"}
            </button>
          </div>
          {line && <p className="mt-0.5 text-[14px] text-ink-2">{line}</p>}
        </div>
        <div className="flex items-center gap-4">
          {view.goalPct !== null && <GoalRing pct={view.goalPct} size={76} label={`${view.goalPct}% of ${view.first}'s goal`} />}
          <div className="min-w-0">
            <MoneyValue minor={view.earnedMinor} mode="exact" kind={view.earnedMinor > 0 ? "confirmed" : "neutral"} className={cx("block text-[26px] font-bold leading-8 tracking-[-0.03em]", view.earnedMinor === 0 && "text-ink")} />
            <p className="text-[14px] text-ink-2">
              {creator.goalMinor !== null ? <>of <MoneyValue minor={creator.goalMinor} mode="exact" /> in {month}</> : <>in {month} · <EarnedNote view={view} ctx={ctx} /></>}
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-2">
          <Fact label="To reply" value={view.reply.count} note={view.reply.count || view.reply.toCheck ? replyNote(view.reply, ctx) : "Nobody"} />
          <Fact label="Owed" value={<MoneyValue minor={view.owed.owedMinor} mode="compact" kind="neutral" />} note={view.owed.lateMinor > 0 ? <span className="font-semibold text-waiting"><MoneyValue minor={view.owed.lateMinor} mode="compact" /> late</span> : <OwedNote view={view} ctx={ctx} />} />
          <Fact label="Next live" value={live ? dayLong(live.day, ctx.locale).replace(/ [^ ]+$/, "") : "None"} note={live ? live.label : "Free to book"} />
        </dl>
        {view.next.kind === "reconnect" ? (
          <div className="mt-auto flex items-center justify-between gap-3 rounded-2xl bg-waiting-tint p-3.5">
            <p className="min-w-0"><span className="block text-[15px] font-semibold text-ink">Instagram disconnected</span><span className="block text-caption text-waiting">{words.sub}</span></p>
            {words.action && <NextButton action={words.action} words={words} variant="primary" onSheet={(kind) => onSheet({ kind, id: creator.id })} />}
          </div>
        ) : (
          <div className="mt-auto flex items-center justify-between gap-3 rounded-2xl bg-hero p-3.5 text-on-hero ring-1 ring-on-hero/[0.08]">
            <p className="min-w-0"><span className="block truncate text-[15px] font-semibold">{words.title}</span><span className={cx("block text-caption", words.late ? "font-semibold text-hero-waiting" : "text-on-hero/65")}>{words.sub}</span></p>
            {words.action && <NextButton action={words.action} words={words} variant="on-hero" size="sm" className="!bg-on-hero !text-hero" onSheet={(kind) => onSheet({ kind, id: creator.id })} />}
          </div>
        )}
      </div>
    </article>
  );
}

function Fact({ label, value, note }: { label: string; value: ReactNode; note: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl bg-inset px-3 py-2.5">
      <dt className="text-caption text-ink-3">{label}</dt>
      <dd className="mt-0.5 truncate text-[16px] font-semibold leading-5 text-ink tabular-nums">{value}</dd>
      <dd className="mt-0.5 truncate text-caption text-ink-2">{note}</dd>
    </div>
  );
}
