"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { type DealDto, type NextStep } from "@dealdock/core";
import { ChevronRight, Clock, IndianRupee, Inbox, Link2, MessageCircle, Mic, ShieldAlert, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import { atHandle, displayName, pluralize, textLang } from "../lib/format";
import { isUnread, useInboxSeen } from "../lib/inbox-seen";
import { replyNextRows, type ReplyFilter } from "../lib/today-reply";
import type { WeekDay, WeekRow } from "../lib/today-week";
import type { DemoThread } from "../lib/use-demo";
import { CoverTile } from "./deal/cover-tile";
import { DealDetailSheet, DealRow } from "./deals";
import { StepChip, statusMark } from "./inbox-row";
import { GroupLink } from "./kit";
import { Chip } from "./ui/selection";
import { cx } from "./ui/cx";
import { Skeleton } from "./ui/feedback";
import { MoneyValue } from "./ui/money-value";
import { Avatar, VerifiedBadge } from "./ui/sender";

/**
 * Reply next (14 Dec audit §4c, option A; in step with the Inbox redesign of
 * 16 December): the conversations waiting on a reply, biggest first, with the
 * follow-ups due after them, each row built from the Inbox row's own parts
 * (Docky's next step, its one status mark, the new-message dot), so a row says
 * the same thing here as in the Inbox. Filter chips narrow it to drafts ready,
 * windows closing or follow-ups. Each row opens its conversation, where every
 * reply is approved by a person.
 */
export function ReplyNext({ waiting, followUps, now, creatorOf, stepOf, action, loading, none = false }: {
  /** Waiting on a reply, biggest first. */
  waiting: readonly DemoThread[];
  /** Quiet long enough for a nudge, biggest first. */
  followUps: readonly DemoThread[];
  now: number;
  creatorOf: (thread: DemoThread) => string | null | undefined;
  /** The row's next step, as the Inbox works it out (lib/next-step rowNextStep). */
  stepOf: (thread: DemoThread) => NextStep | null;
  action: ReactNode;
  loading: boolean;
  /** No conversation has ever arrived (sheet 02 · A1): "all caught up" would read as if there had been some. */
  none?: boolean;
}) {
  const [filter, setFilter] = useState<ReplyFilter>("biggest");
  const seen = useInboxSeen();
  const view = replyNextRows({ waiting, followUps, filter, now });
  const { rows, more } = view;
  const chips: Array<{ id: ReplyFilter; label: string; count: number }> = [
    { id: "biggest", label: "Biggest first", count: view.counts.biggest },
    { id: "draft", label: "Draft ready", count: view.counts.draft },
    { id: "closing", label: "Closing soon", count: view.counts.closing },
    { id: "followups", label: "Follow-ups", count: view.counts.followups },
  ];
  return (
    <section id="needs" aria-labelledby="needs-title" className="min-w-0 scroll-mt-6 overflow-hidden rounded-card bg-surface pb-1.5 shadow-card">
      <div className="flex items-center gap-2 px-4 pb-3 pt-4 md:px-[18px]">
        <h2 id="needs-title" className="text-heading text-ink">Reply next</h2>
        {waiting.length > 0 && <span className="rounded-full bg-inset px-2 text-caption font-semibold text-ink-2">{waiting.length}</span>}
        <span className="ml-auto">{action}</span>
      </div>
      {!loading && (waiting.length > 0 || followUps.length > 0) && (
        <div role="group" aria-label="Show" className="dd-scroll-x flex gap-1.5 px-4 pb-3 md:px-[18px]">
          {chips.filter((chip) => chip.id === "biggest" || chip.count > 0).map((chip) => (
            <Chip key={chip.id} pressed={filter === chip.id} count={chip.count} onClick={() => setFilter(chip.id)} className="h-7 px-[11px] text-[12.5px] font-semibold">{chip.label}</Chip>
          ))}
        </div>
      )}
      {loading ? <RowsSkeleton /> : none ? (
        <div className="flex flex-col items-center gap-1 border-t border-hairline px-5 py-9 text-center">
          <Inbox aria-hidden size={20} className="mb-1 text-ink-3" />
          <p className="text-body font-semibold text-ink">No money DMs yet.</p>
          <p className="text-label text-ink-2">When a brand writes, it lands here first, biggest first.</p>
        </div>
      ) : rows.length === 0 ? (
        <p className="border-t border-hairline px-5 py-8 text-center text-body text-ink-2">
          {view.empty}
          {filter !== "biggest" && <> <button type="button" onClick={() => setFilter("biggest")} className="font-semibold text-brand underline underline-offset-2 hover:text-brand-strong">Show biggest first</button></>}
        </p>
      ) : (
        // One grid for every row (each row a subgrid of it), so the steps, the amounts and the marks line up as columns.
        // The edge columns are auto: a subgrid's padding sits on the items at its edges, so they make room for it.
        <ul className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 sm:grid-cols-[auto_minmax(0,1fr)_max-content_max-content_auto] sm:gap-x-4">
          {rows.map((thread) => <li key={thread.id} className="col-span-full grid grid-cols-subgrid border-t border-hairline"><ReplyRow thread={thread} now={now} step={stepOf(thread)} unread={isUnread(thread, seen)} creator={creatorOf(thread)} /></li>)}
        </ul>
      )}
      {!loading && filter === "biggest" && more > 0 && (
        <Link href="/inbox" className="dd-row-press flex items-center justify-center gap-1 border-t border-hairline px-4 pb-1 pt-2.5 text-label font-semibold text-brand hover:text-brand-strong">
          {more} more in your inbox<ChevronRight aria-hidden size={15} />
        </Link>
      )}
    </section>
  );
}

/**
 * One conversation, from the Inbox row's parts: who (with the new-message dot), what they said, Docky's next step,
 * what it could be worth, its one status mark and whose inbox it's in (the creator's avatar, as in the Inbox). Each
 * row is a subgrid of the list, so on desks the steps form one column and the amounts and marks another, whatever
 * each says; phones stack it as the Inbox does (name and worth, the message, then the step and the mark).
 */
function ReplyRow({ thread, now, step, unread, creator }: { thread: DemoThread; now: number; step: NextStep | null; unread: boolean; creator: string | null | undefined }) {
  const name = displayName(thread.participant, thread.handle);
  const hasValue = thread.estValueMaxMinor !== null && !thread.scamReason && thread.routedTo !== "review_queue";
  const email = thread.channel === "email";
  const answered = !thread.unreplied || thread.state !== "open";
  const status = statusMark(thread, now);
  return (
    <Link
      href={`/thread/${encodeURIComponent(thread.id)}`}
      data-thread-row={thread.id}
      data-channel={thread.channel ?? "instagram"}
      className="dd-row-press group col-span-full grid grid-cols-subgrid items-center gap-y-1 px-4 py-2.5 outline-none hover:bg-[color-mix(in_oklab,var(--dd-inset)_60%,transparent)] focus-visible:bg-inset focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus sm:gap-y-0.5 md:px-[18px]"
    >
      <Avatar handle={thread.handle} name={thread.participant.name} src={thread.participant.avatarUrl} size={40} channel={thread.channel} className="col-[1] row-[1/span_3] mt-0.5 self-start sm:row-[1/span_2] sm:mt-0 sm:self-center" />
      <p className={cx("col-[2] row-[1] flex min-w-0 items-center gap-1 text-[14px] leading-5 text-ink", answered ? "font-medium" : "font-semibold")}>
        <bdi className="truncate">{name}</bdi>
        {thread.participant.verified && <VerifiedBadge size={14} title="Verified" className="shrink-0" />}
        {unread && <span className="ml-0.5 h-[7px] w-[7px] shrink-0 rounded-full bg-brand"><span className="sr-only">, new message</span></span>}
        <span className="sr-only">, {atHandle(thread.handle)}, {email ? "email" : "Instagram"}</span>
      </p>
      <p lang={textLang(thread.preview)} className="col-[2/span_2] row-[2] truncate text-[13px] leading-[18px] text-ink-3 sm:col-[2]">
        {email && thread.subject ? <bdi className="font-medium text-ink-2">{thread.subject}</bdi> : thread.hasAudio && !thread.preview ? <span className="inline-flex items-center gap-1"><Mic aria-hidden size={13} />Voice note</span> : <>{thread.previewOutbound && "You: "}<bdi>{thread.preview}</bdi></>}
      </p>
      {/* Docky's step: its own column on desks, left-aligned, so every chip starts at the same place. */}
      <span className="col-[2] row-[3] flex min-w-0 sm:col-[3] sm:row-[1/span_2]">{step && <StepChip step={step} draft={thread.draftReady} />}</span>
      <span className="col-[3] row-[1] justify-self-end text-right sm:col-[4]">
        {thread.scamReason
          ? <span className="inline-flex items-center gap-1 rounded-full bg-danger-tint px-2 text-[12px] font-semibold leading-5 text-danger"><ShieldAlert aria-hidden size={12} />Possible scam</span>
          : hasValue && <MoneyValue minor={thread.estValueMinMinor ?? thread.estValueMaxMinor!} maxMinor={thread.estValueMaxMinor} source={thread.estValueSource} kind="estimate" estimatePrefix={false} className="text-[14px] font-semibold leading-5 text-ink" />}
      </span>
      {(status || creator) && (
        <span className="col-[3] row-[3] flex min-h-5 min-w-0 items-center justify-end gap-2 justify-self-end text-caption sm:col-[4] sm:row-[2]">
          {status}
          {/* Whose inbox, as the Inbox row shows it: the creator's avatar, named on hover and to screen readers. */}
          {creator && <span title={`@${creator}`} className="inline-flex shrink-0"><Avatar handle={creator} size={18} /><span className="sr-only">, in @{creator}&apos;s inbox</span></span>}
        </span>
      )}
      <ChevronRight aria-hidden size={16} className="hidden text-ink-3 sm:col-[5] sm:row-[1/span_2] sm:block" />
    </Link>
  );
}

function RowsSkeleton() {
  return (
    <div>
      {[0, 1, 2].map((key) => (
        <div key={key} className="flex items-center gap-3 border-t border-hairline px-4 py-3">
          <Skeleton className="h-10 w-10 rounded-full" />
          <div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/5" /><Skeleton className="h-3 w-3/5" /></div>
        </div>
      ))}
    </div>
  );
}

const KIND_DOT: Record<WeekRow["kind"], string> = {
  late_todo: "bg-waiting", followup: "bg-ink-3", results: "bg-ink-3", live: "bg-info", deadline: "bg-ink-3", review_closes: "bg-review", money_due: "bg-recovered", rights_end: "bg-ink-3", session: "bg-ink-3",
};
const CHIP: Record<NonNullable<WeekRow["chip"]>["tone"], string> = {
  neutral: "bg-inset text-ink-2", waiting: "bg-waiting-tint text-waiting", review: "bg-review-tint text-review", info: "bg-info-tint text-info", money: "bg-money-tint text-recovered", docky: "bg-docky-tint text-docky-ink",
};
const WEEK_ICON: Partial<Record<WeekRow["kind"], { icon: LucideIcon; tone: string }>> = {
  followup: { icon: MessageCircle, tone: "bg-inset text-ink-2" },
  review_closes: { icon: Link2, tone: "bg-review-tint text-review" },
  money_due: { icon: IndianRupee, tone: "bg-money-tint text-recovered" },
  rights_end: { icon: ShieldCheck, tone: "bg-waiting-tint text-waiting" },
};
const ROWS_SHOWN = 4;

/**
 * This week (flag dealsWorkspace; design guide 08 · A): seven days from today with a dot on each day that has
 * something, coloured by what it is; then one row per piece from the same data as the Deals home's Coming up,
 * with its cover and the deal page's stage chip. Tapping a day shows only that day; tapping it again shows the
 * week. Each row opens its deal at that piece.
 */
export function WeekCard({ days, rows, locale, deals }: { days: readonly WeekDay[]; rows: readonly WeekRow[]; locale: string; deals: readonly DealDto[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const byDay = new Map<string, WeekRow["kind"][]>();
  for (const row of rows) byDay.set(row.day, [...(byDay.get(row.day) ?? []), row.kind]);
  const dayOf = new Map(days.map((day) => [day.key, day]));
  const shown = picked ? rows.filter((row) => row.day === picked) : rows;
  // Each row shows what it's about: a follow-up its people, a dated piece its cover, money and links their icon.
  const cover = (row: WeekRow) => {
    if (row.people?.length) return <span aria-hidden className="flex w-[30px] shrink-0 -space-x-2.5">{row.people.map((name) => <Avatar key={name} handle={name} name={name} size={22} className="rounded-full ring-2 ring-surface" />)}</span>;
    const deal = deals.find((entry) => entry.id === row.dealId);
    const index = deal ? deal.terms.deliverables.findIndex((item) => item.id === row.pieceId) : -1;
    const item = index >= 0 ? deal!.terms.deliverables[index]! : null;
    if (item && row.kind !== "review_closes") return <span className="flex w-[30px] shrink-0"><CoverTile item={item} index={index} seed={deal!.id} size={23} badge={row.kind === "live" ? (row.chip?.tone === "info" ? "ready" : "brand") : row.kind === "results" ? "live" : "make"} /></span>;
    const { icon: Icon, tone } = WEEK_ICON[row.kind] ?? WEEK_ICON.followup!;
    return <span aria-hidden className="flex w-[30px] shrink-0"><span className={cx("flex h-6 w-6 items-center justify-center rounded-full", tone)}><Icon size={13} /></span></span>;
  };
  return (
    <section aria-labelledby="week-title" className="min-w-0 overflow-hidden rounded-card bg-surface pb-1.5 shadow-card">
      <div className="flex items-center gap-2 px-4 pb-3 pt-4 md:px-[18px]">
        <h2 id="week-title" className="text-heading text-ink">This week</h2>
        <span className="ml-auto"><GroupLink href="/deals?view=calendar">All deals</GroupLink></span>
      </div>
      <ol aria-label="Next seven days" className="grid grid-cols-7 gap-1 px-3.5 text-center">
        {days.map((day) => {
          const kinds = [...new Set(byDay.get(day.key) ?? [])].slice(0, 3);
          const on = picked === day.key;
          return (
            <li key={day.key}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={`${day.weekday} ${day.day}${day.today ? ", today" : ""}${kinds.length ? `, ${(byDay.get(day.key) ?? []).length} due` : ""}`}
                onClick={() => setPicked(on ? null : day.key)}
                className={cx("dd-press relative block w-full rounded-[10px] pb-[9px] pt-1.5 outline-none focus-visible:ring-2 focus-visible:ring-brand", day.today ? "bg-primary text-on-primary" : "text-ink", on && !day.today && "shadow-[inset_0_0_0_2px_var(--dd-ink)]", on && day.today && "shadow-[0_0_0_2px_var(--dd-surface),0_0_0_4px_var(--dd-ink)]")}
              >
                <span className={cx("block text-[11px] font-semibold uppercase", day.today ? "text-on-primary/70" : "text-ink-3")}>{day.weekday}</span>
                <span className="block text-[15px] font-semibold leading-5 tabular-nums">{day.day.toLocaleString(locale)}</span>
                {kinds.length > 0 && <span aria-hidden className="absolute inset-x-0 bottom-[3px] flex justify-center gap-[3px]">{kinds.map((kind) => <i key={kind} className={cx("block h-[5px] w-[5px] rounded-full", day.today ? "bg-on-primary" : KIND_DOT[kind])} />)}</span>}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 border-t border-hairline">
        {shown.length === 0 ? (
          <p className="px-4 py-5 text-label text-ink-3 md:px-[18px]">Nothing due {picked ? "that day" : "in the next seven days"}.</p>
        ) : (
          <ul>
            {shown.slice(0, ROWS_SHOWN).map((row, index) => {
              const day = dayOf.get(row.day);
              const href = row.dealId ? `/deals/${encodeURIComponent(row.dealId)}${row.pieceId ? `?piece=${encodeURIComponent(row.pieceId)}` : ""}` : "/inbox?view=followups";
              return (
                <li key={`${row.kind}:${row.dealId ?? "f"}:${row.pieceId ?? index}:${row.at}`} className="border-t border-hairline first:border-t-0">
                  <Link href={href} className="dd-row-press flex items-center gap-3 px-4 py-2.5 outline-none hover:bg-[color-mix(in_oklab,var(--dd-inset)_60%,transparent)] focus-visible:bg-inset focus-visible:ring-2 focus-visible:ring-brand md:px-[18px]">
                    <span className="w-[38px] shrink-0 text-[13px] text-ink-2">{day?.today ? "Today" : day?.weekday ?? ""}</span>
                    {cover(row)}
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[13.5px] font-semibold leading-[18px] text-ink"><bdi>{row.title}</bdi></span>
                      <span className="line-clamp-2 text-[12.5px] leading-[17px] text-ink-3"><bdi>{row.detail}</bdi></span>
                    </span>
                    {row.chip && <span className={cx("inline-flex h-[22px] shrink-0 items-center gap-1.5 rounded-full px-2 text-caption font-semibold", CHIP[row.chip.tone])}>{row.kind === "late_todo" ? <Clock aria-hidden size={12} /> : row.chip.tone === "docky" ? <Sparkles aria-hidden size={12} /> : <i aria-hidden className="block h-1.5 w-1.5 rounded-full bg-current" />}{row.chip.words}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {shown.length > ROWS_SHOWN && <p className="border-t border-hairline px-4 py-2 text-caption text-ink-3 md:px-[18px]">{shown.length - ROWS_SHOWN} more {pluralize(shown.length - ROWS_SHOWN, "thing")} this week on Deals</p>}
      </div>
    </section>
  );
}

/**
 * Deals in progress, while the deals workspace is off (it replaces them with
 * This week): what each open deal is owed and its next step. A deal agreed
 * outside DealDock opens in a sheet here.
 */
export function DealsInProgress({ deals, now, creatorOf }: { deals: readonly DealDto[]; now: number; creatorOf: (igAccountId: string) => string | null | undefined }) {
  const [opened, setOpened] = useState<string | null>(null);
  const openedDeal = deals.find((deal) => deal.id === opened) ?? null;
  return (
    <section id="deals" aria-labelledby="deals-title" className="min-w-0 scroll-mt-6 overflow-hidden rounded-card bg-surface shadow-card">
      <div className="flex items-center gap-2 px-4 pb-2 pt-4 md:px-[18px]">
        <h2 id="deals-title" className="text-heading text-ink">Deals in progress</h2>
        <span className="ml-auto"><GroupLink href="/ledger#owed">See all</GroupLink></span>
      </div>
      <ul className="divide-y divide-hairline border-t border-hairline">
        {deals.slice(0, 5).map((deal) => (
          <li key={deal.id}><DealRow deal={deal} now={now} creator={creatorOf(deal.igAccountId)} onOpen={() => setOpened(deal.id)} /></li>
        ))}
      </ul>
      <DealDetailSheet deal={openedDeal} creator={openedDeal ? creatorOf(openedDeal.igAccountId) : null} onClose={() => setOpened(null)} />
    </section>
  );
}
