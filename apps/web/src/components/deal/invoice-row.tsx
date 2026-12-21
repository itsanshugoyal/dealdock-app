"use client";

import { Ban, Check, Clock, Download, Eye, Pencil, Sparkles, Undo2, CircleDot, BellRing } from "lucide-react";
import type { InvoiceDto } from "@dealdock/core";
import type { InvoiceRowWords } from "../../lib/deal-words";
import { invoiceLinkItems } from "../../lib/invoice-link";
import { useFeature } from "../../lib/use-demo";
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

/** The number in mono, the words after it in the page's own type. */
function InvoiceSub({ text }: { text: string }) {
  const [number, ...rest] = text.split(" \u00b7 ");
  return <><span className="font-mono text-[11.5px]">{number}</span>{rest.length > 0 && ` \u00b7 ${rest.join(" \u00b7 ")}`}</>;
}

/**
 * One invoice (09 · B): its state as an icon, name and number, the state in words, the amount, then preview, download
 * and more. The state's colour means something: amber late, orange Docky's guess, emerald money in.
 */
export function InvoiceRow({ invoice, words, brand, onPreview, onMarkPaid, onReminder, onMarkReminded, onVoid, onUnpay }: {
  invoice: InvoiceDto;
  words: InvoiceRowWords;
  /** Who the link is for, in the toast. */
  brand: string;
  onPreview: () => void;
  onMarkPaid: () => void;
  onReminder: () => void;
  onMarkReminded: () => void;
  onVoid: () => void;
  onUnpay: () => void;
}) {
  const Icon = ICON[words.state];
  const links = useFeature("invoiceLinks");
  const unpaid = invoice.status === "issued";
  const items: MenuItem[] = [
    { label: "Preview", icon: Eye, onSelect: onPreview },
    ...(invoice.status !== "void" ? [{ label: "Download PDF", icon: Download, onSelect: () => void downloadInvoice(invoice) }] : []),
    ...(links ? invoiceLinkItems(invoice, brand) : []),
    ...(unpaid ? [
      { label: "Draft a reminder", icon: Pencil, onSelect: onReminder },
      { label: "Mark reminded", icon: BellRing, onSelect: onMarkReminded },
      { label: "Mark paid…", icon: Check, onSelect: onMarkPaid },
    ] : []),
    ...(invoice.status === "paid" && invoice.payments.length > 0 ? [{ label: "Mark unpaid", icon: Undo2, onSelect: onUnpay }] : []),
    ...(unpaid ? [{ label: invoice.paidGrossMinor > 0 ? "Void invoice (part paid: can't be voided)" : "Void invoice", icon: Ban, destructive: true, disabled: invoice.paidGrossMinor > 0, onSelect: onVoid }] : []),
  ];
  return (
    <li data-testid="invoice-row" data-state={words.state} className="flex flex-wrap items-center gap-x-3.5 gap-y-2 px-4 py-3 md:px-[18px]">
      <span aria-hidden className={cx("flex h-7 w-7 shrink-0 items-center justify-center rounded-full", ICON_BOX[words.state])}><Icon size={14} /></span>
      <div className="min-w-0 flex-1 basis-48">
        <p className={cx("text-[13.5px] font-[650] leading-5", words.struck ? "text-ink-3" : "text-ink")}>{words.title}</p>
        <p className="truncate text-[12px] leading-4 text-ink-3"><InvoiceSub text={words.sub} /></p>
      </div>
      <div className="flex min-w-0 flex-col items-start gap-[3px] sm:w-[200px]">
        {words.line && <p className={cx("text-[12.5px] leading-[18px]", words.state === "part_paid" ? "font-semibold text-ink" : "text-ink-2")}>{words.line}</p>}
        {words.chip && <span className={cx("inline-flex items-center gap-[5px] font-semibold", words.chip.tone === "docky" ? "h-5 rounded-md px-[7px] text-[11.5px]" : "h-[21px] rounded-full px-2 text-[11px]", CHIP[words.chip.tone])}>{words.chip.tone === "docky" && <Sparkles aria-hidden size={11} />}{words.chip.tone === "money" && <Check aria-hidden size={11} strokeWidth={3} />}{words.chip.tone === "waiting" && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-waiting" />}{words.chip.text}</span>}
        {words.note && <p className="text-[11.5px] leading-4 text-ink-3">{words.note}</p>}
        {words.nudge && <button type="button" onClick={onReminder} className="dd-press inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand hover:text-brand-strong"><Pencil aria-hidden size={12} />{words.nudge}</button>}
      </div>
      <MoneyValue minor={invoice.totalMinor} mode="exact" kind="neutral" className={cx("w-24 shrink-0 text-right text-[14.5px] font-bold", words.struck && "text-ink-3 line-through")} />
      <div className="flex shrink-0 items-center gap-1.5">
        <IconButton label={`Preview ${invoice.number}`} icon={Eye} variant="secondary" size="sm" onClick={onPreview} />
        {invoice.status !== "void" && <IconButton label={`Download ${invoice.number} as PDF`} icon={Download} variant="secondary" size="sm" onClick={() => void downloadInvoice(invoice)} />}
        <Menu label={`More actions for ${invoice.number}`} items={items} />
      </div>
    </li>
  );
}

