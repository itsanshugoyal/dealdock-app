"use client";

import { useEffect, useState } from "react";
import { liveInvoices, type DealDto } from "@dealdock/core";
import { dealWith } from "../../lib/deals";
import { errorMessage } from "../../lib/snapshot";
import { appStore } from "../../lib/use-demo";
import { TextArea } from "../ui/field";
import { ConfirmDialog } from "../ui/sheet";
import { toast } from "../ui/toast";

/** The unpaid invoices a cancel can void: issued, with no part of them paid (a part-paid invoice stays: it can't be voided). */
export const unpaidInvoices = (deal: DealDto) => liveInvoices(deal).filter((invoice) => invoice.status === "issued" && invoice.paidGrossMinor === 0);

/**
 * Cancel deal (05 · C, 11): a private reason that stays with the deal, and "Void the unpaid invoices" when there are
 * some. The reason never reaches the brand. Past deals keep it, so a pitch later remembers why it stopped.
 */
export function CancelDealDialog({ deal, onClose }: { deal: DealDto | null; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [voidThem, setVoidThem] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (deal) { setReason(""); setVoidThem(true); setError(null); } }, [deal?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const unpaid = deal ? unpaidInvoices(deal) : [];

  const confirm = async () => {
    if (!deal) return;
    setBusy(true);
    setError(null);
    try {
      const note = reason.trim() || null;
      if (voidThem) for (const invoice of unpaid) await appStore.voidInvoice(invoice.id, { reason: note });
      await appStore.updateDeal(deal.id, { stage: "cancelled", ...(note ? { cancelReason: note } : {}) });
      toast("Deal cancelled. It moved to past deals.");
      onClose();
    } catch (failure) {
      setError(errorMessage(failure, "That didn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmDialog open={deal !== null} onClose={onClose} title="Cancel this deal?" confirmLabel="Cancel deal" cancelLabel="Keep it" destructive busy={busy} busyLabel="Cancelling…" error={error} onConfirm={() => void confirm()}>
      {deal && (
        <div className="flex flex-col gap-4">
          <p>It moves to past deals and stops counting as owed. Nothing is sent to <bdi>{dealWith(deal)}</bdi>.</p>
          <TextArea label="Why? (only you see this)" rows={2} maxLength={300} placeholder="Brand paused the launch and may return in spring." value={reason} onChange={(event) => setReason(event.target.value)} />
          {unpaid.length > 0 && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[14px] text-ink">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-brand" checked={voidThem} onChange={(event) => setVoidThem(event.target.checked)} />
              Void the unpaid {unpaid.length === 1 ? "invoice" : `${unpaid.length} invoices`} ({unpaid.map((invoice) => invoice.number).join(", ")})
            </label>
          )}
        </div>
      )}
    </ConfirmDialog>
  );
}
