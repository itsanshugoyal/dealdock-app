"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarRange, ChevronRight, Gift, Info, X } from "lucide-react";
import {
  addMonths, fiscalYearLabel, fiscalYearStart, isValidRange, monthsIn, presetOf, presetRange, rangeLabel, REPORT_PRESETS, sharePcts,
  type ReportPreset, type ReportRange, type RevenueReportDto,
} from "@dealdock/core";
import { formatDate } from "../../lib/format";
import { daysFrom, weekdayDate } from "../../lib/deal-words";
import { errorMessage } from "../../lib/snapshot";
import { appStore, useApp } from "../../lib/use-demo";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { MoneyValue } from "../ui/money-value";
import { Avatar } from "../ui/sender";
import { HeroCard } from "../kit";
import { Skeleton } from "../ui/feedback";
import { Sub, Tile } from "./figures-band";
import { MonthChart, TypesCard } from "./month-chart";
import { CouldNotLoad } from "./revenue-states";
import { NoMatch, TabFoot, TD, TH } from "./revenue-tabs";
import { TypeDot } from "./sales-table";

/** Loads GET /ledger/report for a range (flag revenueReports), again whenever the account or the data changes. */
export function useRevenueReport(range: ReportRange, account: string | undefined) {
  const { epoch } = useApp();
  const [report, setReport] = useState<{ key: string; data: RevenueReportDto | null; error: string | null } | null>(null);
  const key = `${range.from}:${range.to}:${account ?? ""}:${epoch}`;
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    appStore.loadRevenueReport(range, account).then(
      (data) => { if (live) setReport({ key, data, error: null }); },
      (error: unknown) => { if (live) setReport({ key, data: null, error: errorMessage(error, "Your report didn't load.") }); },
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, retry]);
  return { report: report?.key === key ? report : null, retry: () => setRetry((value) => value + 1) };
}

const PRESET_ORDER: readonly ReportPreset[] = ["this_fy", "last_fy", "q1", "q2", "q3", "q4"];

/** The name a range goes by in the header, the band and Export: "FY 2026–27", "Q3", or "Jul to Dec 2026". */
export function rangeName(range: ReportRange, startMonth: number, timeZone: string): string {
  const label = rangeLabel(range, startMonth);
  if (label) return label.startsWith("Q") ? label.slice(0, 2) : label;
  const short = (key: string, year: boolean) => formatDate(`${key}-15T12:00:00Z`, "en-GB", timeZone, { month: "short", ...(year ? { year: "numeric" } : {}) });
  return range.from.slice(0, 4) === range.to.slice(0, 4) ? `${short(range.from, false)} to ${short(range.to, true)}` : `${short(range.from, true)} to ${short(range.to, true)}`;
}

/**
 * The range controls (09 · B): the year and its quarters, last year, and Months… for any run of up to 24 months.
 * A preset before the first sale or still ahead is greyed with the reason in its tooltip, never hidden.
 */
export function YearRange({ range, currentMonth, startMonth, firstMonth, onRange }: { range: ReportRange; currentMonth: string; startMonth: number; firstMonth: string | null; onRange: (range: ReportRange) => void }) {
  const preset = presetOf(range, currentMonth, startMonth);
  const [open, setOpen] = useState(false);
  const thisYear = fiscalYearStart(currentMonth, startMonth);
  const label = (item: ReportPreset) => item === "this_fy" ? fiscalYearLabel(thisYear, startMonth) : item === "last_fy" ? fiscalYearLabel(addMonths(thisYear, -12), startMonth) : item.toUpperCase();
  const why = (item: ReportPreset): string | null => {
    const candidate = presetRange(item, currentMonth, startMonth);
    if (candidate.from > currentMonth) return `${label(item)} starts ${weekdayDate(`${candidate.from}-01T12:00:00Z`, "en-GB", "UTC")}`;
    if (!firstMonth || candidate.to < firstMonth) return `${label(item)} · No sales before ${firstMonth ? formatDate(`${firstMonth}-15T12:00:00Z`, "en-GB", "UTC", { month: "long", year: "numeric" }) : "your first sale"}`;
    return null;
  };
  return (
    <div className="relative flex min-w-0 items-center gap-1.5">
      <div className="dd-scroll-x flex min-w-0 gap-1.5" role="group" aria-label="Period">
        {PRESET_ORDER.filter((item) => REPORT_PRESETS.includes(item)).map((item) => {
          const reason = why(item);
          const on = preset === item;
          return (
            <button key={item} type="button" aria-pressed={on} aria-disabled={Boolean(reason) && !on} title={reason ?? undefined}
              onClick={() => { if (!reason || on) onRange(presetRange(item, currentMonth, startMonth)); }}
              className={cx("dd-press h-9 shrink-0 rounded-full px-3.5 text-[14px] font-semibold", on ? "bg-primary text-on-primary" : reason ? "cursor-default bg-inset text-ink-3/60" : "bg-inset text-ink-2 hover:bg-fill")}>
              {label(item)}
            </button>
          );
        })}
        <button type="button" aria-pressed={preset === null} aria-expanded={open} onClick={() => setOpen((value) => !value)}
          className={cx("dd-press h-9 shrink-0 rounded-full px-3.5 text-[14px] font-semibold", preset === null ? "bg-primary text-on-primary" : "bg-inset text-ink-2 hover:bg-fill")}>
          {preset === null ? rangeName(range, startMonth, "UTC") : "Months…"}
        </button>
      </div>
      {open && <MonthsPopover range={range} currentMonth={currentMonth} onClose={() => setOpen(false)} onRange={(next) => { setOpen(false); onRange(next); }} />}
    </div>
  );
}

/** Months… (09 · B2–B3): From and To, up to 24 months, ranges can cross financial years. */
function MonthsPopover({ range, currentMonth, onClose, onRange }: { range: ReportRange; currentMonth: string; onClose: () => void; onRange: (range: ReportRange) => void }) {
  const [draft, setDraft] = useState(range);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    const onDown = (event: PointerEvent) => { if (box.current && !box.current.contains(event.target as Node)) onClose(); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [onClose]);
  const valid = isValidRange(draft);
  return (
    <div ref={box} role="dialog" aria-label="Months" className="absolute left-0 top-11 z-30 w-[360px] max-w-[calc(100vw-32px)] rounded-2xl bg-surface shadow-[0_12px_40px_rgba(0,0,0,0.16),inset_0_0_0_1px_var(--dd-border)]">
      <div className="flex items-center justify-between px-4 pt-3.5">
        <p className="flex items-center gap-2 text-[15px] font-semibold text-ink"><CalendarRange aria-hidden size={16} />Months</p>
        <button type="button" aria-label="Close" onClick={onClose} className="rounded-md p-1 text-ink-3 hover:bg-inset"><X aria-hidden size={16} /></button>
      </div>
      <div className="grid grid-cols-2 gap-3 px-4 pt-3">
        {(["from", "to"] as const).map((side) => (
          <label key={side} className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-2">
            {side === "from" ? "From" : "To"}
            <input type="month" max={currentMonth} value={draft[side]} onChange={(event) => setDraft((current) => ({ ...current, [side]: event.target.value }))}
              aria-invalid={!valid} className={cx("h-10 rounded-lg bg-surface px-2.5 text-[14px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--dd-border)]", !valid && "shadow-[inset_0_0_0_1.5px_var(--dd-danger)]")} />
          </label>
        ))}
      </div>
      <p className={cx("px-4 pt-2 text-[12.5px]", valid ? "text-ink-3" : "text-danger")} role={valid ? undefined : "alert"}>{valid ? "Up to 24 months. Ranges can cross financial years." : "Pick a start before the end, two years at most."}</p>
      <div className="mt-3 flex justify-end gap-2 border-t border-hairline px-4 py-3">
        <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
        <Button variant="primary" size="sm" disabled={!valid} onClick={() => { if (valid) onRange(draft); }}>Show these months</Button>
      </div>
    </div>
  );
}

type YearTab = "brands" | "months" | "invoices";

/**
 * Year and tax (09): what was earned over a financial year, a quarter or any months; what was invoiced, the GST
 * charged and the TDS brands kept; tables by brand, by month and by invoice; gifts listed apart, never added.
 */
export function YearView({ range, startMonth, account, firstMonth, onOpenMonth, money, short, timeZone, locale }: {
  range: ReportRange;
  startMonth: number;
  account: string | undefined;
  firstMonth: string | null;
  onOpenMonth: (month: string) => void;
  money: (minor: number) => string;
  short: (minor: number) => string;
  timeZone: string;
  locale: string;
}) {
  const { report, retry } = useRevenueReport(range, account);
  const data = report?.data ?? null;
  const [tab, setTab] = useState<YearTab>("brands");
  const [allBrands, setAllBrands] = useState(false);
  const name = rangeName(range, startMonth, timeZone);
  const label = rangeLabel(range, startMonth);
  const day = (at: string) => weekdayDate(at, locale, timeZone);
  const monthLong = (key: string) => formatDate(`${key}-15T12:00:00Z`, locale, timeZone, { month: "long", year: "numeric" });
  if (report?.error && !data) return <CouldNotLoad onRetry={retry} />;

  const months = monthsIn(range);
  const bars = months.map((key) => {
    const row = data?.byMonth.find((item) => item.month === key);
    const text = formatDate(`${key}-15T12:00:00Z`, "en-GB", timeZone, { month: "short" });
    return { key, short: text === "Sep" ? "Sept" : text, long: monthLong(key), minor: row?.earnedMinor ?? 0, count: row?.saleCount ?? 0 };
  });
  const lastWithSale = [...bars].reverse().find((bar) => bar.minor > 0)?.key ?? null;
  const tax = data?.tax;
  const invoices = data?.invoices ?? [];
  const numbers = invoices.map((item) => item.number).filter(Boolean);
  const brands = data?.byBrand ?? [];
  const shares = sharePcts(brands.map((item) => item.earnedMinor));
  const top = brands[0]?.earnedMinor ?? 1;
  const shownBrands = allBrands ? brands : brands.slice(0, 10);
  const withSales = (data?.byMonth ?? []).filter((row) => row.saleCount > 0 || row.invoicedMinor > 0 || row.tdsMinor > 0).reverse();
  const before = firstMonth ? months.filter((key) => key < firstMonth && key <= (lastWithSale ?? key)) : [];
  const ahead = (data?.byMonth ?? []).length ? months.filter((key) => !withSales.some((row) => row.month === key) && !before.includes(key)) : [];
  const firstName = firstMonth ? formatDate(`${firstMonth}-15T12:00:00Z`, locale, timeZone, { month: "long" }) : null;
  const run = (keys: string[]) => keys.length === 1 ? monthLong(keys[0]!) : `${formatDate(`${keys[0]}-15T12:00:00Z`, locale, timeZone, { month: "long" })} to ${monthLong(keys[keys.length - 1]!)}`;

  return (
    <div className="dd-xfade grid gap-4 px-4 md:px-8">
      {!data ? (
        <HeroCard glow="none" className="grid grid-cols-2 gap-px overflow-hidden xl:grid-cols-4" aria-label="Year figures loading">
          {[0, 1, 2, 3].map((key) => <div key={key} className="p-5"><Skeleton className="h-4 w-28 bg-on-hero/10" /><Skeleton className="mt-3 h-9 w-40 bg-on-hero/10" /><Skeleton className="mt-3 h-4 w-48 bg-on-hero/10" /></div>)}
        </HeroCard>
      ) : (
        <HeroCard glow="none" aria-label={`${name} figures`} className="grid grid-cols-2 overflow-hidden xl:grid-cols-4 [&>*+*]:border-on-hero/10 max-xl:[&>*:nth-child(odd)]:border-r max-xl:[&>*:nth-child(n+3)]:border-t xl:[&>*+*]:border-l">
          <Tile label={`Earned · ${label?.startsWith("Q") ? `${name}, ${run(months).replace(/ \d{4}$/, "")}` : `${name}${months.includes(addMonths(range.to, 0)) && range.to >= (lastWithSale ?? range.to) ? " so far" : ""}`}`} name="Earned: open the brands and clients" onClick={() => setTab("brands")}>
            <MoneyValue minor={data.earnedMinor} mode="exact" className={cx("text-[30px] font-bold leading-none tracking-[-0.03em] md:text-[34px]", data.earnedMinor > 0 ? "text-hero-money" : "text-on-hero")} />
            <Sub><b className="font-semibold text-on-hero">{data.saleCount} {data.saleCount === 1 ? "sale" : "sales"}</b> you confirmed{withSales.length ? `, ${run([...withSales].reverse().map((row) => row.month)).replace(/ \d{4}$/, "")}` : ""}</Sub>
          </Tile>
          <Tile label="Invoiced, before tax" name="Invoiced: open the invoices" onClick={() => setTab("invoices")}>
            <MoneyValue minor={tax?.invoicedMinor ?? 0} mode="exact" className="text-[30px] font-bold leading-none tracking-[-0.03em] text-on-hero md:text-[34px]" />
            <Sub>{tax?.invoiceCount ? <><b className="font-semibold text-on-hero">{tax.invoiceCount} {tax.invoiceCount === 1 ? "invoice" : "invoices"}</b>{numbers.length ? ` · ${numbers.length === 1 ? numbers[0] : `${numbers[0]} to ${numbers[numbers.length - 1]!.slice(-3)}`}` : ""}</> : "No invoices in this range"}</Sub>
          </Tile>
          <Tile label="GST you charged" name="GST: open the invoices" onClick={() => setTab("invoices")}>
            <MoneyValue minor={tax?.taxChargedMinor ?? 0} mode="exact" className="text-[30px] font-bold leading-none tracking-[-0.03em] text-on-hero md:text-[34px]" />
            <Sub>For the government, not revenue</Sub>
          </Tile>
          <Tile label="TDS brands kept" name="TDS: open by month" onClick={() => setTab("months")}>
            <MoneyValue minor={tax?.tdsMinor ?? 0} mode="exact" className="text-[30px] font-bold leading-none tracking-[-0.03em] text-on-hero md:text-[34px]" />
            <Sub>{tax?.tdsCount ? `On ${tax.tdsCount} ${tax.tdsCount === 1 ? "payment" : "payments"} · claim it against your tax` : "None recorded in this range"}</Sub>
          </Tile>
        </HeroCard>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <MonthChart bars={data ? bars : null} selected={lastWithSale ?? ""} goal={null} onSelect={onOpenMonth} money={money} short={short} title={label && !label.startsWith("Q") ? `Earned by month · ${run(months).replace(/ \d{4}/g, "")}` : "Earned by month"} hint="Click a month to open it in By month" />
        <TypesCard monthName={name} byType={data?.byType ?? null} money={money} onType={() => setTab("brands")} />
      </div>

      <section className="overflow-hidden rounded-card bg-surface shadow-card">
        <div role="tablist" aria-label="Year tables" className="flex gap-1 border-b border-hairline px-3 pt-1.5">
          {([
            { id: "brands", text: "Brands and clients", count: brands.length },
            { id: "months", text: "By month", count: withSales.length },
            { id: "invoices", text: "Invoices", count: invoices.length },
          ] as const).map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)}
              className={cx("relative px-3 py-3 text-[14.5px] font-semibold", tab === item.id ? "text-ink after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-ink" : "text-ink-2 hover:text-ink")}>
              {item.text} <span className="ml-1 text-ink-3">{data ? item.count : ""}</span>
            </button>
          ))}
        </div>
        <div key={tab} className="dd-xfade">
          {!data ? <div className="space-y-2 p-4">{[0, 1, 2].map((key) => <Skeleton key={key} className="h-8 w-full" />)}</div>
            : tab === "brands" ? (brands.length === 0 ? <NoMatch title="No sales in this range" hint="Each brand or client who paid gets one row." /> : (
              <>
                <div className="dd-scroll-x">
                  <table className="w-full min-w-[860px] border-collapse">
                    <thead><tr className="border-b border-hairline"><th className={TH}>Brand or client</th><th className={TH}>Type</th><th className={cx(TH, "text-right")}>Sales</th><th className={cx(TH, "text-right")}>Earned</th><th className={TH}>Share of the {label && !label.startsWith("Q") ? "year" : "range"}</th><th className={cx(TH, "text-right")}>Paid within</th></tr></thead>
                    <tbody>
                      {shownBrands.map((brand, index) => (
                        <tr key={brand.handle} className="border-b border-hairline last:border-b-0">
                          <td className={TD}><span className="flex items-center gap-2.5"><Avatar handle={brand.handle} name={brand.name ?? brand.handle} channel={brand.channel} size={32} /><span className="truncate text-[14.5px] font-semibold text-ink">{brand.name ?? `@${brand.handle}`}</span></span></td>
                          <td className={TD}><TypeDot type={brand.dealType} /></td>
                          <td className={cx(TD, "text-right text-[14px] tabular-nums text-ink")}>{brand.saleCount}</td>
                          <td className={cx(TD, "text-right text-[14.5px] font-semibold tabular-nums text-ink")}>{money(brand.earnedMinor)}</td>
                          <td className={cx(TD, "w-[240px]")}><span className="flex items-center gap-3"><span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-inset"><span className="dd-grow-x block h-full rounded-full bg-recovered/75" style={{ width: `${Math.max(2, (brand.earnedMinor / top) * 100)}%` }} /></span><span className="w-9 text-right text-[12.5px] tabular-nums text-ink-3">{shares[index]}%</span></span></td>
                          <td className={cx(TD, "whitespace-nowrap text-right text-[13.5px]")}>{brand.avgDaysToPay === null ? <span className="text-ink-3" title="These sales were recorded as already paid, so there's no date they were agreed or invoiced to count from.">Not tracked</span> : `${Math.round(brand.avgDaysToPay)} ${Math.round(brand.avgDaysToPay) === 1 ? "day" : "days"}${brand.saleCount > 1 ? " on average" : ""}`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <TabFoot
                  left={brands.length > 10 && !allBrands ? <button type="button" onClick={() => setAllBrands(true)} className="font-semibold text-brand hover:underline">Show all {brands.length} brands and clients</button> : <span><b className="font-semibold text-ink">{brands.length} {brands.length === 1 ? "brand or client" : "brands and clients"}</b> · {money(data.earnedMinor)}</span>}
                  right="Paid within counts from the invoice, or from the deal when there's no invoice"
                />
              </>
            )) : tab === "months" ? (
              <>
                <div className="dd-scroll-x">
                  <table className="w-full min-w-[860px] border-collapse">
                    <thead><tr className="border-b border-hairline"><th className={TH}>Month</th><th className={cx(TH, "text-right")}>Sales</th><th className={cx(TH, "text-right")}>Earned</th><th className={cx(TH, "text-right")}>Invoiced, before tax</th><th className={cx(TH, "text-right")}>GST you charged</th><th className={cx(TH, "text-right")}>TDS brands kept</th><th className={TH}><span className="sr-only">Open</span></th></tr></thead>
                    <tbody>
                      {withSales.map((row) => (
                        <tr key={row.month} onClick={() => onOpenMonth(row.month)} className="dd-row-press cursor-pointer border-b border-hairline hover:bg-inset/60">
                          <td className={cx(TD, "text-[14px] text-ink")}><button type="button" className="text-left" onClick={(event) => { event.stopPropagation(); onOpenMonth(row.month); }}>{monthLong(row.month)}</button></td>
                          <td className={cx(TD, "text-right tabular-nums text-ink")}>{row.saleCount}</td>
                          <td className={cx(TD, "text-right font-semibold tabular-nums text-ink")}>{money(row.earnedMinor)}</td>
                          {[row.invoicedMinor, row.taxChargedMinor, row.tdsMinor].map((minor, index) => <td key={index} className={cx(TD, "text-right tabular-nums", minor ? "text-ink" : "text-ink-3")}>{money(minor)}</td>)}
                          <td className={cx(TD, "w-[1%] text-ink-3")}><ChevronRight aria-hidden size={16} /></td>
                        </tr>
                      ))}
                      {before.length > 0 && <tr className="border-b border-hairline"><td className={cx(TD, "text-[13.5px] text-ink-3")}>{run(before)}</td><td colSpan={6} className={cx(TD, "text-right text-[13.5px] text-ink-3")}>No sales: before your first sale in {firstName}</td></tr>}
                      {ahead.length > 0 && <tr className="border-b border-hairline"><td className={cx(TD, "text-[13.5px] text-ink-3")}>{run(ahead)}</td><td colSpan={6} className={cx(TD, "text-right text-[13.5px] text-ink-3")}>No sales{ahead[0]! > (lastWithSale ?? "") ? " yet" : ""}</td></tr>}
                      <tr className="bg-inset/40">
                        <td className={cx(TD, "text-[14px] font-bold text-ink")}>{name}{label && !label.startsWith("Q") ? " so far" : ""}</td>
                        <td className={cx(TD, "text-right font-bold tabular-nums text-ink")}>{data.saleCount}</td>
                        <td className={cx(TD, "text-right font-bold tabular-nums text-ink")}>{money(data.earnedMinor)}</td>
                        <td className={cx(TD, "text-right font-bold tabular-nums text-ink")}>{money(data.tax.invoicedMinor)}</td>
                        <td className={cx(TD, "text-right font-bold tabular-nums text-ink")}>{money(data.tax.taxChargedMinor)}</td>
                        <td className={cx(TD, "text-right font-bold tabular-nums text-ink")}>{money(data.tax.tdsMinor)}</td>
                        <td className={TD} />
                      </tr>
                    </tbody>
                  </table>
                </div>
              </>
            ) : invoices.length === 0 ? <NoMatch title="No invoices in this range" hint="Invoices you create from a deal are listed here by number." /> : (
              <>
                <div className="dd-scroll-x">
                  <table className="w-full min-w-[860px] border-collapse">
                    <thead><tr className="border-b border-hairline"><th className={TH}>Invoice</th><th className={TH}>Brand or client</th><th className={TH}>Sent</th><th className={cx(TH, "text-right")}>Fee</th><th className={cx(TH, "text-right")}>GST</th><th className={cx(TH, "text-right")}>Total</th><th className={TH}>Status</th></tr></thead>
                    <tbody>
                      {invoices.map((invoice) => {
                        const late = invoice.status === "issued" && Date.parse(invoice.dueAt) < Date.now();
                        const daysLate = late ? Math.max(0, -daysFrom(invoice.dueAt, Date.now(), timeZone)) : 0;
                        return (
                          <tr key={invoice.id} className="border-b border-hairline last:border-b-0">
                            <td className={cx(TD, "font-mono text-[12.5px] text-ink-2")}>{invoice.number}</td>
                            <td className={TD}><span className="flex items-center gap-2.5"><Avatar handle={invoice.handle} name={invoice.name ?? invoice.handle} size={28} /><span className="truncate text-[14px] font-semibold text-ink">{invoice.name ?? `@${invoice.handle}`}</span></span></td>
                            <td className={cx(TD, "whitespace-nowrap text-[13.5px] text-ink-2")}>{invoice.sentAt ? day(invoice.sentAt) : <span className="text-ink-3">Not sent yet</span>}</td>
                            <td className={cx(TD, "text-right tabular-nums text-ink")}>{money(invoice.subtotalMinor)}</td>
                            <td className={cx(TD, "text-right tabular-nums text-ink")}>{money(invoice.taxMinor)}</td>
                            <td className={cx(TD, "text-right font-semibold tabular-nums text-ink")}>{money(invoice.totalMinor)}</td>
                            <td className={TD}>
                              {invoice.status === "paid" ? <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-money-tint px-2.5 text-[12.5px] font-semibold text-recovered"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-recovered" />Paid{invoice.paidAt ? ` ${day(invoice.paidAt)}` : ""}</span>
                                : late ? <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-waiting-tint px-2.5 text-[12.5px] font-semibold text-waiting"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-waiting" />{daysLate} {daysLate === 1 ? "day" : "days"} late</span>
                                : invoice.status === "void" ? <span className="text-[13px] text-ink-3">Void</span>
                                : <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-money-tint px-2.5 text-[12.5px] font-semibold text-recovered"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-recovered" />{invoice.sentAt ? "Sent" : "Issued"} · due {day(invoice.dueAt)}</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <TabFoot
                  left={<span><b className="font-semibold text-ink">{invoices.length} {invoices.length === 1 ? "invoice" : "invoices"}</b> · {money(invoices.reduce((sum, item) => sum + item.subtotalMinor, 0))} fees + {money(invoices.reduce((sum, item) => sum + item.taxMinor, 0))} GST = <b className="font-semibold text-ink">{money(invoices.reduce((sum, item) => sum + item.totalMinor, 0))}</b></span>}
                  right="Paid invoices count in Earned on the day they were paid"
                />
              </>
            )}
        </div>
      </section>

      {data && data.gifts.length > 0 && (
        <section aria-labelledby="year-gifts" className="rounded-card bg-surface p-5 shadow-card">
          <h2 id="year-gifts" className="flex items-center gap-2 text-[15px] font-semibold text-ink"><Gift aria-hidden size={16} className="text-ink-3" />Gifted products <span className="font-normal text-ink-3">{name} · {data.gifts.length}</span></h2>
          <ul className="mt-3 divide-y divide-hairline">
            {data.gifts.map((gift) => (
              <li key={gift.dealId} className="flex items-center gap-3 py-2.5">
                <Avatar handle={gift.handle} name={gift.name ?? gift.handle} size={32} />
                <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold text-ink">{gift.name ?? `@${gift.handle}`}</span><span className="block truncate text-[12.5px] text-ink-3">{gift.title} · {day(gift.agreedAt)}</span></span>
                <span className="text-[13px] text-ink-3">Value not recorded</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[13px] text-ink-2">Not counted in Earned. A business giving you products worth more than ₹20,000 in a year may deduct TDS on them (section 194R). Ask your accountant.</p>
        </section>
      )}
      <p className="flex items-start gap-2 rounded-card bg-surface px-4 py-3 text-[13px] text-ink-2 shadow-card">
        <Info aria-hidden size={15} className="mt-0.5 shrink-0 text-ink-3" />
        <span><b className="font-semibold text-ink">Figures for your chartered accountant to check before you file.</b> DealDock adds up what you recorded; it doesn&apos;t file returns or give tax advice.</span>
      </p>
    </div>
  );
}

