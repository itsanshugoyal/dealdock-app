"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { dealTypeText } from "../../lib/format";
import { cx } from "../ui/cx";
import { DEAL_TYPE_FILL } from "../ui/label-chip";
import { Menu, type MenuItem } from "../ui/menu";
import { MoneyValue } from "../ui/money-value";
import { Avatar } from "../ui/sender";
import type { BrandRow, SaleRow } from "./model";
import { TD, TH } from "./revenue-tabs";

const PAGE = 25;

export function TypeDot({ type }: { type: SaleRow["entry"]["dealType"] }) {
  return <span className="inline-flex items-center gap-2 whitespace-nowrap text-[13.5px] text-ink"><span aria-hidden className={cx("h-2 w-2 shrink-0 rounded-full", DEAL_TYPE_FILL[type])} />{dealTypeText(type)}</span>;
}

/**
 * Sales (05): every sale in the month, newest first. Date, who paid (by name),
 * type, what it was for with the TDS the payer kept under it, the invoice and
 * the fee that arrived in green. Actions live in ⋯; 25 show, then "Show all".
 */
export function SalesTable({ rows, invoices, day, money, onOpen, menu, leaving }: {
  rows: SaleRow[];
  invoices: boolean;
  day: (at: number | string) => string;
  money: (minor: number) => string;
  onOpen: (row: SaleRow) => void;
  menu: (row: SaleRow) => MenuItem[];
  leaving: ReadonlySet<string>;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, PAGE);
  return (
    <>
      <div className="dd-scroll-x max-md:hidden">
        <table className="w-full min-w-[900px] border-collapse">
          <thead>
            <tr className="border-b border-hairline">
              <th className={TH}>Date</th>
              <th className={TH}>Brand or client</th>
              <th className={TH}>Type</th>
              <th className={TH}>For</th>
              {invoices && <th className={TH}>Invoice</th>}
              <th className={cx(TH, "text-right")}>Amount</th>
              <th className={TH}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.entry.id} data-testid="sale-row" onClick={() => onOpen(row)} className={cx("dd-row-press cursor-pointer border-b border-hairline last:border-b-0 hover:bg-inset/60", leaving.has(row.entry.id) && "dd-fold")}>
                <td className={cx(TD, "whitespace-nowrap text-[13.5px] text-ink")}>{day(row.entry.closedAt)}</td>
                <td className={TD}>
                  <button type="button" onClick={(event) => { event.stopPropagation(); onOpen(row); }} className="flex min-w-0 items-center gap-2.5 text-left">
                    <Avatar handle={row.entry.handle} name={row.name} channel={row.entry.threadId ? (row.entry.channel ?? "instagram") : null} size={32} />
                    <span className="truncate text-[14.5px] font-semibold text-ink">{row.name}</span>
                  </button>
                </td>
                <td className={TD}><TypeDot type={row.entry.dealType} /></td>
                <td className={cx(TD, "max-w-[320px]")}>
                  <p className="truncate text-[14px] text-ink">{row.title || <span className="text-ink-3">No note</span>}</p>
                  {row.entry.tdsMinor ? <p className="truncate text-[12.5px] text-ink-3">{money(row.entry.tdsMinor)} TDS kept by {row.name}</p> : null}
                </td>
                {invoices && <td className={TD}>{row.entry.invoiceNumber ? <span className="font-mono text-[12.5px] text-ink-2">{row.entry.invoiceNumber}</span> : <span className="text-[13px] text-ink-3">No invoice</span>}</td>}
                <td className={cx(TD, "text-right")}><MoneyValue minor={row.entry.amountMinor} mode="exact" kind="confirmed" className="text-[14.5px] font-semibold" /></td>
                <td className={cx(TD, "w-[1%]")} onClick={(event) => event.stopPropagation()}><Menu label={`More for ${row.name}'s sale`} items={menu(row)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-hairline md:hidden">
        {shown.map((row) => (
          <li key={row.entry.id} data-testid="sale-card">
            <button type="button" onClick={() => onOpen(row)} className={cx("flex w-full items-center gap-3 px-4 py-3 text-left", leaving.has(row.entry.id) && "dd-fold")}>
              <Avatar handle={row.entry.handle} name={row.name} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-ink">{row.name}</span>
                <span className="block truncate text-[12.5px] text-ink-3">{day(row.entry.closedAt)} · {dealTypeText(row.entry.dealType)}{row.title ? ` · ${row.title}` : ""}</span>
              </span>
              <MoneyValue minor={row.entry.amountMinor} mode="exact" kind="confirmed" className="text-[15px] font-semibold" />
            </button>
          </li>
        ))}
      </ul>
      {!all && rows.length > PAGE && (
        <div className="border-t border-hairline px-4 py-3 text-center"><button type="button" onClick={() => setAll(true)} className="text-[13.5px] font-semibold text-ink underline-offset-2 hover:underline">Show all {rows.length}</button></div>
      )}
    </>
  );
}

/**
 * Brands and clients (06): one row per payer, biggest first, with its share
 * of the month (adding up to 100) and Paid within, or "Not tracked" with why.
 */
export function BrandsTable({ rows, monthName, money, onOpen }: { rows: BrandRow[]; monthName: string; money: (minor: number) => string; onOpen: (row: BrandRow) => void }) {
  const top = rows[0]?.earnedMinor ?? 1;
  const within = (row: BrandRow) => row.paidWithin === null ? null : row.paidWithin === 0 ? "Same day" : `${row.paidWithin} ${row.paidWithin === 1 ? "day" : "days"}${row.rows.filter((item) => item.entry.daysToPay != null).length > 1 ? " on average" : ""}`;
  const why = (row: BrandRow) => `${row.name}'s ${row.sales === 1 ? "sale was" : "sales were"} recorded as already paid, so there's no date it was agreed or invoiced to count from.`;
  return (
    <>
      <div className="dd-scroll-x max-md:hidden">
        <table className="w-full min-w-[900px] border-collapse">
          <thead>
            <tr className="border-b border-hairline">
              <th className={TH}>Brand or client</th>
              <th className={TH}>Type</th>
              <th className={cx(TH, "text-right")}>Sales</th>
              <th className={cx(TH, "text-right")}>Earned</th>
              <th className={TH}>Share of {monthName}</th>
              <th className={cx(TH, "text-right")}>Paid within</th>
              <th className={TH}><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} data-testid="brand-row" onClick={() => onOpen(row)} className="dd-row-press cursor-pointer border-b border-hairline last:border-b-0 hover:bg-inset/60">
                <td className={TD}>
                  <button type="button" onClick={(event) => { event.stopPropagation(); onOpen(row); }} className="flex min-w-0 items-center gap-2.5 text-left">
                    <Avatar handle={row.handle} name={row.name} channel={row.channel} size={32} />
                    <span className="truncate text-[14.5px] font-semibold text-ink">{row.name}</span>
                  </button>
                </td>
                <td className={TD}><TypeDot type={row.dealType} /></td>
                <td className={cx(TD, "text-right text-[14px] tabular-nums text-ink")}>{row.sales}</td>
                <td className={cx(TD, "text-right")}><span className="text-[14.5px] font-semibold tabular-nums text-ink">{money(row.earnedMinor)}</span></td>
                <td className={cx(TD, "w-[260px]")}>
                  <span className="flex items-center gap-3">
                    <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-inset"><span className="dd-grow-x block h-full rounded-full bg-recovered/75" style={{ width: `${Math.max(2, (row.earnedMinor / top) * 100)}%` }} /></span>
                    <span className="w-9 text-right text-[12.5px] tabular-nums text-ink-3">{row.sharePct}%</span>
                  </span>
                </td>
                <td className={cx(TD, "whitespace-nowrap text-right text-[13.5px]")}>
                  {within(row) ?? <span className="text-ink-3" title={why(row)} aria-description={why(row)}>Not tracked</span>}
                </td>
                <td className={cx(TD, "w-[1%] text-ink-3")}><ChevronRight aria-hidden size={16} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-hairline md:hidden">
        {rows.map((row) => (
          <li key={row.key}>
            <button type="button" onClick={() => onOpen(row)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
              <Avatar handle={row.handle} name={row.name} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-ink">{row.name}</span>
                <span className="block truncate text-[12.5px] text-ink-3">{dealTypeText(row.dealType)} · {row.sales} {row.sales === 1 ? "sale" : "sales"} · {row.sharePct}%</span>
              </span>
              <span className="text-[15px] font-semibold tabular-nums text-ink">{money(row.earnedMinor)}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
