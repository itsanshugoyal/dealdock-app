"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Check, FilePlus2 } from "lucide-react";
import { type DealDto, type DealMoneyFact, type InvoiceDto, type PaymentHintDto } from "@dealdock/core";
import { invoiceRowWords, moneySentence, totalsLine, weekdayDate, type MoneyWordsContext } from "../../lib/deal-words";
import { invoiceKinds, dealWith } from "../../lib/deals";
import { hintInvoice } from "../../lib/today-finds";
import { appStore, useFeature } from "../../lib/use-demo";
import { PaidSheet } from "../deals";
import { InvoicePreviewSheet, InvoiceSheet } from "../invoices";
import { Button } from "../ui/button";
import { ConfirmDialog } from "../ui/sheet";
import { MoneyValue } from "../ui/money-value";
import { toastAction } from "../ui/toast";
import { invoiceProof } from "@dealdock/core";
import { InvoiceRow } from "./invoice-row";
import { MarkPaidDialog, type MarkPaid } from "./mark-paid-dialog";
import { MoneyBar } from "./money-bar";
import { SectionHead } from "./section-head";
import { VoidDialog } from "./void-dialog";

const SENTENCE = { plain: undefined, strong: "font-[650] text-ink", money: "font-[650] text-recovered", waiting: "font-semibold text-waiting" } as const;

/**
 * Money (06 · 5, 09): the line in words, one row per invoice, then the four totals. With the invoices flag off the
 * section shows the money fact and one Mark paid, and says nothing about invoices. Docky's guess about a payment only
 * colours a row; the page's one Mark paid for it lives in Docky's card.
 */
export function MoneySection({ deal, fact, ctx, taxPercent, hint, onReminder, marking, onMarkPaid, onCloseMarkPaid }: {
  deal: DealDto;
  fact: DealMoneyFact;
  ctx: MoneyWordsContext;
  taxPercent: number;
  hint: PaymentHintDto | undefined;
  onReminder: (invoice: InvoiceDto) => void;
  marking: MarkPaid | null;
  onMarkPaid: (paying: MarkPaid) => void;
  onCloseMarkPaid: () => void;
}) {
  const invoicesOn = useFeature("invoices");
  const [invoicing, setInvoicing] = useState(false);
  const [previewing, setPreviewing] = useState<InvoiceDto | null>(null);
  const [voiding, setVoiding] = useState<InvoiceDto | null>(null);
  const [unpaying, setUnpaying] = useState<InvoiceDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [dealPaid, setDealPaid] = useState(false);
  const rows = invoicesOn ? (deal.invoices ?? []) : [];
  const kinds = invoicesOn ? invoiceKinds(deal) : [];
  const settled = deal.stage === "paid" || deal.stage === "cancelled";
  // Parts of the fee that came without an invoice; once it's all paid, the bar and History say it.
  const payments = settled ? [] : deal.payments ?? [];
  const create = kinds[0] === "balance" ? "Create the balance invoice" : kinds[0] === "advance" ? "Create an invoice" : "Create invoice";
  const hinted = hint ? hintInvoice(hint, deal)?.id ?? null : null;
  const totals = totalsLine(deal, fact, ctx, taxPercent);
  const unpay = async () => {
    const payment = unpaying?.payments.at(-1);
    if (!unpaying || !payment) return;
    setBusy(true);
    const done = await toastAction(() => appStore.deleteLedger(payment.ledgerEntryId), { success: "Payment removed. The invoice is open again.", fallback: "That didn't save. Try again." });
    setBusy(false);
    if (done) setUnpaying(null);
  };
  const markReminded = async (invoice: InvoiceDto) => {
    await toastAction(() => appStore.markInvoiceReminded(invoice.id), { success: "Marked as reminded.", fallback: "That didn't save. Try again." });
  };

  return (
    <section id="money" aria-labelledby="money-heading" className="scroll-mt-28">
      <SectionHead
        id="money-heading"
        title="Money"
        summary={moneySentence(fact, deal, ctx, Boolean(hint)).map((part, index) => <span key={index} className={SENTENCE[part.tone]}>{part.text}</span>)}
        action={invoicesOn ? <Link href="/ledger" className="dd-press dd-hit mb-0.5 inline-flex items-center gap-1 text-[13px] font-semibold text-brand hover:text-brand-strong">Invoices<ArrowUpRight aria-hidden size={13} /></Link> : undefined}
      />
      <div className="overflow-hidden rounded-card bg-surface shadow-card">
        {rows.length > 0 ? (
          <ul aria-label="Invoices" className="divide-y divide-hairline">
            {rows.map((invoice) => (
              <InvoiceRow
                key={invoice.id}
                invoice={invoice}
                words={invoiceRowWords(invoice, deal, ctx, hinted === invoice.id)}
                brand={dealWith(deal)}
                onPreview={() => setPreviewing(invoice)}
                onMarkPaid={() => onMarkPaid({ deal, invoice })}
                onReminder={() => onReminder(invoice)}
                onMarkReminded={() => void markReminded(invoice)}
                onVoid={() => setVoiding(invoice)}
                onUnpay={() => setUnpaying(invoice)}
              />
            ))}
          </ul>
        ) : (
          <div className="flex flex-col gap-3 px-[18px] py-4">
            <MoneyBar fact={fact} />
            {payments.length > 0 && (
              <ul aria-label="Payments" className="flex flex-col gap-1">
                {payments.map((payment) => (
                  <li key={payment.id} className="text-[13px] text-ink-2">
                    <span className="font-semibold text-ink"><MoneyValue minor={payment.receivedMinor + (payment.tdsMinor ?? 0)} mode="exact" kind="confirmed" /></span> arrived {weekdayDate(payment.paidAt, ctx.locale ?? "en-IN", ctx.timeZone)}
                    {payment.tdsMinor ? <> · <MoneyValue minor={payment.tdsMinor} mode="exact" kind="neutral" /> of it TDS</> : null}
                  </li>
                ))}
              </ul>
            )}
            {(invoicesOn || !settled) && <p className="text-[13px] text-ink-2">{invoicesOn ? "Nothing is invoiced yet." : payments.length > 0 ? "Mark the rest paid when it arrives." : "Mark it paid when the money arrives."}</p>}
          </div>
        )}
        {!settled && (kinds.length > 0 || rows.length === 0) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-hairline px-4 py-3 md:px-5">
            {invoicesOn && kinds.length > 0 && <Button variant="secondary" icon={FilePlus2} onClick={() => setInvoicing(true)}>{create}</Button>}
            {rows.length === 0 && fact.owedMinor + fact.notInvoicedMinor > 0 && <Button variant="money" icon={Check} onClick={() => setDealPaid(true)}>Mark paid</Button>}
          </div>
        )}
        {totals && (
          <dl className="grid border-t border-hairline bg-inset/40 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-hairline" data-testid="totals-line">
            {totals.map((cell) => (
              <div key={cell.label} className="px-[18px] pb-[11px] pt-2.5">
                <dt className="text-[11.8px] leading-4 text-ink-3">{cell.label}</dt>
                <dd className={cell.tone === "money" ? "text-recovered" : "text-ink"}>
                  <MoneyValue minor={cell.minor} mode="exact" kind={cell.tone === "money" ? "confirmed" : "neutral"} className="text-[14.5px] font-bold leading-5 tracking-[-0.015em]" />
                  <span className="block text-[11.5px] font-normal leading-4 text-ink-3">{cell.sub}</span>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {fact.state === "paid" && !invoicesOn && <p className="mt-2 px-1 text-caption text-ink-3">Revenue is the fee only, counted on the day it&apos;s paid.</p>}
      <MarkPaidDialog paying={marking} ctx={ctx} onClose={onCloseMarkPaid} />
      <PaidSheet paying={dealPaid ? { deal } : null} onClose={() => setDealPaid(false)} />
      <InvoiceSheet deal={invoicing ? deal : null} kind={kinds[0]} onClose={() => setInvoicing(false)} />
      <InvoicePreviewSheet invoice={previewing ? (deal.invoices ?? []).find((invoice) => invoice.id === previewing.id) ?? previewing : null} proof={previewing ? invoiceProof(deal.terms) : null} onClose={() => setPreviewing(null)} />
      <VoidDialog invoice={voiding} brand={dealWith(deal)} onClose={() => setVoiding(null)} />
      <ConfirmDialog open={unpaying !== null} onClose={() => setUnpaying(null)} title="Take this payment back?" confirmLabel="Mark unpaid" cancelLabel="Keep it" destructive busy={busy} busyLabel="Saving…" onConfirm={() => void unpay()}>
        {unpaying && <>The latest payment on {unpaying.number} is removed from your revenue, and the invoice is open again. History keeps a note.</>}
      </ConfirmDialog>
    </section>
  );
}
