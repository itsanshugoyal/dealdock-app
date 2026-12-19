"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addMonths, changePct, defaultTab, fiscalYearStartMonth, formatMoneyCompact, formatMoneyExact, goalPct, isValidRange, monthCsvName, orgDayIndex,
  presetRange, rangeCsvName, secondTile, type DealDto, type DealType, type InvoiceKind, type ReportRange,
} from "@dealdock/core";
import { ArrowRight } from "lucide-react";
import { useCommand } from "../../lib/commands";
import { formatDate } from "../../lib/format";
import { weekdayDate } from "../../lib/deal-words";
import { useMinuteClock, useOnline } from "../../lib/keyboard";
import { errorMessage } from "../../lib/snapshot";
import { runUndoable } from "../../lib/undo";
import { appStore, useApp, useDeals, useInsights, useLedger, useMoneyContext, usePaymentHints, useSettings, type DemoLedgerEntry } from "../../lib/use-demo";
import { PaidSheet, type Paying } from "../../components/deals";
import { DealSheet } from "../../components/deals-home/record-deal-sheet";
import { MarkPaidDialog, type MarkPaid } from "../../components/deal/mark-paid-dialog";
import { ReminderSheet } from "../../components/deal/reminder-sheet";
import { InvoiceSheet } from "../../components/invoices";
import { GoalSheet } from "../../components/goal-editor";
import { SaleSheet } from "../../components/sale-sheet";
import { FiguresBand, type BandFigures, type GoalTile } from "../../components/revenue/figures-band";
import { MonthChart, TypesCard } from "../../components/revenue/month-chart";
import { agoText, brandRows, hintSource, owedRows, owedSummary, saleRows, type BrandRow, type OwedRow, type SaleRow } from "../../components/revenue/model";
import { OwedCards, OwedTable } from "../../components/revenue/owed-table";
import { RevenueHeader } from "../../components/revenue/revenue-header";
import { RevenueSideSheet, type SideSheetItem } from "../../components/revenue/revenue-side-sheet";
import { CouldNotLoad, FirstRun, OfflineBanner, RowsLoading } from "../../components/revenue/revenue-states";
import { NoMatch, RevenueTabs, TabFoot, type RevenueTab } from "../../components/revenue/revenue-tabs";
import { BrandsTable, SalesTable } from "../../components/revenue/sales-table";
import { rangeName, YearRange, YearView } from "../../components/revenue/year-view";
import type { MenuItem } from "../../components/ui/menu";
import { toast, toastAction } from "../../components/ui/toast";

/** Revenue (design guide 2026-12-18): how the month went, what's still owed, and what to hand the accountant. Only money the creator confirmed counts. */
export default function RevenuePage() {
  return <Suspense fallback={null}><Revenue /></Suspense>;
}

const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
const TABS: readonly RevenueTab[] = ["owed", "sales", "brands"];

function Revenue() {
  const router = useRouter();
  const params = useSearchParams();
  const monthInput = params?.get("month");
  const month = monthInput && MONTH_KEY.test(monthInput) ? monthInput : undefined;
  const account = params?.get("account") || undefined;
  const ledger = useLedger(month, account);
  // Owed money isn't tied to a month: every open deal for the selected creator, as of today.
  const deals = useDeals("open", account);
  const settings = useSettings();
  const insights = useInsights(6);
  const { features, threads, ledgerView } = useApp();
  const { money, timezone } = useMoneyContext();
  const hints = usePaymentHints(features.paymentDetection);
  const online = useOnline();
  const clock = useMinuteClock();
  const now = clock || Date.now();
  const locale = money.locale ?? "en-IN";

  const setParams = useCallback((patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params?.toString() ?? "");
    for (const [key, value] of Object.entries(patch)) { if (value) next.set(key, value); else next.delete(key); }
    router.replace(`/ledger${next.size ? `?${next}` : ""}`, { scroll: false });
  }, [params, router]);

  const [editing, setEditing] = useState<DemoLedgerEntry | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [paying, setPaying] = useState<Paying | null>(null);
  const [marking, setMarking] = useState<MarkPaid | null>(null);
  const [reminding, setReminding] = useState<OwedRow | null>(null);
  const [invoicing, setInvoicing] = useState<{ deal: DealDto; kind?: InvoiceKind } | null>(null);
  const [adding, setAdding] = useState(false);
  const [type, setType] = useState<DealType | null>(null);
  const [query, setQuery] = useState("");
  const [biggestFirst, setBiggestFirst] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  // 10 · A: a row just marked paid holds pale green for 2 s with what arrived, then folds over 340 ms.
  const [held, setHeld] = useState<Map<string, { row: OwedRow; index: number; note: string; folding: boolean }>>(new Map());

  // The palette's Record a deal: here directly, or from another screen as ?record=1 (dropped once the sheet opens).
  const accounts = useMemo(() => settings.data?.accounts ?? [], [settings.data]);
  const recordable = accounts.length > 0 && online;
  useCommand("record-sale", (detail) => { if (!detail.threadId && recordable) setAdding(true); });
  const recordAsked = params?.get("record") === "1";
  useEffect(() => {
    if (!recordAsked || !settings.data) return;
    if (recordable) setAdding(true);
    setParams({ record: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordAsked, settings.data]);

  const view = ledger.data;
  const exact = useCallback((minor: number) => formatMoneyExact(minor, money), [money]);
  const short = useCallback((minor: number) => formatMoneyCompact(minor, money), [money]);
  const day = useCallback((at: string | number) => weekdayDate(at, locale, timezone), [locale, timezone]);
  const monthName = useCallback((key: string, style: "long" | "full" = "long") => formatDate(`${key}-15T12:00:00Z`, locale, timezone, style === "full" ? { month: "long", year: "numeric" } : { month: "long" }), [locale, timezone]);
  const shortName = useCallback((key: string) => {
    const text = formatDate(`${key}-15T12:00:00Z`, "en-GB", timezone, { month: "short" });
    return text === "Sep" ? "Sept" : text;
  }, [timezone]);

  const currentMonth = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit" }).format(now).slice(0, 7);
  const selected = view?.selectedMonth ?? month ?? currentMonth;
  const isCurrent = selected === currentMonth;
  const months = useMemo(() => view?.months ?? [], [view]);
  const firstMonth = months[0]?.month ?? currentMonth;
  const creator = accounts.find((item) => item.id === account);

  const reports = features.revenueReports;
  const yearView = reports && params?.get("view") === "year";
  const startMonth = fiscalYearStartMonth(money.currency);
  const asked = { from: params?.get("from") ?? "", to: params?.get("to") ?? "" };
  const range: ReportRange = isValidRange(asked) ? asked : presetRange("this_fy", currentMonth, startMonth);

  // ── Rows ─────────────────────────────────────────────────────────────
  const owed = useMemo(() => owedRows({ deals: deals.data ?? [], hints: hints.data ?? [], now, timezone, invoices: features.invoices, paymentDetection: features.paymentDetection }), [deals.data, hints.data, now, timezone, features.invoices, features.paymentDetection]);
  const owedTotals = useMemo(() => owedSummary(owed, now, timezone), [owed, now, timezone]);
  const threadName = useCallback((entry: DemoLedgerEntry) => threads.find((thread) => thread.id === entry.threadId)?.participant.name ?? null, [threads]);
  const sales = useMemo(() => saleRows((view?.entries ?? []).filter((entry) => !hidden.has(entry.id)), threadName), [view, hidden, threadName]);
  const brands = useMemo(() => brandRows(sales), [sales]);

  // ── Tabs, filter and search act on the open tab ──────────────────────
  const tabParam = params?.get("tab");
  const tab: RevenueTab = TABS.includes(tabParam as RevenueTab) ? (tabParam as RevenueTab) : defaultTab({ isCurrentMonth: isCurrent, owedCount: owed.length });
  const setTab = (next: RevenueTab) => setParams({ tab: next });
  const q = query.trim().toLowerCase();
  const matches = (...texts: Array<string | null | undefined>) => !q || texts.some((text) => text?.toLowerCase().includes(q));
  const owedFiltered = owed.filter((row) => (!type || row.deal.dealType === type) && matches(row.name, row.deal.counterpartyHandle, row.invoice?.number, row.deal.title));
  const owedShown = useMemo(() => {
    const list = [...owedFiltered];
    for (const item of held.values()) if (!list.some((row) => row.id === item.row.id)) list.splice(Math.min(item.index, list.length), 0, item.row);
    return list;
  }, [owedFiltered, held]);
  const leaving = useMemo(() => new Map([...held.values()].map((item) => [item.row.id, item.folding ? "folding" : item.note])), [held]);
  const holdPaid = (invoiceId: string) => {
    const index = owedShown.findIndex((row) => row.invoice?.id === invoiceId);
    const row = owedShown[index];
    if (!row) return;
    const note = `Paid · ${exact(row.owedMinor)} arrived ${day(Date.now())}`;
    setHeld((current) => new Map(current).set(row.id, { row, index, note, folding: false }));
    window.setTimeout(() => setHeld((current) => { const item = current.get(row.id); return item ? new Map(current).set(row.id, { ...item, folding: true }) : current; }), 2000);
    window.setTimeout(() => setHeld((current) => { const next = new Map(current); next.delete(row.id); return next; }), 2340);
  };
  const salesShown = sales.filter((row) => (!type || row.entry.dealType === type) && matches(row.name, row.entry.handle, row.entry.invoiceNumber, row.title));
  const salesSorted = biggestFirst ? [...salesShown].sort((a, b) => b.entry.amountMinor - a.entry.amountMinor) : salesShown;
  const brandsShown = brands.filter((row) => (!type || row.dealType === type) && matches(row.name, row.handle));
  const typeCounts = useMemo(() => {
    const counts: Partial<Record<DealType, number>> = {};
    const types = tab === "owed" ? owed.map((row) => row.deal.dealType) : tab === "sales" ? sales.map((row) => row.entry.dealType) : brands.map((row) => row.dealType);
    for (const item of types) counts[item] = (counts[item] ?? 0) + 1;
    return counts;
  }, [tab, owed, sales, brands]);

  // ── The band ─────────────────────────────────────────────────────────
  const goalMinor = settings.data?.monthlyGoalMinor ?? insights.data?.goal.monthlyGoalMinor ?? null;
  const figures: BandFigures | null = useMemo(() => {
    if (!view) return null;
    const earned = view.totalMinor;
    const last = months.find((item) => item.month === addMonths(selected, -1)) ?? null;
    const lastName = monthName(addMonths(selected, -1));
    const ordered = [...view.entries].sort((a, b) => a.closedAt - b.closedAt);
    const biggest = [...sales].sort((a, b) => b.entry.amountMinor - a.entry.amountMinor)[0] ?? null;
    const tile = secondTile({ isCurrentMonth: isCurrent, accountPicked: Boolean(account) });
    let goal: GoalTile;
    if (tile === "share") {
      const all = insights.data?.months.find((item) => item.month === selected)?.recoveredMinor ?? earned;
      goal = { kind: "share", pct: all > 0 ? Math.round((earned * 100) / all) : 0, ofMinor: all, who: creator ? `@${creator.handle}` : "This creator", monthName: monthName(selected) };
    } else if (tile === "biggest") {
      goal = { kind: "biggest", minor: biggest?.entry.amountMinor ?? 0, name: biggest?.name ?? null, title: biggest?.title || null };
    } else if (!goalMinor) {
      goal = { kind: "no_goal" };
    } else {
      const pct = goalPct(earned, goalMinor) ?? 0;
      const today = orgDayIndex(now, timezone) - orgDayIndex(`${selected}-01T12:00:00Z`, timezone) + 1;
      const [year, monthIndex] = selected.split("-").map(Number) as [number, number];
      const days = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
      const endLabel = formatDate(Date.UTC(year, monthIndex - 1, days, 12), locale, timezone, { day: "numeric", month: "short" });
      let running = 0;
      const passedAt = earned >= goalMinor ? ordered.find((entry) => (running += entry.amountMinor) >= goalMinor)?.closedAt ?? null : null;
      const projected = Math.round((earned * days) / Math.max(1, today));
      goal = {
        kind: "goal", goalMinor, pct,
        pace: passedAt !== null ? { kind: "passed", on: day(passedAt) }
          : today < 5 || earned === 0 ? { kind: "early" }
          : { kind: projected >= goalMinor ? "on" : "behind", minor: projected, byLabel: `${short(projected)} by ${endLabel}` },
      };
    }
    return {
      monthName: monthName(selected), scope: `${selected}-${account ?? "all"}`, earnedMinor: earned, sales: view.entries.length,
      change: last && last.totalMinor > 0 ? { pct: changePct(earned, last.totalMinor) ?? 0, lastName } : null,
      firstMonth: earned > 0 && selected === firstMonth && months.length === 1,
      lastMonth: last ? { name: lastName, minor: last.totalMinor, sales: last.count } : null,
      goal,
      owed: { minor: owedTotals.owedMinor, lateMinor: owedTotals.lateMinor, late: owedTotals.late, next: owedTotals.next ? { day: day(owedTotals.next.at), name: owedTotals.next.name } : null },
      average: { minor: view.avgMinor, biggest: biggest ? { minor: biggest.entry.amountMinor, name: biggest.name } : null },
    };
  }, [view, months, selected, sales, isCurrent, account, insights.data, creator, goalMinor, now, timezone, locale, firstMonth, owedTotals, monthName, day, short]);

  // ── The chart: six months ending on the month on screen ──────────────
  const bars = useMemo(() => view ? Array.from({ length: 6 }, (_, index) => {
    const key = addMonths(selected, index - 5);
    const found = months.find((item) => item.month === key);
    return { key, short: shortName(key), long: monthName(key, "full"), minor: found?.totalMinor ?? 0, count: found?.count ?? 0 };
  }) : null, [view, selected, months, shortName, monthName]);

  // ── Actions ──────────────────────────────────────────────────────────
  const markPaid = (row: OwedRow) => {
    const invoice = row.invoice?.status === "issued" ? row.invoice : null;
    if (invoice) setMarking({ deal: row.deal, invoice, tdsMinor: row.hint?.tdsMinor ?? null, source: row.hint ? { title: hintSource(row.hint), excerpt: row.hint.excerpt, when: agoText(row.hint.at, now) } : null });
    else setPaying({ deal: row.deal, invoice: null });
  };
  const act = (row: OwedRow) => {
    if (!online) return;
    if (row.action === "mark_paid") markPaid(row);
    else if (row.action === "remind" || row.action === "remind_again") {
      if (row.invoice?.status === "issued") setReminding(row);
      else if (row.deal.threadId) router.push(`/thread/${row.deal.threadId}`);
      else markPaid(row);
    } else if (row.action === "create_invoice") setInvoicing({ deal: row.deal });
    else if (row.action === "finish_invoice" && row.invoice) {
      const draft = row.invoice;
      void toastAction(async () => { const issued = await appStore.issueInvoice(draft.id); toast(`Issued ${issued.number} · ${exact(issued.totalMinor)} to ${row.name}`); }, { fallback: "Couldn't issue this invoice." });
    }
  };
  const owedMenu = (row: OwedRow): MenuItem[] => {
    const invoice = row.invoice;
    return [
      ...(features.dealsWorkspace ? [{ label: "Open deal", onSelect: () => router.push(`/deals/${row.deal.id}`) }] : []),
      ...(row.deal.threadId ? [{ label: "Open conversation", onSelect: () => router.push(`/thread/${row.deal.threadId}`) }] : []),
      ...(invoice?.status === "issued" && invoice.number ? [{ label: "Preview invoice", onSelect: () => void toastAction(() => appStore.download(`/invoices/${invoice.id}/pdf`, `${invoice.number}.pdf`), { fallback: "Couldn't open the invoice." }) }] : []),
      ...(invoice?.status === "issued" && !invoice.sentAt ? [{ label: "Mark as sent", disabled: !online, onSelect: () => void toastAction(async () => { await appStore.markInvoiceSent(invoice.id); toast(`${invoice.number} marked as sent`); }, { fallback: "Couldn't mark it as sent." }) }] : []),
      ...(row.action === "remind" || row.action === "remind_again" ? [{ label: "Mark paid…", disabled: !online, onSelect: () => markPaid(row) }] : []),
      ...(row.action === "create_invoice" ? [{ label: "Mark paid… without an invoice", disabled: !online, onSelect: () => setPaying({ deal: row.deal, invoice: null }) }] : []),
      ...(row.hint ? [{ label: "Not a payment (Docky's guess)", disabled: !online, onSelect: () => {
        const hint = row.hint!;
        runUndoable({ message: `Docky won't read that as ${row.name}'s payment again`, commit: async () => {}, reverse: () => appStore.restorePaymentHint(hint.id), onUndo: () => toast("Docky is reading it again.") });
        void appStore.dismissPaymentHint(hint.id).catch((error: unknown) => toast(errorMessage(error, "Couldn't change that."), { tone: "error" }));
      } }] : []),
    ];
  };
  const removeSale = (row: SaleRow) => {
    const entry = row.entry;
    setHidden((current) => new Set(current).add(entry.id));
    closeSheet();
    const action = runUndoable({
      message: `Deleted ${row.name}'s ${exact(entry.amountMinor)} sale${entry.invoiceNumber ? ` · ${entry.invoiceNumber} is open again` : ""}`,
      commit: () => appStore.deleteLedger(entry.id),
      onUndo: () => setHidden((current) => { const next = new Set(current); next.delete(entry.id); return next; }),
    });
    void action.outcome.then((outcome) => {
      if (outcome.status !== "failed") return;
      setHidden((current) => { const next = new Set(current); next.delete(entry.id); return next; });
      toast(errorMessage(outcome.error, "Couldn't delete this sale. It's still in Revenue."), { tone: "error" });
    });
  };
  const salesMenu = (row: SaleRow): MenuItem[] => [
    ...(features.dealsWorkspace && row.entry.dealId ? [{ label: "Open deal", onSelect: () => router.push(`/deals/${row.entry.dealId}`) }] : []),
    ...(row.entry.threadId ? [{ label: "Open conversation", onSelect: () => router.push(`/thread/${row.entry.threadId}`) }] : []),
    { label: "Edit sale", disabled: !online, onSelect: () => setEditing(row.entry) },
    { label: "Delete sale", destructive: true, disabled: !online, onSelect: () => removeSale(row) },
  ];
  const exportCsv = () => {
    if (yearView) {
      const query = new URLSearchParams({ from: range.from, to: range.to, ...(account ? { igAccountId: account } : {}) });
      void toastAction(() => appStore.download(`/ledger/report.csv?${query}`, rangeCsvName(range, startMonth)), { success: `${rangeName(range, startMonth, timezone)} CSV downloaded`, fallback: "Export failed." });
      return;
    }
    const query = new URLSearchParams({ month: selected, ...(account ? { igAccountId: account } : {}) });
    const total = exact(view?.totalMinor ?? 0);
    const count = view?.entries.length ?? 0;
    void toastAction(() => appStore.download(`/ledger/export.csv?${query}`, monthCsvName(selected)), { success: `${monthName(selected, "full")} CSV downloaded · ${count} ${count === 1 ? "sale" : "sales"}, ${total}`, fallback: "Export failed." });
  };

  // ── The side sheet, from any row or ?open= ───────────────────────────
  const openParam = params?.get("open") ?? null;
  const sheetItem: SideSheetItem | null = useMemo(() => {
    if (!openParam) return null;
    const [kind, ...rest] = openParam.split(":");
    const id = rest.join(":");
    if (kind === "deal") { const row = owed.find((item) => item.id === id); return row ? { kind: "deal", row } : null; }
    if (kind === "sale") { const row = sales.find((item) => item.entry.id === id); return row ? { kind: "sale", row } : null; }
    if (kind === "brand") { const row = brands.find((item) => item.key === id.toLowerCase()); return row ? { kind: "brand", row } : null; }
    return null;
  }, [openParam, owed, sales, brands]);
  const lastRow = useRef<string | null>(null);
  const openItem = (value: string) => { lastRow.current = value; setParams({ open: value }); };
  const closeSheet = () => setParams({ open: undefined });
  const step = useCallback((delta: -1 | 1) => {
    if (!sheetItem) return;
    const list = sheetItem.kind === "deal" ? owedShown.map((row) => `deal:${row.id}`) : sheetItem.kind === "sale" ? salesSorted.map((row) => `sale:${row.entry.id}`) : brandsShown.map((row) => `brand:${row.key}`);
    const index = list.indexOf(openParam ?? "");
    const next = list[index + delta];
    if (next) setParams({ open: next });
  }, [sheetItem, owedShown, salesSorted, brandsShown, openParam, setParams]);

  // ── Page states ──────────────────────────────────────────────────────
  const refreshFailed = ledger.status === "error" && Boolean(view);
  useEffect(() => {
    if (refreshFailed) toast("Couldn't refresh Revenue", { tone: "error", action: { label: "Try again", onClick: () => void appStore.loadLedger(month, account) } });
  }, [refreshFailed, month, account]);

  if (ledger.status === "error" && !view) return <div className="pb-12 pt-6"><CouldNotLoad onRetry={() => void appStore.loadLedger(month, account)} /></div>;
  const firstRun = view && months.length === 0 && deals.data && deals.data.length === 0 && !account;
  const creators = accounts.map((item) => ({ id: item.id, handle: item.handle, earnedMinor: account ? null : (view?.entries ?? []).filter((entry) => entry.igAccountId === item.id).reduce((sum, entry) => sum + entry.amountMinor, 0) }));
  const owedWords = { day, money: exact, now, timezone };
  const asOf = ledgerView.loadedAt ? formatDate(ledgerView.loadedAt, locale, timezone, { hour: "numeric", minute: "2-digit" }) : null;

  return (
    <div className="mx-auto w-full max-w-[1320px] pb-12">
      <RevenueHeader
        reports={reports} view={yearView ? "year" : "months"} onView={(next) => setParams(next === "year" ? { view: "year" } : { view: undefined, from: undefined, to: undefined })}
        monthLabel={monthName(selected, "full")} shortMonth={monthName(selected)} canBack={selected > firstMonth} canForward={selected < currentMonth}
        onBack={() => setParams({ month: addMonths(selected, -1), tab: undefined, open: undefined })} onForward={() => setParams({ month: addMonths(selected, 1) === currentMonth ? undefined : addMonths(selected, 1), tab: undefined, open: undefined })}
        creators={creators} account={account} onAccount={(id) => setParams({ account: id, open: undefined })} money={money}
        canRecord={recordable} onRecord={() => setAdding(true)} canExport={Boolean(view) && online} onExport={exportCsv}
        onGoal={!account ? () => setGoalOpen(true) : null} stepper={!yearView}
        exportLabel={yearView ? `Export ${rangeName(range, startMonth, timezone)} CSV` : undefined}
        rangeControls={yearView ? <YearRange range={range} currentMonth={currentMonth} startMonth={startMonth} firstMonth={months.find((item) => item.totalMinor > 0)?.month ?? null} onRange={(next) => setParams({ view: "year", from: next.from, to: next.to })} /> : null}
      />
      {!online && <div className="mt-3"><OfflineBanner asOf={asOf} /></div>}

      {yearView ? (
        <div className="mt-4"><YearView range={range} startMonth={startMonth} account={account} firstMonth={months.find((item) => item.totalMinor > 0)?.month ?? null} onOpenMonth={(key) => setParams({ view: undefined, from: undefined, to: undefined, month: key === currentMonth ? undefined : key, tab: undefined })} money={exact} short={short} timeZone={timezone} locale={locale} /></div>
      ) : firstRun ? (
        <div className="mt-4"><FirstRun canRecord={recordable} onRecord={() => setAdding(true)} /></div>
      ) : (
        <div key={`${selected}-${account ?? "all"}`} className="dd-xfade mt-4 grid gap-4 px-4 md:px-8">
          <FiguresBand
            figures={figures}
            onEarned={() => { setBiggestFirst(false); setTab("sales"); }}
            onGoal={() => setGoalOpen(true)}
            onOwed={() => setTab("owed")}
            onAverage={() => { setBiggestFirst(true); setTab("sales"); }}
            onSetGoal={online ? () => setGoalOpen(true) : null}
          />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <MonthChart bars={bars} selected={selected} goal={isCurrent && !account && goalMinor ? { minor: goalMinor, label: `Goal ${short(goalMinor)}` } : null} onSelect={(key) => setParams({ month: key === currentMonth ? undefined : key, tab: undefined, open: undefined })} money={exact} short={short} />
            <TypesCard monthName={monthName(selected)} byType={view?.byType ?? null} money={exact} onType={(item) => { setType(item); setParams({ tab: "sales" }); }} />
          </div>

          <RevenueTabs
            tab={tab} onTab={(next) => { setTab(next); }} scope={`${selected}-${account ?? "all"}`}
            owedMinor={deals.data ? owedTotals.owedMinor : null} owedToday={!isCurrent} salesCount={view ? sales.length : null} brandsCount={view ? brands.length : null}
            type={type} onType={setType} typeCounts={typeCounts} query={query} onQuery={setQuery}
          >
            {tab === "owed" ? (
              !deals.data ? <RowsLoading /> : owed.length === 0 ? (
                <NoMatch title="Nothing owed right now" hint="When a deal is agreed, what's still owed shows here until it's paid." />
              ) : owedShown.length === 0 ? (
                <NoMatch title={q ? `Nothing owed matches "${query.trim()}"` : "Nothing owed of this type"} hint="Search looks at names, handles, invoice numbers and deal titles."
                  action={q ? <button type="button" onClick={() => setTab("sales")} className="inline-flex items-center gap-1 text-[13.5px] font-semibold text-ink hover:underline">Search Sales instead<ArrowRight aria-hidden size={14} /></button> : undefined} />
              ) : (
                <>
                  <div className="max-md:hidden"><OwedTable rows={owedShown} invoices={features.invoices} words={owedWords} onOpen={(row) => openItem(`deal:${row.id}`)} onAct={act} menu={owedMenu} leaving={leaving} /></div>
                  <div className="md:hidden"><OwedCards rows={owedShown} words={owedWords} onOpen={(row) => openItem(`deal:${row.id}`)} onAct={act} /></div>
                  <TabFoot
                    left={q || type ? <><span><b className="font-semibold text-ink">{exact(owedShown.reduce((sum, row) => sum + row.owedMinor, 0))}</b> of {exact(owedTotals.owedMinor)}{q ? <> · matches &ldquo;{query.trim()}&rdquo;</> : null}</span><button type="button" onClick={() => { setQuery(""); setType(null); }} className="font-semibold text-ink hover:underline">Clear {q ? "search" : "filter"}</button></>
                      : <>{owedTotals.invoicedMinor > 0 && <span><b className="font-semibold text-ink">{exact(owedTotals.invoicedMinor)}</b> invoiced, with GST</span>}{owedTotals.agreedMinor > 0 && <span><b className="font-semibold text-ink">{exact(owedTotals.agreedMinor)}</b> agreed, {features.invoices ? "not invoiced yet" : "fees"}</span>}</>}
                    right={features.paymentDetection ? "Looks paid first, then late, then by due date" : "Late first, then by due date"}
                  />
                </>
              )
            ) : tab === "sales" ? (
              !view ? <RowsLoading /> : sales.length === 0 ? (
                <NoMatch title={`No sales in ${monthName(selected)}${isCurrent ? " yet" : ""}`} hint="A sale lands here when you mark a deal paid, or record one that was already paid." />
              ) : salesSorted.length === 0 ? (
                <NoMatch title={q ? `No sales match "${query.trim()}"` : "No sales of this type"} hint="Search looks at names, handles, invoice numbers and deal titles." />
              ) : (
                <>
                  <SalesTable rows={salesSorted} invoices={features.invoices} day={day} money={exact} onOpen={(row) => openItem(`sale:${row.entry.id}`)} menu={salesMenu} leaving={new Set()} />
                  <TabFoot
                    left={<><span><b className="font-semibold text-ink">{salesSorted.length} {salesSorted.length === 1 ? "sale" : "sales"}</b> · {exact(salesSorted.reduce((sum, row) => sum + row.entry.amountMinor, 0))}</span>{(() => { const tds = salesSorted.reduce((sum, row) => sum + (row.entry.tdsMinor ?? 0), 0); return tds > 0 ? <span>{exact(tds)} TDS brands kept</span> : null; })()}</>}
                    right={biggestFirst ? <button type="button" onClick={() => setBiggestFirst(false)} className="hover:underline">Biggest first · show newest first</button> : "Newest first"}
                  />
                </>
              )
            ) : (
              !view ? <RowsLoading /> : brandsShown.length === 0 ? (
                <NoMatch title={brands.length === 0 ? `No brands or clients paid in ${monthName(selected)}${isCurrent ? " yet" : ""}` : q ? `No brands or clients match "${query.trim()}"` : "None of this type"} hint="Each brand or client who paid this month gets one row." />
              ) : (
                <>
                  <BrandsTable rows={brandsShown} monthName={monthName(selected)} money={exact} onOpen={(row: BrandRow) => openItem(`brand:${row.key}`)} />
                  <TabFoot left={<span><b className="font-semibold text-ink">{brandsShown.length} {brandsShown.length === 1 ? "brand or client" : "brands and clients"}</b> · {exact(brandsShown.reduce((sum, row) => sum + row.earnedMinor, 0))}</span>} right="Paid within counts from the invoice, or from the deal when there's no invoice" />
                </>
              )
            )}
          </RevenueTabs>
        </div>
      )}

      <RevenueSideSheet
        item={sheetItem} onClose={closeSheet} onStep={step} words={owedWords} money={money}
        flags={{ invoices: features.invoices, dealsWorkspace: features.dealsWorkspace, revenueReports: reports }} monthName={monthName(selected)}
        onAct={(row) => { closeSheet(); act(row); }} onEditSale={(row) => setEditing(row.entry)} onDeleteSale={removeSale} onOpenSale={(row) => setParams({ open: `sale:${row.entry.id}` })}
        currentMonth={currentMonth} account={account}
      />
      <SaleSheet open={editing !== null} entry={editing} onClose={() => setEditing(null)} />
      <GoalSheet open={goalOpen} onClose={() => setGoalOpen(false)} current={goalMinor} />
      <PaidSheet paying={paying} onClose={() => setPaying(null)} />
      <MarkPaidDialog paying={marking} ctx={{ now, timeZone: timezone, money, locale }} onClose={() => setMarking(null)} onPaid={holdPaid} />
      <ReminderSheet deal={reminding?.deal ?? null} invoice={reminding?.invoice ?? null} ctx={{ now, timeZone: timezone, money, locale }} onClose={() => setReminding(null)} />
      <InvoiceSheet deal={invoicing?.deal ?? null} kind={invoicing?.kind} onClose={() => setInvoicing(null)} />
      <DealSheet open={adding} onClose={() => setAdding(false)} creators={accounts} igAccountId={account ?? accounts[0]?.id} />
    </div>
  );
}
