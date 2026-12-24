"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCheck, CircleAlert, CircleCheck } from "lucide-react";
import { dealPaymentsMinor, formatMoneyExact, parseMoneyInput, planInvoicePayment, type DealDto, type InvoiceDto } from "@dealdock/core";
import { markPaidCheck, type MoneyWordsContext } from "../../lib/deal-words";
import { dealWith, endOfDayIso } from "../../lib/deals";
import { dayKey } from "../../lib/format";
import { withoutErrors } from "../../lib/form-errors";
import { errorMessage } from "../../lib/snapshot";
import { runUndoable } from "../../lib/undo";
import { appStore, useFeature } from "../../lib/use-demo";
import { DockyMark } from "../docky";
import { useLast } from "../sheet-parts";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { MONEY_INPUT_ERROR, MoneyField, TextField, moneyFieldText } from "../ui/field";
import { Sheet } from "../ui/sheet";
import { toast } from "../ui/toast";

export interface MarkPaid {
  deal: DealDto;
  /** Null for a fee agreed without an invoice: it is recorded as a sale, and no invoice is made (08 · A4). */
  invoice: InvoiceDto | null;
  /** TDS read from the message that said it was paid: pre-filled, never assumed. */
  tdsMinor?: number | null;
  /** The amount that message named: pre-filled, so a ₹37,500 advance never opens as the whole fee. */
  receivedMinor?: number | null;
  /** The message Docky read, shown above the fields. */
  source?: { title: string; excerpt: string; when: string } | null;
}

const fieldText = moneyFieldText;

/** What's left to pay: of the invoice, or of the fee once paid invoices and earlier payments (an advance) are taken off. */
function dueOf(paying: MarkPaid): number {
  if (paying.invoice) return Math.max(0, paying.invoice.totalMinor - paying.invoice.paidGrossMinor);
  const settled = (paying.deal.invoices ?? []).filter((item) => item.status === "paid").reduce((sum, item) => sum + item.subtotalMinor, 0);
  return Math.max(0, paying.deal.amountMinor - settled - dealPaymentsMinor(paying.deal));
}

/** The rest of a fee can stay owed once the API can record a part of it (it sends `payments` then). */
const canPartPay = (paying: MarkPaid) => paying.invoice !== null || paying.deal.payments !== undefined;

/** What the message says arrived, when it can be recorded as said; null leaves the whole amount due. */
function namedOf(paying: MarkPaid): number | null {
  const named = paying.receivedMinor ?? null;
  return named !== null && named > 0 && canPartPay(paying) ? named : null;
}

/**
 * Mark paid, everywhere in the app (Revenue 08 · A, Deals 09 · E): an invoice, or a fee that never had one. What arrived,
 * when, and the TDS they held, with the sum worked out and what lands in revenue. When it falls short the person picks:
 * keep the rest owed (an advance), or close it for less. Saving shows the new figures at once and a toast with Undo, which
 * deletes the payment's ledger entry.
 */
export function MarkPaidDialog({ paying, ctx, onClose, onPaid }: { paying: MarkPaid | null; ctx: MoneyWordsContext; onClose: () => void; /** After an invoice is settled (not after a part payment), before the toast: Revenue holds the row pale green, then folds it. */ onPaid?: (invoiceId: string, paid: { at: string; short: boolean }) => void }) {
  const shown = useLast(paying);
  const invoicesOn = useFeature("invoices");
  const today = dayKey(ctx.now, ctx.timeZone);
  const invoice = shown?.invoice ?? null;
  const remaining = shown ? dueOf(shown) : 0;
  const inr = ctx.money.currency === "INR";
  const [form, setForm] = useState({ received: "", tds: "", day: today });
  const [typedReceived, setTypedReceived] = useState(false);
  const [rest, setRest] = useState<"part" | "close">("part");
  const [errors, setErrors] = useState<Partial<Record<"received" | "tds" | "day", string>>>({});
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const idempotency = useRef("");

  useEffect(() => {
    if (!paying) return;
    const due = dueOf(paying);
    const tds = paying.tdsMinor && paying.tdsMinor > 0 ? paying.tdsMinor : 0;
    setForm({ received: fieldText(namedOf(paying) ?? Math.max(0, due - tds)), tds: tds ? fieldText(tds) : "", day: dayKey(Date.now(), ctx.timeZone) });
    // An amount the message named stays put when TDS is typed.
    setTypedReceived(namedOf(paying) !== null);
    setRest("part");
    setErrors({});
    setSaveError(null);
    idempotency.current = `paid-${paying.invoice?.id ?? paying.deal.id}-${Date.now()}`;
    // Resets when the dialog opens for an invoice, never under the person's typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paying?.invoice?.id, paying?.deal.id, paying === null]);

  const receivedMinor = form.received ? parseMoneyInput(form.received) : null;
  const tdsMinor = form.tds ? parseMoneyInput(form.tds) : null;
  const earlier = shown && !invoice ? shown.deal.amountMinor - remaining : 0;
  const check = markPaidCheck(invoice ?? { totalMinor: remaining + earlier, paidGrossMinor: earlier }, receivedMinor, tdsMinor, ctx, invoice ? "invoice" : "fee");
  const gross = (receivedMinor ?? 0) + (tdsMinor ?? 0);
  const money = (minor: number) => formatMoneyExact(minor, ctx.money);
  // The fee part of it, as the API will record it: GST never counts.
  const revenueMinor = (() => {
    if (!invoice) return gross;
    try { return planInvoicePayment(invoice, invoice.payments, { receivedMinor: receivedMinor ?? 0, ...(tdsMinor ? { tdsMinor } : {}), close: !(check.kind === "short" && rest === "part") }).revenueMinor; } catch { return 0; }
  })();
  const monthOf = (at: string | number | Date) => new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: ctx.timeZone }).format(new Date(at));
  const intoMonth = `${monthOf(/^\d{4}-\d{2}-\d{2}$/.test(form.day) ? `${form.day}T12:00:00Z` : ctx.now)}'s revenue`;
  const tooMuch = check.kind === "over" && invoice !== null;
  const feeBase = invoice ? Math.max(1, invoice.subtotalMinor) : remaining;
  const tdsShare = tdsMinor ? Math.round((tdsMinor * 1000) / Math.max(1, feeBase)) / 10 : null;

  const short = check.kind === "short";
  const partly = short && rest === "part" && shown !== null && canPartPay(shown);

  const submit = async () => {
    if (!shown) return;
    const next: typeof errors = {};
    if (receivedMinor === null) next.received = MONEY_INPUT_ERROR;
    else if (gross <= 0) next.received = "Enter what reached your bank.";
    if (form.tds && tdsMinor === null) next.tds = MONEY_INPUT_ERROR;
    if (!form.day || form.day > today) next.day = "Choose today or an earlier day.";
    setErrors(next);
    if (Object.keys(next).length || receivedMinor === null || tooMuch) return;
    const request = {
      receivedMinor,
      ...(tdsMinor ? { tdsMinor } : {}),
      ...(form.day !== today ? { paidAt: endOfDayIso(form.day, ctx.timeZone) ?? undefined } : {}),
      idempotencyKey: idempotency.current,
    };
    setBusy(true);
    setSaveError(null);
    try {
      let entryId: string | null;
      let counted = revenueMinor;
      let paidAt: string | null = null;
      if (invoice) {
        const { payment } = await appStore.markInvoicePaid(invoice.id, { ...request, ...(partly ? { close: false } : {}) });
        entryId = payment.ledgerEntryId;
        counted = payment.revenueMinor;
        paidAt = payment.paidAt;
      } else {
        const before = new Set((shown.deal.payments ?? []).map((payment) => payment.id));
        const deal = await appStore.markDealPaid(shown.deal.id, { ...request, ...(partly ? { close: false } : {}) });
        // The sale it just recorded; an API that doesn't list payments: the newest one of this deal that no invoice made.
        const added = deal.payments?.find((payment) => !before.has(payment.id));
        paidAt = added?.paidAt ?? deal.paidAt;
        entryId = added?.id ?? [...appStore.getSnapshot().ledger].filter((entry) => entry.dealId === deal.id && !entry.invoiceId).sort((a, b) => b.closedAt - a.closedAt)[0]?.id ?? null;
      }
      onClose();
      if (invoice && !partly) onPaid?.(invoice.id, { at: paidAt ?? new Date(ctx.now).toISOString(), short: check.kind === "short" });
      const message = `Marked ${money(gross)} paid · ${money(counted)} is in ${monthOf(paidAt ?? ctx.now)}'s revenue`;
      if (entryId) {
        const id = entryId;
        runUndoable({ message, commit: async () => {}, reverse: () => appStore.deleteLedger(id), onUndo: () => toast(partly ? "Payment removed." : invoice ? "Payment removed. The invoice is open again." : "Payment removed. The deal is open again.") });
      } else toast(message, { tone: "success" });
    } catch (failure) {
      setSaveError(errorMessage(failure, "That didn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const choose = short && shown !== null && canPartPay(shown);
  const label = choose ? (partly ? `Record ${money(gross)}` : "Mark paid and close") : "Mark paid";
  const asked = shown ? Math.min(remaining, (namedOf(shown) ?? remaining) + (shown.tdsMinor ?? 0)) : 0;
  return (
    <Sheet
      open={paying !== null}
      onClose={onClose}
      title={shown ? `Mark ${money(asked)} paid?` : "Mark paid"}
      description={shown ? <><bdi>{dealWith(shown.deal)}</bdi> · {invoice ? <><bdi>{invoice.number}</bdi>{invoice.kind !== "full" && ` · ${invoice.kind}`}</> : !invoicesOn ? shown.deal.title : "no invoice"}</> : undefined}
      placement="dialog"
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="money" icon={CheckCheck} disabled={tooMuch} loading={busy} loadingLabel="Saving…" onClick={() => void submit()}>{label}</Button></>}
    >
      {shown && (
        <form className="flex flex-col gap-4 pb-1" noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          {shown.source && (
            <div className="dd-find flex items-start gap-2.5 rounded-xl px-3 py-2.5">
              <DockyMark size={24} />
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-ink">{shown.source.title} <span className="font-normal text-ink-3">· {shown.source.when}</span></p>
                <p className="mt-0.5 text-[12.5px] leading-[18px] text-ink-2">“{shown.source.excerpt}”</p>
              </div>
            </div>
          )}
          <div className={"grid gap-3 sm:grid-cols-2"}>
            <TextField label="Arrived on" type="date" max={today} value={form.day} error={errors.day} className={inr ? "sm:col-span-2" : undefined} onChange={(event) => { setForm((current) => ({ ...current, day: event.target.value })); setErrors((current) => withoutErrors(current, "day")); }} />
            <MoneyField label="Reached your bank" value={form.received} error={errors.received ?? (tooMuch ? "More than the invoice" : undefined)} onChange={(text) => { setTypedReceived(true); setForm((current) => ({ ...current, received: text })); setErrors((current) => withoutErrors(current, "received")); }} />
            {inr && (
              <MoneyField
                label="TDS they held"
                optional
                value={form.tds}
                error={errors.tds}
                helper={tdsShare ? `${tdsShare}% of the fee` : "Usually 10% of the fee"}
                onChange={(text, minor) => {
                  setForm((current) => ({ ...current, tds: text, received: typedReceived ? current.received : fieldText(Math.max(0, remaining - (minor ?? 0))) }));
                  setErrors((current) => withoutErrors(current, "tds", "received"));
                }}
              />
            )}
          </div>
          {check.kind === "match" && <Sum tone="good">{check.text}. {invoice ? `${money(revenueMinor)} goes into ${intoMonth}.` : !invoicesOn ? `It's recorded as a sale in ${intoMonth}.` : "It's recorded as a sale; no invoice is made."}</Sum>}
          {check.kind === "short" && (
            <>
              <Sum tone="short">{choose ? `${check.text}.` : `${money(gross)} arrived, ${money(check.shortMinor)} less than the fee. Mark paid closes the deal, and only what arrived counts in ${intoMonth}.`}</Sum>
              {choose && <fieldset className="flex flex-col gap-2.5">
                <legend className="sr-only">What the rest is</legend>
                {([
                  { id: "part", title: `Record ${money(gross)} and keep ${money(check.shortMinor)} owed`, hint: !invoice ? `The deal stays open. ${money(gross)} goes into ${intoMonth}` : rest === "part" ? `${money(revenueMinor)}, the fee part, goes into ${intoMonth}` : "The fee part goes into revenue" },
                  { id: "close", title: `They paid less on purpose: close the ${invoice ? "invoice" : "deal"}`, hint: "The rest is written off and leaves Owed" },
                ] as const).map((option) => (
                  <label key={option.id} className="flex cursor-pointer items-start gap-3 text-[14px] text-ink">
                    <input type="radio" name="rest" className="mt-0.5 dd-check" checked={rest === option.id} onChange={() => setRest(option.id)} />
                    <span><span className="block font-medium">{option.title}</span><span className="block text-[12.5px] text-ink-3">{option.hint}</span></span>
                  </label>
                ))}
              </fieldset>}
            </>
          )}
          {check.kind === "over" && (invoice ? <Sum tone="wrong">{check.text}. Check the amount, or record the extra as its own sale.</Sum> : <Sum tone="short">{check.text}. All of it counts in {intoMonth}.</Sum>)}
          {saveError && <p role="alert" className="text-[14px] text-danger">{saveError}</p>}
        </form>
      )}
    </Sheet>
  );
}

/** The sum, worked out: green when it covers what's due, amber when it falls short, red when it can't be right. */
function Sum({ tone, children }: { tone: "good" | "short" | "wrong"; children: ReactNode }) {
  const Icon = tone === "good" ? CircleCheck : CircleAlert;
  return (
    <p role="status" className={cx("flex items-start gap-2 rounded-xl px-3 py-2.5 text-[13px] font-medium leading-[19px]", tone === "good" ? "bg-money-tint text-recovered" : tone === "short" ? "bg-waiting-tint text-waiting" : "bg-danger-tint text-danger")}>
      <Icon aria-hidden size={16} className="mt-0.5 shrink-0" /><span>{children}</span>
    </p>
  );
}
