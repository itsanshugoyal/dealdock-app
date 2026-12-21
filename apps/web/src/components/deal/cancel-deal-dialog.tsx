"use client";

import { useEffect, useState } from "react";
import { formatMoneyExact, liveInvoices, type DealDto } from "@dealdock/core";
import { useMoneyContext } from "../../lib/use-demo";
import { dealWith } from "../../lib/deals";
import { errorMessage } from "../../lib/snapshot";
import { appStore } from "../../lib/use-demo";
import { TextArea } from "../ui/field";
import { ConfirmDialog } from "../ui/sheet";
import { toast } from "../ui/toast";

/** The unpaid invoices a cancel can void: issued, with no part of them paid (a part-paid invoice stays: it can't be voided). */
export const unpaidInvoices = (deal: DealDto) => liveInvoices(deal).filter((invoice) => invoice.status === "issued" && invoice.paidGrossMinor === 0);

/**
 * Cancel deal (05 · C4): what happens to the unpaid invoices (void them, or keep them open for work the brand will still
 * pay for), and a private reason that stays with the deal. The reason never reaches the brand. A part-paid invoice can't
 * be voided, so it stays open either way.
 */
export function CancelDealDialog({ deal, onClose }: { deal: DealDto | null; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (deal) { setReason(""); setKeep(false); setError(null); } }, [deal?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const unpaid = deal ? unpaidInvoices(deal) : [];
  const partPaid = deal ? liveInvoices(deal).filter((invoice) => invoice.status === "issued" && invoice.paidGrossMinor > 0) : [];
  const { money } = useMoneyContext();
  const amount = (minor: number) => formatMoneyExact(minor, money);
  const many = unpaid.length > 1;

  const confirm = async () => {
    if (!deal) return;
    setBusy(true);
    setError(null);
    try {
      const note = reason.trim() || null;
      // The server refuses a cancel that leaves an invoice standing unless it is told to keep it (05 · C4).
      if (!keep) for (const invoice of unpaid) await appStore.voidInvoice(invoice.id, { reason: note });
      const kept = partPaid.length + (keep ? unpaid.length : 0);
      await appStore.updateDeal(deal.id, { stage: "cancelled", ...(kept ? { keepInvoices: true } : {}), ...(note ? { cancelReason: note } : {}) });
      toast(kept ? `Deal cancelled. ${kept === 1 ? "Its invoice stays" : "Its invoices stay"} in Owed to you until ${kept === 1 ? "it's" : "they're"} paid.` : "Deal cancelled. It's under Cancelled on Deals, with its history.");
      onClose();
    } catch (failure) {
      setError(errorMessage(failure, "That didn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog open={deal !== null} onClose={onClose} title={deal ? `Cancel the ${dealWith(deal)} deal?` : "Cancel this deal?"} confirmLabel="Cancel deal" cancelLabel="Keep the deal" destructive busy={busy} busyLabel="Cancelling…" error={error} onConfirm={() => void confirm()}>
      {deal && (
        <div className="flex flex-col gap-4">
          <p>The pieces stop and leave Needs you. What&apos;s paid stays paid. Nothing is sent to <bdi>{dealWith(deal)}</bdi>.</p>
          {unpaid.length > 0 && (
            <fieldset className="flex flex-col gap-3">
              <legend className="sr-only">What happens to the unpaid {many ? "invoices" : "invoice"}</legend>
              {([
                { value: false, title: `Void the unpaid ${many ? "invoices" : "invoice"}`, hint: many ? `${unpaid.map((invoice) => `${invoice.number} (${amount(invoice.totalMinor)})`).join(" and ")} become void; their numbers stay used` : `${unpaid[0]!.number} · ${amount(unpaid[0]!.totalMinor)} becomes void; its number stays used` },
                { value: true, title: many ? "Keep them open" : "Keep it open", hint: `If they'll still pay for work done: ${many ? "they stay" : "it stays"} in Owed to you` },
              ] as const).map((option) => (
                <label key={String(option.value)} className="flex cursor-pointer items-start gap-3 text-[14px] text-ink">
                  <input type="radio" name="unpaid-invoices" className="mt-0.5 dd-check" checked={keep === option.value} onChange={() => setKeep(option.value)} />
                  <span><span className="block font-medium">{option.title}</span><span className="block text-[12.5px] leading-[18px] text-ink-3">{option.hint}</span></span>
                </label>
              ))}
            </fieldset>
          )}
          {partPaid.length > 0 && (
            <p className="rounded-xl bg-inset px-3.5 py-2.5 text-[13px] leading-[19px] text-ink-2">{partPaid.map((invoice, index) => <span key={invoice.id}>{index > 0 && " "}<b className="font-semibold text-ink">{invoice.number}</b> is part paid, so it can&apos;t be voided: {amount(invoice.totalMinor - invoice.paidGrossMinor)} stays in Owed to you.</span>)}</p>
          )}
          <TextArea label="Why? (only you see this)" rows={2} maxLength={300} placeholder="Brand paused the launch and may return in spring." value={reason} onChange={(event) => setReason(event.target.value)} />
        </div>
      )}
    </ConfirmDialog>
  );
}
