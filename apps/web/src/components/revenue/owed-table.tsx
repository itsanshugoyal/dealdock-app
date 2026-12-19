"use client";

import { Check, Clock3, FilePlus2, FileText, Mail } from "lucide-react";
import type { MenuItem } from "../ui/menu";
import { DockyMark } from "../docky";
import { cx } from "../ui/cx";
import { Menu } from "../ui/menu";
import { MoneyValue } from "../ui/money-value";
import { Avatar } from "../ui/sender";
import { Button } from "../ui/button";
import { agoText, daysAgo, hintSource, type OwedAction, type OwedRow } from "./model";
import { TD, TH } from "./revenue-tabs";

const ACTION_TEXT: Record<OwedAction, string> = { mark_paid: "Mark paid", remind: "Remind", remind_again: "Remind again", create_invoice: "Create invoice", finish_invoice: "Finish invoice" };
const ACTION_ICON = { mark_paid: Check, remind: Mail, remind_again: Mail, create_invoice: FilePlus2, finish_invoice: FileText } as const;

export interface OwedWords {
  /** "Thu 3 Dec" */
  day: (at: string | number) => string;
  money: (minor: number) => string;
  now: number;
  timezone: string;
}

/** The status pill (04 · C): Looks paid in brand orange with Docky; late amber, never red; sent pale green; the rest grey. */
export function OwedPill({ row }: { row: OwedRow }) {
  const kind = row.status.kind;
  if (kind === "looks_paid") {
    return (
      <span className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full bg-brand pl-0.5 pr-2.5 text-[12.5px] font-semibold text-on-brand">
        <DockyMark size={20} className="bg-on-brand/25" />Looks paid
      </span>
    );
  }
  const tone = kind === "late" ? "bg-waiting-tint text-waiting" : kind === "sent" ? "bg-money-tint text-recovered" : "bg-inset text-ink-2";
  return <span className={cx("inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-semibold", tone)}>{row.words}</span>;
}

/** The second line under "For": the one fact that explains the row (04 · B). */
export function owedSubLine(row: OwedRow, words: OwedWords): string {
  const { deal, invoice } = row;
  if (row.status.partPaid && row.paidMinor > 0) {
    const last = invoice?.payments.map((payment) => payment.paidAt).sort().at(-1);
    return `${words.money(row.paidMinor)} of ${words.money(row.totalMinor)} arrived${last ? ` ${words.day(last)}` : ""}`;
  }
  const advance = (deal.invoices ?? []).find((item) => item.kind === "advance" && item.status === "paid");
  if (invoice?.kind === "balance" && advance?.paidAt) return `Balance · ${words.money(advance.subtotalMinor)} advance paid ${words.day(advance.paidAt)}`;
  if (row.hint) return `${hintSource(row.hint)}, ${agoText(row.hint.at, words.now)}`;
  if (row.status.kind === "late" || row.status.kind === "due_today") {
    const at = invoice?.lastRemindedAt;
    if (!at) return "Not reminded yet";
    if ((invoice?.remindCount ?? 0) > 1) return `Reminded ${invoice!.remindCount} times · last ${words.day(at)}`;
    if (invoice?.lastRemindedVia === "copied") return `Reminder copied ${words.day(at)}`;
    const ago = daysAgo(at, words.now, words.timezone);
    return `Reminded ${words.day(at)} · ${ago === 0 ? "today" : ago === 1 ? "yesterday" : `${ago} days ago`}`;
  }
  if (row.status.kind === "not_sent") return "Send the link from the conversation, or Mark as sent in ⋯";
  if (row.status.kind === "draft") return "Draft · not numbered yet";
  const next = deal.terms.deliverables.filter((piece) => !piece.done && piece.dueAt).sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!))[0];
  if (next?.dueAt) return `${next.label} ${words.day(next.dueAt)}`;
  return deal.dealType === "brand" ? "Brand deal" : "";
}

/**
 * Owed to you (04): one row per deal in the rules' order. Only the first
 * looks-paid row's Mark paid is filled; every other action is outline. The
 * whole row opens its side sheet.
 */
export function OwedTable({ rows, invoices, words, onOpen, onAct, menu, leaving }: {
  rows: OwedRow[];
  invoices: boolean;
  words: OwedWords;
  onOpen: (row: OwedRow) => void;
  onAct: (row: OwedRow) => void;
  menu: (row: OwedRow) => MenuItem[];
  /** Rows just paid: held pale green, then folded (10 · A). */
  leaving: ReadonlyMap<string, string>;
}) {
  return (
    <div className="dd-scroll-x">
      <table className="w-full min-w-[960px] border-collapse">
        <thead>
          <tr className="border-b border-hairline">
            <th className={TH}>Brand or client</th>
            <th className={TH}>For</th>
            {invoices && <th className={TH}>Invoice</th>}
            <th className={TH}>Status</th>
            <th className={TH}>Due</th>
            <th className={cx(TH, "text-right")}>Amount</th>
            <th className={TH}><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const late = row.status.kind === "late";
            const paidNote = leaving.get(row.id);
            const Icon = ACTION_ICON[row.action];
            return (
              <tr
                key={row.id}
                data-testid="owed-row"
                onClick={() => onOpen(row)}
                className={cx("dd-row-press cursor-pointer border-b border-hairline last:border-b-0 hover:bg-inset/60", paidNote && "dd-paid-hold", paidNote === "folding" && "dd-fold")}
              >
                <td className={TD}>
                  <button type="button" onClick={(event) => { event.stopPropagation(); onOpen(row); }} className="flex min-w-0 items-center gap-2.5 text-left">
                    <Avatar handle={row.deal.counterpartyHandle} name={row.deal.counterpartyName} channel={row.deal.threadId ? row.deal.channel : null} size={32} />
                    <span className="truncate text-[14.5px] font-semibold text-ink">{row.name}</span>
                  </button>
                </td>
                <td className={cx(TD, "max-w-[300px]")}>
                  <p className="truncate text-[14px] text-ink">{row.deal.title}</p>
                  <p className="truncate text-[12.5px] text-ink-3">{paidNote && paidNote !== "folding" ? paidNote : owedSubLine(row, words)}</p>
                </td>
                {invoices && (
                  <td className={TD}>
                    {row.invoice?.status === "draft" ? <span className="text-[13px] text-ink-3">Draft</span>
                      : row.invoice?.number ? <span className="font-mono text-[12.5px] text-ink-2">{row.invoice.number}</span>
                      : <span className="text-[13px] text-ink-3">Not invoiced yet</span>}
                  </td>
                )}
                <td className={TD}>{paidNote ? <span className="inline-flex h-6 items-center gap-1 rounded-full bg-money-tint px-2.5 text-[12.5px] font-semibold text-recovered"><Check aria-hidden size={13} />Paid</span> : <OwedPill row={row} />}</td>
                <td className={cx(TD, "whitespace-nowrap text-[13.5px]", late ? "font-semibold text-waiting" : "text-ink-2")}>
                  {row.dueAt ? words.day(row.dueAt) : <span className="text-ink-3">{invoices ? "Set when you invoice" : "No date"}</span>}
                </td>
                <td className={cx(TD, "text-right")}>
                  <MoneyValue minor={row.owedMinor} mode="exact" className="text-[14.5px] font-semibold text-ink" />
                  <p className="text-[12px] text-ink-3">{row.status.partPaid ? (row.invoiced ? "left, with GST" : "left") : row.invoiced ? "with GST" : "fee"}</p>
                </td>
                <td className={cx(TD, "w-[1%] whitespace-nowrap")}>
                  <span className="flex items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
                    {!paidNote && (
                      <Button size="sm" variant={row.filled ? "money" : "secondary"} icon={Icon} aria-label={`${ACTION_TEXT[row.action]}: ${row.name}`} onClick={() => onAct(row)}>{ACTION_TEXT[row.action]}</Button>
                    )}
                    <Menu label={`More for ${row.name}`} items={menu(row)} />
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Phone rows (11 · B): name, one line, the amount and its kind, the status and one button. */
export function OwedCards({ rows, words, onOpen, onAct }: { rows: OwedRow[]; words: OwedWords; onOpen: (row: OwedRow) => void; onAct: (row: OwedRow) => void }) {
  return (
    <ul className="divide-y divide-hairline">
      {rows.map((row) => (
        <li key={row.id} data-testid="owed-card" className="flex flex-col gap-2 px-4 py-3" onClick={() => onOpen(row)}>
          <div className="flex items-start gap-2.5">
            <Avatar handle={row.deal.counterpartyHandle} name={row.deal.counterpartyName} size={32} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-ink">{row.name}</p>
              <p className="truncate text-[12.5px] text-ink-3">{row.deal.title}</p>
            </div>
            <div className="text-right">
              <MoneyValue minor={row.owedMinor} mode="exact" className="text-[15px] font-semibold text-ink" />
              <p className="text-[11.5px] text-ink-3">{row.invoiced ? "with GST" : "fee"}</p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pl-[42px]" onClick={(event) => event.stopPropagation()}>
            <span className="flex min-w-0 items-center gap-2"><OwedPill row={row} />{row.dueAt && <span className={cx("inline-flex items-center gap-1 text-[12px]", row.status.kind === "late" ? "text-waiting" : "text-ink-3")}><Clock3 aria-hidden size={12} />{words.day(row.dueAt)}</span>}</span>
            <Button size="sm" variant={row.filled ? "money" : "secondary"} aria-label={`${ACTION_TEXT[row.action]}: ${row.name}`} onClick={() => onAct(row)}>{ACTION_TEXT[row.action]}</Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
