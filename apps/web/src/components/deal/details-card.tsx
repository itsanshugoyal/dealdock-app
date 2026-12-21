"use client";

import Link from "next/link";
import { useState } from "react";
import { Pencil } from "lucide-react";
import { liveInvoices, type DealDto } from "@dealdock/core";
import { contactNameOf, weekdayDate, type MoneyWordsContext } from "../../lib/deal-words";
import { dealTypeText } from "../../lib/format";
import { appStore } from "../../lib/use-demo";
import { Button } from "../ui/button";
import { DealTypeSelect, TextArea, TextField } from "../ui/field";
import { Avatar } from "../ui/sender";
import { toastAction } from "../ui/toast";
import type { DealType } from "@dealdock/core";

/**
 * Details (06 · 8, 10 · C): who, what type, when agreed, who reviews on the brand's side, who invoices go to and a
 * private note. Edit changes the type, the reviewer's name and the note in place; the creator and the agreed day stay.
 */
export function DetailsCard({ deal, ctx, creator }: { deal: DealDto; ctx: MoneyWordsContext; creator: string | null }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState<DealType>(deal.dealType);
  const [reviewer, setReviewer] = useState("");
  const [note, setNote] = useState("");
  const billTo = liveInvoices(deal).at(-1)?.billTo ?? deal.invoices?.at(-1)?.billTo ?? null;
  const contact = contactNameOf(deal);
  const typedContact = deal.terms.contactName?.trim() || null;
  const start = () => { setType(deal.dealType); setReviewer(typedContact ?? ""); setNote(deal.terms.notes ?? ""); setEditing(true); };
  const save = async () => {
    setBusy(true);
    const done = await toastAction(() => appStore.updateDeal(deal.id, { dealType: type, terms: { contactName: reviewer.trim() || null, notes: note.trim() || null } }), { success: "Saved.", fallback: "That didn't save. Try again." });
    setBusy(false);
    if (done) setEditing(false);
  };
  const row = (label: string, value: React.ReactNode, sub?: React.ReactNode) => (
    <div key={label} className="flex items-start gap-3 border-t border-hairline py-2.5 first:border-t-0">
      <dt className="w-[92px] shrink-0 text-[13px] leading-5 text-ink-3">{label}</dt>
      <dd className="min-w-0 flex-1 break-words text-[13.5px] font-semibold leading-5 text-ink">{value}{sub && <span className="block text-[12.5px] font-normal leading-[18px] text-ink-3">{sub}</span>}</dd>
    </div>
  );
  return (
    <section aria-labelledby="details-heading" data-testid="details-card" className="rounded-card bg-surface px-[18px] pb-2 pt-3.5 shadow-card">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 id="details-heading" className="text-[15px] font-[650] tracking-[-0.01em] text-ink">Details</h2>
        {editing ? (
          <div className="flex gap-2"><Button size="sm" variant="ghost" onClick={() => setEditing(false)} disabled={busy}>Cancel</Button><Button size="sm" variant="primary" loading={busy} onClick={() => void save()}>Save</Button></div>
        ) : <Button size="sm" variant="ghost" icon={Pencil} onClick={start}>Edit</Button>}
      </div>
      {editing ? (
        <div className="flex flex-col gap-4 py-2">
          <DealTypeSelect label="Type" value={type} onChange={setType} />
          <TextField label="Reviews reels" placeholder="Riya" maxLength={60} value={reviewer} onChange={(event) => setReviewer(event.target.value)} helper="Used in the words DealDock writes for you to send." />
          <TextArea label="Note" rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} helper="Only you see it." />
        </div>
      ) : (
        <dl>
          {creator && row("Creator", <span className="inline-flex items-center gap-1.5"><Avatar handle={creator} size={18} />@{creator}</span>)}
          {row("Type", dealTypeText(deal.dealType))}
          {row("Agreed", weekdayDate(deal.agreedAt, ctx.locale ?? "en-IN", ctx.timeZone), deal.threadId ? <Link href={`/thread/${encodeURIComponent(deal.threadId)}`} className="font-medium text-brand hover:text-brand-strong">Open the conversation</Link> : "No conversation in DealDock")}
          {row("Reviews reels", contact ?? "Not set", typedContact ? null : contact ? "The name on the review link" : "Add a name with Edit")}
          {billTo && row("Bill to", billTo.name, [billTo.city, billTo.taxNumber ? `GSTIN ${billTo.taxNumber}` : null].filter(Boolean).join(" · ") || undefined)}
          {row("Note", deal.terms.notes ?? "None")}
        </dl>
      )}
    </section>
  );
}
