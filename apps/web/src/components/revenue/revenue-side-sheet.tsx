"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, Bell, Check, CheckCheck, CircleCheck, FilePen, FilePlus2, Info, Mail, MessageCircle, Pencil } from "lucide-react";
import { DEFAULT_GST_PERCENT, REMIND_AGAIN_DAYS, defaultInvoiceDueAt, fiscalYearLabel, fiscalYearStartMonth, invoicePaidGrossMinor, invoiceShareMinor, orgDayIndex, partRevenueMinor, presetRange, reminderTone, type Channel, type DealDto, type InvoiceDto, type MoneyContext, type RevenueBrandRow } from "@dealdock/core";
import { dealTypeText } from "../../lib/format";
import { appStore } from "../../lib/use-demo";
import { DockyMark } from "../docky";
import { Button, buttonClasses } from "../ui/button";
import { FIGURE_LABEL } from "../ui/card-head";
import { cx } from "../ui/cx";
import { Menu, type MenuItem } from "../ui/menu";
import { MoneyValue } from "../ui/money-value";
import { Avatar } from "../ui/sender";
import { Sheet } from "../ui/sheet";
import { agoText, type BrandRow, type OwedAction, type OwedRow, type SaleRow } from "./model";
import { OwedPill, type OwedWords } from "./owed-table";
import { TypeDot } from "./sales-table";

export type SideSheetItem = { kind: "deal"; row: OwedRow } | { kind: "sale"; row: SaleRow; deal: DealDto | null } | { kind: "brand"; row: BrandRow; owed: OwedRow[]; /** "FY 2026\u201327": opened from Year and tax, whose figures it repeats; null on By month. */ range: string | null };

const NEXT_TEXT: Record<OwedAction, string> = { mark_paid: "Mark paid", remind: "Remind", remind_again: "Remind again", create_invoice: "Create invoice", finish_invoice: "Finish invoice" };
const NEXT_ICON = { mark_paid: Check, remind: Bell, remind_again: Bell, create_invoice: FilePlus2, finish_invoice: FilePen } as const;
const PILL = "inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-semibold";
const days = (count: number) => `${count} ${count === 1 ? "day" : "days"}`;

interface SheetFlags { invoices: boolean; dealsWorkspace: boolean; revenueReports: boolean }

/**
 * One side sheet, three kinds (07): an owed deal, a sale, a brand or client.
 * Every sum is worked out where it shows. Its filled button is the next step:
 * emerald Mark paid only when Docky backs it, otherwise ink, and none on a
 * sale. ↑/↓ move between rows; Esc returns focus to the row.
 */
export function RevenueSideSheet({ item, onClose, onStep, words, money, flags, monthName, monthLabel, online, earnedOn, onAct, onMarkPaid, onNotPayment, menu, saleMenu, onEditSale, onOpenSale, onOpenDeal, currentMonth, account }: {
  item: SideSheetItem | null;
  onClose: () => void;
  /** ↑/↓: the previous or next row of the same list. */
  onStep: (delta: -1 | 1) => void;
  words: OwedWords;
  money: MoneyContext;
  flags: SheetFlags;
  /** "December" */
  monthName: string;
  /** "December 2026": the month a sale counts in. */
  monthLabel: (at: number | string) => string;
  online: boolean;
  /** What a deal has already added to the month on screen. */
  earnedOn: (dealId: string) => number;
  onAct: (row: OwedRow) => void;
  onMarkPaid: (row: OwedRow) => void;
  onNotPayment: (row: OwedRow) => void;
  /** The row's ⋯, without what the footer already has. */
  menu: (row: OwedRow) => MenuItem[];
  saleMenu: (row: SaleRow) => MenuItem[];
  onEditSale: (row: SaleRow) => void;
  onOpenSale: (row: SaleRow) => void;
  onOpenDeal: (row: OwedRow) => void;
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
  if (!current) return <Sheet open={false} onClose={onClose} placement="side" title="Revenue"><span /></Sheet>;
  const name = current.row.name;
  const actions = current.kind === "deal" ? menu(current.row) : current.kind === "sale" ? saleMenu(current.row) : [];
  const shared = {
    open: item !== null, onClose, placement: "side" as const, initialFocus: "title" as const, title: name,
    actions: actions.length > 0 ? <Menu label={`More for ${name}`} items={actions} /> : undefined,
  };
  if (current.kind === "deal") {
    const { row } = current;
    const open = openInvoices(row);
    return (
      <Sheet
        {...shared}
        lead={<Avatar handle={row.deal.counterpartyHandle} name={name} channel={row.deal.threadId ? row.deal.channel : null} size={40} />}
        description={`${row.deal.title} · ${agreedWhere(row.deal.threadId, row.deal.channel)}`}
        chips={<>
          <OwedPill row={row} />
          {open.length > 1 ? <Plain>{open.length} invoices</Plain>
            : row.invoice?.number ? <Plain>{row.invoice.kind === "full" ? "" : `${kindName(row.invoice)} · `}{row.invoice.number}</Plain>
            : row.status.kind === "agreed" ? <TypeDot type={row.deal.dealType} /> : null}
        </>}
        footer={<DealFooter row={row} flags={flags} online={online} onAct={onAct} onMarkPaid={onMarkPaid} onNotPayment={onNotPayment} />}
      >
        <DealBody row={row} words={words} flags={flags} monthName={monthName} earnedMinor={earnedOn(row.deal.id)} online={online} />
      </Sheet>
    );
  }
  if (current.kind === "sale") {
    const { row, deal } = current;
    const entry = row.entry;
    const channel = entry.threadId ? (entry.channel ?? "instagram") : null;
    return (
      <Sheet
        {...shared}
        lead={<Avatar handle={entry.handle} name={name} channel={channel} size={40} />}
        description={[row.title || dealTypeText(entry.dealType), entry.dealId || entry.threadId ? agreedWhere(entry.threadId, channel) : "recorded by hand"].join(" · ")}
        chips={<><span className={cx(PILL, "bg-money-tint text-recovered")}><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />Paid {words.day(entry.closedAt)}</span><TypeDot type={entry.dealType} /></>}
        footer={<Foot link={flags.dealsWorkspace && entry.dealId ? { href: `/deals/${entry.dealId}`, text: "Open deal" } : null}>
          <Button variant="secondary" icon={Pencil} disabled={!online} onClick={() => onEditSale(row)}>Edit sale</Button>
          <OpenConversation threadId={entry.threadId} channel={channel} />
        </Foot>}
      >
        <SaleBody row={row} deal={deal} words={words} flags={flags} monthLabel={monthLabel} online={online} />
      </Sheet>
    );
  }
  const { row, owed } = current;
  const first = owed[0] ?? null;
  const threadId = first?.deal.threadId ?? row.rows.find((sale) => sale.entry.threadId)?.entry.threadId ?? null;
  return (
    <Sheet
      {...shared}
      lead={<Avatar handle={row.handle} name={name} channel={row.channel} size={40} />}
      description={[row.channel !== "email" && row.channel !== null && row.handle.toLowerCase() !== name.toLowerCase() ? `@${row.handle.replace(/^@/, "")}` : row.channel === "email" ? row.handle : null, dealTypeText(row.dealType)].filter(Boolean).join(" · ")}
      footer={first || threadId ? (
        <Foot link={null}>
          {first && <StepButton row={first} online={online} onAct={onAct} />}
          <OpenConversation threadId={threadId} channel={row.channel} />
        </Foot>
      ) : null}
    >
      <BrandBody row={row} owed={owed} range={current.range} words={words} monthName={monthName} onOpenSale={onOpenSale} onOpenDeal={onOpenDeal} reports={flags.revenueReports} invoices={flags.invoices} money={money} currentMonth={currentMonth} account={account} />
    </Sheet>
  );
}

/** "agreed in the DMs" · "agreed by email" · "agreed outside DealDock". */
function agreedWhere(threadId: string | null, channel: Channel | null | undefined): string {
  return !threadId ? "agreed outside DealDock" : channel === "email" ? "agreed by email" : "agreed in the DMs";
}

const openInvoices = (row: OwedRow) => (row.deal.invoices ?? []).filter((invoice) => invoice.status === "issued").sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
const kindName = (invoice: InvoiceDto) => invoice.kind === "advance" ? "Advance" : invoice.kind === "balance" ? "Balance" : "Invoice";

function Plain({ children }: { children: ReactNode }) {
  return <span className={cx(PILL, "bg-inset text-ink-2")}>{children}</span>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section><h3 className={cx(FIGURE_LABEL, "mb-0.5")}>{title}</h3>{children}</section>;
}

function Facts({ children }: { children: ReactNode }) {
  return <dl className="divide-y divide-hairline">{children}</dl>;
}

function Fact({ label, sub, strong = false, quiet = false, children }: { label: ReactNode; sub?: ReactNode; strong?: boolean; quiet?: boolean; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-[9px]">
      <dt className={cx("min-w-0 text-[14px]", strong ? "font-semibold text-ink" : "text-ink-2")}>{label}{sub && <span className="mt-0.5 block text-[12.5px] leading-[18px] text-ink-3">{sub}</span>}</dt>
      <dd className={cx("text-right text-[14px] tabular-nums", quiet ? "text-ink-3" : "font-semibold text-ink")}>{children}</dd>
    </div>
  );
}

const Small = ({ children }: { children: ReactNode }) => <span className="text-[12.5px] font-medium text-ink-3">{children}</span>;

function Note({ children }: { children: ReactNode }) {
  return <p className="flex gap-2 text-[13px] leading-[19px] text-ink-2"><Info aria-hidden size={15} className="mt-0.5 shrink-0 text-ink-3" /><span>{children}</span></p>;
}

function Foot({ children, link }: { children: ReactNode; link: { href: string; text: string } | null }) {
  return (
    <div data-foot-row className="flex w-full flex-wrap items-center gap-2">
      {children}
      {link && <Link data-foot-link href={link.href} className="dd-press ml-auto inline-flex h-9 items-center gap-1 rounded-md text-[13.5px] font-semibold text-docky-ink hover:underline">{link.text}<ArrowRight aria-hidden size={14} /></Link>}
    </div>
  );
}

function OpenConversation({ threadId, channel }: { threadId: string | null; channel: Channel | null | undefined }) {
  if (!threadId) return null;
  const Icon = channel === "email" ? Mail : MessageCircle;
  return <Link href={`/thread/${threadId}`} className={buttonClasses({ variant: "secondary" })}><Icon aria-hidden size={16} />Open conversation</Link>;
}

function StepButton({ row, online, onAct }: { row: OwedRow; online: boolean; onAct: (row: OwedRow) => void }) {
  const backed = row.action === "mark_paid" && row.hint !== null;
  return <Button variant={backed ? "money" : "primary"} icon={backed ? CheckCheck : NEXT_ICON[row.action]} disabled={!online} onClick={() => onAct(row)}>{row.action === "mark_paid" && row.status.partPaid ? "Mark the rest paid" : NEXT_TEXT[row.action]}</Button>;
}

function DealFooter({ row, flags, online, onAct, onMarkPaid, onNotPayment }: { row: OwedRow; flags: SheetFlags; online: boolean; onAct: (row: OwedRow) => void; onMarkPaid: (row: OwedRow) => void; onNotPayment: (row: OwedRow) => void }) {
  const reminding = row.action === "remind" || row.action === "remind_again";
  return (
    <Foot link={flags.dealsWorkspace ? { href: `/deals/${row.deal.id}`, text: "Open deal" } : null}>
      <StepButton row={row} online={online} onAct={onAct} />
      {row.hint ? <Button variant="ghost" disabled={!online} onClick={() => onNotPayment(row)}>Not a payment</Button>
        : reminding ? <Button variant="secondary" icon={Check} disabled={!online} onClick={() => onMarkPaid(row)}>Mark paid</Button>
        : <OpenConversation threadId={row.deal.threadId} channel={row.deal.channel} />}
    </Foot>
  );
}

function Offline() {
  return <p role="status" className="rounded-[10px] bg-inset px-3 py-2 text-[13px] text-ink-2">You&apos;re offline. Changes wait until you&apos;re back.</p>;
}

/** What Docky read, its words, and the sum that matches. Only when Docky found something. */
function DockyCard({ row, words }: { row: OwedRow; words: OwedWords }) {
  const hint = row.hint!;
  const read = hint.threadId === null ? "a bank email" : hint.sameThread ? "their message" : "a message";
  const matches = hint.amountMinor !== null && hint.amountMinor + (hint.tdsMinor ?? 0) === row.owedMinor;
  return (
    <div className="dd-find rounded-[14px] p-3.5">
      <div className="flex items-start gap-2.5">
        <DockyMark size={32} />
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-ink"><MoneyValue minor={matches ? row.owedMinor : hint.amountMinor ?? row.owedMinor} mode="exact" /> looks paid</p>
          <p className="text-[12.5px] text-ink-2">Docky read {read}, {agoText(hint.at, words.now)}</p>
        </div>
      </div>
      <p className="mt-2.5 rounded-[10px] bg-surface px-3 py-2 text-[12.5px] leading-[18px] text-ink-2 shadow-[inset_0_0_0_1px_var(--dd-hairline)]">&ldquo;{hint.excerpt}&rdquo;</p>
      {matches && (
        <p className="mt-2.5 flex items-center gap-1.5 text-[12.5px] font-medium text-ink-2"><CircleCheck aria-hidden size={14} className="shrink-0" />{words.money(hint.amountMinor!)}{hint.tdsMinor ? ` + ${words.money(hint.tdsMinor)} TDS` : ""} = {row.invoiced ? "this invoice" : "the fee"}</p>
      )}
    </div>
  );
}

function dueWords(dueAt: string, words: OwedWords): { text: string; late: boolean } {
  const off = orgDayIndex(words.now, words.timezone) - orgDayIndex(dueAt, words.timezone);
  return { late: off > 0, text: `${words.day(dueAt)}${off > 0 ? ` · ${days(off)} ago` : off === 0 ? " · today" : ""}` };
}

/** Fee + GST = the invoice, when it went and when it's due (07 · A3); what arrived and what's left once part is in (C1). */
function ThisInvoice({ invoice, words, title }: { invoice: InvoiceDto; words: OwedWords; title: string }) {
  const due = dueWords(invoice.dueAt, words);
  const gross = invoicePaidGrossMinor(invoice);
  const taxes = invoice.taxes.length > 1 && invoice.taxes.every((tax) => /gst/i.test(tax.kind))
    ? [{ label: `GST ${invoice.taxes.reduce((sum, tax) => sum + tax.ratePercent, 0)}%`, amountMinor: invoice.taxMinor }]
    : invoice.taxes.map((tax) => ({ label: tax.kind === "igst" ? `GST ${tax.ratePercent}%` : tax.label, amountMinor: tax.amountMinor }));
  return (
    <Section title={title}>
      <Facts>
        {gross === 0 && <><Fact label="Fee">{words.money(invoice.subtotalMinor)}</Fact>{taxes.map((tax) => <Fact key={tax.label} label={tax.label}>{words.money(tax.amountMinor)}</Fact>)}</>}
        <Fact label="Invoice total" strong>{words.money(invoice.totalMinor)}</Fact>
        {invoice.payments.map((payment) => {
          const paid = payment.receivedMinor + (payment.tdsMinor ?? 0);
          return <Fact key={payment.id} label={`Arrived ${words.day(payment.paidAt)}`} sub={<>{words.money(payment.revenueMinor)} of the fee is in your sales{payment.tdsMinor ? ` · ${words.money(payment.tdsMinor)} TDS kept` : ""}</>}><span className="text-recovered">{words.money(paid)}</span></Fact>;
        })}
        {gross > 0 && <Fact label="Still owed" strong>{words.money(invoice.totalMinor - gross)} <Small>{invoice.taxMinor > 0 ? "with GST" : "left"}</Small></Fact>}
        {invoice.status === "issued" && <Fact label="Sent" quiet={!invoice.sentAt}>{invoice.sentAt ? words.day(invoice.sentAt) : "Not sent yet"}</Fact>}
        {invoice.status === "issued" && <Fact label="Due"><span className={due.late ? "text-waiting" : undefined}>{due.text}</span></Fact>}
      </Facts>
    </Section>
  );
}

function DealBody({ row, words, flags, monthName, earnedMinor, online }: { row: OwedRow; words: OwedWords; flags: SheetFlags; monthName: string; earnedMinor: number; online: boolean }) {
  const { deal } = row;
  const all = flags.invoices ? (deal.invoices ?? []).filter((invoice) => invoice.status !== "void" && invoice.status !== "draft") : [];
  const open = flags.invoices ? openInvoices(row) : [];
  const invoice = flags.invoices ? row.invoice : null;
  const next = deal.terms.deliverables.filter((piece) => !piece.done && piece.dueAt).sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!))[0];
  const late = row.status.kind === "late" || row.status.kind === "due_today";
  const part = invoice ? invoicePaidGrossMinor(invoice) > 0 : false;
  return (
    <div className="space-y-5">
      {!online && <Offline />}
      {row.hint && <DockyCard row={row} words={words} />}
      {open.length > 1 ? (
        <>
          <Section title="Open invoices">
            <Facts>
              {open.map((item) => {
                const due = dueWords(item.dueAt, words);
                return <Fact key={item.id} label={`${kindName(item)}${item.number ? ` · ${item.number}` : ""}`} sub={<>due {words.day(item.dueAt)}{due.late && <span className="font-semibold text-waiting"> · {days(orgDayIndex(words.now, words.timezone) - orgDayIndex(item.dueAt, words.timezone))} late</span>}</>}>{words.money(item.totalMinor - invoicePaidGrossMinor(item))}</Fact>;
              })}
              <Fact label="Owed in all" strong>{words.money(row.owedMinor)}</Fact>
            </Facts>
          </Section>
          <Note>One row in Owed, with the most urgent status on it. A reminder is about the invoice due first.</Note>
        </>
      ) : invoice ? <ThisInvoice invoice={invoice} words={words} title={invoice.status === "draft" ? "The draft invoice" : "This invoice"} /> : null}
      {part && <Note>A payment restarts the reminder clock: Remind again comes back {days(REMIND_AGAIN_DAYS)} after it.</Note>}
      {invoice?.status === "draft" && <Note>It has no number yet. Finish invoice gives it the next one, so your numbers never skip.</Note>}
      {late && invoice && (
        <Section title="Reminders">
          <p className="pt-1.5 text-[13.5px] leading-5 text-ink-2">{reminderWords(row, words)}</p>
        </Section>
      )}
      {all.length > 1 || (part && all.length > 0) ? (
        <Section title="The whole deal">
          <Facts>
            <Fact label="Fee agreed">{words.money(deal.amountMinor)}</Fact>
            {all.map((item) => {
              const paid = item.status === "paid";
              const tds = item.payments.reduce((sum, payment) => sum + (payment.tdsMinor ?? 0), 0) || item.tdsMinor || 0;
              return <Fact key={item.id} label={`${kindName(item)}${item.number ? ` · ${item.number}` : ""}`} sub={paid && item.paidAt ? `paid ${words.day(item.paidAt)}${tds ? `, ${words.money(tds)} TDS` : ""}` : row.hint && item.id === invoice?.id ? "looks paid" : `due ${words.day(item.dueAt)}`}><span className={paid ? "text-recovered" : undefined}>{words.money(item.subtotalMinor)}</span></Fact>;
            })}
            {(earnedMinor > 0 || row.hint) && <Fact label={`In ${monthName}'s revenue`}>{words.money(earnedMinor)}{row.hint && invoice ? <Small> + {words.money(invoice.subtotalMinor - partRevenueMinor(invoicePaidGrossMinor(invoice), invoice))} when marked paid</Small> : null}</Fact>}
          </Facts>
        </Section>
      ) : (
        <Section title="The deal">
          <Facts>
            <Fact label="Fee agreed">{words.money(deal.amountMinor)}{!invoice && flags.invoices ? <Small> before GST</Small> : null}</Fact>
            <Fact label="Agreed">{words.day(deal.agreedAt)}</Fact>
            {next?.dueAt && <Fact label={next.label}>{words.day(next.dueAt)}</Fact>}
            {!invoice && (deal.terms.paymentDays ? <Fact label="Pay within">{days(deal.terms.paymentDays)}{flags.invoices ? " of the invoice" : ""}</Fact> : deal.dueAt ? <Fact label="Due">{dueWords(deal.dueAt, words).text}</Fact> : null)}
          </Facts>
        </Section>
      )}
      {!invoice && flags.invoices && (
        <Section title="Invoice"><p className="pt-1.5 text-[13.5px] leading-5 text-ink-2">Not invoiced yet. Create invoice fills in {row.name} and {deal.terms.advancePercent ? `the ${deal.terms.advancePercent}% advance, ${words.money(invoiceShareMinor("advance", { amountMinor: deal.amountMinor, advancePercent: deal.terms.advancePercent }, 0))}` : words.money(deal.amountMinor)}{inIndia(words) ? `, with ${DEFAULT_GST_PERCENT}% GST if you charge it` : ""}{deal.terms.advancePercent ? "" : `, due ${invoiceDue(deal, words)}`}.</p></Section>
      )}
      {!flags.invoices && <Note>Mark paid records the fee as a sale in {monthName}.</Note>}
    </div>
  );
}

const inIndia = (words: OwedWords) => words.timezone === "Asia/Kolkata" || words.timezone === "Asia/Calcutta";

function invoiceDue(deal: DealDto, words: OwedWords): string {
  return deal.terms.paymentDays ? `${days(deal.terms.paymentDays)} after you issue it` : words.day(defaultInvoiceDueAt("full", { dueAt: deal.dueAt, paymentDays: null }, new Date(words.now)));
}

const TONE_WORDS = { gentle: "gentle", firm: "firm", final: "final" } as const;

function reminderWords(row: OwedRow, words: OwedWords): string {
  const invoice = row.invoice!;
  const off = Math.max(0, orgDayIndex(words.now, words.timezone) - orgDayIndex(invoice.dueAt, words.timezone));
  const ready = `A ${TONE_WORDS[off > 0 ? reminderTone(off) : "gentle"]} reminder is ready: it names the invoice, the amount and the due date.`;
  if (!invoice.lastRemindedAt) return `Not reminded yet. ${ready}`;
  const times = invoice.remindCount > 1 ? `Reminded ${invoice.remindCount} times, last on ${words.day(invoice.lastRemindedAt)}` : `Reminded ${words.day(invoice.lastRemindedAt)}`;
  return row.action === "remind_again" ? `${times}. ${ready}` : `${times}. Give them ${REMIND_AGAIN_DAYS} days before the next one.`;
}

function SaleBody({ row, deal, words, flags, monthLabel, online }: { row: SaleRow; deal: DealDto | null; words: OwedWords; flags: SheetFlags; monthLabel: (at: number | string) => string; online: boolean }) {
  const entry = row.entry;
  return (
    <div className="space-y-5">
      {!online && <Offline />}
      <Section title="The sale">
        <Facts>
          <Fact label="Arrived">{words.day(entry.closedAt)}</Fact>
          <Fact label="Amount"><MoneyValue minor={entry.amountMinor} mode="exact" kind="confirmed" /></Fact>
          {entry.tdsMinor ? <Fact label="TDS they kept" sub="It counts as part of your fee">{words.money(entry.tdsMinor)}</Fact> : null}
          <Fact label="Counts in">{monthLabel(entry.closedAt)}</Fact>
          <Fact label="Note" quiet={!(entry.note || row.title)}>{entry.note || row.title || "No note"}</Fact>
          {flags.invoices && <Fact label="Invoice" quiet={!entry.invoiceNumber}>{entry.invoiceNumber ? <span className="font-mono text-[13px]">{entry.invoiceNumber}</span> : "No invoice"}</Fact>}
        </Facts>
      </Section>
      {(entry.dealId || deal) && (
        <Section title="The deal">
          <Facts>
            {deal && <Fact label="Agreed">{words.day(deal.agreedAt)}</Fact>}
            {deal && deal.amountMinor !== entry.amountMinor && <Fact label="Fee agreed">{words.money(deal.amountMinor)}</Fact>}
            {deal?.invoicedAt && <Fact label="Invoiced">{words.day(deal.invoicedAt)}</Fact>}
            <Fact label="Paid within" quiet={entry.daysToPay == null}>{entry.daysToPay == null ? "Not tracked" : entry.daysToPay === 0 ? "Same day" : days(entry.daysToPay)}</Fact>
          </Facts>
        </Section>
      )}
    </div>
  );
}

const LINE = "dd-press -mx-2 flex w-[calc(100%+16px)] items-baseline justify-between gap-4 rounded-lg px-2 py-[9px] text-left hover:bg-inset";

function BrandBody({ row, owed, range, words, monthName, onOpenSale, onOpenDeal, reports, invoices, money, currentMonth, account }: { row: BrandRow; owed: OwedRow[]; range: string | null; words: OwedWords; monthName: string; onOpenSale: (row: SaleRow) => void; onOpenDeal: (row: OwedRow) => void; reports: boolean; invoices: boolean; money: MoneyContext; currentMonth: string; account: string | undefined }) {
  // Pinned 4: the year's figure only while Year and tax is on.
  const [year, setYear] = useState<{ label: string; brand: RevenueBrandRow | null } | null>(null);
  useEffect(() => {
    if (!reports || range) return;
    let live = true;
    const start = fiscalYearStartMonth(money.currency);
    const year = presetRange("this_fy", currentMonth, start);
    void appStore.loadRevenueReport(year, account).then((report) => {
      if (live) setYear({ label: fiscalYearLabel(year.from, start), brand: report.byBrand.find((brand) => brand.handle.toLowerCase() === row.handle.toLowerCase()) ?? null });
    }).catch(() => {});
    return () => { live = false; };
  }, [reports, range, row.handle, money.currency, currentMonth, account]);
  const owedMinor = owed.reduce((sum, item) => sum + item.owedMinor, 0);
  const timed = row.rows.filter((sale) => sale.entry.daysToPay != null).length;
  return (
    <div className="space-y-5">
      <Facts>
        <Fact label={`Earned in ${range ?? monthName}`}><MoneyValue minor={row.earnedMinor} mode="exact" kind="confirmed" /> <Small>{range ? `${row.sales} ${row.sales === 1 ? "sale" : "sales"}` : `${row.sharePct}% of the month`}</Small></Fact>
        {reports && year?.brand && <Fact label={`Earned in ${year.label}`}>{words.money(year.brand.earnedMinor)} <Small>{year.brand.saleCount} {year.brand.saleCount === 1 ? "sale" : "sales"}</Small></Fact>}
        <Fact label="Owed to you now" quiet={owedMinor === 0}>{owedMinor === 0 ? "Nothing" : <>{words.money(owedMinor)} <Small>{owed[0]!.words}</Small></>}</Fact>
        <Fact label="Paid within" quiet={row.paidWithin === null}>{row.paidWithin === null ? "Not tracked" : row.paidWithin === 0 ? "Same day" : `${days(row.paidWithin)}${(range ? row.sales : timed) > 1 ? " on average" : ""}`}</Fact>
      </Facts>
      {owed.length > 0 && (
        <Section title="Owed">
          <ul className="divide-y divide-hairline">
            {owed.map((item) => (
              <li key={item.id}><button type="button" onClick={() => onOpenDeal(item)} className={LINE}>
                <span className="min-w-0"><span className="block truncate text-[14px] text-ink">{item.deal.title}</span><span className="block text-[12.5px] text-ink-3">{invoices ? item.invoice?.number ?? "Not invoiced yet" : item.words}{item.dueAt ? ` · ${item.status.kind === "late" ? "was due" : "due"} ${words.day(item.dueAt)}` : ""}</span></span>
                <span className="shrink-0 text-[14px] font-semibold tabular-nums text-ink">{words.money(item.owedMinor)} <Small>{item.invoiced ? "with GST" : "fee"}</Small></span>
              </button></li>
            ))}
          </ul>
        </Section>
      )}
      {row.rows.length > 0 && <Section title={`Sales in ${monthName}`}>
        <ul className="divide-y divide-hairline">
          {row.rows.map((sale) => (
            <li key={sale.entry.id}><button type="button" onClick={() => onOpenSale(sale)} className={LINE}>
              <span className="min-w-0"><span className="block truncate text-[14px] text-ink">{sale.title || dealTypeText(sale.entry.dealType)}</span><span className="block text-[12.5px] text-ink-3">Paid {words.day(sale.entry.closedAt)}{sale.entry.daysToPay ? ` · took ${days(sale.entry.daysToPay)} to pay` : ""}</span></span>
              <MoneyValue minor={sale.entry.amountMinor} mode="exact" kind="confirmed" className="shrink-0 text-[14px] font-semibold" />
            </button></li>
          ))}
        </ul>
      </Section>}
    </div>
  );
}
