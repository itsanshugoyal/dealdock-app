"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CircleAlert, Sparkles } from "lucide-react";
import { formatMoneyExact, parseMoneyInput, type DealDto, type InvoiceDto } from "@dealdock/core";
import { markPaidCheck, type MoneyWordsContext } from "../../lib/deal-words";
import { dealWith, endOfDayIso } from "../../lib/deals";
import { dayKey } from "../../lib/format";
import { errorMessage } from "../../lib/snapshot";
import { runUndoable } from "../../lib/undo";
import { appStore } from "../../lib/use-demo";
import { useLast } from "../sheet-parts";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { MONEY_INPUT_ERROR, MoneyField, TextField, moneyFieldText } from "../ui/field";
import { Sheet } from "../ui/sheet";
import { toast } from "../ui/toast";

export interface MarkPaid {
  deal: DealDto;
  invoice: InvoiceDto;
  /** TDS read from the message that said it was paid: pre-filled, never assumed. */
  tdsMinor?: number | null;
  /** The message Docky read, shown above the fields. */
  source?: { title: string; excerpt: string; when: string } | null;
}

const fieldText = moneyFieldText;

/**
 * Mark paid (09 · E). What arrived, when, and the TDS they held. When it covers the invoice a green line says so; when
 * it falls short the person picks "Only part arrived" (the invoice stays open for the rest) or "Close it anyway" (write
 * the rest off). Saving shows the new figures at once and a toast with Undo, which deletes the payment's ledger entry.
 */
export function MarkPaidDialog({ paying, ctx, onClose, onPaid }: { paying: MarkPaid | null; ctx: MoneyWordsContext; onClose: () => void; /** After it saves, before the toast: Revenue holds the row pale green, then folds it. */ onPaid?: (invoiceId: string) => void }) {
  const shown = useLast(paying);
  const today = dayKey(ctx.now, ctx.timeZone);
  const remaining = shown ? Math.max(0, shown.invoice.totalMinor - shown.invoice.paidGrossMinor) : 0;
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
    const due = Math.max(0, paying.invoice.totalMinor - paying.invoice.paidGrossMinor);
    const tds = paying.tdsMinor && paying.tdsMinor > 0 ? paying.tdsMinor : 0;
    setForm({ received: fieldText(Math.max(0, due - tds)), tds: tds ? fieldText(tds) : "", day: dayKey(Date.now(), ctx.timeZone) });
    setTypedReceived(false);
    setRest("part");
    setErrors({});
    setSaveError(null);
    idempotency.current = `paid-${paying.invoice.id}-${Date.now()}`;
    // Resets when the dialog opens for an invoice, never under the person's typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paying?.invoice.id, paying === null]);

  const receivedMinor = form.received ? parseMoneyInput(form.received) : null;
  const tdsMinor = form.tds ? parseMoneyInput(form.tds) : null;
  const check = markPaidCheck(shown?.invoice ?? { totalMinor: 0, paidGrossMinor: 0 }, receivedMinor, tdsMinor, ctx);
  const gross = (receivedMinor ?? 0) + (tdsMinor ?? 0);
  const money = (minor: number) => formatMoneyExact(minor, ctx.money);

  const submit = async () => {
    if (!shown) return;
    const next: typeof errors = {};
    if (receivedMinor === null) next.received = MONEY_INPUT_ERROR;
    else if (gross <= 0) next.received = "Enter what reached your bank.";
    if (form.tds && tdsMinor === null) next.tds = MONEY_INPUT_ERROR;
    if (!form.day || form.day > today) next.day = "Choose today or an earlier day.";
    setErrors(next);
    if (Object.keys(next).length || receivedMinor === null) return;
    setBusy(true);
    setSaveError(null);
    try {
      const result = await appStore.markInvoicePaid(shown.invoice.id, {
        receivedMinor,
        ...(tdsMinor ? { tdsMinor } : {}),
        ...(form.day !== today ? { paidAt: endOfDayIso(form.day, ctx.timeZone) ?? undefined } : {}),
        idempotencyKey: idempotency.current,
        ...(check.kind === "short" && rest === "part" ? { close: false } : {}),
      });
      onClose();
      onPaid?.(shown.invoice.id);
      const ledgerEntryId = result.payment.ledgerEntryId;
      const paidMonth = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: ctx.timeZone }).format(new Date(result.payment.paidAt));
      runUndoable({
        message: `Marked ${money(gross)} paid · ${money(result.payment.revenueMinor)} is in ${paidMonth}'s revenue`,
        commit: async () => {},
        reverse: () => appStore.deleteLedger(ledgerEntryId),
        onUndo: () => toast("Payment removed. The invoice is open again."),
      });
    } catch (failure) {
      setSaveError(errorMessage(failure, "That didn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const short = check.kind === "short";
  const label = short && rest === "part" ? `Save ${money(gross)}` : short ? "Mark paid and close" : "Mark paid";
  return (
    <Sheet
      open={paying !== null}
      onClose={onClose}
      title={shown ? `Mark ${money(remaining)} paid?` : "Mark paid"}
      description={shown ? <><bdi>{shown.invoice.number}</bdi> · <bdi>{dealWith(shown.deal)}</bdi></> : undefined}
      placement="dialog"
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button variant={short ? "primary" : "money"} icon={Check} loading={busy} loadingLabel="Saving…" onClick={() => void submit()}>{label}</Button></>}
    >
      {shown && (
        <form className="flex flex-col gap-4 pb-1" noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          {shown.source && (
            <div className="rounded-2xl bg-docky-tint px-4 py-3">
              <p className="flex items-center gap-1.5 text-[14px] font-semibold text-docky-ink"><Sparkles aria-hidden size={14} />{shown.source.title} <span className="font-normal text-ink-2">· {shown.source.when}</span></p>
              <p className="mt-1 text-[14px] text-ink-2">“{shown.source.excerpt}”</p>
            </div>
          )}
          <div className={cx("grid gap-3", inr ? "sm:grid-cols-[1fr_1fr_120px]" : "sm:grid-cols-2")}>
            <TextField label="Arrived on" type="date" max={today} value={form.day} error={errors.day} onChange={(event) => setForm((current) => ({ ...current, day: event.target.value }))} />
            <MoneyField label="Reached your bank" value={form.received} error={errors.received} onChange={(text) => { setTypedReceived(true); setForm((current) => ({ ...current, received: text })); }} />
            {inr && (
              <MoneyField
                label="TDS they held"
                optional
                value={form.tds}
                error={errors.tds}
                helper="10%"
                onChange={(text, minor) => setForm((current) => ({ ...current, tds: text, received: typedReceived ? current.received : fieldText(Math.max(0, remaining - (minor ?? 0))) }))}
              />
            )}
          </div>
          {check.kind === "match" && <p role="status" className="flex items-center gap-2 rounded-xl bg-money-tint px-3 py-2 text-[14px] font-semibold text-recovered"><Check aria-hidden size={16} />{check.text}</p>}
          {check.kind === "short" && (
            <>
              <p role="status" className="flex items-center gap-2 rounded-xl bg-waiting-tint px-3 py-2 text-[14px] font-semibold text-waiting"><CircleAlert aria-hidden size={16} />{check.text}</p>
              <fieldset className="flex flex-col gap-2">
                <legend className="sr-only">What the rest is</legend>
                {([
                  { id: "part", title: "Only part arrived", hint: `Keep the invoice open for ${money(check.shortMinor)}` },
                  { id: "close", title: "Close it anyway", hint: `Write off ${money(check.shortMinor)} (a discount you agreed)` },
                ] as const).map((option) => (
                  <label key={option.id} className="flex cursor-pointer items-start gap-3 text-[14px] text-ink">
                    <input type="radio" name="rest" className="mt-1 h-4 w-4 accent-brand" checked={rest === option.id} onChange={() => setRest(option.id)} />
                    <span><span className="block font-semibold">{option.title}</span><span className="block text-caption text-ink-3">{option.hint}</span></span>
                  </label>
                ))}
              </fieldset>
            </>
          )}
          {check.kind === "over" && <p role="status" className="flex items-center gap-2 rounded-xl bg-waiting-tint px-3 py-2 text-[14px] font-semibold text-waiting"><CircleAlert aria-hidden size={16} />{check.text}. Check the amount.</p>}
          {saveError && <p role="alert" className="text-[14px] text-danger">{saveError}</p>}
        </form>
      )}
    </Sheet>
  );
}
