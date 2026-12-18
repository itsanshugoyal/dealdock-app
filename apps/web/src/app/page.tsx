"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { byDealUrgency, isDealOpen, knowledgeSections, owedTotals, taxPercentOf, withInstagramProfile } from "@dealdock/core";
import { Link2, Plus } from "lucide-react";
import { accountBigOneThreshold, byValueDesc, displayName, followUpDue, formatDate, formatTime, isBigOne, needsYou, pluralize, toCheck, waitingLowMinor } from "../lib/format";
import { dockyBrief, justWon, replyTimer, timeLeftWords, todayLine, todayMood, tonightPlan } from "../lib/docky-brief";
import { setupChecklist } from "../lib/setup-checklist";
import { dealWith } from "../lib/deals";
import { lastVisit, nothingNew, sinceLastVisit } from "../lib/since-last-visit";
import { nextReply } from "../lib/today-priority";
import { accountActiveFor, rowNextStep } from "../lib/next-step";
import { findsTotal, foundMinor as sumFound, looksAgreed, readyFinds, type FindText } from "../lib/today-finds";
import { daysLeft, monthKey, monthSeries, moneyPipeline, previousMonthKey, stripFigures } from "../lib/today-money";
import { weekDays, weekRows } from "../lib/today-week";
import { dealTodoForTonight, dealWorkSentence, latePayments, remindedLately } from "../lib/today-deals";
import { nextUpRows } from "../lib/next-up-rows";
import { setUiPref, useUiPrefs } from "../lib/ui-prefs";
import { useCommand } from "../lib/commands";
import { useMinuteClock } from "../lib/keyboard";
import { appStore, useApp, useBillingProfile, useDeals, type DemoThread, useEmailAccounts, useFeature, useInsights, useKnowledge, useLazy, useMe, usePaymentHints, usePostSuggestions, useRenewals } from "../lib/use-demo";
import { useOpenCommentLeads } from "../components/comment-leads";
import { DealSheet } from "../components/deals";
import { usePostScan } from "../components/detection";
import { LineText, SetupCard, TodayHero } from "../components/docky-brief";
import { TonightCard } from "../components/tonight";
import { useLiveRefresh } from "../lib/live-refresh";
import { DockyFinds } from "../components/today-finds";
import { DealsInProgress, ReplyNext, WeekCard } from "../components/today-lists";
import { OfflineBar } from "../components/today-states";
import { useOnline } from "../lib/keyboard";
import { MoneyCard, MoneyStrip } from "../components/today-money";
import { GroupLink } from "../components/kit";
import { Button, buttonClasses } from "../components/ui/button";
import { formatMoney, MoneyValue } from "../components/ui/money-value";
import { ErrorState } from "../components/ui/feedback";

/**
 * Looks-agreed finds read what was said (the phrase and the amount) from the
 * conversation, which rows don't carry: their details load here, a few at a time.
 */
function useSignalDetails(threads: readonly DemoThread[], details: ReturnType<typeof useApp>["details"]): DemoThread[] {
  const ids = threads.slice(0, 4).map((thread) => thread.id).join(",");
  useEffect(() => {
    for (const id of ids.split(",").filter(Boolean)) void appStore.loadThread(id);
  }, [ids]);
  return threads.map((thread) => {
    const signal = details[thread.id]?.data?.dealSignal;
    return signal ? { ...thread, dealSignal: signal } : thread;
  });
}

const hourIn = (now: number, timeZone: string) => Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone }).format(now)) % 24;

function greeting(now: number, timeZone: string): string {
  const hour = hourIn(now, timeZone);
  if (hour < 5) return "Up late";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/**
 * Today (14 Dec audit §4d, E1 v3 with the digest list): Docky's greeting and
 * plan for tonight beside the month's money, what he found, where the money
 * sits, then the replies to send beside the week and the first steps.
 */
export default function Today() {
  const { threads, ledger, dashboard, money, timezone, state, loadedAt, settings, details } = useApp();
  const insights = useInsights(6);
  // Every deal: open ones for what is owed, paid ones too for usage rights ending and results due.
  const deals = useDeals("all");
  const renewals = useRenewals();
  const me = useMe();
  const clock = useMinuteClock();
  // Quietly re-reads the dashboard, inbox and ledger every minute while the tab is showing (demo: nothing to read).
  useLiveRefresh(true);
  const online = useOnline();
  const now = clock || Date.now();
  const locale = money.locale ?? "en-IN";
  const firstLoad = loadedAt === null;
  const accounts = settings.data?.accounts ?? [];
  const multiCreator = accounts.length > 1;
  const creatorOf = (thread: { igAccountId: string | null }) => (multiCreator ? accounts.find((item) => item.id === thread.igAccountId)?.handle : null);
  // Creator chips on deals are agency wording: Roster plan only.
  const dealCreator = (igAccountId: string | null) => (settings.data?.tier === "roster" && multiCreator ? accounts.find((item) => item.id === igAccountId)?.handle : null);
  const [adding, setAdding] = useState(false);
  // The palette's Record a deal, away from a conversation.
  useCommand("record-sale", (detail) => { if (!detail.threadId && accounts.length) setAdding(true); });

  const waiting = threads.filter(needsYou).sort(byValueDesc);
  const drafts = waiting.filter((thread) => thread.draftReady).length;
  const closed = useSignalDetails(threads.filter(looksAgreed), details);
  const nudges = threads.filter((thread) => thread.routedTo === "inbox" && followUpDue(thread)).sort(byValueDesc);
  const review = threads.filter(toCheck);
  const recommendation = nextReply(waiting, accounts, now);
  const reconnect = accounts.filter((item) => item.status === "token_expired");
  const allDeals = deals.data ?? [];
  const openDeals = allDeals.filter(isDealOpen).sort(byDealUrgency);
  const owed = owedTotals(openDeals, now);
  const pipeline = moneyPipeline(openDeals, now, (deal) => deal.counterpartyName?.trim() || dealWith(deal));

  // Deals workspace: This week replaces the money-only "Deals in progress" (which stays on Revenue).
  const dealsWorkspace = useFeature("dealsWorkspace");
  const draftQueue = useFeature("draftQueue");
  const paymentOn = useFeature("paymentDetection");
  const postOn = useFeature("postDetection");
  const brandReview = useFeature("brandReview");
  const invoicesOn = useFeature("invoices");
  const hints = usePaymentHints(paymentOn);
  usePostScan(postOn);
  const suggestions = usePostSuggestions(postOn);
  const leads = useOpenCommentLeads();
  const billing = useBillingProfile(undefined, dealsWorkspace || invoicesOn);
  const taxPercent = taxPercentOf(billing.data?.profile ?? null);
  const dealFlags = { invoices: invoicesOn, brandReview };

  // Late payments: the same rule the deal's pill uses. One chased in the last three days waits off the plan (it stays amber in Owed to you).
  const latePlan = latePayments(allDeals, now, { invoices: invoicesOn, timeZone: timezone }).filter((late) => !remindedLately(late, threads, now));
  const todo = dealsWorkspace ? dealTodoForTonight(allDeals, now, dealFlags) : null;
  const dealTodo = todo ? { deal: todo.deal, row: nextUpRows(todo.deal, [todo.item], { now, timeZone: timezone, locale, money, taxPercent, brandReview })[0]! } : null;
  const brief = dockyBrief({
    recommendation,
    late: latePlan,
    dealTodo,
    toCheck: review.length,
    reconnect: reconnect.map((item) => item.handle),
    reconnectWaiting: waiting.filter((thread) => reconnect.some((item) => item.id === thread.igAccountId)).length,
    followUps: nudges.map((thread) => ({ id: thread.id, name: displayName(thread.participant, thread.handle), drafted: thread.draftReady })),
    now,
  });
  const plan = tonightPlan(brief);
  const planCount = plan.filter((item) => item.id !== "calm").length;
  // Docky hops once each time the plan gets shorter: something on it was done.
  const [seen, setSeen] = useState(planCount);
  const [hops, setHops] = useState(0);
  if (planCount !== seen) {
    setSeen(planCount);
    if (planCount < seen && !firstLoad) setHops(hops + 1);
  }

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
        sold: dashboard.mtdDealCount > 0 || allDeals.length > 0,
        aboutFilled: aboutStep && knowledge.data ? knowledgeSections(withInstagramProfile(knowledge.data.knowledge, knowledge.data.instagram ?? null)).filled : null,
      })
    : null;

  if (state === "error" && loadedAt === null) {
    return <ErrorState as="h1" thing="Today" reason="Your conversations haven't loaded. Refresh before deciding what needs a reply." onRetry={() => void appStore.refresh()} className="min-h-[60dvh] justify-center" />;
  }

  const compact = (minor: number) => formatMoney(minor, null, "compact", money);
  const exact = (minor: number) => formatMoney(minor, null, "exact", money);
  const monthName = clock ? formatDate(now, locale, timezone, { month: "long" }) : "this month";
  const monthShort = formatDate(now, locale, timezone, { month: "short" });
  const [lastYear, lastMonth] = previousMonthKey(monthKey(now, timezone)).split("-").map(Number) as [number, number];
  const lastMonthShort = formatDate(Date.UTC(lastYear, lastMonth - 1, 15), locale, "UTC", { month: "short" });
  const lastMonthMinor = insights.data?.months.find((entry) => entry.month === `${lastYear}-${String(lastMonth).padStart(2, "0")}`)?.recoveredMinor ?? null;
  const series = !firstLoad ? monthSeries(ledger, now, timezone) : null;
  const earnedMinor = dashboard ? dashboard.mtdRecoveredMinor : null;
  const goal = insights.data?.goal;

  // Docky's finds: each kind only while its flag allows it.
  const ready = readyFinds({
    now,
    closed,
    deals: allDeals,
    hints: paymentOn ? hints.data ?? [] : null,
    suggestions: postOn ? suggestions.data ?? [] : null,
    brandReview,
    readyToInvoice: dealsWorkspace && invoicesOn,
  });
  const found = sumFound(ready);
  const renewalList = renewals.data ?? [];
  const findsCount = findsTotal({ ready: ready.length, leads: leads.length, renewals: renewalList.length, review: review.length });
  const findText: FindText = {
    money: compact,
    exact,
    date: (at) => formatDate(at, locale, timezone, { day: "numeric", month: "short" }),
    month: monthName,
    earnedMinor: earnedMinor ?? series?.earnedMinor ?? 0,
    owedMinor: owed.owedMinor,
    agreedMinor: pipeline.agreed.minor,
  };

  // What changed since Today was last opened in this workspace.
  const since = me.data && !firstLoad && deals.data && clock ? lastVisit(me.data.orgId, now) : null;
  const change = since !== null ? sinceLastVisit(threads, allDeals, since) : null;
  const changes = change && !nothingNew(change) ? [
    change.messages > 0 && `${change.messages} new money ${pluralize(change.messages, "message")}`,
    change.payments > 0 && `${compact(change.paidMinor)} paid`,
    change.approved > 0 && `${change.approved} ${pluralize(change.approved, "draft")} approved by brands`,
    change.live > 0 && `${change.live} ${pluralize(change.live, "post")} live`,
  ].filter((part): part is string => Boolean(part)) : [];
  const replyThread = plan[0]?.id === "reply" ? threads.find((thread) => thread.id === plan[0]!.threadId) : undefined;
  const timer = replyThread ? replyTimer(replyThread.replyWindow, now) : null;
  const line = todayLine({
    loading: firstLoad,
    goal: goal?.monthlyGoalMinor && earnedMinor !== null && series ? { pct: (earnedMinor / goal.monthlyGoalMinor) * 100, month: monthName, daysLeft: daysLeft(series) } : null,
    earned: earnedMinor ? { text: compact(earnedMinor), month: monthName } : null,
    since: changes,
    plan: { count: planCount, closesIn: timer ? timeLeftWords(timer.msLeft) : null },
    finds: findsCount,
    away: since !== null,
    todo: dealWorkSentence(todo, { timeZone: timezone, locale }),
  });

  const days = weekDays(now, locale, timezone);
  const rows = dealsWorkspace ? weekRows({ deals: allDeals, followUps: nudges.map((thread) => ({ id: thread.id, name: displayName(thread.participant, thread.handle), drafted: thread.draftReady })), now, timeZone: timezone, locale, money, flags: dealFlags, looksPaid: new Set((paymentOn ? hints.data ?? [] : []).flatMap((hint) => (hint.invoiceId ? [hint.invoiceId] : []))) }) : [];
  // Deals in progress with something due in the next seven days.
  const dueDeals = dealsWorkspace ? new Set(rows.filter((row) => row.dealId && pipeline.agreed.ids.includes(row.dealId)).map((row) => row.dealId)).size : null;
  const strip0 = stripFigures({ threads, deals: allDeals, ledger, now, timeZone: timezone, taxPercent });
  const strip = dealsWorkspace ? strip0 : { ...strip0, agreed: { ...strip0.agreed, dueThisWeek: 0 } };
  const showSetup = setup !== null && setup.some((step) => !step.done);
  const showDeals = !dealsWorkspace && openDeals.length > 0;
  const side = dealsWorkspace || showDeals || showSetup;

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-4 pb-10 pt-4 md:gap-5 md:px-8 md:pt-6">
      {!online && <OfflineBar since={loadedAt} locale={locale} timeZone={timezone} onRetry={() => void appStore.refresh()} />}
      <TodayHero
        eyebrow={clock ? `${formatDate(now, locale, timezone, { weekday: "long", day: "numeric", month: "long" })} · ${formatTime(now, locale, timezone)}` : " "}
        title={clock ? `${greeting(now, timezone)}${me.data?.name ? `, ${me.data.name.split(/\s+/)[0]}` : ""}` : "Today"}
        line={<LineText parts={line} />}
        mood={todayMood(brief, {
          loading: firstLoad,
          hour: clock ? hourIn(now, timezone) : 12,
          bigOne: recommendation ? isBigOne(recommendation.thread, accountBigOneThreshold(money.currency, offers.data, recommendation.thread.igAccountId)) : false,
          justWon: clock ? justWon(allDeals, now) : false,
        })}
        hopKey={hops}
        loading={firstLoad}
        actions={
          <>
            <Link href="/offers#rate-card" className={buttonClasses({ variant: "secondary", size: "md", className: "gap-1.5 max-sm:px-3" })}><Link2 aria-hidden size={16} className="shrink-0" /><span className="sm:hidden">Rate card</span><span className="max-sm:hidden">Share rate card</span></Link>
            {!accounts.length && settings.data && !firstLoad
              ? <Link href="/settings#instagram" className={buttonClasses({ variant: "primary", size: "md", className: "gap-1.5 max-sm:px-3" })}><Plus aria-hidden size={16} />Connect Instagram</Link>
              : <Button variant="primary" size="md" icon={Plus} disabled={!accounts.length} onClick={() => setAdding(true)} className="gap-1.5 max-sm:px-3">Record a deal</Button>}
          </>
        }
      />

      <div className="grid gap-4 md:gap-5 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-stretch">
        <TonightCard items={plan} deals={allDeals} now={now} ctx={{ now, timeZone: timezone, money, locale }} loading={firstLoad} firstRun={!firstLoad && accounts.length === 0 && Boolean(settings.data)} />
        <MoneyCard
          month={monthName}
          monthShort={monthShort}
          lastMonthShort={lastMonthShort}
          earnedMinor={earnedMinor}
          sales={dashboard?.mtdDealCount ?? 0}
          team={multiCreator}
          series={series}
          goal={goal ? { goalMinor: goal.monthlyGoalMinor, pct: goal.pct, projectedMinor: goal.projectedMinor } : null}
          lastMonthMinor={lastMonthMinor}
          foundMinor={found}
          loading={firstLoad}
          stale={state === "error" && loadedAt !== null}
        />
      </div>

      {!firstLoad && (
        <DockyFinds ready={ready} deals={allDeals} leads={leads} renewals={renewalList} review={review.length} text={findText} away={since !== null} now={now} creatorOf={dealCreator} note={paymentOn && hints.status === "error" ? "Docky couldn't check for payments just now." : postOn && suggestions.status === "error" ? "Docky couldn't check your posts just now." : null} />
      )}

      <MoneyStrip
        figures={strip}
        dealsHref={dealsWorkspace ? "/deals" : "/ledger#owed"}
        owedHref={dealsWorkspace ? "/deals" : "/ledger#owed"}
        team={multiCreator}
        loading={firstLoad}
        locale={locale}
        timeZone={timezone}
      />

      <div className={side ? "grid gap-4 md:gap-5 lg:grid-cols-[minmax(0,1fr)_352px] lg:items-start" : "grid"}>
        <ReplyNext
          waiting={waiting}
          followUps={nudges}
          now={now}
          creatorOf={creatorOf}
          stepOf={(thread) => rowNextStep(thread, { accountActive: accountActiveFor(thread, accounts, inboxes.data?.accounts), now })}
          loading={firstLoad}
          action={draftQueue && drafts > 0 ? <GroupLink href="/drafts">Review {drafts} {pluralize(drafts, "draft")}</GroupLink> : <GroupLink href="/inbox">Open inbox</GroupLink>}
        />
        {side && (
          <div className="flex min-w-0 flex-col gap-4 md:gap-5">
            {dealsWorkspace && <WeekCard days={days} rows={rows} locale={locale} deals={allDeals} />}
            {showDeals && <DealsInProgress deals={openDeals} now={now} creatorOf={dealCreator} />}
            {showSetup && <SetupCard steps={setup!} onHide={() => setUiPref("setupHidden", true)} bigOne={<MoneyValue minor={accountBigOneThreshold(money.currency, offers.data, null)} mode="compact" kind="neutral" className="text-ink-3" />} />}
          </div>
        )}
      </div>
      <DealSheet open={adding} onClose={() => setAdding(false)} creators={accounts} igAccountId={accounts[0]?.id} />
    </div>
  );
}
