"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useMemo, useState } from "react";
import { ChartNoAxesColumn, Plus, ShieldCheck, Link2 } from "lucide-react";
import { dealPill, formatMoneyExact, isDealOpen, taxPercentOf, type DealDto } from "@dealdock/core";
import { comingUp, dealEvents, homeFigures, needsYou, type DealEvent } from "../../lib/deals-home";
import { talkingThreads } from "../../lib/deals-list";
import { hintInvoice } from "../../lib/today-finds";
import { displayName } from "../../lib/format";
import { weekdayDate, type MoneyWordsContext } from "../../lib/deal-words";
import { useMinuteClock } from "../../lib/keyboard";
import { appStore, useApp, useBillingProfile, useCan, useDeals, useFeature, useLedger, useMoneyContext, usePaymentHints, usePostSuggestions } from "../../lib/use-demo";
import { AllDeals, DEALS_VIEWS, type DealsView } from "../../components/deals-home/all-deals";
import { ComingUp } from "../../components/deals-home/coming-up";
import { DockyHome } from "../../components/deals-home/docky-home";
import { FiguresCard } from "../../components/deals-home/figures-card";
import { NeedsYou } from "../../components/deals-home/needs-you";
import { DealSheet } from "../../components/deals";
import { LargeTitle } from "../../components/kit";
import { Docky } from "../../components/docky";
import { Button } from "../../components/ui/button";
import { buttonClasses } from "../../components/ui/button-classes";
import { ConnectInstagramButton } from "../../components/needs-instagram";
import { ErrorState, Skeleton } from "../../components/ui/feedback";
import { CreatorPicker } from "../../components/ui/creator-picker";
import NotFound from "../not-found";

const VIEW_IDS = DEALS_VIEWS.map((view) => view.id);

/** The first run (04 · A): nothing recorded yet, so the figures give way to what a deal here holds. */
function FirstRun({ onRecord, connect }: { onRecord: () => void; /** No creator to record it for yet: connecting Instagram comes first. */ connect: boolean }) {
  const cards = [
    { icon: Link2, title: "Brand reviews", text: "Send a draft on a private link. They approve it or ask for a change; no account needed." },
    { icon: ShieldCheck, title: "Before you post", text: "A checklist from their brief and the ad-disclosure rules, ticked off piece by piece." },
    { icon: ChartNoAxesColumn, title: "Money", text: "Invoices, part payments and TDS in one bar, and what is late." },
  ];
  return (
    <section aria-labelledby="first-run-heading" className="rounded-card bg-surface px-5 py-10 text-center shadow-card md:py-14">
      <Docky mood="happy" size={104} className="mx-auto" />
      <h2 id="first-run-heading" className="mt-4 text-[24px] font-bold tracking-[-0.02em] text-ink">{connect ? "Your deals will live here" : "Record your first deal"}</h2>
      <p className="mx-auto mt-2 max-w-[52ch] text-body text-ink-2">When a brand agrees, record it here. Its pieces, dates, invoices and what was agreed live on one page. Nothing goes to a brand until you send it.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {connect ? <ConnectInstagramButton /> : (
          <>
            <Button variant="primary" icon={Plus} onClick={onRecord}>Record a deal</Button>
            <Link href="/inbox" className={buttonClasses({ variant: "secondary" })}>Start from a conversation</Link>
          </>
        )}
      </div>
      <ul className="mx-auto mt-8 grid max-w-[860px] gap-3 text-left sm:grid-cols-3">
        {cards.map(({ icon: Icon, title, text }) => (
          <li key={title} className="rounded-2xl bg-inset px-4 py-4">
            <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface text-ink-2"><Icon size={16} /></span>
            <p className="mt-2.5 text-[15px] font-semibold text-ink">{title}</p>
            <p className="mt-1 text-[13.5px] text-ink-2">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DealsHome() {
  const enabled = useFeature("dealsWorkspace");
  const invoicesOn = useFeature("invoices");
  const brandReview = useFeature("brandReview");
  const paymentOn = useFeature("paymentDetection");
  const postOn = useFeature("postDetection");
  const { settings, state, threads } = useApp();
  const deals = useDeals("all", undefined);
  const ledger = useLedger();
  const hints = usePaymentHints(paymentOn);
  const suggestions = usePostSuggestions(postOn);
  const now = useMinuteClock() || Date.now();
  const { money, timezone, locale } = useMoneyContext();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const canBilling = useCan("manage_settings");
  const billing = useBillingProfile(undefined, canBilling !== false);
  const taxPercent = taxPercentOf(billing.data?.profile ?? null);
  const [account, setAccount] = useState("");
  const [recording, setRecording] = useState(false);
  const accounts = settings.data?.accounts ?? [];
  const roster = accounts.length > 1;
  const noCreator = Boolean(settings.data) && accounts.length === 0;
  const view: DealsView = (VIEW_IDS as string[]).includes(search.get("view") ?? "") ? (search.get("view") as DealsView) : "list";
  const setView = useCallback((next: DealsView) => {
    const params = new URLSearchParams(search.toString());
    if (next === "list") params.delete("view"); else params.set("view", next);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, router, search]);

  const ctx: MoneyWordsContext = useMemo(() => ({ now, timeZone: timezone, money, locale, invoices: invoicesOn }), [now, timezone, money, locale, invoicesOn]);
  const flags = useMemo(() => ({ invoices: invoicesOn, brandReview, timeZone: timezone }), [invoicesOn, brandReview, timezone]);
  const every = useMemo(() => deals.data ?? [], [deals.data]);
  const mine = useMemo(() => every.filter((deal) => !account || deal.igAccountId === account), [every, account]);
  const talking = useMemo(() => talkingThreads(threads.filter((thread) => !account || thread.igAccountId === account), every), [threads, account, every]);
  const creatorOf = useCallback((deal: DealDto) => (roster && !account ? accounts.find((item) => item.id === deal.igAccountId)?.handle ?? null : null), [roster, account, accounts]);

  const looksPaid = useMemo(() => {
    const ids = new Set<string>();
    if (!paymentOn) return ids;
    for (const hint of hints.data ?? []) {
      const deal = every.find((entry) => entry.id === hint.dealId);
      const invoice = deal ? hintInvoice(hint, deal) : null;
      if (invoice) ids.add(invoice.id);
    }
    return ids;
  }, [paymentOn, hints.data, every]);
  const dockyDeals = useMemo(() => new Set([...(paymentOn ? hints.data ?? [] : []).map((hint) => hint.dealId), ...(postOn ? suggestions.data ?? [] : []).map((suggestion) => suggestion.dealId)]), [paymentOn, postOn, hints.data, suggestions.data]);
  const formatMoney = useCallback((minor: number) => formatMoneyExact(minor, money), [money]);
  const events = useMemo(() => dealEvents(mine, { now, timeZone: timezone, money: formatMoney, looksPaid, flags }), [mine, now, timezone, formatMoney, looksPaid, flags]);
  const nextEventOf = useCallback((deal: DealDto): DealEvent | null => {
    let best: DealEvent | null = null;
    for (const event of events) {
      if (event.dealId !== deal.id || event.past) continue;
      if (!["results", "live", "deadline", "review_closes", "money_due", "session"].includes(event.kind)) continue;
      if (!best || Date.parse(event.at) < Date.parse(best.at)) best = event;
    }
    return best;
  }, [events]);

  if (state === "idle" || state === "loading") return <div className="mx-auto w-full max-w-[var(--dd-page-w)] px-4 pt-9 md:px-8"><Skeleton className="h-40 rounded-card" /></div>;
  if (!enabled) return <NotFound />;
  if (deals.status === "error" && !deals.data) {
    return <ErrorState as="h1" thing="your deals" reason={deals.error} onRetry={() => void appStore.loadDeals({ status: "all" })} className="min-h-[60dvh] justify-center" />;
  }

  const yearPrefix = new Intl.DateTimeFormat("en-CA", { year: "numeric", timeZone: timezone }).format(new Date(now));
  const earnedThisYear = (ledger.data?.months ?? []).filter((entry) => entry.month.startsWith(yearPrefix)).reduce((sum, entry) => sum + entry.totalMinor, 0);
  const figures = homeFigures(mine, ledger.data?.entries ?? [], talking.length, now, timezone, taxPercent, locale);
  const couldBe = (() => {
    const min = talking.reduce((sum, thread) => sum + (thread.estValueMinMinor ?? 0), 0);
    const max = talking.reduce((sum, thread) => sum + (thread.estValueMaxMinor ?? thread.estValueMinMinor ?? 0), 0);
    return min + max > 0 ? { minMinor: min, maxMinor: Math.max(min, max) } : null;
  })();
  const needs = needsYou(mine, now, flags);
  const days = comingUp(events, now, timezone, 14);
  const active = mine.filter(isDealOpen).length;
  const paid = mine.filter((deal) => dealPill(deal, now) === "paid").length;
  const firstRun = deals.data !== undefined && every.length === 0;
  const dayLabel = (day: { at: string }) => {
    const parts = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", timeZone: timezone }).formatToParts(new Date(day.at));
    return { weekday: parts.find((part) => part.type === "weekday")?.value ?? "", date: parts.find((part) => part.type === "day")?.value ?? "", long: weekdayDate(day.at, locale, timezone) };
  };
  const nextDated = days.length === 0 ? (events.find((event) => !event.past && ["results", "live", "deadline", "money_due", "session"].includes(event.kind)) ?? null) : null;
  const quietLine = nextDated ? `Next: ${nextDated.label} · ${nextDated.brand}, ${weekdayDate(nextDated.at, locale, timezone)}.` : null;

  return (
    <div className="mx-auto w-full max-w-[var(--dd-page-w)] pb-12">
      <LargeTitle
        title="Deals"
        subtitle={deals.data ? (firstRun ? "Nothing goes to a brand until you send it." : `${active} active · ${paid} paid · nothing goes to a brand until you send it`) : undefined}
        accessory={(
          <>
            {roster && <CreatorPicker label="Deals for" creators={accounts} value={account} onPick={(id) => setAccount(id ?? "")} className="max-sm:hidden" />}
            {!noCreator && <Button variant="primary" icon={Plus} onClick={() => setRecording(true)}>Record a deal</Button>}
          </>
        )}
      />
      <div className="flex flex-col gap-4 px-4 md:px-8">
        {!deals.data ? (
          <Skeleton className="h-48 rounded-card" />
        ) : firstRun ? (
          <FirstRun connect={noCreator} onRecord={() => setRecording(true)} />
        ) : (
          <>
            <FiguresCard figures={figures} deals={mine} ctx={ctx} couldBe={couldBe} />
            <div className="grid gap-4 lg:grid-cols-3 [&>[data-testid=docky-home]]:order-first lg:[&>[data-testid=docky-home]]:order-none">
              <NeedsYou rows={needs} ctx={ctx} taxPercent={taxPercent} nextLine={quietLine} />
              <DockyHome deals={mine} now={now} ctx={ctx} />
              <ComingUp days={days} deals={mine} label={dayLabel} calendarHref="?view=calendar" nextLine={quietLine} />
            </div>
            <AllDeals deals={mine} view={view} onView={setView} ctx={ctx} taxPercent={taxPercent} flags={flags} events={events} nextEventOf={nextEventOf} creatorOf={creatorOf} dockyDeals={dockyDeals} earnedThisYearMinor={earnedThisYear} talkingCount={talking.length} talking={talking.map((thread) => ({ id: thread.id, handle: thread.handle, name: displayName(thread.participant, thread.handle) }))} couldBe={couldBe} now={now} />
          </>
        )}
      </div>
      <DealSheet open={recording} onClose={() => setRecording(false)} creators={accounts.map((item) => ({ id: item.id, handle: item.handle }))} igAccountId={account || undefined} />
    </div>
  );
}

/**
 * Deals (flag dealsWorkspace, sheets 01 to 04): the four figures, what needs you, what Docky noticed and what is coming
 * up, then every deal as a list, a board of pieces or a calendar. Nothing here sends anything to a brand.
 */
export default function DealsPage() {
  return (
    <Suspense fallback={<div className="mx-auto w-full max-w-[var(--dd-page-w)] px-4 pt-9 md:px-8"><Skeleton className="h-40 rounded-card" /></div>}>
      <DealsHome />
    </Suspense>
  );
}
