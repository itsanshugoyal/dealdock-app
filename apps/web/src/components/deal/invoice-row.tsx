"use client";

import { Ban, Check, Clock, Download, Eye, Pencil, Sparkles, Undo2, CircleDot, BellRing } from "lucide-react";
import type { InvoiceDto } from "@dealdock/core";
import type { InvoiceRowWords } from "../../lib/deal-words";
import { downloadInvoice } from "../invoices";
import { IconButton } from "../ui/button";
import { cx } from "../ui/cx";
import { Menu, type MenuItem } from "../ui/menu";
import { MoneyValue } from "../ui/money-value";

const ICON = { issued: Clock, soon: Clock, late: Clock, looks_paid: Sparkles, part_paid: CircleDot, paid: Check, void: Ban } as const;
const ICON_BOX = {
  issued: "bg-inset text-ink-2", soon: "bg-inset text-ink-2", late: "bg-waiting-tint text-waiting", looks_paid: "bg-docky-tint text-docky-ink",
  part_paid: "bg-inset text-ink-2", paid: "bg-money-tint text-recovered", void: "bg-inset text-ink-3",
} as const;
const CHIP = { neutral: "bg-inset text-ink-2", waiting: "bg-waiting-tint text-waiting", money: "bg-money-tint text-recovered", docky: "bg-docky-tint text-docky-ink" } as const;

/**
 * One invoice (09 · B): its state as an icon, name and number, the state in words, the amount, then preview, download
 * and more. The state's colour means something: amber late, orange Docky's guess, emerald money in.
 */
export function InvoiceRow({ invoice, words, onPreview, onMarkPaid, onReminder, onMarkReminded, onVoid, onUnpay }: {
  invoice: InvoiceDto;
  words: InvoiceRowWords;
  onPreview: () => void;
  onMarkPaid: () => void;
  onReminder: () => void;
  onMarkReminded: () => void;
  onVoid: () => void;
  onUnpay: () => void;
}) {
  const Icon = ICON[words.state];
  const unpaid = invoice.status === "issued";
  const items: MenuItem[] = [
    { label: "Preview", icon: Eye, onSelect: onPreview },
    ...(invoice.status !== "void" ? [{ label: "Download PDF", icon: Download, onSelect: () => void downloadInvoice(invoice) }] : []),
    ...(unpaid ? [
      { label: "Draft a reminder", icon: Pencil, onSelect: onReminder },
      { label: "Mark reminded", icon: BellRing, onSelect: onMarkReminded },
      { label: "Mark paid…", icon: Check, onSelect: onMarkPaid },
    ] : []),
    ...(invoice.status === "paid" && invoice.payments.length > 0 ? [{ label: "Mark unpaid", icon: Undo2, onSelect: onUnpay }] : []),
    ...(unpaid ? [{ label: invoice.paidGrossMinor > 0 ? "Void invoice (part paid: can't be voided)" : "Void invoice", icon: Ban, destructive: true, disabled: invoice.paidGrossMinor > 0, onSelect: onVoid }] : []),
  ];
  return (
    <li data-testid="invoice-row" data-state={words.state} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 md:px-5">
      <span aria-hidden className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", ICON_BOX[words.state])}><Icon size={18} /></span>
      <div className="min-w-0 flex-1 basis-48">
        <p className={cx("text-[15px] font-semibold", words.struck ? "text-ink-3" : "text-ink")}>{words.title}</p>
        <p className="truncate font-mono text-[12.5px] text-ink-3">{words.sub}</p>
      </div>
      <div className="flex min-w-0 flex-col items-start gap-0.5 sm:items-end sm:text-right">
        {words.line && <p className={cx("text-[14px]", words.state === "part_paid" ? "font-semibold text-ink" : "text-ink-2")}>{words.line}</p>}
        {words.chip && <span className={cx("inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-caption font-semibold", CHIP[words.chip.tone])}>{words.chip.tone === "waiting" && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-waiting" />}{words.chip.text}</span>}
        {words.note && <p className="text-caption text-ink-3">{words.note}</p>}
        {words.nudge && <button type="button" onClick={onReminder} className="dd-press inline-flex items-center gap-1 text-[13px] font-semibold text-waiting hover:underline"><Pencil aria-hidden size={12} />{words.nudge}</button>}
      </div>
      <MoneyValue minor={invoice.totalMinor} mode="exact" kind="neutral" className={cx("w-24 shrink-0 text-right text-[16px] font-semibold", words.struck && "text-ink-3 line-through")} />
      <div className="flex shrink-0 items-center gap-1.5">
        <IconButton label={`Preview ${invoice.number}`} icon={Eye} variant="secondary" size="sm" onClick={onPreview} />
        {invoice.status !== "void" && <IconButton label={`Download ${invoice.number} as PDF`} icon={Download} variant="secondary" size="sm" onClick={() => void downloadInvoice(invoice)} />}
        <Menu label={`More actions for ${invoice.number}`} items={items} />
      </div>
    </li>
  );
}

