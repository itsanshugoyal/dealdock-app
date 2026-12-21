import { useEffect } from "react";
import { isMoneyOpen, owedTotals, type DealDto } from "@dealdock/core";
import { useOpenCommentLeads } from "../components/comment-leads";
import { formatMoney } from "../components/ui/money-value";
import { dealWith } from "./deals";
import { formatDate, toCheck } from "./format";
import { useMinuteClock } from "./keyboard";
import { splitPutOff, usePutOff } from "./put-off";
import { findsTotal, looksAgreed, readyFinds, type FindText } from "./today-finds";
import { moneyPipeline, monthSeries } from "./today-money";
import { appStore, useApp, useDeals, useFeature, usePaymentHints, usePostSuggestions, useRenewals, type DemoThread } from "./use-demo";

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

/**
 * Everything Docky found, loaded and counted the same way for Today's card and for his own page: what's ready to apply
 * (each kind only while its flag allows it), what's drafted, and the messages he's unsure of.
 */
export function useFinds() {
  const { threads, details, dashboard, ledger, money, timezone, loadedAt } = useApp();
  // Every deal: open ones for what is owed, paid ones too for usage rights ending and results due.
  const deals = useDeals("all");
  const renewals = useRenewals();
  const leads = useOpenCommentLeads();
  const now = useMinuteClock() || Date.now();
  const locale = money.locale ?? "en-IN";
  const paymentOn = useFeature("paymentDetection");
  const postOn = useFeature("postDetection");
  const brandReview = useFeature("brandReview");
  const dealsWorkspace = useFeature("dealsWorkspace");
  const invoicesOn = useFeature("invoices");
  const hints = usePaymentHints(paymentOn);
  const suggestions = usePostSuggestions(postOn);
  const closed = useSignalDetails(threads.filter(looksAgreed), details);
  const allDeals: DealDto[] = deals.data ?? [];
  const open = allDeals.filter(isMoneyOpen);
  const review = threads.filter(toCheck);

  const off = usePutOff();
  const { ready, later } = splitPutOff(readyFinds({
    now, closed, deals: allDeals,
    hints: paymentOn ? hints.data ?? [] : null,
    suggestions: postOn ? suggestions.data ?? [] : null,
    brandReview,
    readyToInvoice: dealsWorkspace && invoicesOn,
  }), off, now);
  const renewalList = renewals.data ?? [];
  const text: FindText = {
    money: (minor) => formatMoney(minor, null, "compact", money),
    exact: (minor) => formatMoney(minor, null, "exact", money),
    date: (at) => formatDate(at, locale, timezone, { weekday: "short", day: "numeric", month: "short" }).replace(",", ""),
    month: formatDate(now, locale, timezone, { month: "long" }),
    monthShort: formatDate(now, locale, timezone, { month: "short" }),
    earnedMinor: dashboard?.mtdRecoveredMinor ?? (loadedAt !== null ? monthSeries(ledger, now, timezone).earnedMinor : 0),
    owedMinor: owedTotals(open, now).owedMinor,
    agreedMinor: moneyPipeline(open, now, (deal) => deal.counterpartyName?.trim() || dealWith(deal)).agreed.minor,
  };
  return {
    ready,
    /** Put off with "Not now"; they come back by themselves. */
    later,
    leads, renewals: renewalList, review, text, now,
    deals: allDeals,
    drafted: leads.length + renewalList.length,
    total: findsTotal({ ready: ready.length, leads: leads.length, renewals: renewalList.length, review: review.length }),
    loading: loadedAt === null || (!deals.data && deals.status !== "error"),
    /** A part that didn't load, in words (Today guide 02 · C3). */
    note: paymentOn && hints.status === "error" ? "Docky couldn't check for payments just now." : postOn && suggestions.status === "error" ? "Docky couldn't check your posts just now." : null,
  };
}

export type Finds = ReturnType<typeof useFinds>;
