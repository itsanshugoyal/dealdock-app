"use client";

import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { isValidRange, presetOf, presetRange, rangeLabel, REPORT_PRESETS, type ReportPreset, type ReportRange, type RevenueReportDto } from "@dealdock/core";
import { atHandle, dealTypeText, formatDate, pluralize } from "../lib/format";
import { appStore, useApp } from "../lib/use-demo";
import { errorMessage } from "../lib/snapshot";
import { Group } from "./kit";
import { Bars } from "./ui/charts";
import { Button, IconButton } from "./ui/button";
import { cx } from "./ui/cx";
import { ErrorState, Skeleton } from "./ui/feedback";
import { formatMoney, MoneyValue } from "./ui/money-value";
import { toastAction } from "./ui/toast";

/** The brand table shows the top ten until asked for the rest. */
const BRANDS_SHOWN = 10;

const PRESET_TEXT: Record<ReportPreset, string> = { this_fy: "This year", last_fy: "Last year", q1: "Q1", q2: "Q2", q3: "Q3", q4: "Q4" };

/** Loads GET /ledger/report for a range (flag revenueReports), again whenever the account changes. */
function useRevenueReport(range: ReportRange | null, account: string | undefined) {
  const { epoch } = useApp();
  const [report, setReport] = useState<{ key: string; data: RevenueReportDto | null; error: string | null } | null>(null);
  const key = range ? `${range.from}:${range.to}:${account ?? ""}:${epoch}` : "";
  useEffect(() => {
    if (!range) return;
    let live = true;
    appStore.loadRevenueReport(range, account).then(
      (data) => { if (live) setReport({ key, data, error: null }); },
      (error: unknown) => { if (live) setReport({ key, data: null, error: errorMessage(error, "Your report didn't load.") }); },
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return report?.key === key ? report : null;
}

/**
 * Revenue › Year and tax (flag revenueReports): a financial year, a quarter
 * or any months; what was earned, from whom and how fast they paid; and the
 * GST and TDS figures to check with a chartered accountant.
 */
export function RevenueReport({ range, currentMonth, startMonth, account, creatorHandle, onRange }: {
  range: ReportRange;
  currentMonth: string;
  startMonth: number;
  account?: string;
  creatorHandle?: string | null;
  onRange: (range: ReportRange) => void;
}) {
  const { money, timezone } = useApp();
  const locale = money.locale ?? "en-IN";
  const report = useRevenueReport(range, account);
  const data = report?.data ?? null;
  const preset = presetOf(range, currentMonth, startMonth);
  const [custom, setCustom] = useState(preset === null);
  const [allBrands, setAllBrands] = useState(false);
  const monthName = (key: string, style: "long" | "short" = "short") => formatDate(`${key}-15T12:00:00Z`, locale, timezone, { month: style, year: style === "long" || key.slice(0, 4) !== currentMonth.slice(0, 4) ? "numeric" : undefined });
  const title = rangeLabel(range, startMonth) ?? (range.from === range.to ? monthName(range.from, "long") : `${monthName(range.from, "long")} – ${monthName(range.to, "long")}`);
  const exportCsv = () => {
    const query = new URLSearchParams({ from: range.from, to: range.to });
    if (account) query.set("igAccountId", account);
    void toastAction(() => appStore.download(`/ledger/report.csv?${query}`, `dealdock-revenue-${range.from}-to-${range.to}.csv`), { fallback: "Export failed." });
  };

  return (
    <div className="flex flex-col gap-4 px-4 md:gap-5 md:px-8">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
        <div className="dd-scroll-x flex min-w-0 gap-1.5" role="group" aria-label="Period">
          {REPORT_PRESETS.map((item) => (
            <button key={item} type="button" aria-pressed={!custom && preset === item} onClick={() => { setCustom(false); onRange(presetRange(item, currentMonth, startMonth)); }}
              className={cx("dd-press h-8 shrink-0 rounded-full px-3.5 text-label font-semibold", !custom && preset === item ? "bg-primary text-on-primary" : "bg-inset text-ink-2 hover:bg-fill")}>
              {PRESET_TEXT[item]}
            </button>
          ))}
          <button type="button" aria-pressed={custom || preset === null} onClick={() => setCustom(true)}
            className={cx("dd-press h-8 shrink-0 rounded-full px-3.5 text-label font-semibold", custom || preset === null ? "bg-primary text-on-primary" : "bg-inset text-ink-2 hover:bg-fill")}>
            Months…
          </button>
        </div>
        {(custom || preset === null) && <MonthRange range={range} onRange={onRange} />}
      </div>

      {report?.error && !data ? (
        <ErrorState thing="your report" reason={report.error} onRetry={() => onRange({ ...range })} />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <section aria-labelledby="report-total" className="flex flex-col rounded-[26px] bg-surface p-5 shadow-card md:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="report-total" className="text-label font-semibold text-ink-2">Earned · {title}{creatorHandle ? ` · @${creatorHandle}` : ""}</h2>
                {data ? <MoneyValue minor={data.earnedMinor} mode="exact" kind="confirmed" size="hero" className="mt-1 block font-semibold" /> : <Skeleton className="mt-2 h-10 w-48" />}
                {data ? <p className="mt-1 text-caption text-ink-3">{data.saleCount} {pluralize(data.saleCount, "sale")} you confirmed, by the month the money arrived</p> : null}
              </div>
              <Button size="sm" variant="secondary" icon={Download} disabled={!data} className="shrink-0 max-sm:hidden" onClick={exportCsv}>Export for your accountant</Button>
              <IconButton label="Export for your accountant" icon={Download} variant="secondary" disabled={!data} className="sm:hidden" onClick={exportCsv} />
            </div>
            {data ? (
              <Bars
                className="mt-5"
                dense
                label={`Confirmed revenue by month, ${title}`}
                data={data.byMonth.map((item) => ({
                  key: item.month,
                  label: formatDate(`${item.month}-15T12:00:00Z`, locale, timezone, { month: "short" }),
                  value: item.earnedMinor,
                  // Amounts above the bars fit a year; past that the chart only shows the shape.
                  top: item.earnedMinor && data.byMonth.length <= 12 ? <MoneyValue minor={item.earnedMinor} mode="compact" className="text-[11px] font-semibold text-ink-2" /> : null,
                  ariaLabel: `${monthName(item.month, "long")}: ${formatMoney(item.earnedMinor, null, "compact", money)}, ${item.saleCount} ${pluralize(item.saleCount, "sale")}`,
                }))}
              />
            ) : <Skeleton className="mt-5 h-40 w-full" />}
            {data && Object.keys(data.byType).length > 1 && (
              <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-1.5 border-t border-hairline pt-4">
                {Object.entries(data.byType).sort((a, b) => b[1] - a[1]).map(([type, value]) => (
                  <li key={type} className="flex items-center justify-between gap-2 text-[14px]">
                    <span className="text-ink-2">{dealTypeText(type as never)}</span>
                    <MoneyValue minor={value} className="font-semibold text-ink" />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="tax-title" className="flex flex-col rounded-[26px] bg-surface p-5 shadow-card md:p-6">
            <h2 id="tax-title" className="inline-flex items-center gap-2 text-heading text-ink"><FileText aria-hidden size={18} className="text-ink-3" />For your accountant</h2>
            <p className="mt-0.5 text-caption text-ink-3">From your invoices and the payments you marked. Check them with your chartered accountant before you file.</p>
            {data ? (
              <dl className="mt-4 flex flex-col divide-y divide-hairline">
                <TaxLine label="Invoiced, before tax" detail={`${data.tax.invoiceCount} ${pluralize(data.tax.invoiceCount, "invoice")} issued`} minor={data.tax.invoicedMinor} />
                <TaxLine label="GST charged on them" detail="Collected for the government, not revenue" minor={data.tax.taxChargedMinor} />
                <TaxLine label="TDS brands withheld" detail={data.tax.tdsCount ? `On ${data.tax.tdsCount} ${pluralize(data.tax.tdsCount, "payment")}: claim it against your tax` : "None recorded on these payments"} minor={data.tax.tdsMinor} />
              </dl>
            ) : <div className="mt-4 space-y-3">{[0, 1, 2].map((key) => <Skeleton key={key} className="h-10 w-full" />)}</div>}
            <p className="mt-auto pt-4 text-caption text-ink-3">Products you kept from barter deals aren&apos;t counted yet; they can carry TDS too (section 194R).</p>
          </section>

          <Group id="by-brand" title="By brand" description={data?.byBrand.length ? "Biggest first, with how long each took to pay from the invoice (or the deal)." : undefined} className="lg:col-span-2">
            {!data ? <div className="space-y-1 p-4">{[0, 1, 2].map((key) => <Skeleton key={key} className="h-10 w-full" />)}</div> : data.byBrand.length === 0 ? (
              <p className="px-5 py-8 text-center text-body text-ink-2">No confirmed sales in {title}.</p>
            ) : (
              <>
              <div className="dd-scroll-x" tabIndex={0} role="region" aria-label="Revenue by brand">
                <table className="w-full min-w-[340px] text-left text-[14px]">
                  <thead>
                    <tr className="border-b border-hairline text-caption text-ink-3">
                      <th scope="col" className="px-4 py-2.5 font-semibold">Brand</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">Sales</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">Earned</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">Pays in</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {(allBrands ? data.byBrand : data.byBrand.slice(0, BRANDS_SHOWN)).map((brand) => (
                      <tr key={`${brand.channel}:${brand.handle}`}>
                        <th scope="row" className="max-w-[260px] truncate py-2.5 pl-4 pr-2 font-semibold text-ink"><bdi>{brand.channel === "instagram" ? atHandle(brand.handle) : brand.handle}</bdi></th>
                        <td className="px-3 py-2.5 text-right text-ink-2">{brand.saleCount}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right"><MoneyValue minor={brand.earnedMinor} mode="exact" className="font-semibold text-ink" /></td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right text-ink-2">{brand.avgDaysToPay === null ? "—" : `${brand.avgDaysToPay} ${pluralize(brand.avgDaysToPay, "day")}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {data.byBrand.length > BRANDS_SHOWN && (
                <button type="button" aria-expanded={allBrands} onClick={() => setAllBrands((value) => !value)} className="dd-press w-full border-t border-hairline px-4 py-3 text-left text-label font-semibold text-brand hover:bg-inset">
                  {allBrands ? "Show the top 10" : `Show all ${data.byBrand.length} brands`}
                </button>
              )}
              </>
            )}
          </Group>
        </div>
      )}
    </div>
  );
}

function TaxLine({ label, detail, minor }: { label: string; detail: string; minor: number }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3 first:pt-0">
      <dt className="min-w-0">
        <span className="block text-[15px] font-semibold text-ink">{label}</span>
        <span className="block text-caption text-ink-3">{detail}</span>
      </dt>
      <dd><MoneyValue minor={minor} mode="exact" kind="neutral" className="text-[16px] font-semibold text-ink" /></dd>
    </div>
  );
}

/** Any months, two years at most: two month pickers that apply once both make a valid range. */
function MonthRange({ range, onRange }: { range: ReportRange; onRange: (range: ReportRange) => void }) {
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);
  const valid = isValidRange({ from, to });
  const apply = (next: { from: string; to: string }) => { if (isValidRange(next)) onRange(next); };
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-caption font-semibold text-ink-2">From
        <input type="month" className="dd-input h-9 w-40" value={from} onChange={(event) => { setFrom(event.target.value); apply({ from: event.target.value, to }); }} />
      </label>
      <label className="flex flex-col gap-1 text-caption font-semibold text-ink-2">To
        <input type="month" className="dd-input h-9 w-40" value={to} onChange={(event) => { setTo(event.target.value); apply({ from, to: event.target.value }); }} />
      </label>
      {!valid && <p role="alert" className="basis-full text-caption text-danger">Pick a start before the end, two years at most.</p>}
    </div>
  );
}
