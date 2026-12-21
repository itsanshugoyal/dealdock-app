"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PenLine, UsersRound } from "lucide-react";
import { coverPieces, creatorHeadline, creatorHref } from "../../lib/creators";
import { appStore, useCan, useCreatorNotes, useFeature, useSettings } from "../../lib/use-demo";
import { Button, buttonClasses } from "../ui/button";
import { EmptyState, ErrorState, Skeleton } from "../ui/feedback";
import { Avatar } from "../ui/sender";
import { BrandPageTab } from "./brand-page-tab";
import { CopyLinkButton, CreatorHero, tabFrom, useTabSetter, type PageTab } from "./hero";
import { Overview } from "./overview";
import { CreatorSheets, type CreatorSheetState } from "./sheets";
import { DealsTab, MoneyTab, SetupTab, TeamTab } from "./tabs";
import { useCreatorsDesk } from "./use-creators-desk";

type Tab = "overview" | "deals" | "money" | "brand" | "setup" | "team";

/** Loading, in the shape of a creator's page. */
export function HeroSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the page" className="px-4 pt-4 md:px-8 md:pt-5">
      <Skeleton className="h-[300px] rounded-card" />
      <div className="mt-5 grid gap-5 lg:grid-cols-2"><Skeleton className="h-64 rounded-card" /><Skeleton className="h-64 rounded-card" /></div>
    </div>
  );
}

/**
 * One creator's page on Roster (flag creatorPages): their work across the
 * top, then Overview, Deals, Money, what brands see, Setup and the Team's
 * notes. On Solo and Studio the same creator has Your page instead.
 */
export function CreatorPage({ id }: { id: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const settings = useSettings();
  const allowed = useCan("view_roster");
  const canSettings = useCan("manage_settings") === true;
  const brandOn = useFeature("brandPage");
  const solo = settings.data !== null && settings.data.tier !== "roster";
  const desk = useCreatorsDesk(allowed === true && !solo);
  const notes = useCreatorNotes(id, allowed === true && !solo);
  const [sheet, setSheet] = useState<CreatorSheetState>(null);
  const setTab = useTabSetter(creatorHref(id), "overview");
  useEffect(() => { if (solo) router.replace("/roster"); }, [solo, router]);
  const { views, ctx } = desk;
  const view = views?.find((item) => item.creator.id === id) ?? null;

  if (allowed === false) return <EmptyState as="h1" icon={UsersRound} title="Creator pages are for managers." description="You can still answer conversations in the Inbox." action={<Link href="/inbox" className={buttonClasses({ variant: "primary" })}>Open the Inbox</Link>} className="min-h-[60dvh] justify-center" />;
  if (desk.failed) return <ErrorState as="h1" thing="this creator" reason={desk.error} onRetry={() => void Promise.all([appStore.loadCreators(), appStore.loadDeals({ status: "all" })])} className="min-h-[60dvh] justify-center" />;
  if (!views || solo) return <HeroSkeleton />;
  if (!view) return <EmptyState as="h1" icon={UsersRound} title="That creator isn't in this workspace." description="They may have been disconnected, or the link is from another workspace." action={<Link href="/roster" className={buttonClasses({ variant: "primary" })}>See all creators</Link>} className="min-h-[60dvh] justify-center" />;

  const noteCount = notes.data?.igAccountId === id ? notes.data.notes.length : 0;
  const tabs: Array<PageTab<Tab>> = [
    { id: "overview", label: "Overview" },
    { id: "deals", label: "Deals", note: view.openDeals.length ? String(view.openDeals.length) : undefined },
    { id: "money", label: "Money" },
    ...(brandOn ? [{ id: "brand" as const, label: "Brand page" }] : []),
    { id: "setup", label: "Setup", note: view.setup.done < view.setup.total ? `${view.setup.done} of ${view.setup.total}` : undefined },
    { id: "team", label: "Team", note: noteCount ? String(noteCount) : undefined },
  ];
  const tab = tabFrom(search, tabs);
  const { creator } = view;
  const headline = creatorHeadline(creator);
  return (
    <div className="w-full pb-12 md:px-8 md:pt-5">
      <CreatorHero
        view={view}
        title={creator.name ?? `@${creator.handle}`}
        pieces={coverPieces(view.deals)}
        label={`${view.first}'s page`}
        back={{ href: "/roster", label: "Creators" }}
        tabs={tabs}
        tab={tab}
        onTab={setTab}
        line={
          <>
            {creator.name && <span>@{creator.handle}</span>}
            {headline && <span className="min-w-0 truncate">{headline}</span>}
            <button type="button" onClick={() => setSheet({ kind: "who", id })} className="dd-press dd-hit inline-flex items-center gap-1.5 rounded-md hover:text-ink">
              {view.who ? <><Avatar handle={view.who.name} name={view.who.name} size={18} />{view.who.covering ? `${view.who.name.split(/\s+/)[0]} is covering` : `Looked after by ${view.who.name.split(/\s+/)[0]}`}</> : <span className="font-semibold">Assign someone</span>}
            </button>
          </>
        }
        actions={<><CopyLinkButton view={view} /><Button icon={PenLine} onClick={() => setSheet({ kind: "update", id })}>Write an update</Button></>}
      />
      <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-4 px-4 md:mt-5 md:px-0">
        {tab === "overview" && <Overview view={view} ctx={ctx} team onSheet={setSheet} onTab={setTab} />}
        {tab === "deals" && <DealsTab view={view} ctx={ctx} />}
        {tab === "money" && <MoneyTab view={view} ctx={ctx} onSheet={setSheet} />}
        {tab === "brand" && <BrandPageTab view={view} ctx={ctx} who={view.first} />}
        {tab === "setup" && <SetupTab view={view} canSettings={canSettings} onSheet={setSheet} />}
        {tab === "team" && <TeamTab view={view} ctx={ctx} roster onSheet={setSheet} />}
      </div>
      <CreatorSheets state={sheet} views={views} ctx={ctx} limit={desk.limit} onClose={() => setSheet(null)} />
    </div>
  );
}
