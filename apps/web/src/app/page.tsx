"use client";

import Link from "next/link";
import { useState } from "react";
import { byDealUrgency, dealOwedMinor, DEFAULT_NUDGE_DELAY_DAYS, dueWithin, isDealOpen, isDealOverdue, knowledgeSections, owedTotals, withInstagramProfile, type DealDto } from "@dealdock/core";
import { BellRing, CheckCheck, ScanSearch } from "lucide-react";
import { accountBigOneThreshold, byValueDesc, displayName, followUpDue, formatDate, isBigOne, needsYou, pluralize, toCheck, waitingLowMinor } from "../lib/format";
import { dockyBrief, justWon, todayMood } from "../lib/docky-brief";
import { setupChecklist } from "../lib/setup-checklist";
import { dealWith } from "../lib/deals";
import { lastVisit, nothingNew, sinceLastVisit } from "../lib/since-last-visit";
import { nextReply } from "../lib/today-priority";
import { setUiPref, useUiPrefs } from "../lib/ui-prefs";
import { useMinuteClock } from "../lib/keyboard";
import { appStore, useApp, useDeals, useEmailAccounts, useFeature, useInsights, useKnowledge, useLazy, useMe, useRenewals } from "../lib/use-demo";
import { CommentLeadsToday, useCommentLeadsLine } from "../components/comment-leads";
import { DealDetailSheet, DealRow } from "../components/deals";
import { DueRow } from "../components/deal-work";
import { BrandAnswers } from "../components/brand-review";
import { NewPosts, PaymentHints, ReadyToInvoice } from "../components/detection";
import { SetupCard, ShortcutRow, TodayBriefing } from "../components/docky-brief";
import { RightsAndResults } from "../components/rights-results";
import { CopyPitchSheet, RenewalRow } from "../components/renewals";
import { ConversationRow, Group, GroupLink, MetricTile, ValueBreakdown } from "../components/kit";
import { buttonClasses } from "../components/ui/button-classes";
import { ProgressRing } from "../components/ui/charts";
import { MoneyCounter, MoneyValue } from "../components/ui/money-value";
import { ErrorState, Skeleton } from "../components/ui/feedback";

const hourIn = (now: number, timeZone: string) => Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone }).format(now)) % 24;

function greeting(now: number, timeZone: string): string {
  const hour = hourIn(now, timeZone);
  if (hour < 5) return "Up late";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** Today: what is waiting in the DMs, what was recovered, and the next thing to do. */
export default function Today() {
  const { threads, dashboard, money, timezone, state, loadedAt, settings } = useApp();
  const insights = useInsights(6);
  // Every deal: open ones for what is owed, paid ones too for usage rights ending and results due.
  const deals = useDeals("all");
  const renewals = useRenewals();
  // A paid deal agreed outside DealDock has no conversation: its pitch is text to copy, in a sheet.
  const [pitching, setPitching] = useState<DealDto | null>(null);
  const me = useMe();
  const now = useMinuteClock();
  const locale = money.locale ?? "en-IN";
  const firstLoad = loadedAt === null;
  const accounts = settings.data?.accounts ?? [];
  const multiCreator = accounts.length > 1;
  const creatorOf = (thread: { igAccountId: string | null }) => accounts.length > 1 ? accounts.find((item) => item.id === thread.igAccountId)?.handle : null;

  const waiting = threads.filter(needsYou).sort(byValueDesc);
  const drafts = waiting.filter((thread) => thread.draftReady).length;
  const closed = threads.filter((thread) => thread.routedTo === "inbox" && thread.hasDealSignal && thread.state !== "closed" && !thread.scamReason);
  const nudges = threads.filter((thread) => thread.routedTo === "inbox" && followUpDue(thread)).sort(byValueDesc);
  const review = threads.filter(toCheck);
  const waitingLow = waitingLowMinor(waiting);
  const recommendation = nextReply(waiting, accounts, now || Date.now());
  const reconnect = accounts.filter((item) => item.status === "token_expired");
  const openDeals = (deals.data ?? []).filter(isDealOpen).sort(byDealUrgency);
  // Deals workspace: deliverables due replace the money-only "Deals in progress" (which stays on Revenue).
  const dealsWorkspace = useFeature("dealsWorkspace");
  const dueSoon = dealsWorkspace ? dueWithin(deals.data ?? [], now || Date.now(), 7) : [];
  const owed = owedTotals(openDeals, now || Date.now());
  // The Owed card names who's most late, biggest amount first.
  const latePayer = openDeals.filter((deal) => isDealOverdue(deal, now || Date.now())).sort((a, b) => dealOwedMinor(b) - dealOwedMinor(a))[0] ?? null;
  const draftQueue = useFeature("draftQueue");
  // A deal agreed outside DealDock has no conversation to open: it opens in a sheet here.
  const [opened, setOpened] = useState<string | null>(null);
  const openedDeal = openDeals.find((deal) => deal.id === opened) ?? null;
  // Creator chips are agency wording: Roster plan only.
  const dealCreator = (igAccountId: string) => settings.data?.tier === "roster" && accounts.length > 1 ? accounts.find((item) => item.id === igAccountId)?.handle : null;

  const first = me.data?.name?.split(/\s+/)[0] ?? null;
  const goal = insights.data?.goal;
  // Read from settings only when something already loaded them; Today never fetches them for this.
  const nudgeDays = settings.data?.nudgeDelayDays ?? DEFAULT_NUDGE_DELAY_DAYS;

  const brief = dockyBrief({ recommendation, deals: openDeals, toCheck: review.length, reconnect: reconnect.map((item) => item.handle), now: now || Date.now() });
  // First steps until they are done or hidden; shown only once every answer has loaded, so nothing flashes undone.
  const { setupHidden } = useUiPrefs();
  const inboxes = useEmailAccounts(!setupHidden);
  const offers = useLazy("offers", () => appStore.loadOffers(), [], !setupHidden);
  const notifications = useLazy("notificationPrefs", () => appStore.loadNotificationPrefs(), [], !setupHidden);
  // About you is an optional step for a solo creator (a roster fills it per creator); only while the flag is on.
  const aboutStep = useFeature("creatorKnowledge") && settings.data?.tier !== "roster";
  const knowledge = useKnowledge(undefined, aboutStep && !setupHidden && Boolean(settings.data));
  const setup = !setupHidden && settings.data && inboxes.data && offers.data && notifications.data && dashboard && (!aboutStep || knowledge.data || knowledge.status === "error")
    ? setupChecklist({
        instagram: accounts.length > 0,
        gmailAvailable: inboxes.data.available !== false,
        gmail: inboxes.data.accounts.some((inbox) => inbox.status === "active"),
        offers: offers.data.length,
        pushOn: notifications.data.subscribed,
        sent: threads.some((thread) => !thread.unreplied),
        sold: dashboard.mtdDealCount > 0 || (deals.data?.length ?? 0) > 0,
        aboutFilled: aboutStep && knowledge.data ? knowledgeSections(withInstagramProfile(knowledge.data.knowledge, knowledge.data.instagram ?? null)).filled : null,
      })
    : null;

  const commentsLine = useCommentLeadsLine();
  const showCheck = review.length > 0 && !brief.some((item) => item.id === "check");
  const monthName = now ? formatDate(now, locale, timezone, { month: "long" }) : "this month";

  if (state === "error" && loadedAt === null) {
    return <ErrorState as="h1" thing="Today" reason="Your conversations haven't loaded. Refresh before deciding what needs a reply." onRetry={() => void appStore.refresh()} className="min-h-[60dvh] justify-center" />;
  }

  const real = brief.filter((item) => item.id !== "calm").length;
  // What changed since Today was last opened in this workspace; the money waiting is on the card below.
  const since = me.data && !firstLoad && deals.data && now ? lastVisit(me.data.orgId, now) : null;
  const change = since !== null ? sinceLastVisit(threads, deals.data ?? [], since) : null;
  const changes = change && !nothingNew(change) ? [
    change.messages > 0 && <>{change.messages} new money {pluralize(change.messages, "message")}</>,
    change.payments > 0 && <><MoneyValue minor={change.paidMinor} mode="compact" className="font-semibold text-ink" /> paid</>,
    change.approved > 0 && <>{change.approved} {pluralize(change.approved, "draft")} approved by brands</>,
    change.live > 0 && <>{change.live} {pluralize(change.live, "post")} live</>,
  ].filter(Boolean) : [];
  const summary = firstLoad ? "Reading your conversations…" : (
    <>
      {real === 0 ? "Nothing needs you right now." : real === 1 ? "One thing needs you first." : `${real === 2 ? "Two" : "Three"} things need you first.`}
      {changes.length > 0
        ? <> Since your last visit: {changes.map((part, index) => <span key={index}>{index > 0 ? ", " : ""}{part}</span>)}.</>
        : waiting.length > 0 && <> <MoneyValue minor={waitingLow} mode="compact" className="font-semibold text-ink" /> could be waiting in {waiting.length} {pluralize(waiting.length, "conversation")}{multiCreator ? " across your creators" : ""}.</>}
    </>
  );

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 pb-10 pt-4 md:gap-6 md:px-8 md:pt-8">
      <TodayBriefing
        eyebrow={now ? formatDate(now, locale, timezone, { weekday: "long", day: "numeric", month: "long" }) : " "}
        title={now ? `${greeting(now, timezone)}${first ? `, ${first}` : ""}` : "Today"}
        summary={summary}
        items={brief}
        mood={todayMood(brief, {
          loading: firstLoad,
          hour: now ? hourIn(now, timezone) : 12,
          bigOne: recommendation ? isBigOne(recommendation.thread, accountBigOneThreshold(money.currency, offers.data, recommendation.thread.igAccountId)) : false,
          justWon: now ? justWon(deals.data ?? [], now) : false,
        })}
        loading={firstLoad}
      />

      {/* Three money facts: what may be waiting, what was recovered, what is owed. */}
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0 md:pb-0 [&>*]:w-[78%] [&>*]:shrink-0 [&>*]:snap-start md:[&>*]:w-auto">
        <MetricTile
          href="/inbox"
          label={multiCreator ? "Possible in your creators' DMs" : "Possible in your DMs"}
          value={firstLoad ? <Skeleton className="h-8 w-32" /> : <><MoneyCounter countId="today-waiting" minor={waitingLow} mode="compact" /><span className="text-ink-3" title="At least this much">+</span></>}
          sub={firstLoad ? " " : waiting.length === 0 ? "Every money conversation has your reply" : <>{waiting.length} {pluralize(waiting.length, "conversation")} waiting{drafts > 0 && <> · {drafts} {pluralize(drafts, "draft")} ready</>}</>}
          footer={waiting.length > 0 ? <ValueBreakdown threads={waiting} /> : undefined}
        />
        <MetricTile
          href="/ledger"
          label={<>Earned in {monthName}</>}
          value={firstLoad || !dashboard ? <Skeleton className="h-8 w-36" /> : <MoneyCounter countId="today-mtd" data-testid="mtd-recovered" minor={dashboard.mtdRecoveredMinor} mode="exact" kind="confirmed" />}
          sub={<span className="inline-flex flex-wrap items-center gap-x-1.5"><CheckCheck aria-hidden size={14} className="text-recovered" />{dashboard ? <>{dashboard.mtdDealCount} {pluralize(dashboard.mtdDealCount, "sale")} {multiCreator ? "your team" : "you"} confirmed</> : multiCreator ? "Confirmed by your team" : "Confirmed by you"}</span>}
          visual={goal?.monthlyGoalMinor ? <ProgressRing pct={goal.pct ?? 0} projectedPct={goal.projectedMinor ? Math.min(100, (goal.projectedMinor / goal.monthlyGoalMinor) * 100) : null} size={64} label={`${Math.round(goal.pct ?? 0)}% of your monthly goal`} /> : undefined}
          footer={goal?.monthlyGoalMinor ? <p className="text-caption text-ink-3">Goal <MoneyValue minor={goal.monthlyGoalMinor} mode="compact" kind="neutral" className="font-semibold text-ink-2" />{goal.projectedMinor ? <> · on pace for <MoneyValue minor={goal.projectedMinor} mode="compact" kind="neutral" className="font-semibold text-ink-2" /></> : null}</p> : <p className="text-caption font-semibold text-brand">Set a monthly goal</p>}
        />
        <MetricTile
          href="/ledger#owed"
          label="Owed to you"
          value={deals.data === undefined && firstLoad ? <Skeleton className="h-8 w-28" /> : <MoneyValue minor={owed.owedMinor} mode="compact" kind="neutral" />}
          sub={owed.openCount === 0 ? "No deals waiting on payment" : <>{owed.openCount} {pluralize(owed.openCount, "deal")} in progress</>}
          footer={owed.overdueMinor > 0 ? (
            <p className="flex min-w-0 items-center gap-2 text-caption">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-waiting-tint px-2.5 py-1 font-semibold text-waiting"><BellRing aria-hidden size={13} /><MoneyValue minor={owed.overdueMinor} mode="compact" /> late</span>
              {latePayer && <span className="min-w-0 truncate text-ink-2">{owed.overdueCount > 1 ? "Most from " : ""}<bdi className="font-semibold text-ink">{dealWith(latePayer)}</bdi></span>}
            </p>
          ) : <p className="text-caption text-ink-3">Nothing overdue</p>}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
        {/* Side: setup and the other queues. First on phones, where it is short. */}
        <aside aria-label="Also for you" className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-6 lg:order-2 lg:self-start">
          {setup && setup.some((step) => !step.done) && <SetupCard steps={setup} onHide={() => setUiPref("setupHidden", true)} />}
          {(showCheck || commentsLine) && (
            <ul className="overflow-hidden rounded-[22px] bg-surface shadow-card">
              {showCheck && <ShortcutRow first href="/review" tone="review" icon={<ScanSearch aria-hidden size={19} />} title={<>{review.length} {pluralize(review.length, "message")} to check</>} detail="Docky isn't sure what these are. A tap each." />}
              {commentsLine && <CommentLeadsToday line={commentsLine} first={!showCheck} />}
            </ul>
          )}
        </aside>

        {/* Main: the work, biggest first. */}
        <div className="flex min-w-0 flex-col gap-6 lg:order-1">
          <Group id="needs" title={<>Needs your reply <span className="ml-1 text-ink-3">{waiting.length || ""}</span></>} action={draftQueue && drafts > 0 ? <GroupLink href="/drafts">Review {drafts} {pluralize(drafts, "draft")}</GroupLink> : <GroupLink href="/inbox">Inbox</GroupLink>}>
            {firstLoad ? <RowsSkeleton /> : waiting.length === 0 ? (
              <p className="px-5 py-8 text-center text-body text-ink-2">You're all caught up. New money DMs land here first.</p>
            ) : (
              <ul className="divide-y divide-hairline">
                {waiting.slice(0, 5).map((thread) => (
                  <li key={thread.id}><ConversationRow thread={thread} href={`/thread/${thread.id}`} now={now} creator={creatorOf(thread)} /></li>
                ))}
              </ul>
            )}
          </Group>

          {closed.length > 0 && (
            <Group id="closed" title="Looks agreed. Record it?" description="They said yes or paid. Record the deal so it counts.">
              <ul className="divide-y divide-hairline">
                {closed.map((thread) => (
                  <li key={thread.id}>
                    <Link href={`/thread/${thread.id}?record=1`} className="dd-row-press flex items-center gap-3 px-4 py-3 hover:bg-[color-mix(in_oklab,var(--dd-inset)_60%,transparent)]">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-money-tint text-recovered"><CheckCheck aria-hidden size={20} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold text-ink">{displayName(thread.participant, thread.handle)}</span>
                        <span className="block truncate text-[14px] text-ink-2">&ldquo;{thread.dealSignal?.phrase ?? thread.preview}&rdquo;</span>
                      </span>
                      <span className={buttonClasses({ variant: "tinted", size: "sm", className: "shrink-0" })}>{thread.topLabel === "coaching_lead" || thread.topLabel === "course_inquiry" ? "Record a sale" : "Record a deal"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Group>
          )}

          <PaymentHints deals={deals.data ?? []} now={now || Date.now()} creatorOf={dealCreator} />
          <BrandAnswers deals={deals.data ?? []} now={now || Date.now()} creatorOf={dealCreator} />
          <NewPosts deals={deals.data ?? []} now={now || Date.now()} creatorOf={dealCreator} />
          <ReadyToInvoice deals={deals.data ?? []} creatorOf={dealCreator} />
          {dealsWorkspace ? (
            dueSoon.length > 0 && (
              <Group id="due" title={<>Due this week <span className="ml-1 text-ink-3">{dueSoon.length}</span></>} description="Drafts, go-lives and deliverables from your deals." action={<GroupLink href="/deals">All deals</GroupLink>}>
                <ul className="divide-y divide-hairline">
                  {dueSoon.slice(0, 5).map((entry) => <DueRow key={`${entry.deal.id}-${entry.item.id}`} entry={entry} now={now || Date.now()} creator={dealCreator(entry.deal.igAccountId)} />)}
                </ul>
              </Group>
            )
          ) : openDeals.length > 0 && (
            <Group
              id="deals"
              title="Deals in progress"
              description={<><MoneyValue minor={owed.owedMinor} className="font-semibold text-ink-2" /> owed{owed.overdueMinor > 0 && <> · <span className="font-semibold text-waiting"><MoneyValue minor={owed.overdueMinor} /> overdue</span></>}</>}
              action={<GroupLink href="/ledger#owed">See all</GroupLink>}
            >
              <ul className="divide-y divide-hairline">
                {openDeals.slice(0, 5).map((deal) => (
                  <li key={deal.id}><DealRow deal={deal} now={now || Date.now()} creator={dealCreator(deal.igAccountId)} onOpen={() => setOpened(deal.id)} /></li>
                ))}
              </ul>
            </Group>
          )}
          <DealDetailSheet deal={openedDeal} creator={openedDeal ? dealCreator(openedDeal.igAccountId) : null} onClose={() => setOpened(null)} />
          <RightsAndResults deals={deals.data ?? []} now={now || Date.now()} creatorOf={dealCreator} />

          {nudges.length > 0 && (
            <Group id="nudges" title={<>Follow-ups due <span className="ml-1 text-ink-3">{nudges.length}</span></>} description={`Quiet for ${nudgeDays} ${pluralize(nudgeDays, "day")} or more. A nudge is drafted for each.`} action={<GroupLink href="/inbox?view=followups">See all</GroupLink>}>
              <ul className="divide-y divide-hairline">
                {nudges.slice(0, 3).map((thread) => (
                  <li key={thread.id}><ConversationRow thread={thread} href={`/thread/${thread.id}`} now={now} creator={creatorOf(thread)} /></li>
                ))}
              </ul>
            </Group>
          )}

          {(renewals.data?.length ?? 0) > 0 && (
            <Group id="renewals" title="Pitch again" description="Brands that paid you a while ago. A short hello can bring the next deal.">
              <ul className="divide-y divide-hairline">
                {renewals.data!.slice(0, 5).map((renewal) => (
                  <li key={renewal.deal.id}><RenewalRow renewal={renewal} creator={dealCreator(renewal.deal.igAccountId)} onCopy={() => setPitching(renewal.deal)} /></li>
                ))}
              </ul>
            </Group>
          )}
          <CopyPitchSheet deal={pitching} onClose={() => setPitching(null)} />
        </div>
      </div>
    </div>
  );
}

function RowsSkeleton() {
  return (
    <div className="divide-y divide-hairline">
      {[0, 1, 2].map((key) => (
        <div key={key} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="h-12 w-12 rounded-full" />
          <div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/5" /><Skeleton className="h-3 w-3/5" /></div>
        </div>
      ))}
    </div>
  );
}
