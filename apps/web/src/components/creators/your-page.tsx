"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Activity, AudioLines, CalendarDays, Check, ChevronLeft, ChevronRight, CircleUser, ExternalLink, LayoutList, Pencil, Settings, UsersRound, type LucideIcon } from "lucide-react";
import { creatorPosts, dayIn, EMPTY_BRAND_PAGE } from "@dealdock/core";
import { coverPieces, creatorHeadline, dayLong, daysText, monthText, type CreatorView, type WordsContext } from "../../lib/creators";
import { shortPieceName } from "../../lib/deal-words";
import { pluralize } from "../../lib/format";
import { appStore, useBrandPage, useCan, useCreatorNotes, useFeature, useOffers, useSettings } from "../../lib/use-demo";
import { buttonClasses } from "../ui/button";
import { cx } from "../ui/cx";
import { EmptyState, ErrorState } from "../ui/feedback";
import { MoneyValue } from "../ui/money-value";
import { BrandPageTab, BrandPreview, pageParts } from "./brand-page-tab";
import { HeroSkeleton } from "./creator-page";
import { CopyLinkButton, CreatorHero, rateCardUrl, tabFrom, useTabSetter, type PageTab } from "./hero";
import { daysLeftInMonth, WorkedWith } from "./overview";
import { GoalRing, Panel } from "./parts";
import { CreatorSheets, type CreatorSheetState } from "./sheets";
import { TeamTab } from "./tabs";
import { useCreatorsDesk } from "./use-creators-desk";

type Tab = "page" | "brands" | "busy" | "team";
const TITLES: Record<Tab, string> = { page: "Your page", brands: "What's on your page", busy: "Busy dates", team: "Team" };

/**
 * Your page (Solo and Studio, flag creatorPages): the same page a manager
 * opens for a creator, turned around to how brands see you. Replies stay on
 * Today and money stays in Revenue, so nothing shows twice. Studio adds Team.
 */
export function YourPage() {
  const search = useSearchParams();
  const settings = useSettings();
  const brandOn = useFeature("brandPage");
  const studio = settings.data?.tier === "studio";
  const desk = useCreatorsDesk();
  const [sheet, setSheet] = useState<CreatorSheetState>(null);
  const setTab = useTabSetter("/roster", "page");
  const { views, ctx } = desk;
  const view = views?.find((item) => item.creator.connected) ?? views?.[0] ?? null;
  const about = useFeature("creatorKnowledge");
  const notes = useCreatorNotes(view?.creator.id ?? "", studio && view !== null);

  if (desk.failed) return <ErrorState as="h1" thing="your page" reason={desk.error} onRetry={() => void Promise.all([appStore.loadCreators(), appStore.loadDeals({ status: "all" })])} className="min-h-[60dvh] justify-center" />;
  if (!views || !settings.data) return <HeroSkeleton />;
  if (!view) return <EmptyState as="h1" docky="curious" title="Your page starts with Instagram." description="Connect your account and your work, prices and free dates show up here, ready to share with brands." action={<Link href="/settings#instagram" className={buttonClasses({ variant: "primary" })}>Connect Instagram</Link>} className="min-h-[60dvh] justify-center" />;

  const { creator } = view;
  const noteCount = notes.data?.igAccountId === creator.id ? notes.data.notes.length : 0;
  const tabs: Array<PageTab<Tab>> = [
    { id: "page", label: "Your page" },
    ...(brandOn ? [{ id: "brands" as const, label: "What's on it" }] : []),
    { id: "busy", label: "Busy dates" },
    ...(studio ? [{ id: "team" as const, label: "Team", note: noteCount ? String(noteCount) : undefined }] : []),
  ];
  const tab = tabFrom(search, tabs);
  const headline = creatorHeadline(creator);
  const token = creator.rateCardToken;
  return (
    <div className="w-full pb-12 md:px-8 md:pt-5">
      {/* On a phone each part is its own screen with a way back. */}
      {tab !== "page" && (
        <div className="px-4 pt-4 md:hidden">
          <Link href="/roster" className="dd-press dd-hit inline-flex items-center gap-1 text-label font-semibold text-ink-2"><ChevronLeft aria-hidden size={16} />You</Link>
          <p role="heading" aria-level={2} className="mt-2 text-title text-ink">{TITLES[tab]}</p>
        </div>
      )}
      <CreatorHero
        view={view}
        title={creator.name ?? `@${creator.handle}`}
        pieces={coverPieces(view.deals)}
        label="Your page"
        tabs={tabs}
        tab={tab}
        onTab={setTab}
        phoneTabs={false}
        className={tab === "page" ? undefined : "max-md:hidden"}
        line={<>{creator.name && <span>@{creator.handle}</span>}{headline && <span className="min-w-0 truncate">{headline}</span>}</>}
        actions={
          <>
            {about && <Link href="/about-you#you" className={buttonClasses({ variant: "secondary", className: "max-md:hidden" })}><Pencil aria-hidden size={17} />Edit</Link>}
            <CopyLinkButton view={view} variant="primary" label="Copy your link" makeLabel="Make your link" />
            {token && <a href={rateCardUrl(token)} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "secondary", className: "md:hidden" })}><ExternalLink aria-hidden size={17} />See your page</a>}
          </>
        }
      />
      <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-4 px-4 md:mt-5 md:px-0">
        {tab === "page" && <PageTabPanel view={view} ctx={ctx} studio={studio} brandOn={brandOn} noteCount={noteCount} onGoal={() => setSheet({ kind: "goal", id: creator.id })} />}
        {tab === "brands" && <BrandPageTab view={view} ctx={ctx} who={null} />}
        {tab === "busy" && <BusyTab view={view} ctx={ctx} about={about} />}
        {tab === "team" && <TeamTab view={view} ctx={ctx} roster={false} onSheet={setSheet} />}
      </div>
      <CreatorSheets state={sheet} views={views} ctx={ctx} limit={desk.limit} single onClose={() => setSheet(null)} />
    </div>
  );
}

/** Each part of the public page, and what it still needs. Without the brandPage flag the page is prices and, where on, Instagram numbers. */
function usePageRows(view: CreatorView, ctx: WordsContext, brandOn: boolean) {
  const { creator } = view;
  const brand = useBrandPage(creator.id, brandOn);
  const offers = useOffers();
  const settings = useSettings();
  const mediaKit = useFeature("instagramProfileSync");
  const account = settings.data?.accounts.find((item) => item.id === creator.id);
  const page = brand.data?.igAccountId === creator.id ? brand.data.page : EMPTY_BRAND_PAGE;
  const posts = creatorPosts(view.deals);
  const offerCount = (offers.data ?? []).filter((offer) => offer.active && (offer.igAccountId === creator.id || offer.igAccountId === null)).length;
  const parts = pageParts({ page, posts, offers: offerCount, numbers: mediaKit, stats: Boolean(account?.rateCardStats), freeFrom: view.freeFrom, brands: view.worked.length });
  const href = "/roster?tab=brands";
  const rows: Array<{ title: string; done: boolean; note: string; action: string; href: string }> = [
    ...(brandOn ? [{ title: "Posts", done: parts.posts > 0, note: `${parts.posts} picked`, action: posts.length ? "Pick posts" : "Add post links in Deals", href: posts.length ? href : "/deals" }] : []),
    ...(mediaKit ? [{ title: "Instagram numbers", done: parts.numbers, note: "Shown", action: "Turn on", href: brandOn ? href : "/offers" }] : []),
    { title: "Prices", done: parts.prices, note: `${offerCount} ${pluralize(offerCount, "offer")}`, action: "Add prices", href: "/offers" },
    ...(brandOn ? [
      { title: "First free date", done: parts.freeDates, note: view.freeFrom ? `From ${dayLong(view.freeFrom, ctx.locale)}` : "", action: "Turn on", href },
      ...(view.worked.length ? [{ title: "Brands you've worked with", done: parts.brands > 0, note: `${parts.brands} shown`, action: "Choose brands", href }] : []),
    ] : []),
  ];
  return { rows, done: rows.filter((row) => row.done).length, version: `${JSON.stringify(page)}-${account?.rateCardStats ?? ""}-${offerCount}` };
}

function PageTabPanel({ view, ctx, studio, brandOn, noteCount, onGoal }: { view: CreatorView; ctx: WordsContext; studio: boolean; brandOn: boolean; noteCount: number; onGoal: () => void }) {
  const { rows, done, version } = usePageRows(view, ctx, brandOn);
  const canActivity = useCan("export_data") === true;
  const { creator } = view;
  const month = monthText(creator.earned.at(-1)?.month ?? "", ctx.locale);
  const left = daysLeftInMonth(dayIn(ctx.now, ctx.timeZone));
  return (
    <>
      <div className="flex flex-col gap-4 md:hidden">
        <LinkList label="Your page">
          {brandOn && <LinkRow icon={LayoutList} href="/roster?tab=brands" title="What's on your page" note={`${done} of ${rows.length} ready`} />}
          <LinkRow icon={CalendarDays} href="/roster?tab=busy" title="Busy dates" note={view.freeFrom ? freeWords(view.freeFrom, ctx) : "No free week in the next six months"} />
          {studio && <LinkRow icon={UsersRound} href="/roster?tab=team" title="Team" note={noteCount ? `${noteCount} ${pluralize(noteCount, "note")}` : "Notes and who did what"} />}
        </LinkList>
        <LinkList label="More">
          <LinkRow icon={AudioLines} href="/voice" title="Studio" note="Your voice and offers" />
          {canActivity && <LinkRow icon={Activity} href="/activity" title="Activity" note="What was sent, and when" />}
          <LinkRow icon={Settings} href="/settings" title="Settings" note="Instagram, email, plan" />
        </LinkList>
      </div>
      <div className="grid items-start gap-5 max-md:hidden lg:grid-cols-[minmax(0,1fr)_minmax(360px,440px)]">
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-label={`Earned in ${month}`} className="flex items-center gap-5 rounded-card bg-surface p-5 shadow-card">
            {view.goalPct !== null && <GoalRing pct={view.goalPct} size={64} label={`${view.goalPct}% of your goal`} />}
            <div className="min-w-0 flex-1">
              <p className="text-label text-ink-2">Earned in {month}</p>
              <MoneyValue minor={view.earnedMinor} mode="exact" kind={view.earnedMinor > 0 ? "confirmed" : undefined} className={cx("block text-[22px] font-bold leading-8 tracking-[-0.03em]", view.earnedMinor === 0 && "text-ink")} />
              <button type="button" onClick={onGoal} className="rounded-sm text-left text-label text-ink-2 underline-offset-4 hover:text-ink hover:underline">
                {creator.goalMinor !== null ? <>of your <MoneyValue minor={creator.goalMinor} mode="exact" /> goal · {left} {pluralize(left, "day")} left</> : "Set a monthly goal"}
              </button>
            </div>
            <Link href="/ledger" className={buttonClasses({ variant: "secondary" })}>Open Revenue</Link>
          </section>

          <Panel id="on-your-page" title="What's on your page" note={`${done} of ${rows.length} ready`}>
            <ul className="mt-2 divide-y divide-hairline">
              {rows.map((row) => (
                <li key={row.title} className="flex items-center gap-3 py-3">
                  <span aria-hidden className={cx("flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full", row.done ? "bg-ink text-on-primary" : "border-[1.5px] border-ink-3")}>{row.done && <Check size={12} strokeWidth={3} />}</span>
                  <span className="min-w-0 flex-1 text-[15px] text-ink">{row.title}<span className="sr-only">{row.done ? ", ready" : ", not on it yet"}</span></span>
                  {row.done ? <Link href={row.href} className="dd-hit text-[14px] text-ink-2 hover:text-ink">{row.note}</Link> : <Link href={row.href} aria-label={`${row.action}: ${row.title}`} className="dd-hit text-[14px] font-semibold text-brand hover:text-brand-strong">{row.action}</Link>}
                </li>
              ))}
            </ul>
          </Panel>

          <Panel id="worked-with" title="Worked with" note="from your paid deals">
            <WorkedWith view={view} max={8} />
            {view.worked.length > 0 && <p className="mt-3 text-caption text-ink-3">{brandOn ? "You choose which brands show. Amounts never do." : "Only you see this."}</p>}
          </Panel>
        </div>
        <BrandPreview view={view} version={version} className="lg:sticky lg:top-20" />
      </div>
    </>
  );
}

const freeWords = (day: string, ctx: WordsContext) => (day <= dayIn(ctx.now, ctx.timeZone) ? "Free now" : `Free from ${dayLong(day, ctx.locale)}`);

/** Busy dates: the first free day, what's booked to go live and the days you've marked. */
function BusyTab({ view, ctx, about }: { view: CreatorView; ctx: WordsContext; about: boolean }) {
  const { busy, asks } = view.creator;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Panel id="busy-days" title="Days you're not free" action={about && busy.length > 0 ? <Link href="/about-you#busy" className="text-label font-semibold text-ink-2 hover:text-ink">Edit</Link> : undefined}>
        <p className="mt-3 rounded-xl bg-inset px-3.5 py-3 text-[15px] font-semibold text-ink">{view.freeFrom ? freeWords(view.freeFrom, ctx) : "No free week in the next six months"}</p>
        {busy.length === 0 ? (
          <div className="mt-3">
            <p className="text-[14px] text-ink-2">{about ? "Travel, shoots, exams: add the days you can't work and drafts stop offering them." : "Days you mark as busy show here."}</p>
            {about && <Link href="/about-you#busy" className={buttonClasses({ variant: "secondary", size: "sm", className: "mt-3" })}>Add busy dates</Link>}
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-hairline">{busy.map((range) => <li key={`${range.from}-${range.to}`} className="flex items-baseline justify-between gap-3 py-3"><span className="min-w-0 truncate text-[15px] font-semibold text-ink">{range.note?.trim() || "Not free"}</span><span className="shrink-0 text-[14px] text-ink-2">{daysText(range, ctx.locale)}</span></li>)}</ul>
        )}
      </Panel>
      <Panel id="going-live" title="Going live" note="from Deals">
        {view.live.length === 0 ? <p className="mt-3 text-[14px] text-ink-2">Nothing is booked to go live.</p> : (
          <ul className="mt-2 divide-y divide-hairline">{view.live.slice(0, 8).map((item) => <li key={`${item.dealId}-${item.pieceId}`} className="flex items-baseline justify-between gap-3 py-3"><span className="min-w-0 truncate text-[15px] text-ink"><b className="font-semibold">{shortPieceName(item.label)}</b> for {item.brand}</span><span className="shrink-0 text-[14px] text-ink-2">{dayLong(item.day, ctx.locale)}</span></li>)}</ul>
        )}
        {asks.length > 0 && <p className="mt-3 text-caption text-ink-3">{asks.length} {pluralize(asks.length, "brand is", "brands are")} asking for dates. <Link href="/inbox" className="font-semibold text-brand hover:text-brand-strong">Open the Inbox</Link></p>}
      </Panel>
    </div>
  );
}

function LinkList({ label, children }: { label: string; children: ReactNode }) {
  return <nav aria-label={label} className="divide-y divide-hairline overflow-hidden rounded-card bg-surface shadow-card">{children}</nav>;
}
function LinkRow({ icon: Icon = CircleUser, href, title, note }: { icon?: LucideIcon; href: string; title: string; note: string }) {
  return (
    <Link href={href} className="dd-row-press flex items-center gap-3.5 px-4 py-3">
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-inset text-ink-2"><Icon size={18} /></span>
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold text-ink">{title}</span><span className="block truncate text-caption text-ink-3">{note}</span></span>
      <ChevronRight aria-hidden size={18} className="shrink-0 text-ink-3" />
    </Link>
  );
}
