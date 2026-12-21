"use client";

import { useEffect, useState } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { formatMoneyExact, reminderTone, type DealDto, type InvoiceDto } from "@dealdock/core";
import { daysFrom, reminderText, type MoneyWordsContext, type ReminderTone } from "../../lib/deal-words";
import { dealWith } from "../../lib/deals";
import { appStore } from "../../lib/use-demo";
import { useLast } from "../sheet-parts";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { TextArea } from "../ui/field";
import { Sheet } from "../ui/sheet";
import { toast, toastAction } from "../ui/toast";

const TONES: ReadonlyArray<{ id: ReminderTone; label: string; words: string }> = [
  { id: "gentle", label: "Gentle", words: "gentle" },
  { id: "firm", label: "Firm", words: "firm" },
  { id: "final", label: "Final", words: "final" },
];

/** The words Docky's draft is steered by, per tone (sent as the draft's instruction). */
export const REMINDER_INSTRUCTION: Record<ReminderTone, string> = {
  gentle: "Gentle: a warm, short nudge.",
  firm: "Firm: say how many days late it is and ask when it'll be paid.",
  final: "Final: say how many days late it is and ask for payment within a week.",
};

/**
 * Remind (08 · C). The tone follows the days late (Gentle, Firm, Final) and can be changed. Nothing sends from here:
 * "Draft in conversation" writes the reminder as a draft in the brand's thread, where the person edits and sends it;
 * "Copy reminder" copies it for a chat or email outside DealDock. "Mark reminded" notes a reminder sent elsewhere.
 */
export function ReminderSheet({ deal, invoice, ctx, onClose }: { deal: DealDto | null; invoice: InvoiceDto | null; ctx: MoneyWordsContext; onClose: () => void }) {
  const shownDeal = useLast(deal);
  const shownInvoice = useLast(invoice);
  const [tone, setTone] = useState<ReminderTone>("gentle");
  const [text, setText] = useState("");
  const [drafting, setDrafting] = useState(false);
  const router = useRouter();
  const open = Boolean(deal && invoice);
  // Calendar days in the workspace time zone, as the Owed row counts them.
  const daysLate = shownInvoice ? Math.max(0, -daysFrom(shownInvoice.dueAt, ctx.now, ctx.timeZone)) : 0;
  useEffect(() => {
    if (!shownDeal || !shownInvoice || !open) return;
    const start = daysLate > 0 ? reminderTone(daysLate) : "gentle";
    setTone(start);
    setText(reminderText(shownDeal, shownInvoice, start, ctx));
    // Resets when the sheet opens for an invoice, never under the creator's edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoice?.id, open]);
  if (!shownDeal || !shownInvoice) return <Sheet open={false} onClose={onClose} title="Remind"><span /></Sheet>;
  const pick = (next: ReminderTone) => { setTone(next); setText(reminderText(shownDeal, shownInvoice, next, ctx)); };
  const brand = dealWith(shownDeal);
  const owed = formatMoneyExact(Math.max(0, shownInvoice.totalMinor - shownInvoice.paidGrossMinor), ctx.money);
  const threadId = shownDeal.threadId;
  const copy = async () => {
    if (!navigator.clipboard) { toast("Couldn't copy. Select the text and copy it yourself.", { tone: "error" }); return; }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast("Couldn't copy. Select the text and copy it yourself.", { tone: "error" });
      return;
    }
    toast(`Reminder copied. Paste it to ${brand}.`, { tone: "success" });
    void appStore.markInvoiceReminded(shownInvoice.id, "copied").catch(() => {});
    onClose();
  };
  const reminded = async () => {
    const done = await toastAction(() => appStore.markInvoiceReminded(shownInvoice.id, "sent"), { success: `Noted. You reminded ${brand}.`, fallback: "That didn't save. Try again." });
    if (done) onClose();
  };
  // The conversation's own draft route writes the reminder as a draft there; nothing is sent from here.
  const draftInConversation = async () => {
    if (!threadId) return;
    setDrafting(true);
    const done = await toastAction(
      () => appStore.generateDraft(threadId, { purpose: "payment_reminder", dealId: shownDeal.id, invoiceId: shownInvoice.id, instruction: REMINDER_INSTRUCTION[tone] }),
      { success: `Reminder drafted in ${brand}'s conversation`, fallback: "Docky couldn't draft that. Try again." },
    );
    setDrafting(false);
    if (done) { onClose(); router.push(`/thread/${encodeURIComponent(threadId)}`); }
  };
  const lateWords = daysLate > 0 ? `${daysLate} ${daysLate === 1 ? "day" : "days"} late` : "not due yet";
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Remind ${brand}`}
      description={<>{owed} · {shownInvoice.number} · {lateWords}</>}
      footer={(
        <>
          {/* The invoice menu calls it the same (09 · D1, D4): a reminder sent outside DealDock, noted here. */}
          <Button variant="ghost" className="mr-auto" onClick={() => void reminded()}>Mark reminded</Button>
          {threadId ? (
            <>
              <Button variant="secondary" icon={Copy} onClick={() => void copy()}>Copy reminder</Button>
              <Button variant="primary" icon={MessageCircle} loading={drafting} loadingLabel="Drafting…" onClick={() => void draftInConversation()}>Draft in conversation</Button>
            </>
          ) : (
            <Button variant="primary" icon={Copy} onClick={() => void copy()}>Copy reminder</Button>
          )}
        </>
      )}
    >
      <div className="flex flex-col gap-4 pb-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <div role="radiogroup" aria-label="Tone" className="inline-flex rounded-xl bg-inset p-1">
            {TONES.map((entry) => (
              <button key={entry.id} type="button" role="radio" aria-checked={tone === entry.id} onClick={() => pick(entry.id)} className={cx("dd-press rounded-lg px-3 py-1.5 text-[14px] font-semibold", tone === entry.id ? "bg-surface text-ink shadow-raised" : "text-ink-2 hover:text-ink")}>{entry.label}</button>
            ))}
          </div>
          {daysLate > 0 && <span className="text-caption text-ink-3">{lateWords}, so {TONES.find((entry) => entry.id === reminderTone(daysLate))?.words}</span>}
        </div>
        <TextArea label="Reminder" rows={5} value={text} onChange={(event) => setText(event.target.value)} />
        <p className="text-caption text-ink-3">
          {threadId ? "You can edit the words here or in the conversation. Nothing is sent until you send it there." : `${brand} has no conversation in DealDock, so you paste it in your own chat or email.`}
        </p>
      </div>
    </Sheet>
  );
}
