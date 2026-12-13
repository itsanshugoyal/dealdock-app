"use client";

import Link from "next/link";
import { Handshake } from "lucide-react";
import { DEAL_WORK_STAGES, dealWorkStage, dueWithin, isDealOpen, type DealDto, type DealWorkStage } from "@dealdock/core";
import { pluralize } from "../../lib/format";
import { useMinuteClock } from "../../lib/keyboard";
import { appStore, useApp, useDeals, useFeature } from "../../lib/use-demo";
import { DealWorkRow, DueRow } from "../../components/deal-work";
import { Group, LargeTitle } from "../../components/kit";
import { buttonClasses } from "../../components/ui/button-classes";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui/feedback";
import NotFound from "../not-found";

/** Done deals shown before "See all on Revenue". */
const DONE_SHOWN = 5;

/**
 * Deals (flag dealsWorkspace): what's due this week, then every deal grouped
 * by what it waits on, from making the content to the money arriving.
 */
export default function DealsPage() {
  const enabled = useFeature("dealsWorkspace");
  const { settings, state } = useApp();
  const deals = useDeals("all", undefined);
  const now = useMinuteClock() || Date.now();
  const accounts = settings.data?.accounts ?? [];
  const creatorOf = (igAccountId: string) => (accounts.length > 1 ? accounts.find((item) => item.id === igAccountId)?.handle ?? null : null);

  if (state === "idle" || state === "loading") return <div className="mx-auto w-full max-w-[1040px] px-4 pt-9 md:px-8"><Skeleton className="h-40 rounded-[20px]" /></div>;
  if (!enabled) return <NotFound />;
  if (deals.status === "error" && !deals.data) {
    return <ErrorState as="h1" thing="your deals" reason={deals.error} onRetry={() => void appStore.loadDeals({ status: "all" })} className="min-h-[60dvh] justify-center" />;
  }

  const all = deals.data ?? [];
  const due = dueWithin(all, now, 7);
  const grouped = new Map<DealWorkStage, DealDto[]>();
  for (const deal of all) {
    const stage = dealWorkStage(deal);
    if (stage) grouped.set(stage, [...(grouped.get(stage) ?? []), deal]);
  }
  const open = all.filter(isDealOpen).length;

  return (
    <div className="mx-auto w-full max-w-[1040px] pb-12">
      <LargeTitle title="Deals" subtitle={deals.data ? `${open} in progress · ${due.length} due this week` : undefined} />
      <div className="flex flex-col gap-7 px-4 md:px-8">
        {!deals.data ? (
          <Skeleton className="h-48 rounded-[20px]" />
        ) : all.length === 0 ? (
          <EmptyState
            icon={Handshake}
            title="No deals yet."
            description="When a brand agrees, record the deal from the conversation. Its deliverables, dates and brief show up here."
            action={<Link href="/inbox" className={buttonClasses({ variant: "primary" })}>Open inbox</Link>}
          />
        ) : (
          <>
            <Group id="this-week" title="This week" description={due.length ? `${due.length} ${pluralize(due.length, "thing")} due in the next 7 days, late ones first.` : undefined}>
              {due.length > 0
                ? <ul className="divide-y divide-hairline">{due.map((entry) => <DueRow key={`${entry.deal.id}-${entry.item.id}`} entry={entry} now={now} creator={creatorOf(entry.deal.igAccountId)} />)}</ul>
                : <p className="px-4 py-3.5 text-[14px] text-ink-2">Nothing due in the next 7 days.</p>}
            </Group>
            {DEAL_WORK_STAGES.map(({ id, label }) => {
              const rows = grouped.get(id) ?? [];
              if (rows.length === 0) return null;
              const shown = id === "done" ? rows.slice(0, DONE_SHOWN) : rows;
              return (
                <Group key={id} id={`stage-${id}`} title={<>{label} <span className="ml-1 text-ink-3">{rows.length}</span></>}
                  action={id === "done" && rows.length > DONE_SHOWN ? <Link href="/ledger" className="text-label font-semibold text-ink-2 hover:text-ink">See all on Revenue</Link> : undefined}>
                  <ul className="divide-y divide-hairline">{shown.map((deal) => <DealWorkRow key={deal.id} deal={deal} now={now} creator={creatorOf(deal.igAccountId)} />)}</ul>
                </Group>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}
