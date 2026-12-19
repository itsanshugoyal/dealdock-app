"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowUpRight, Check, FilePlus2, FileText, Mail, Pencil, Trash2 } from "lucide-react";
import { fiscalYearLabel, fiscalYearStartMonth, presetRange, type RevenueBrandRow } from "@dealdock/core";
import { historyWords } from "../../lib/deal-history";
import { dealTypeText } from "../../lib/format";
import { appStore, useDealHistory } from "../../lib/use-demo";
import type { MoneyContext } from "@dealdock/core";
import { Button, buttonClasses } from "../ui/button";
import { DockyMark } from "../docky";
import { MoneyValue } from "../ui/money-value";
import { Avatar } from "../ui/sender";
import { Sheet } from "../ui/sheet";
import { agoText, hintSource, type BrandRow, type OwedAction, type OwedRow, type SaleRow } from "./model";
import { OwedPill, owedSubLine, type OwedWords } from "./owed-table";
import { TypeDot } from "./sales-table";

export type SideSheetItem = { kind: "deal"; row: OwedRow } | { kind: "sale"; row: SaleRow } | { kind: "brand"; row: BrandRow };

const NEXT_TEXT: Record<OwedAction, string> = { mark_paid: "Mark paid", remind: "Remind", remind_again: "Remind again", create_invoice: "Create invoice", finish_invoice: "Finish invoice" };
const NEXT_ICON = { mark_paid: Check, remind: Mail, remind_again: Mail, create_invoice: FilePlus2, finish_invoice: FileText } as const;

/**
 * One side sheet, three kinds (07): an owed deal, a sale, a brand or client.
 * Its filled button is the next step: emerald Mark paid only when Docky backs
 * it, otherwise ink. ↑/↓ move between rows; Esc returns focus to the row.
 */
export function RevenueSideSheet({ item, onClose, onStep, words, money, flags, monthName, onAct, onEditSale, onDeleteSale, onOpenSale, currentMonth, account }: {
  item: SideSheetItem | null;
  onClose: () => void;
  /** ↑/↓: the previous or next row of the same list. */
  onStep: (delta: -1 | 1) => void;
  words: OwedWords;
  money: MoneyContext;
  flags: { invoices: boolean; dealsWorkspace: boolean; revenueReports: boolean };
  monthName: string;
  onAct: (row: OwedRow) => void;
  onEditSale: (row: SaleRow) => void;
  onDeleteSale: (row: SaleRow) => void;
  onOpenSale: (row: SaleRow) => void;
  currentMonth: string;
  account: string | undefined;
}) {
  const [shown, setShown] = useState(item);
  useEffect(() => { if (item) setShown(item); }, [item]);
  useEffect(() => {
    if (!item) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [role=menu]")) return;
      if (event.key === "ArrowDown") { event.preventDefault(); onStep(1); }
      if (event.key === "ArrowUp") { event.preventDefault(); onStep(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onStep]);
  const current = item ?? shown;
  const title = !current ? "" : current.kind === "deal" ? current.row.name : current.kind === "sale" ? current.row.name : current.row.name;
  return (
    <Sheet open={item !== null} onClose={onClose} placement="side" initialFocus="title" title={<span className="flex items-center gap-2.5">{current && <Avatar handle={current.kind === "deal" ? current.row.deal.counterpartyHandle : current.kind === "sale" ? current.row.entry.handle : current.row.handle} name={title} size={32} />}{title}</span>}
      description={current?.kind === "deal" ? current.row.deal.title : current?.kind === "sale" ? (current.row.title || dealTypeText(current.row.entry.dealType)) : current ? `${dealTypeText(current.row.dealType)} · ${current.row.sales} ${current.row.sales === 1 ? "sale" : "sales"} in ${monthName}` : undefined}
      footer={current?.kind === "deal" ? <DealFooter row={current.row} flags={flags} onAct={onAct} />
        : current?.kind === "sale" ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon={Pencil} onClick={() => onEditSale(current.row)}>Edit sale</Button>
            <Button variant="danger-ghost" icon={Trash2} onClick={() => onDeleteSale(current.row)}>Delete sale</Button>
          </div>
        ) : null}
    >
      {current?.kind === "deal" && <DealBody row={current.row} words={words} flags={flags} money={money} />}
      {current?.kind === "sale" && <SaleBody row={current.row} words={words} flags={flags} />}
      {current?.kind === "brand" && <BrandBody row={current.row} words={words} monthName={monthName} onOpenSale={onOpenSale} reports={flags.revenueReports} money={money} currentMonth={currentMonth} account={account} />}
    </Sheet>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-[13.5px] text-ink-3">{label}</dt>
      <dd className="text-right text-[14px] text-ink">{children}</dd>
    </div>
  );
}

function DealFooter({ row, flags, onAct }: { row: OwedRow; flags: { dealsWorkspace: boolean }; onAct: (row: OwedRow) => void }) {
  const Icon = NEXT_ICON[row.action];
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant={row.action === "mark_paid" && row.hint ? "money" : "primary"} icon={Icon} onClick={() => onAct(row)}>{NEXT_TEXT[row.action]}</Button>
      {row.deal.threadId && <Link href={`/thread/${row.deal.threadId}`} className={buttonClasses({ variant: "secondary" })}>Open conversation</Link>}
      {flags.dealsWorkspace && <Link href={`/deals/${row.deal.id}`} className={buttonClasses({ variant: "ghost" })}>Open deal<ArrowUpRight aria-hidden size={15} /></Link>}
    </div>
  );
}

function DealBody({ row, words, flags, money }: { row: OwedRow; words: OwedWords; flags: { invoices: boolean; dealsWorkspace: boolean }; money: MoneyContext }) {
  const history = useDealHistory(row.deal.id, flags.dealsWorkspace);
  const invoice = row.invoice;
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <OwedPill row={row} />
        <span className="text-right">
          <MoneyValue minor={row.owedMinor} mode="exact" className="block text-[22px] font-bold tracking-[-0.02em] text-ink" />
          <span className="text-[12.5px] text-ink-3">{row.status.partPaid ? "left, " : ""}{row.invoiced ? "with GST" : "fee"}</span>
        </span>
      </div>
      {row.hint && (
        <div className="flex gap-3 rounded-xl bg-brand-tint p-3.5">
          <DockyMark size={32} />
          <div className="min-w-0 text-[13.5px] text-ink-2">
            <p className="font-semibold text-ink">{row.hint.amountMinor !== null ? <><MoneyValue minor={row.hint.amountMinor} mode="exact" /> looks paid</> : "Looks paid"}{row.hint.tdsMinor ? <> + <MoneyValue minor={row.hint.tdsMinor} mode="exact" /> TDS</> : null}</p>
            <p className="mt-0.5">{hintSource(row.hint)}, {agoText(row.hint.at, words.now)}</p>
            <p className="mt-1.5 line-clamp-3 text-[12.5px] text-ink-3">&ldquo;{row.hint.excerpt}&rdquo;</p>
          </div>
        </div>
      )}
      <dl className="divide-y divide-hairline">
        <Fact label="Now">{owedSubLine(row, words)}</Fact>
        {flags.invoices && <Fact label="Invoice">{invoice?.number ? <span className="font-mono text-[13px]">{invoice.number}</span> : invoice ? "Draft" : "Not invoiced yet"}</Fact>}
        {invoice?.status === "issued" && <Fact label="Sent">{invoice.sentAt ? words.day(invoice.sentAt) : "Not sent yet"}</Fact>}
        <Fact label="Due">{row.dueAt ? <span className={row.status.kind === "late" ? "font-semibold text-waiting" : undefined}>{words.day(row.dueAt)}</span> : "No date yet"}</Fact>
        <Fact label="Agreed">{words.day(row.deal.agreedAt)} · <MoneyValue minor={row.deal.amountMinor} mode="exact" /> fee</Fact>
      </dl>
      {flags.dealsWorkspace && history.data && history.data.length > 0 && (
        <section>
          <h3 className="mb-2 text-[13px] font-semibold text-ink-3">History</h3>
          <ol className="space-y-2.5 border-l border-hairline pl-4">
            {history.data.slice(0, 8).map((entry) => {
              const text = historyWords(entry, { money, counterparty: row.name });
              return <li key={entry.id} className="text-[13.5px]"><p className="text-ink">{text.title}</p><p className="text-[12px] text-ink-3">{words.day(entry.at)}{text.detail ? ` · ${text.detail}` : ""}</p></li>;
            })}
          </ol>
        </section>
      )}
    </div>
  );
}

function SaleBody({ row, words, flags }: { row: SaleRow; words: OwedWords; flags: { invoices: boolean; dealsWorkspace: boolean } }) {
  const entry = row.entry;
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <TypeDot type={entry.dealType} />
        <MoneyValue minor={entry.amountMinor} mode="exact" kind="confirmed" className="text-[22px] font-bold tracking-[-0.02em]" />
      </div>
      <dl className="divide-y divide-hairline">
        <Fact label="Arrived">{words.day(entry.closedAt)}</Fact>
        <Fact label="For">{row.title || "No note"}</Fact>
        {flags.invoices && <Fact label="Invoice">{entry.invoiceNumber ? <span className="font-mono text-[13px]">{entry.invoiceNumber}</span> : "No invoice"}</Fact>}
        {entry.tdsMinor ? <Fact label="TDS they kept">{words.money(entry.tdsMinor)}</Fact> : null}
        <Fact label="Paid within">{entry.daysToPay == null ? "Not tracked" : entry.daysToPay === 0 ? "Same day" : `${entry.daysToPay} days`}</Fact>
      </dl>
      <div className="flex flex-wrap gap-2">
        {entry.threadId && <Link href={`/thread/${entry.threadId}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>Open conversation</Link>}
        {flags.dealsWorkspace && entry.dealId && <Link href={`/deals/${entry.dealId}`} className={buttonClasses({ variant: "ghost", size: "sm" })}>Open deal<ArrowUpRight aria-hidden size={14} /></Link>}
      </div>
    </div>
  );
}

function BrandBody({ row, words, monthName, onOpenSale, reports, money, currentMonth, account }: { row: BrandRow; words: OwedWords; monthName: string; onOpenSale: (row: SaleRow) => void; reports: boolean; money: MoneyContext; currentMonth: string; account: string | undefined }) {
  // Pinned 4: the year's figure only while Year and tax is on.
  const [year, setYear] = useState<{ label: string; brand: RevenueBrandRow | null } | null>(null);
  useEffect(() => {
    if (!reports) return;
    let live = true;
    const start = fiscalYearStartMonth(money.currency);
    const range = presetRange("this_fy", currentMonth, start);
    void appStore.loadRevenueReport(range, account).then((report) => {
      if (live) setYear({ label: fiscalYearLabel(range.from, start), brand: report.byBrand.find((brand) => brand.handle.toLowerCase() === row.handle.toLowerCase()) ?? null });
    }).catch(() => {});
    return () => { live = false; };
  }, [reports, row.handle, money.currency, currentMonth, account]);
  return (
    <div className="space-y-5">
      <dl className="divide-y divide-hairline">
        <Fact label={`Earned in ${monthName}`}><MoneyValue minor={row.earnedMinor} mode="exact" kind="confirmed" className="font-semibold" /> · {row.sharePct}%</Fact>
        {reports && year?.brand && <Fact label={`Earned in ${year.label}`}><MoneyValue minor={year.brand.earnedMinor} mode="exact" className="font-semibold" /> · {year.brand.saleCount} {year.brand.saleCount === 1 ? "sale" : "sales"}</Fact>}
        <Fact label="Paid within">{row.paidWithin === null ? "Not tracked" : row.paidWithin === 0 ? "Same day" : `${row.paidWithin} days`}</Fact>
      </dl>
      <section>
        <h3 className="mb-1 text-[13px] font-semibold text-ink-3">Sales in {monthName}</h3>
        <ul className="divide-y divide-hairline">
          {row.rows.map((sale) => (
            <li key={sale.entry.id}>
              <button type="button" onClick={() => onOpenSale(sale)} className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:bg-inset/60">
                <span className="min-w-0"><span className="block truncate text-[14px] text-ink">{sale.title || dealTypeText(sale.entry.dealType)}</span><span className="text-[12px] text-ink-3">{words.day(sale.entry.closedAt)}</span></span>
                <MoneyValue minor={sale.entry.amountMinor} mode="exact" kind="confirmed" className="text-[14px] font-semibold" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
