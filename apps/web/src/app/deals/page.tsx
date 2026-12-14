"use client";

import Link from "next/link";
import { useState } from "react";
import { Handshake, Search, X } from "lucide-react";
import { DEAL_WORK_STAGES, dealWorkStage, dueWithin, isDealOpen, type DealDto, type DealWorkStage } from "@dealdock/core";
import { matchesDealSearch, stageTotal, talkingThreads } from "../../lib/deals-list";
import { pluralize } from "../../lib/format";
import { useMinuteClock } from "../../lib/keyboard";
import { appStore, useApp, useDeals, useFeature } from "../../lib/use-demo";
import { DealWorkRow, DueRow } from "../../components/deal-work";
import { ConversationRow, Group, GroupLink, LargeTitle } from "../../components/kit";
import { buttonClasses } from "../../components/ui/button-classes";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui/feedback";
import { MoneyValue } from "../../components/ui/money-value";
import { Select } from "../../components/ui/field";
import NotFound from "../not-found";

/** Done deals shown before "See all on Revenue". */
const DONE_SHOWN = 5;
/** Talking conversations shown before "See all in Inbox". */
const TALKING_SHOWN = 5;

const TOTAL_TEXT = { fees: "in fees", to_invoice: "to invoice", owed: "owed" } as const;

/**
 * Deals (flag dealsWorkspace): what's due this week, the brands still talking,
 * then every other deal grouped by what it waits on, from making the content
 * to the money arriving. A deal due this week shows there, not again below.
 */
export default function DealsPage() {
  const enabled = useFeature("dealsWorkspace");
  const { settings, state, threads } = useApp();
  const deals = useDeals("all", undefined);
  const now = useMinuteClock() || Date.now();
  const [query, setQuery] = useState("");
  const [account, setAccount] = useState("");
  const accounts = settings.data?.accounts ?? [];
  const roster = accounts.length > 1;
  const creatorOf = (igAccountId: string) => (roster && !account ? accounts.find((item) => item.id === igAccountId)?.handle ?? null : null);

  if (state === "idle" || state === "loading") return <div className="mx-auto w-full max-w-[1040px] px-4 pt-9 md:px-8"><Skeleton className="h-40 rounded-[20px]" /></div>;
  if (!enabled) return <NotFound />;
  if (deals.status === "error" && !deals.data) {
    return <ErrorState as="h1" thing="your deals" reason={deals.error} onRetry={() => void appStore.loadDeals({ status: "all" })} className="min-h-[60dvh] justify-center" />;
  }

  const every = deals.data ?? [];
  const searching = query.trim().length > 0;
  const all = every.filter((deal) => (!account || deal.igAccountId === account) && matchesDealSearch(deal, query));
  const due = dueWithin(all, now, 7);
  const dueDeals = new Set(due.map((entry) => entry.deal.id));
  const grouped = new Map<DealWorkStage, DealDto[]>();
  for (const deal of all) {
    const stage = dealWorkStage(deal);
    // Shown under This week already; a search lists every match in its group.
    if (stage && (searching || !dueDeals.has(deal.id))) grouped.set(stage, [...(grouped.get(stage) ?? []), deal]);
  }
  const talking = searching ? [] : talkingThreads(threads.filter((thread) => !account || thread.igAccountId === account), every);
  const open = every.filter(isDealOpen).length;

  return (
    <div className="mx-auto w-full max-w-[1040px] pb-12">
      <LargeTitle title="Deals" subtitle={deals.data ? `${open} in progress · ${dueWithin(every, now, 7).length} due this week` : undefined} />
      <div className="flex flex-col gap-7 px-4 md:px-8">
        {!deals.data ? (
          <Skeleton className="h-48 rounded-[20px]" />
        ) : every.length === 0 && talking.length === 0 ? (
          <EmptyState
            icon={Handshake}
            title="No deals yet."
            description="When a brand agrees, record the deal from the conversation. Its deliverables, dates and brief show up here."
            action={<Link href="/inbox" className={buttonClasses({ variant: "primary" })}>Open inbox</Link>}
          />
        ) : (
          <>
            <div className="flex flex-col gap-3 md:flex-row md:items-end">
              <label className="relative block min-w-0 flex-1">
                <span className="sr-only">Search deals</span>
                <Search aria-hidden size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search brands, deliverables, invoice numbers" className="dd-input h-10 rounded-full pl-10 pr-10" />
                {query && (
                  <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 after:absolute after:-inset-2 hover:bg-fill">
                    <X aria-hidden size={15} />
                  </button>
                )}
              </label>
              {roster && (
                <div className="w-full md:w-60 md:shrink-0">
                  <Select label="Deals for" hideLabel value={account} onChange={(event) => setAccount(event.target.value)}>
                    <option value="">All creators</option>
                    {accounts.map((item) => <option key={item.id} value={item.id}>@{item.handle}</option>)}
                  </Select>
                </div>
              )}
            </div>

            {searching && all.length === 0 ? (
              <p role="status" className="rounded-[20px] bg-surface px-5 py-8 text-center text-body text-ink-2 shadow-card">No deals match &ldquo;{query.trim()}&rdquo;.</p>
            ) : (
              <>
                {!searching && (
                  <Group id="this-week" title="This week" description={due.length ? `${due.length} ${pluralize(due.length, "thing")} due in the next 7 days, late ones first.` : undefined}>
                    {due.length > 0
                      ? <ul className="divide-y divide-hairline">{due.map((entry) => <DueRow key={`${entry.deal.id}-${entry.item.id}`} entry={entry} now={now} creator={creatorOf(entry.deal.igAccountId)} />)}</ul>
                      : <p className="px-4 py-3.5 text-[14px] text-ink-2">Nothing due in the next 7 days.</p>}
                  </Group>
                )}
                {talking.length > 0 && (
                  <Group id="talking" title={<>Talking <span className="ml-1 text-ink-3">{talking.length}</span></>} description="Money conversations with no deal recorded yet."
                    action={talking.length > TALKING_SHOWN ? <GroupLink href="/inbox">See all in Inbox</GroupLink> : undefined}>
                    <ul className="divide-y divide-hairline">
                      {talking.slice(0, TALKING_SHOWN).map((thread) => (
                        <li key={thread.id}><ConversationRow thread={thread} href={`/thread/${thread.id}`} now={now} creator={roster && !account ? accounts.find((item) => item.id === thread.igAccountId)?.handle ?? null : null} /></li>
                      ))}
                    </ul>
                  </Group>
                )}
                {DEAL_WORK_STAGES.map(({ id, label }) => {
                  const rows = grouped.get(id) ?? [];
                  if (rows.length === 0) return null;
                  const shown = id === "done" && !searching ? rows.slice(0, DONE_SHOWN) : rows;
                  const total = stageTotal(id, rows);
                  return (
                    <Group key={id} id={`stage-${id}`} title={<>{label} <span className="ml-1 text-ink-3">{rows.length}</span></>}
                      description={total && total.minor > 0 ? <><MoneyValue minor={total.minor} mode="exact" kind="neutral" className="font-semibold text-ink-2" /> {TOTAL_TEXT[total.kind]}</> : undefined}
                      action={id === "done" && !searching && rows.length > DONE_SHOWN ? <Link href="/ledger" className="text-label font-semibold text-ink-2 hover:text-ink">See all on Revenue</Link> : undefined}>
                      <ul className="divide-y divide-hairline">{shown.map((deal) => <DealWorkRow key={deal.id} deal={deal} now={now} creator={creatorOf(deal.igAccountId)} />)}</ul>
                    </Group>
                  );
                })}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
