"use client";

import Link from "next/link";
import { ArrowRight, CalendarCheck } from "lucide-react";
import { addDays, dayIn, daysApart, mondayOn } from "@dealdock/core";
import { creatorHref, creatorSlots, dayLong, dayShort, daysText, FREE_DAYS, SLOT_WORDS_DAYS, type CreatorView, type Slot, type SlotKind, type WordsContext } from "../../lib/creators";
import { formatDate } from "../../lib/format";
import { useNotClashes } from "../../lib/not-a-clash";
import { cx } from "../ui/cx";
import { Avatar } from "../ui/sender";
import { Panel } from "./parts";

const LOOK: Record<SlotKind, string> = {
  live: "bg-info text-on-primary font-semibold",
  ask: "bg-surface text-ink shadow-[inset_0_0_0_1.5px_var(--dd-control)]",
  clash: "bg-waiting-tint text-waiting font-semibold shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--dd-waiting)_45%,transparent)]",
  promise: "bg-inset text-ink-2",
  busy: "bg-fill text-ink-2",
};
const LEGEND: ReadonlyArray<[SlotKind, string]> = [["live", "Goes live, with how many"], ["ask", "A brand is asking"], ["promise", "Promised to one brand"], ["busy", "Busy"], ["clash", "Clash"]];
const LANE = 36;

/** "Free now", "Free from 4 Jan": the answer a brand wants, in the width beside a name. */
export function freeText(view: Pick<CreatorView, "freeFrom">, today: string, locale: string): string {
  if (view.freeFrom === null) return "Booked for months";
  return view.freeFrom <= today ? "Free now" : `Free from ${dayShort(view.freeFrom, locale)}`;
}

/**
 * The next four weeks for every creator: what goes live, who's asking for
 * which days, and what's promised to one brand. The line marks today. Phones
 * read the same days as a list.
 */
export function WhosFree({ views, ctx, className }: { views: readonly CreatorView[]; ctx: WordsContext; className?: string }) {
  const notClashes = useNotClashes();
  const today = dayIn(ctx.now, ctx.timeZone);
  const window = { from: today, to: addDays(today, FREE_DAYS - 1) };
  const rows = views.map((view) => ({ view, ...creatorSlots(view, window, { ...ctx, notClashes }) }));
  const used = new Set(rows.flatMap((row) => row.slots.map((slot) => slot.kind)));
  const weeks = [1, 2, 3, 4].map((week) => addDays(mondayOn(today), week * 7)).filter((day) => day <= window.to);
  const at = (day: string) => `${(daysApart(today, day) / FREE_DAYS) * 100}%`;
  return (
    <Panel id="whos-free" title="Who's free" note={daysText(window, ctx.locale)} className={className}
      action={ctx.dealsWorkspace ? <Link href="/deals?view=calendar" className="inline-flex shrink-0 items-center gap-1 text-label font-semibold text-ink-2 hover:text-ink">Calendar in Deals<ArrowRight aria-hidden size={14} /></Link> : undefined}>
      <div className="mt-3 grid grid-cols-[148px_minmax(0,1fr)]">
        <span />
        <div aria-hidden className="relative h-7 text-caption text-ink-3">
          <span className="absolute left-0 font-semibold text-brand">Today</span>
          {/* Too close to "Today" to read: the line still marks it. */}
          {weeks.filter((day) => daysApart(today, day) > 2).map((day) => <span key={day} className="absolute whitespace-nowrap" style={{ left: at(day) }}>{formatDate(`${day}T12:00:00Z`, ctx.locale, "UTC", { weekday: "short", day: "numeric", ...(Number(day.slice(8)) <= 7 ? { month: "short" } : {}) }).replace(",", "")}</span>)}
        </div>
        {rows.map(({ view, slots, lanes }) => (
          <div key={view.creator.id} className="contents">
            <div className="flex items-center gap-2.5 border-t border-hairline py-2.5 pr-3">
              <Avatar handle={view.creator.handle} name={view.creator.name} size={28} />
              <span className="min-w-0"><Link href={creatorHref(view.creator.id)} className="block truncate text-[14px] font-semibold text-ink hover:underline">{view.first}</Link><span className="block text-caption text-ink-3">{freeText(view, today, ctx.locale)}</span></span>
            </div>
            <ul aria-label={`${view.first}'s next four weeks`} className="relative border-t border-hairline" style={{ height: Math.max(1, lanes) * LANE + 14 }}>
              {weeks.map((day) => <li key={day} aria-hidden className="absolute inset-y-0 w-px bg-hairline" style={{ left: at(day) }} />)}
              <li aria-hidden className="absolute inset-y-0 left-0 w-0.5 bg-brand" />
              {slots.map((slot) => <Bar key={slot.key} slot={slot} window={window} at={at} />)}
            </ul>
          </div>
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 border-t border-hairline pt-3 text-caption text-ink-2">
        {LEGEND.filter(([kind]) => used.has(kind)).map(([kind, text]) => (
          <li key={kind} className="flex items-center gap-2"><span aria-hidden className={cx("h-3 w-4 rounded-[4px]", LOOK[kind])} />{text}</li>
        ))}
        {used.size === 0 && <li>Nothing booked and nobody asking for dates.</li>}
      </ul>
    </Panel>
  );
}

function Bar({ slot, window, at }: { slot: Slot; window: { from: string; to: string }; at: (day: string) => string }) {
  const from = slot.from < window.from ? window.from : slot.from;
  const to = slot.to > window.to ? window.to : slot.to;
  const days = daysApart(from, to) + 1;
  const single = slot.kind === "live";
  const beside = !single && days < SLOT_WORDS_DAYS;
  const box = cx("absolute flex h-7 items-center overflow-hidden whitespace-nowrap text-caption", LOOK[slot.kind], "rounded-[7px]", from > slot.from && "rounded-l-none", to < slot.to && "rounded-r-none");
  const style = { left: from === window.from && !single ? `calc(${at(from)} + 4px)` : at(from), top: slot.lane * LANE + 10, width: `calc(${(days / FREE_DAYS) * 100}% - ${from === window.from && !single ? 6 : 2}px)` };
  const body = single
    ? <span className="w-full text-center" aria-label={`${slot.label}, ${slot.from}`}>{slot.count}</span>
    : beside ? <span className="sr-only">{slot.label}</span> : <span className="truncate px-2.5">{slot.label}</span>;
  return (
    <li>
      {slot.href
        ? <Link href={slot.href} title={slot.label} className={cx(box, "outline-offset-1 hover:brightness-[0.97]")} style={style}>{body}</Link>
        : <span title={slot.label} className={box} style={style}>{body}</span>}
      {beside && <span aria-hidden className="absolute flex h-7 max-w-[240px] items-center truncate whitespace-nowrap text-caption text-ink-2" style={{ left: `calc(${at(from)} + ${(days / FREE_DAYS) * 100}% + 6px)`, top: slot.lane * LANE + 10 }}>{slot.label}</span>}
    </li>
  );
}

/** The same four weeks as a list per creator (phones). */
export function WhosFreeList({ views, ctx }: { views: readonly CreatorView[]; ctx: WordsContext }) {
  const notClashes = useNotClashes();
  const today = dayIn(ctx.now, ctx.timeZone);
  const window = { from: today, to: addDays(today, FREE_DAYS - 1) };
  return (
    <div className="flex flex-col gap-3 px-4">
      {views.map((view) => {
        const { slots } = creatorSlots(view, window, { ...ctx, notClashes });
        return (
          <section key={view.creator.id} aria-label={view.first} className="rounded-card bg-surface p-4 shadow-card">
            <div className="flex items-center gap-2.5">
              <Avatar handle={view.creator.handle} name={view.creator.name} size={32} />
              <h2 className="min-w-0 flex-1 truncate text-[16px] font-semibold text-ink">{view.first}</h2>
              <span className="inline-flex shrink-0 items-center gap-1 text-caption font-semibold text-ink-2"><CalendarCheck aria-hidden size={14} />{freeText(view, today, ctx.locale)}</span>
            </div>
            {slots.length === 0 ? <p className="mt-3 text-[14px] text-ink-2">Nothing booked and nobody asking for dates.</p> : (
              <ul className="mt-3 flex flex-col gap-2">
                {[...slots].sort((a, b) => a.from.localeCompare(b.from) || a.lane - b.lane).map((slot) => {
                  const box = cx("block min-w-0 rounded-[10px] px-3 py-2 text-[14px] leading-5", LOOK[slot.kind]);
                  return (
                    <li key={slot.key} className="grid grid-cols-[88px_minmax(0,1fr)] items-start gap-2">
                      <span className="pt-2 text-caption text-ink-2">{slot.from <= today && slot.to > today ? `To ${dayShort(slot.to, ctx.locale)}` : slot.from === slot.to ? dayLong(slot.from, ctx.locale) : daysText(slot, ctx.locale)}</span>
                      {slot.href ? <Link href={slot.href} className={cx(box, "dd-press")}>{slot.line}</Link> : <span className={box}>{slot.line}</span>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
