"use client";

import { useState, type ReactNode } from "react";
import { latestReview, reviewMessage, type DealDto, type InvoiceKind, type PieceTab } from "@dealdock/core";
import { nextStep } from "../../lib/deal-work";
import { pieceResultsText, type MoneyWordsContext } from "../../lib/deal-words";
import type { NextUpRow } from "../../lib/next-up-rows";
import { dealWith, deliverableName } from "../../lib/deals";
import { copyInvoiceLink } from "../../lib/invoice-link";
import { appStore } from "../../lib/use-demo";
import { copyText, reviewUrl, ReviewSheet } from "../brand-review";
import { DealSheet, ProofSheet } from "../deals";
import { InvoiceSheet } from "../invoices";
import { CopyPitchSheet } from "../renewals";
import { toastAction } from "../ui/toast";
import { ReminderSheet } from "./reminder-sheet";

/**
 * What a Next up row's button does, for one deal: copy a message, open a sheet or change the deal. Nothing here sends
 * anything. The deal page passes `onReminder` (its Money section owns the reminder sheet); anywhere else the hook
 * opens the reminder sheet itself. `sheets` goes once next to the buttons that call `run`.
 */
export function useNextUpActions(deal: DealDto, ctx: MoneyWordsContext, { onOpenPiece, onReminder }: { onOpenPiece: (pieceId: string, tab?: PieceTab) => void; onReminder?: (invoiceId: string | null) => void }): { run: (row: NextUpRow) => Promise<void>; sheets: ReactNode } {
  const [sharing, setSharing] = useState<{ pieceId: string; round: number } | null>(null);
  const [invoicing, setInvoicing] = useState<InvoiceKind | null>(null);
  const [proofing, setProofing] = useState(false);
  const [pitching, setPitching] = useState(false);
  const [editing, setEditing] = useState(false);
  const [reminding, setReminding] = useState<string | null>(null);

  const run = async (row: NextUpRow) => {
    const id = row.action?.id;
    const item = deal.terms.deliverables.find((entry) => entry.id === row.pieceId);
    const link = item ? latestReview(deal, item.id) : null;
    switch (id) {
      case "reminder":
        if (onReminder) onReminder(row.invoiceId);
        else setReminding(row.invoiceId ?? (deal.invoices ?? []).find((invoice) => invoice.status === "issued")?.id ?? null);
        break;
      case "share":
      case "share_next":
        if (item) setSharing({ pieceId: item.id, round: (link?.status === "changes" ? link.round : 0) + 1 });
        break;
      case "copy_review_link":
        if (item && link && link.status === "open") await copyText(reviewMessage(deliverableName(item.label), reviewUrl(link.token), link.round), "Review link copied. Paste it in your reply.");
        else if (item) onOpenPiece(item.id, "review");
        break;
      case "checklist": if (item) onOpenPiece(item.id, "post"); break;
      case "open_piece": if (item) onOpenPiece(item.id); break;
      case "add_dates": setEditing(true); break;
      case "create_invoice": setInvoicing(row.invoiceKind ?? "full"); break;
      case "copy_results": if (item) await copyText(pieceResultsText(deal, item, ctx), "Results message copied. Paste it in your reply."); break;
      case "save_numbers": setProofing(true); break;
      case "pitch": setPitching(true); break;
      case "copy_invoice_link": {
        const invoice = (deal.invoices ?? []).find((entry) => entry.id === row.invoiceId);
        if (invoice) await copyInvoiceLink(invoice, dealWith(deal));
        break;
      }
      case "mark_done": {
        const step = item ? nextStep(item) : null;
        if (item && step) await toastAction(() => appStore.updateDeliverable(deal.id, item.id, step.status === "approved" ? { status: step.status, approvedVia: "chat" } : { status: step.status }), { success: `${deliverableName(item.label)}: done.`, fallback: "That didn't save. Try again." });
        break;
      }
    }
  };

  const remindingInvoice = reminding ? (deal.invoices ?? []).find((invoice) => invoice.id === reminding) ?? null : null;
  const sheets = (
    <>
      {sharing && (() => { const item = deal.terms.deliverables.find((entry) => entry.id === sharing.pieceId); return item ? <ReviewSheet deal={deal} item={item} round={sharing.round} onClose={() => setSharing(null)} /> : null; })()}
      <InvoiceSheet deal={invoicing ? deal : null} kind={invoicing ?? undefined} onClose={() => setInvoicing(null)} />
      <ProofSheet deal={proofing ? deal : null} onClose={() => setProofing(false)} />
      {editing && <DealSheet open deal={deal} onClose={() => setEditing(false)} />}
      <CopyPitchSheet deal={pitching ? deal : null} onClose={() => setPitching(false)} />
      {!onReminder && <ReminderSheet deal={remindingInvoice ? deal : null} invoice={remindingInvoice} ctx={ctx} onClose={() => setReminding(null)} />}
    </>
  );
  return { run, sheets };
}
