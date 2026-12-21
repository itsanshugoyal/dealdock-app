"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays, CircleQuestionMark, MessageSquare, ShieldAlert } from "lucide-react";
import { dayIn, daysApart, formatMoneyCompact, formatMoneyExact, questionTitle, type DoNext } from "@dealdock/core";
import { askName, clashKey, dayLong, daysText, dealHref, monthText, nextWords, numberTiles, promiseText, type CreatorView, type WordsContext } from "../../lib/creators";
import { shortPieceName } from "../../lib/deal-words";
import { agoText, compactCount, formatDate, pluralize } from "../../lib/format";
import { useNotClashes } from "../../lib/not-a-clash";
import { useCreatorNotes, useFeature } from "../../lib/use-demo";
import { HeroCard } from "../kit";
import { Button, buttonClasses } from "../ui/button";
import { ChannelMark } from "../ui/channel-mark";
import { cx } from "../ui/cx";
import { MoneyValue } from "../ui/money-value";
import { Avatar } from "../ui/sender";
import { ClashActions } from "./noticed";
import { CoverArt, GoalRing, NextButton, NextIcon, Panel } from "./parts";
import type { CreatorSheetState } from "./sheets";

type Open = (state: CreatorSheetState) => void;

/** Days left in the month after today. */
export function daysLeftInMonth(today: string): number {
  const [year, month] = today.split("-").map(Number) as [number, number];
  return daysApart(today, new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10));
}

/** The month so far against their goal, and the five months before it. */
export function MoneyCard({ view, ctx, onGoal, className }: { view: CreatorView; ctx: WordsContext; onGoal: () => void; className?: string }) {
  const { creator } = view;
  const months = creator.earned;
  const month = monthText(months.at(-1)?.month ?? "", ctx.locale);
  const max = Math.max(1, ...months.map((item) => item.minor));
  const left = daysLeftInMonth(dayIn(ctx.now, ctx.timeZone));
  const name = view.first;
  return (
    <HeroCard id="money" aria-label={`Earned in ${month}`} className={cx("flex flex-col justify-between gap-6 p-5 md:p-6", className)}>
      <div className="flex items-center gap-5">
        {view.goalPct !== null && <GoalRing pct={view.goalPct} size={88} dark label={`${view.goalPct}% of ${name}'s goal`} />}
        <div className="min-w-0">
          <p className="text-[14px] text-on-hero/75">Earned in {month}</p>
          <MoneyValue minor={view.earnedMinor} mode="exact" className={cx("mt-0.5 block text-[32px] font-bold leading-10 tracking-[-0.035em]", view.earnedMinor > 0 ? "text-hero-money" : "text-on-hero")} />
          <p className="mt-1 text-[14px] text-on-hero/75">
            {creator.goalMinor !== null
              ? <button type="button" onClick={onGoal} aria-label={`Change ${name}'s monthly goal`} className="rounded-sm text-left underline-offset-4 hover:text-on-hero hover:underline">of {name}&apos;s <MoneyValue minor={creator.goalMinor} mode="exact" /> goal · {left} {pluralize(left, "day")} left</button>
              : <button type="button" onClick={onGoal} className="dd-press mt-1 inline-flex h-8 items-center rounded-lg px-3 text-label font-semibold text-on-hero ring-1 ring-on-hero/30 hover:bg-on-hero/10">Set a goal</button>}
          </p>
        </div>
      </div>
      {view.firstMonth && view.earnedMinor === 0 ? <p className="text-[14px] text-on-hero/65">Sales land here when a brand pays.</p> : (
        <div role="img" aria-label={`Earned by month: ${months.map((item) => `${monthText(item.month, ctx.locale)} ${formatMoneyExact(item.minor, ctx.money)}`).join(", ")}`} className="grid grid-cols-6 gap-3 max-md:hidden">
          {months.map((item, index) => {
            const now = index === months.length - 1;
            return (
              <div key={item.month} className="flex flex-col items-center">
                <div className="flex h-[132px] w-full flex-col items-center justify-end border-b border-on-hero/10">
                  <span className={cx("mb-1.5 text-caption font-semibold", now ? "text-on-hero" : "text-on-hero/65")}>{item.minor > 0 ? formatMoneyCompact(item.minor, ctx.money) : ""}</span>
                  <span className={cx("dd-grow-y w-full max-w-[52px] rounded-t-md", now && item.minor > 0 ? "bg-hero-money" : "bg-on-hero/18")} style={{ height: item.minor > 0 ? Math.max(6, (item.minor / max) * 104) : 2 }} />
                </div>
                <span className={cx("mt-2 text-caption", now ? "font-semibold text-on-hero" : "text-on-hero/65")}>{monthText(item.month, ctx.locale, "short")}</span>
              </div>
            );
          })}
        </div>
      )}
    </HeroCard>
  );
}

function TodoRow({ item, view, ctx, first, onSheet }: { item: DoNext; view: CreatorView; ctx: WordsContext; first: boolean; onSheet: (kind: "ask" | "reconnect") => void }) {
  const words = nextWords(item, view, ctx);
  const thread = "threadId" in item ? view.asking.find((entry) => entry.id === item.threadId) : undefined;
  const deal = "dealId" in item ? view.deals.find((entry) => entry.id === item.dealId) : undefined;
  return (
    <li className="flex items-center gap-3 py-3">
      {thread ? <Avatar handle={thread.handle} name={thread.participant.name} src={thread.participant.avatarUrl} size={40} channel={thread.channel} />
        : deal ? <Avatar handle={deal.counterpartyHandle} name={deal.counterpartyName} size={40} />
        : <NextIcon kind={item.kind} late={words.late} size={40} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-ink" title={words.title}>{words.title}</span>
        <span className={cx("mt-0.5 block text-caption", words.late ? "font-semibold text-waiting" : "text-ink-3")}>{words.sub}</span>
      </span>
      {words.action && <NextButton action={words.action} words={words} variant={first ? "primary" : "secondary"} onSheet={onSheet} />}
    </li>
  );
}

function NeedsYou({ view, ctx, onSheet }: { view: CreatorView; ctx: WordsContext; onSheet: Open }) {
  const shown = view.todo.slice(0, 3);
  const { id } = view.creator;
  return (
    <Panel id="needs-you" title="Needs you" note={view.todo.length > shown.length ? `${shown.length} of ${view.todo.length}` : undefined} className="flex flex-col">
      {shown.length === 0 ? <p className="mt-3 text-[14px] text-ink-2">Nothing is waiting on you. {view.live[0] ? `Next live ${dayLong(view.live[0].day, ctx.locale)}.` : ""}</p> : (
        <ul className="mt-1 divide-y divide-hairline">
          {shown.map((item, index) => <TodoRow key={`${item.kind}-${"threadId" in item ? item.threadId : "dealId" in item ? item.dealId : ""}-${index}`} item={item} view={view} ctx={ctx} first={index === 0} onSheet={(kind) => onSheet({ kind, id })} />)}
        </ul>
      )}
      <p className="mt-auto pt-3"><Link href={`/inbox?account=${encodeURIComponent(id)}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>{view.reply.count > 1 ? `All ${view.reply.count} in Inbox` : "Open the Inbox"}</Link></p>
    </Panel>
  );
}

export function NumberTiles({ view, ctx, className }: { view: CreatorView; ctx: WordsContext; className?: string }) {
  const about = useFeature("creatorKnowledge");
  const tiles = numberTiles(view.creator.numbers).filter((tile) => tile.value !== null || about);
  if (!tiles.length) return <p className="mt-3 text-[14px] text-ink-2">No numbers yet.</p>;
  return (
    <ul className={cx("mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4", className)}>
      {tiles.map((tile) => tile.value === null ? (
        <li key={tile.label}><Link href={`/about-you?account=${encodeURIComponent(view.creator.id)}#audience`} className="dd-press block h-full rounded-xl bg-brand-tint px-3.5 py-3"><span className="block text-[15px] font-semibold leading-7 text-brand">Add it</span><span className="block text-caption text-ink-2">{tile.label}</span></Link></li>
      ) : (
        <li key={tile.label} className="rounded-xl bg-inset px-3.5 py-3"><span className="block text-[20px] font-semibold leading-7 tracking-[-0.02em] text-ink tabular-nums">{tile.percent ? `${tile.value}%` : compactCount(tile.value, ctx.locale)}</span><span className="block text-caption text-ink-2">{tile.label}</span></li>
      ))}
    </ul>
  );
}

export function WorkedWith({ view, amounts = true, max = 4 }: { view: CreatorView; amounts?: boolean; max?: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? view.worked : view.worked.slice(0, max);
  const rest = view.worked.length - shown.length;
  if (!view.worked.length) return <p className="mt-2 text-[14px] text-ink-2">Brands show up here once they&apos;ve paid.</p>;
  return (
    <ul className="mt-2.5 flex flex-wrap gap-2">
      {shown.map((brand) => (
        <li key={brand.name} className="inline-flex h-9 max-w-full items-center gap-2 rounded-full bg-inset pl-1.5 pr-3.5 text-[14px]">
          <Avatar handle={brand.handle} name={brand.name} size={24} />
          <span className="truncate font-semibold text-ink">{brand.name}</span>
          {amounts && <MoneyValue minor={brand.earnedMinor} mode="compact" className="text-ink-2" />}
        </li>
      ))}
      {rest > 0 && <li><button type="button" onClick={() => setAll(true)} className="dd-press inline-flex h-9 items-center rounded-full bg-inset px-3.5 text-[14px] font-semibold text-ink-2 hover:text-ink">+{rest} more</button></li>}
    </ul>
  );
}

function ComingUp({ view, ctx }: { view: CreatorView; ctx: WordsContext }) {
  const next = view.live.slice(0, 3);
  return (
    <Panel id="coming-up" title="Coming up" note="from Deals">
      {next.length === 0 ? (
        <div className="mt-3 flex items-center gap-3 text-[14px] text-ink-2"><span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-inset"><CalendarDays size={18} /></span>Nothing booked to go live{view.openDeals.length ? "" : `, so ${view.first} is free to take on work`}.</div>
      ) : (
        <ul className="mt-3 grid grid-cols-3 gap-3">
          {next.map((item, index) => (
            <li key={`${item.dealId}-${item.pieceId}`} className="min-w-0">
              <Link href={dealHref(item.dealId, view.creator.id, ctx.dealsWorkspace)} className="dd-press group block rounded-xl">
                <CoverArt piece={item} index={index + 2} iconSize={36} className="h-[148px] rounded-xl pb-6">
                  <span className="absolute inset-x-3 bottom-3 line-clamp-2 text-[14px] font-bold leading-[17px] tracking-[-0.01em] text-white">{shortPieceName(item.label)}</span>
                </CoverArt>
                <span className="mt-2 block text-label font-semibold text-ink">{dayLong(item.day, ctx.locale)}</span>
                <span className="block truncate text-caption text-ink-3">{item.brand}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Promises to one brand, days they aren't free and work they don't do. */
function CantTakeOn({ view, ctx }: { view: CreatorView; ctx: WordsContext }) {
  const notClashes = useNotClashes();
  const { asks, busy, wontDo } = view.creator;
  const clashes = asks.filter((ask) => ask.clash && !notClashes.has(clashKey(ask)));
  const nothing = !view.promises.length && !busy.length && !wontDo.length;
  return (
    <Panel id="cant-take-on" title="Can't take on">
      {nothing && <p className="mt-3 text-[14px] text-ink-2">Nothing in the way. Exclusive deals and busy days show up here.</p>}
      <ul className="mt-3 flex flex-col gap-2">
        {view.promises.map((note) => {
          const mine = clashes.filter((ask) => ask.clash!.dealId === note.dealId);
          return (
            <li key={note.dealId} className={cx("flex gap-3 rounded-xl p-3", mine.length ? "bg-waiting-tint" : "bg-inset")}>
              <ShieldAlert aria-hidden size={18} className={cx("mt-0.5 shrink-0", mine.length ? "text-waiting" : "text-ink-3")} />
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-ink">{promiseText(note)}</p>
                <p className={cx("mt-0.5 text-caption", mine.length ? "text-waiting" : "text-ink-2")}>Until {dayLong(dayIn(note.endsAt, ctx.timeZone), ctx.locale)}.{mine.map((ask) => ` ${askName(ask)} asked for ${daysText(ask, ctx.locale)}.`)}</p>
                {mine[0] && <div className="mt-2.5"><ClashActions view={view} ask={mine[0]} ctx={ctx} primary={false} /></div>}
              </div>
            </li>
          );
        })}
        {busy.map((range) => <li key={`${range.from}-${range.to}`} className="rounded-xl bg-inset p-3"><p className="text-[14px] font-semibold text-ink">{range.note?.trim() || "Not free"}</p><p className="mt-0.5 text-caption text-ink-2">{daysText(range, ctx.locale)}</p></li>)}
        {wontDo.length > 0 && <li className="rounded-xl bg-inset p-3"><p className="text-[14px] font-semibold text-ink">Says no to</p><p className="mt-0.5 text-caption text-ink-2">{wontDo.join(", ")}</p></li>}
      </ul>
    </Panel>
  );
}

function OnlyThey({ view, ctx, onSheet }: { view: CreatorView; ctx: WordsContext; onSheet: Open }) {
  const { questions, id } = view.creator;
  return (
    <Panel id="only-they" title={`Only ${view.first} can answer`} note={questions.length ? `${questions.length} ${pluralize(questions.length, "question")}` : undefined}>
      {questions.length === 0 ? <p className="mt-3 text-[14px] text-ink-2">No open questions. Docky adds one when a draft needs something only {view.first} knows.</p> : (
        <>
          <ul className="mt-2 flex flex-col">
            {questions.slice(0, 3).map((question) => (
              <li key={`${question.threadId}-${question.fact}`} className="flex gap-3 py-2">
                <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-inset text-ink-2"><CircleQuestionMark size={15} /></span>
                <span className="min-w-0"><span className="block text-[14px] text-ink">{questionTitle(question.fact)}</span><span className="block text-caption text-ink-3">{question.name ?? `@${question.handle}`} asked {agoText(Date.parse(question.askedAt), ctx.now, ctx.locale, ctx.timeZone)}</span></span>
              </li>
            ))}
          </ul>
          <Button size="sm" icon={MessageSquare} className="mt-2" onClick={() => onSheet({ kind: "ask", id })}>Ask {view.first}{questions.length > 3 ? ` all ${questions.length}` : ""}</Button>
        </>
      )}
    </Panel>
  );
}

function TeamNotes({ view, ctx, onTeam }: { view: CreatorView; ctx: WordsContext; onTeam: () => void }) {
  const notes = useCreatorNotes(view.creator.id);
  const latest = notes.data?.igAccountId === view.creator.id ? notes.data.notes[0] : undefined;
  const count = notes.data?.igAccountId === view.creator.id ? notes.data.notes.length : 0;
  return (
    <Panel id="team-notes" title="Notes for the team" action={count > 0 ? <button type="button" onClick={onTeam} className="text-label font-semibold text-ink-2 hover:text-ink">{count > 1 ? `All ${count}` : "Add a note"}</button> : undefined}>
      {latest ? (
        <div className="mt-3 rounded-xl bg-inset p-3">
          <p className="line-clamp-4 whitespace-pre-line break-words text-[14px] leading-5 text-ink">{latest.body}</p>
          <p className="mt-2 flex items-center gap-1.5 text-caption text-ink-3">{latest.author && <Avatar handle={latest.author.name} name={latest.author.name} size={18} />}{latest.author?.name.split(/\s+/)[0] ?? "Someone who left"} · {formatDate(latest.createdAt, ctx.locale, ctx.timeZone, { weekday: "short", day: "numeric", month: "short" }).replace(",", "")}</p>
        </div>
      ) : (
        <>
          <p className="mt-3 text-[14px] text-ink-2">Things the team should know. Docky never reads these and brands never see them.</p>
          <Button size="sm" className="mt-3" onClick={onTeam}>Add a note</Button>
        </>
      )}
    </Panel>
  );
}

/** Overview: how it's going, what needs you, what brands ask, what's next, then questions, limits and notes. */
export function Overview({ view, ctx, team, onSheet, onTab }: { view: CreatorView; ctx: WordsContext; team: boolean; onSheet: Open; onTab: (tab: string) => void }) {
  const { creator } = view;
  const { id, numbers } = creator;
  return (
    <div className="grid gap-5 lg:grid-cols-6">
      <MoneyCard view={view} ctx={ctx} onGoal={() => onSheet({ kind: "goal", id })} className="lg:col-span-3" />
      <div className="lg:col-span-3 [&>section]:h-full"><NeedsYou view={view} ctx={ctx} onSheet={onSheet} /></div>
      <div className="lg:col-span-3 [&>section]:h-full">
        <Panel id="numbers" title="Numbers brands ask for" note={numbers.checkedAt ? <span className="inline-flex items-center gap-1.5"><ChannelMark channel="instagram" size={14} />checked {formatDate(numbers.checkedAt, ctx.locale, ctx.timeZone, { weekday: "short", day: "numeric", month: "short" }).replace(",", "")}</span> : undefined}>
          <NumberTiles view={view} ctx={ctx} />
          <h3 className="mt-5 text-[14px] font-semibold text-ink">Worked with{view.worked.length > 0 && <span className="ml-2 text-caption font-normal text-ink-3">{view.worked.length} {pluralize(view.worked.length, "brand")} that paid</span>}</h3>
          <WorkedWith view={view} />
        </Panel>
      </div>
      <div className="lg:col-span-3 [&>section]:h-full"><ComingUp view={view} ctx={ctx} /></div>
      <div className={cx("[&>section]:h-full", team ? "lg:col-span-2" : "lg:col-span-3")}><OnlyThey view={view} ctx={ctx} onSheet={onSheet} /></div>
      <div className={cx("[&>section]:h-full", team ? "lg:col-span-2" : "lg:col-span-3")}><CantTakeOn view={view} ctx={ctx} /></div>
      {team && <div className="lg:col-span-2 [&>section]:h-full"><TeamNotes view={view} ctx={ctx} onTeam={() => onTab("team")} /></div>}
    </div>
  );
}

