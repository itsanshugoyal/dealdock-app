"use client";

import { useEffect, useState } from "react";
import { Ban, Check, Clock, Copy, Download, ExternalLink, RefreshCw, Smartphone } from "lucide-react";
import { formatMoneyFixed, upiPayUrl, type CurrencyCode, type PublicInvoiceDto } from "@dealdock/core";
import { copyText } from "../lib/clipboard";
import { weekdayDate } from "../lib/deal-words";
import { errorMessage } from "../lib/snapshot";
import { appStore, IS_DEMO_MODE } from "../lib/use-demo";
import { InvoiceDocument } from "./invoices";
import { Logo } from "./kit";
import { Button, buttonClasses, IconButton } from "./ui/button";
import { cx } from "./ui/cx";
import { Skeleton } from "./ui/feedback";
import { toastAction } from "./ui/toast";

/** UPI apps take up to ₹1 lakh a payment, as the PDF's QR does. */
const UPI_MAX_MINOR = 1_00_000_00;

/** One detail to pay with, and a button that copies just that. */
function Detail({ name, value }: { name: string; value: string }) {
  return (
    <li className="flex items-center gap-2 py-2 pl-4 pr-2.5 md:gap-3 md:pl-5">
      <span className="w-[100px] shrink-0 text-[13px] md:w-[112px] text-ink-3">{name}</span>
      <span className="min-w-0 flex-1 break-all text-[14px] md:text-[14.5px] font-semibold text-ink">{value}</span>
      <IconButton label={`Copy ${name}`} icon={Copy} size="sm" onClick={() => void copyText(value, `${name} copied.`)} />
    </li>
  );
}

/** What there is to pay, by when, and how. Paid and cancelled invoices say so instead, and show no way to pay. */
function PayCard({ invoice, now }: { invoice: PublicInvoiceDto; now: number }) {
  const s = invoice.supplier;
  const money = (minor: number) => formatMoneyFixed(minor, { currency: invoice.currencyCode as CurrencyCode, locale: s.locale });
  const day = (at: string) => weekdayDate(at, s.locale || "en-IN", s.timezone);
  const open = invoice.dueMinor > 0;
  const late = open && now > Date.parse(invoice.dueAt);
  const p = s.payment;
  // UPI pays rupees within India; a foreign payer uses the bank details.
  const upi = invoice.currencyCode === "INR" && invoice.billTo.country === "IN" ? p.upiId : null;
  const bank = ([["Account name", p.accountName], ["Account number", p.accountNumber], ["Bank", p.bankName], ["IFSC", p.ifsc], ["SWIFT", p.swift], ["IBAN", p.iban]] as const).filter((row): row is readonly [typeof row[0], string] => Boolean(row[1]));
  const Icon = open ? Clock : invoice.status === "void" ? Ban : Check;
  return (
    <section aria-label="What to pay" className="overflow-hidden rounded-card bg-surface shadow-card">
      <div className="px-4 pb-4 pt-4 md:px-5">
        <p className={cx("inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold", invoice.status === "paid" ? "bg-money-tint text-recovered" : late ? "bg-waiting-tint text-waiting" : "bg-inset text-ink-2")}>
          <Icon aria-hidden size={14} />
          {invoice.status === "void" ? "Cancelled" : !open ? "Paid" : late ? `Was due ${day(invoice.dueAt)}` : `Due ${day(invoice.dueAt)}`}
        </p>
        {open ? (
          <>
            <p className="mt-3 text-[34px] font-bold leading-10 tracking-[-0.035em] tabular-nums text-ink">{money(invoice.dueMinor)}</p>
            <p className="text-[14px] leading-5 text-ink-2">{invoice.paidGrossMinor > 0 ? `left to pay ${s.legalName}. ${money(invoice.paidGrossMinor)} of ${money(invoice.totalMinor)} is already in.` : `to pay ${s.legalName}`}</p>
          </>
        ) : (
          <p className="mt-3 text-[15px] leading-6 text-ink">{invoice.status === "void" ? "This invoice was cancelled. Nothing is owed on it." : `Paid${invoice.paidAt ? ` on ${day(invoice.paidAt)}` : ""}. Nothing is left to pay.`}</p>
        )}
        {open && (p.paymentLink || (upi && invoice.dueMinor <= UPI_MAX_MINOR)) && (
          <div className={cx("mt-4 flex flex-col gap-2 md:flex-row", !p.paymentLink && "md:hidden")}>
            {/* A upi: address opens an app only on a phone; on a computer the ID below is what they need. */}
            {upi && invoice.dueMinor <= UPI_MAX_MINOR && (
              <a href={upiPayUrl({ upiId: upi, payeeName: s.legalName, amountMinor: invoice.dueMinor, invoiceNumber: invoice.number ?? "" })} className={buttonClasses({ variant: "primary", className: "md:hidden" })}><Smartphone aria-hidden size={16} />Pay with a UPI app</a>
            )}
            {p.paymentLink && <a href={p.paymentLink} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "secondary" })}><ExternalLink aria-hidden size={16} />Pay online</a>}
          </div>
        )}
      </div>
      {open && (upi || bank.length > 0) && (
        <ul aria-label="How to pay" className="divide-y divide-hairline border-t border-hairline">
          {upi && <Detail name="UPI ID" value={upi} />}
          {bank.map(([name, value]) => <Detail key={name} name={name} value={value} />)}
        </ul>
      )}
      {open && <p className="border-t border-hairline bg-inset/60 px-4 py-2.5 text-[12.5px] leading-[18px] text-ink-3 md:px-5">Weren&apos;t expecting this? Ask {s.legalName} in your chat before you pay.</p>}
    </section>
  );
}

type Load = { status: "loading" } | { status: "ready"; invoice: PublicInvoiceDto } | { status: "gone" } | { status: "error"; message: string };

/** The page a brand opens from an invoice link: what to pay and how, the PDF, then the invoice itself. */
export function InvoiceLinkView({ token }: { token: string }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setLoad({ status: "loading" });
    appStore.loadPublicInvoice(token).then(
      (invoice) => { if (active) setLoad(invoice ? { status: "ready", invoice } : { status: "gone" }); },
      (failure: unknown) => { if (active) setLoad({ status: "error", message: errorMessage(failure, "This invoice didn't load. Try again in a moment.") }); },
    );
    return () => { active = false; };
  }, [token, attempt]);
  const invoice = load.status === "ready" ? load.invoice : null;
  return (
    <main id="main-content" className="min-h-dvh bg-canvas px-4 pb-16 pt-[max(env(safe-area-inset-top),24px)] md:pt-12">
      <div className="mx-auto w-full max-w-[560px]">
        {IS_DEMO_MODE && <p role="note" className="mb-4 text-center text-caption text-ink-3">Demo · fictional data</p>}
        {load.status === "loading" ? (
          <div aria-busy="true" aria-label="Loading the invoice" className="flex flex-col gap-3"><Skeleton className="h-16 rounded-card" /><Skeleton className="h-56 rounded-card" /><Skeleton className="h-72 rounded-card" /></div>
        ) : invoice ? (
          <>
            <p className="flex items-center gap-2 text-[14px] text-ink-2"><Logo size={18} />From {invoice.supplier.legalName}</p>
            <h1 className="mt-3 break-words text-[26px] font-semibold leading-8 tracking-[-0.03em] text-ink">Invoice {invoice.number}</h1>
            <p className="mt-1.5 text-[15px] leading-6 text-ink-2">For {invoice.billTo.name}</p>
            <div className="mt-5 flex flex-col gap-4">
              <PayCard invoice={invoice} now={Date.now()} />
              {invoice.status !== "void" && (
                <Button variant="secondary" icon={Download} className="w-full" onClick={() => void toastAction(() => appStore.downloadPublicInvoice(token, `${invoice.number}.pdf`), { fallback: "The PDF couldn't be downloaded. Try again." })}>Download PDF</Button>
              )}
              <InvoiceDocument invoice={invoice} proof={invoice.proof} shared />
            </div>
          </>
        ) : (
          <section className="flex min-h-[60dvh] flex-col items-center justify-center text-center">
            <Logo size={48} variant="tile" />
            <h1 className="mt-6 text-title text-ink">{load.status === "gone" ? "This invoice isn't available." : "This invoice didn't load."}</h1>
            <p className="mt-2 max-w-sm text-body text-ink-2">{load.status === "gone" ? "The link was turned off. Ask for a new one in your chat." : load.status === "error" ? load.message : null}</p>
            {load.status === "error" && <Button variant="primary" icon={RefreshCw} className="mt-5" onClick={() => setAttempt((count) => count + 1)}>Try again</Button>}
          </section>
        )}
      </div>
    </main>
  );
}
