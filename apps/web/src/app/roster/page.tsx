"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowDown, ArrowRight, AudioLines, BookUser, ChartNoAxesCombined, Check, ChevronDown, ScanSearch, UsersRound } from "lucide-react";
import { ROSTER_SORTS, rosterLines, sortRoster, type RosterLine, type RosterSort } from "../../lib/roster-table";
import { byValueDesc, needsYou, pluralize, waitingLowMinor } from "../../lib/format";
import { useMinuteClock } from "../../lib/keyboard";
import { appStore, useApp, useDeals, useFeature, useRoster, useSettings } from "../../lib/use-demo";
import { ConversationRow, Group, GroupLink, LargeTitle, MetricTile } from "../../components/kit";
import { cx } from "../../components/ui/cx";
import { buttonClasses } from "../../components/ui/button-classes";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui/feedback";
import { Select } from "../../components/ui/field";
import { MoneyValue } from "../../components/ui/money-value";
import { Avatar } from "../../components/ui/sender";

/** All creators (agency desk): every creator's money at a glance, and one queue across all of them. */
export default function RosterPage() {
  const roster = useRoster();
  const aboutYou = useFeature("creatorKnowledge");
  const settings = useSettings();
  const { threads } = useApp();
  const now = useMinuteClock();
  const deals = useDeals("all");
  const dealsWorkspace = useFeature("dealsWorkspace");
  const [sort, setSort] = useState<RosterSort>("possible");
  // Clicking the column already sorted on turns it around (smallest first, or Z to A).
  const [reversed, setReversed] = useState(false);
  const sortBy = (next: RosterSort) => {
    if (next === sort) setReversed((value) => !value);
    else { setSort(next); setReversed(false); }
  };

  if (settings.data && settings.data.tier !== "roster") {
    return (
      <EmptyState
        as="h1"
        icon={UsersRound}
        title="All creators is part of the Roster plan."
        description="Manage up to five creators' inboxes, voices and revenue from one desk."
        action={<Link href="/settings#plan" className={buttonClasses({ variant: "primary" })}>See plans</Link>}
        className="min-h-[60dvh] justify-center"
      />
    );
  }

  const rows = roster.data ?? [];
  const handles = new Map(rows.map((row) => [row.igAccountId, row.handle]));
  const open = threads.filter(needsYou);
  const queue = [...open].sort(byValueDesc);
  const totals = {
    recovered: rows.reduce((sum, row) => sum + row.mtdRecoveredMinor, 0),
    waiting: waitingLowMinor(open),
    needs: rows.reduce((sum, row) => sum + row.unreadHighPriority, 0),
    check: rows.reduce((sum, row) => sum + row.reviewQueueSize, 0),
  };
  const loading = !roster.data;
  const sorted = sortRoster(rosterLines(rows, threads, deals.data ?? [], now || Date.now(), dealsWorkspace), sort);
  const lines = reversed ? [...sorted].reverse() : sorted;

  if (roster.status === "error" && !roster.data) {
    return <ErrorState as="h1" thing="your creators" reason={roster.error} onRetry={() => void appStore.loadRoster()} className="min-h-[60dvh] justify-center" />;
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] pb-12">
      <LargeTitle
        eyebrow="Roster"
        title="All creators"
        subtitle={rows.length ? `${rows.length} ${pluralize(rows.length, "creator")} on this desk` : undefined}
      />

      <div className="px-4 md:px-8">
        <div className="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-4">
          <MetricTile href="/ledger" label="Earned this month" value={loading ? <Skeleton className="h-8 w-28" /> : <MoneyValue minor={totals.recovered} mode="compact" kind="confirmed" />} sub="Confirmed by your team" />
          <MetricTile href="/inbox" label="Possible in DMs" value={loading ? <Skeleton className="h-8 w-28" /> : <MoneyValue minor={totals.waiting} mode="compact" kind="neutral" />} sub="At least, across every creator" />
          <MetricTile href="/inbox" label="Need a reply" value={loading ? <Skeleton className="h-8 w-12" /> : totals.needs} sub="Across every creator" />
          <MetricTile href="/review" label="To check" value={loading ? <Skeleton className="h-8 w-12" /> : totals.check} sub="A tap each" />
        </div>

        <div className="mb-3 mt-8 flex items-end justify-between gap-3">
          <h2 id="creators-title" className="text-heading text-ink">Creators</h2>
          <p className="text-caption text-ink-3 max-md:hidden">Sort by any column; again to reverse</p>
          <Select label="Sort creators by" hideLabel className="w-44 md:hidden" value={sort} onChange={(event) => { setSort(event.target.value as RosterSort); setReversed(false); }}>
            {ROSTER_SORTS.filter((key) => dealsWorkspace || key !== "due").map((key) => <option key={key} value={key}>{SORT_TEXT[key]}</option>)}
          </Select>
        </div>
        {loading ? <Skeleton className="h-[236px] rounded-card" /> : (
          <>
          {/* Phones get one card per creator; the table needs more width than a phone has. */}
          <ul aria-labelledby="creators-title" className="divide-y divide-hairline rounded-card bg-surface shadow-card md:hidden">
            {lines.map((line) => (
              <li key={line.igAccountId} className="flex flex-col gap-3 p-4">
                <CreatorName line={line} />
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[14px]">
                  <div><dt className="text-caption text-ink-3">Possible in DMs</dt><dd><MoneyValue minor={line.possibleMinor} mode="compact" kind="neutral" className="font-semibold text-ink" />{line.possibleMinor > 0 && <span className="text-ink-3">+</span>}</dd></div>
                  <div><dt className="text-caption text-ink-3">Owed</dt><dd><MoneyValue minor={line.owedMinor} mode="compact" kind="neutral" className="font-semibold text-ink" />{line.overdueMinor > 0 && <span className="ml-1.5 text-caption font-semibold text-waiting"><MoneyValue minor={line.overdueMinor} mode="compact" /> late</span>}</dd></div>
                  {dealsWorkspace && <div><dt className="text-caption text-ink-3">Due this week</dt><dd className="font-semibold text-ink">{line.dueThisWeek || "—"}</dd></div>}
                  <div><dt className="text-caption text-ink-3">Earned this month</dt><dd><MoneyValue minor={line.earnedMinor} mode="compact" kind="confirmed" className="font-semibold" /></dd></div>
                </dl>
                <CreatorActions line={line} aboutYou={aboutYou} className="justify-start" />
              </li>
            ))}
          </ul>
          <div className="dd-scroll-x rounded-card bg-surface shadow-card max-md:hidden" tabIndex={0} role="region" aria-labelledby="creators-title">
            <table className="w-full min-w-[760px] text-left text-[14px]">
              <thead>
                <tr className="border-b border-hairline text-caption text-ink-3">
                  <SortHeader label="Creator" sort="handle" current={sort} reversed={reversed} onSort={sortBy} first />
                  <SortHeader label="Possible in DMs" sort="possible" current={sort} reversed={reversed} onSort={sortBy} />
                  <SortHeader label="Owed" sort="owed" current={sort} reversed={reversed} onSort={sortBy} />
                  {dealsWorkspace && <SortHeader label="Due this week" sort="due" current={sort} reversed={reversed} onSort={sortBy} />}
                  <SortHeader label="Earned this month" sort="earned" current={sort} reversed={reversed} onSort={sortBy} />
                  <th scope="col" className="px-4 py-2.5 text-right font-semibold"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {lines.map((line) => (
                  <tr key={line.igAccountId} className="align-middle">
                    <th scope="row" className="sticky left-0 z-[1] bg-surface px-4 py-3 font-normal"><CreatorName line={line} /></th>
                    <td className="px-3 py-3 text-right"><MoneyValue minor={line.possibleMinor} mode="compact" kind="neutral" className="font-semibold text-ink" />{line.possibleMinor > 0 && <span className="text-ink-3">+</span>}</td>
                    <td className="px-3 py-3 text-right">
                      <MoneyValue minor={line.owedMinor} mode="compact" kind="neutral" className="font-semibold text-ink" />
                      {line.overdueMinor > 0 && <span className="block text-caption font-semibold text-waiting"><MoneyValue minor={line.overdueMinor} mode="compact" /> late</span>}
                    </td>
                    {dealsWorkspace && <td className="px-3 py-3 text-right text-ink-2">{line.dueThisWeek || "—"}</td>}
                    <td className="px-3 py-3 text-right"><MoneyValue minor={line.earnedMinor} mode="compact" kind="confirmed" className="font-semibold" /></td>
                    <td className="px-4 py-3"><CreatorActions line={line} aboutYou={aboutYou} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Group id="sweep" title="Biggest first, across every creator" action={queue.length > 8 ? <GroupLink href="/inbox">See all {queue.length}</GroupLink> : <span className="text-caption text-ink-3">{queue.length} waiting</span>}>
            {queue.length === 0 ? <p className="px-5 py-8 text-center text-body text-ink-2">Nothing waiting on any creator.</p> : (
              <ul className="divide-y divide-hairline">
                {queue.slice(0, 8).map((thread) => (
                  <li key={thread.id}>
                    <ConversationRow thread={thread} href={`/thread/${thread.id}?account=${thread.igAccountId ?? ""}`} now={now} creator={thread.igAccountId ? handles.get(thread.igAccountId) ?? null : null} />
                  </li>
                ))}
              </ul>
            )}
          </Group>
          <div className="flex flex-col gap-4">
            {totals.check > 0 && (
              <Link href="/review" className="dd-press flex items-center gap-4 rounded-card bg-surface shadow-card p-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-review-tint text-review"><ScanSearch aria-hidden size={22} /></span>
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold text-ink">{totals.check} {pluralize(totals.check, "message")} to check</span><span className="block text-[14px] text-ink-2">Across all creators</span></span>
                <ArrowRight aria-hidden size={18} className="text-ink-3" />
              </Link>
            )}
            <details className="group rounded-card bg-surface px-5 py-1 shadow-card">
              <summary className="dd-summary flex min-h-12 items-center justify-between gap-3 text-label font-semibold text-ink-2 hover:text-ink">How the desk works<ChevronDown aria-hidden size={16} className="shrink-0 transition-transform group-open:rotate-180" /></summary>
              <ul className="mt-3 flex flex-col gap-3 text-[14px] text-ink-2">
                <li className="flex gap-3"><Check aria-hidden size={16} className="mt-0.5 shrink-0 text-ink-3" />Writing voices stay separate. Account offers apply to that creator; shared offers apply across the workspace.</li>
                <li className="flex gap-3"><Check aria-hidden size={16} className="mt-0.5 shrink-0 text-ink-3" />Every send is approved by a person and logged with who sent it.</li>
                <li className="flex gap-3"><Check aria-hidden size={16} className="mt-0.5 shrink-0 text-ink-3" />Creators can see the activity on their own account.</li>
              </ul>
              <Link href="/activity" className="mb-3 mt-4 inline-flex items-center gap-1 text-label font-semibold text-brand">Open activity <ArrowRight aria-hidden size={14} /></Link>
            </details>
          </div>
        </div>
      </div>
    </div>
  );
}


const SORT_TEXT: Record<RosterSort, string> = { possible: "Possible in DMs", owed: "Owed", due: "Due this week", earned: "Earned this month", handle: "Name, A to Z" };

/** The creator's handle and where their inbox stands. */
function CreatorName({ line }: { line: RosterLine }) {
  return (
    <span className="flex items-center gap-3">
      <Avatar handle={line.handle} size={36} />
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-semibold text-ink">@{line.handle}</span>
        {line.connected
          ? <span className="block text-caption text-ink-3">{line.needReply} {pluralize(line.needReply, "needs", "need")} a reply{line.toCheck ? ` · ${line.toCheck} to check` : ""}</span>
          : <span className="inline-flex items-center gap-1 text-caption font-semibold text-waiting"><AlertTriangle aria-hidden size={13} />Needs reconnecting</span>}
      </span>
    </span>
  );
}

/** Inbox (or Reconnect), then the creator's voice, About and revenue. */
function CreatorActions({ line, aboutYou, className }: { line: RosterLine; aboutYou: boolean; className?: string }) {
  const account = encodeURIComponent(line.igAccountId);
  const icon = "dd-press dd-hit flex h-9 w-9 items-center justify-center rounded-full hover:bg-inset hover:text-ink";
  return (
    <span className={cx("flex items-center justify-end gap-0.5 text-ink-2", className)}>
      {line.connected
        ? <Link href={`/inbox?account=${account}`} aria-label={`Inbox for @${line.handle}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>Inbox</Link>
        : <Link href="/settings#instagram" aria-label={`Reconnect @${line.handle}`} className="dd-press inline-flex h-8 items-center rounded-full bg-waiting-tint px-3 text-label font-semibold text-waiting">Reconnect</Link>}
      <Link href={`/voice?account=${account}`} aria-label={`Voice for @${line.handle}`} className={icon}><AudioLines aria-hidden size={16} /></Link>
      {aboutYou && <Link href={`/about-you?account=${account}`} aria-label={`About @${line.handle}`} className={icon}><BookUser aria-hidden size={16} /></Link>}
      <Link href={`/ledger?account=${account}`} aria-label={`Revenue for @${line.handle}`} className={icon}><ChartNoAxesCombined aria-hidden size={16} /></Link>
    </span>
  );
}

/** A column you can sort by: biggest first, or A to Z for creators; again to turn it around. */
function SortHeader({ label, sort, current, reversed, onSort, first = false }: { label: string; sort: RosterSort; current: RosterSort; reversed: boolean; onSort: (sort: RosterSort) => void; first?: boolean }) {
  const active = sort === current;
  const ascending = (sort === "handle") !== reversed;
  return (
    <th scope="col" aria-sort={active ? (ascending ? "ascending" : "descending") : "none"} className={cx("py-1.5 font-semibold", first ? "sticky left-0 z-[1] bg-surface px-2" : "px-1 text-right")}>
      <button type="button" onClick={() => onSort(sort)} className={cx("dd-press inline-flex min-h-9 items-center gap-1 rounded-md px-2 hover:bg-inset hover:text-ink", active && "text-ink")}>
        {label}{active && <ArrowDown aria-hidden size={13} className={ascending ? "rotate-180" : undefined} />}
      </button>
    </th>
  );
}
