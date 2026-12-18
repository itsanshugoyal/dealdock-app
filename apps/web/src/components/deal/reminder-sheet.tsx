"use client";

import { useEffect, useState } from "react";
import { Copy, MessageSquareText, Pencil, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { DealDto, InvoiceDto } from "@dealdock/core";
import { reminderText, weekdayDate, type MoneyWordsContext, type ReminderTone } from "../../lib/deal-words";
import { dealWith } from "../../lib/deals";
import { formatMoneyExact } from "@dealdock/core";
import { appStore } from "../../lib/use-demo";
import { copyText } from "../brand-review";
import { useLast } from "../sheet-parts";
import { Button, buttonClasses } from "../ui/button";
import { cx } from "../ui/cx";
import { TextArea } from "../ui/field";
import { Sheet } from "../ui/sheet";
import { toastAction } from "../ui/toast";

/**
 * Draft a reminder (09 · D4): the words, in a friendly or a firm tone, to edit and copy. "Mark reminded" notes that the
 * person reminded them; DealDock never sends it, and with a conversation the person pastes it there as a draft they send.
 */
export function ReminderSheet({ deal, invoice, ctx, onClose }: { deal: DealDto | null; invoice: InvoiceDto | null; ctx: MoneyWordsContext; onClose: () => void }) {
  const shownDeal = useLast(deal);
  const shownInvoice = useLast(invoice);
  const [tone, setTone] = useState<ReminderTone>("friendly");
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const router = useRouter();
  const open = Boolean(deal && invoice);
  useEffect(() => {
    if (shownDeal && shownInvoice && open) { setTone("friendly"); setEditing(false); setText(reminderText(shownDeal, shownInvoice, "friendly", ctx)); }
    // Resets when the sheet opens for an invoice, never under the creator's edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoice?.id, open]);
  if (!shownDeal || !shownInvoice) return <Sheet open={false} onClose={onClose} title="Draft a reminder"><span /></Sheet>;
  const pick = (next: ReminderTone) => { setTone(next); setText(reminderText(shownDeal, shownInvoice, next, ctx)); };
  const brand = dealWith(shownDeal);
  const remind = async () => {
    setBusy(true);
    const done = await toastAction(() => appStore.markInvoiceReminded(shownInvoice.id), { success: "Marked as reminded.", fallback: "That didn't save. Try again." });
    setBusy(false);
    if (done) onClose();
  };
  const threadId = shownDeal.threadId;
  // The conversation's own draft route writes the reminder as a draft there; nothing is sent from here.
  const draftInConversation = async () => {
    if (!threadId) return;
    setDrafting(true);
    const done = await toastAction(() => appStore.generateDraft(threadId, { purpose: "payment_reminder", dealId: shownDeal.id, invoiceId: shownInvoice.id }), { fallback: "Docky couldn't draft that. Try again." });
    setDrafting(false);
    if (done) { onClose(); router.push(`/thread/${encodeURIComponent(threadId)}`); }
  };
  const late = Date.parse(shownInvoice.dueAt) < ctx.now;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Remind ${brand}`}
      description={<>{shownInvoice.number} · {formatMoneyExact(Math.max(0, shownInvoice.totalMinor - shownInvoice.paidGrossMinor), ctx.money)} · {late ? "was due" : "due"} {weekdayDate(shownInvoice.dueAt, ctx.locale ?? "en-IN", ctx.timeZone)}</>}
      footer={(
        <>
          <Button variant="ghost" loading={busy} onClick={() => void remind()} className="mr-auto">Mark reminded</Button>
          <Button variant="secondary" icon={Pencil} onClick={() => setEditing((value) => !value)}>{editing ? "Done editing" : "Edit"}</Button>
          <Button variant="primary" icon={Copy} onClick={() => void copyText(text, "Message copied. Paste it in your reply.")}>Copy message</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-4 pb-1">
        <div className="flex items-center gap-3">
          <span className="text-[14px] text-ink-2">Tone</span>
          <div role="radiogroup" aria-label="Tone" className="inline-flex rounded-xl bg-inset p-1">
            {(["friendly", "firm"] as const).map((entry) => (
              <button key={entry} type="button" role="radio" aria-checked={tone === entry} onClick={() => pick(entry)} className={cx("dd-press rounded-lg px-3 py-1.5 text-[14px] font-semibold capitalize", tone === entry ? "bg-surface text-ink shadow-raised" : "text-ink-2 hover:text-ink")}>{entry}</button>
            ))}
          </div>
        </div>
        {editing
          ? <TextArea label="Message" rows={5} value={text} onChange={(event) => setText(event.target.value)} />
          : <p data-testid="reminder-message" className="whitespace-pre-wrap rounded-2xl bg-inset px-4 py-3 text-[15px] text-ink">{text}</p>}
        <p className="flex gap-2 text-caption text-ink-3">
          <MessageSquareText aria-hidden size={14} className="mt-0.5 shrink-0" />
          <span>DealDock never sends it. {shownDeal.threadId ? "Paste it in your conversation with them and send it yourself." : `${brand} has no conversation in DealDock, so you paste it in your own chat or email.`}</span>
        </p>
        {threadId && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={Sparkles} loading={drafting} onClick={() => void draftInConversation()}>Draft it in the conversation</Button>
            <Link href={`/thread/${encodeURIComponent(threadId)}`} className={buttonClasses({ variant: "ghost" })}>Open the conversation</Link>
          </div>
        )}
      </div>
    </Sheet>
  );
}
