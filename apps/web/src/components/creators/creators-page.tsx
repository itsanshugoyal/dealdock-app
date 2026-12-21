"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { CalendarCheck, ChevronLeft, Ellipsis, ListChecks, UserPlus, UsersRound } from "lucide-react";
import { formatMoneyExact } from "@dealdock/core";
import { creatorsLine, monthText } from "../../lib/creators";
import { pluralize } from "../../lib/format";
import { appStore, useCan, useFeature } from "../../lib/use-demo";
import { Button, buttonClasses } from "../ui/button";
import { EmptyState, ErrorState, Skeleton } from "../ui/feedback";
import { Menu } from "../ui/menu";
import { CreatorCards } from "./creator-cards";
import { CreatorsTable } from "./creators-table";
import { CreatorsNoticed } from "./noticed";
import { CreatorSheets, type CreatorSheetState } from "./sheets";
import { useCreatorsDesk } from "./use-creators-desk";
import { WhosFree, WhosFreeList } from "./whos-free";

/**
 * Creators (Roster, flag creatorPages): everyone on one screen, whoever needs
 * the team first at the top with one thing to do next, then who's free for
 * the next four weeks and what Docky noticed. Phones get a card per creator.
 */
export function CreatorsPage() {
  const router = useRouter();
  const search = useSearchParams();
  const allowed = useCan("view_roster");
  const shortlist = useFeature("brandShortlist");
  const desk = useCreatorsDesk(allowed === true);
  const [sheet, setSheet] = useState<CreatorSheetState>(null);
  const { views, ctx, limit } = desk;
  const freeView = search?.get("view") === "free";

  if (allowed === false) {
    return <EmptyState as="h1" icon={UsersRound} title="The creators list is for managers." description="You can still answer conversations in the Inbox. Ask the workspace owner if you need this page." action={<Link href="/inbox" className={buttonClasses({ variant: "primary" })}>Open the Inbox</Link>} className="min-h-[60dvh] justify-center" />;
  }
  if (desk.failed) {
    return <ErrorState as="h1" thing="your creators" reason={desk.error} onRetry={() => void Promise.all([appStore.loadCreators(), appStore.loadDeals({ status: "all" })])} className="min-h-[60dvh] justify-center" />;
  }

  const line = views ? creatorsLine(views) : null;
  const month = views?.[0] ? monthText(views[0].creator.earned.at(-1)?.month ?? "", ctx.locale) : "";
  const add = () => setSheet({ kind: "add" });

  return (
    <div className="w-full pb-12">
      <header className="flex flex-col gap-3 px-4 pt-4 md:px-8 md:pt-5">
        {freeView && (
          <div className="md:hidden">
            <Link href="/roster" className="dd-press dd-hit inline-flex items-center gap-1 text-label font-semibold text-ink-2"><ChevronLeft aria-hidden size={16} />Creators</Link>
            <h1 className="mt-2 text-title text-ink">Who&apos;s free</h1>
          </div>
        )}
        {!freeView && (
          <div className="flex items-center justify-between gap-3 md:hidden">
            <h1 className="text-title text-ink">Creators</h1>
            <div className="flex items-center gap-1.5">
              <Link href="/roster?view=free" className={buttonClasses({ variant: "secondary", size: "sm" })}><CalendarCheck aria-hidden size={16} />Who&apos;s free</Link>
              <Menu label="More for Creators" icon={Ellipsis} items={[
                { label: "Add a creator", icon: UserPlus, onSelect: add },
                ...(shortlist ? [{ label: "Shortlist for a brand", icon: ListChecks, onSelect: () => router.push("/shortlist") }] : []),
              ]} />
            </div>
          </div>
        )}
        <h1 className="sr-only max-md:hidden">Creators</h1>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 max-md:hidden">
          {line ? (
            <p className="text-body text-ink-2">
              {views!.length === 1 && !line.waiting && !line.rest
                ? "Your first creator is in. Add the others when you're ready."
                : <>{line.waiting ? <><b className="font-semibold text-ink">{line.waiting} {pluralize(line.waiting, "person", "people")}</b> {line.waiting === 1 ? "is" : "are"} waiting for a reply.</> : "Nobody is waiting for a reply."} {line.rest}</>}
            </p>
          ) : <Skeleton className="h-5 w-72" />}
          <div className="flex items-center gap-2.5">
            {views && <p className="mr-1 text-label text-ink-3">{views.length} of {limit} creators on your plan</p>}
            {shortlist && <Link href="/shortlist" className={buttonClasses({ variant: "secondary", size: "sm" })}><ListChecks aria-hidden size={16} />Shortlist for a brand</Link>}
            <Button size="sm" variant="secondary" icon={UserPlus} disabled={!views} onClick={add}>Add a creator</Button>
          </div>
        </div>
      </header>

      {!views ? (
        <div aria-busy="true" aria-label="Loading your creators" className="mt-4 px-4 md:px-8">
          <Skeleton className="h-[440px] rounded-card lg:h-[300px]" />
          <Skeleton className="mt-5 h-[260px] rounded-card max-lg:hidden" />
        </div>
      ) : views.length === 0 ? (
        <EmptyState docky="curious" title="No creators yet." description="Connect an Instagram account and they show up here, with what to do next for each one." action={<Button variant="primary" icon={UserPlus} onClick={add}>Add a creator</Button>} className="min-h-[50dvh] justify-center" />
      ) : (
        <>
          {freeView && <div className="mt-4 md:hidden"><WhosFreeList views={views} ctx={ctx} /></div>}
          <div className={freeView ? "max-md:hidden" : undefined}>
            <div className="mt-3 lg:hidden"><CreatorCards views={views} ctx={ctx} onSheet={setSheet} /></div>
            <div className="mt-4 px-8 max-lg:hidden"><CreatorsTable views={views} ctx={ctx} money={(minor) => formatMoneyExact(minor, ctx.money)} month={month} onSheet={setSheet} /></div>
            <div className="mt-5 grid items-start gap-5 px-4 md:px-8 xl:grid-cols-[minmax(0,1fr)_372px]">
              <WhosFree views={views} ctx={ctx} className="max-md:hidden" />
              <CreatorsNoticed views={views} ctx={ctx} onSheet={setSheet} />
            </div>
          </div>
        </>
      )}
      <CreatorSheets state={sheet} views={views ?? []} ctx={ctx} limit={limit} onClose={() => setSheet(null)} />
    </div>
  );
}
