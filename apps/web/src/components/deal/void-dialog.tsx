"use client";

import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import type { InvoiceDto } from "@dealdock/core";
import { appStore } from "../../lib/use-demo";
import { TextField } from "../ui/field";
import { ConfirmDialog } from "../ui/sheet";
import { useLast } from "../sheet-parts";
import { toastAction } from "../ui/toast";

/** Void an invoice (09 · F): a red button, an optional private reason, and the note that its number is never reused. No Undo: the dialog was the check. */
export function VoidDialog({ invoice, brand, onClose, onVoided }: { invoice: InvoiceDto | null; brand: string; onClose: () => void; onVoided?: () => void }) {
  const shown = useLast(invoice);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (invoice) setReason(""); }, [invoice?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const confirm = async () => {
    if (!invoice) return;
    setBusy(true);
    const done = await toastAction(() => appStore.voidInvoice(invoice.id, { reason: reason.trim() || null }), { success: `Invoice ${invoice.number} voided. Its number stays used.`, fallback: "The invoice wasn't voided. Try again." });
    setBusy(false);
    if (done) { onClose(); onVoided?.(); }
  };
  return (
    <ConfirmDialog open={invoice !== null} onClose={onClose} title={`Void invoice ${shown?.number ?? ""}?`} confirmLabel="Void invoice" cancelLabel="Keep it" destructive busy={busy} busyLabel="Voiding…" onConfirm={() => void confirm()}>
      {shown && (
        <div className="flex flex-col gap-3">
          <p><bdi>{brand}</bdi> can&apos;t pay it after this. The number stays used, because invoice numbers are never reused. If the amount changed, void it and create a new one.</p>
          <TextField label="Why? (only you see this)" maxLength={300} placeholder="Amount changed: 1 reel instead of 2" value={reason} onChange={(event) => setReason(event.target.value)} />
          <p className="flex items-center gap-1.5 text-caption text-ink-3"><Lock aria-hidden size={13} />Nothing is sent. Tell {brand} yourself.</p>
        </div>
      )}
    </ConfirmDialog>
  );
}

