"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, CircleAlert, CircleCheck, Copy, MessageCircleQuestionMark, Lock, Pencil, Plus } from "lucide-react";
import type { DealDto, DealTerms } from "@dealdock/core";
import { agreedWords, askAboutTerms, contactNameOf, exclusivityKind, openTerms, weekdayDate, type MoneyWordsContext, type OpenTerm } from "../../lib/deal-words";
import { dealWith } from "../../lib/deals";
import { dayKey } from "../../lib/format";
import { endOfDayIso } from "../../lib/deals";
import { runUndoable } from "../../lib/undo";
import { appStore } from "../../lib/use-demo";
import { copyText } from "../brand-review";
import { Button, buttonClasses } from "../ui/button";
import { MONEY_INPUT_ERROR, MoneyField, TextField, moneyFieldText } from "../ui/field";
import { Sheet } from "../ui/sheet";
import { toast, toastAction } from "../ui/toast";
import { parseMoneyInput } from "@dealdock/core";
import { SectionHead } from "./section-head";

const QUESTION: Record<OpenTerm, { label: string; ask: string }> = {
  usage: { label: "Usage rights", ask: "Can they run ads?" },
  exclusivity: { label: "Exclusivity", ask: "Other race events?" },
  revisions: { label: "Revisions", ask: "How many rounds per reel?" },
};

const NUMBER = ["", "One", "Two", "Three"];

const addMonths = (from: number, months: number) => { const at = new Date(from); at.setMonth(at.getMonth() + months); return at.toISOString(); };

type TermPatch = Partial<Pick<DealTerms, "usage" | "usageEndsAt" | "usageFeeMinor" | "exclusivity" | "exclusivityEndsAt" | "revisionsIncluded" | "revisionsUnlimited">>;

/** One term's form (10 · A3, A6, A7): usage rights, exclusivity or the revisions a deal includes. Saves in place with Undo. */
function TermDialog({ deal, term, ctx, onClose }: { deal: DealDto; term: OpenTerm | null; ctx: MoneyWordsContext; onClose: () => void }) {
  const [usage, setUsage] = useState<"organic" | "ads">("ads");
  const [months, setMonths] = useState("3");
  const [fee, setFee] = useState("");
  const [what, setWhat] = useState("");
  const [until, setUntil] = useState("");
  const [rounds, setRounds] = useState<"1" | "2" | "3" | "none">("2");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { terms } = deal;
  useEffect(() => {
    if (!term) return;
    setError(null);
    setUsage(terms.usage && /organic/i.test(terms.usage) ? "organic" : "ads");
    setMonths("3");
    setFee(moneyFieldText(terms.usageFeeMinor ?? null));
    setWhat(terms.exclusivity ?? "");
    setUntil(terms.exclusivityEndsAt ? dayKey(terms.exclusivityEndsAt, ctx.timeZone) : "");
    setRounds(terms.revisionsUnlimited ? "none" : terms.revisionsIncluded === 1 ? "1" : terms.revisionsIncluded === 3 ? "3" : "2");
    // Resets when the dialog opens for a term, never under the person's typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);
  if (!term) return <Sheet open={false} onClose={onClose} title="Add a term"><span /></Sheet>;

  const start = Math.max(ctx.now, ...deal.terms.deliverables.map((item) => (item.goLiveAt ? Date.parse(item.goLiveAt) : 0)));
  const count = Math.max(1, Math.min(36, Math.round(Number(months)) || 0));
  const endsAt = addMonths(start, count);
  const save = async () => {
    let patch: TermPatch;
    let name: string;
    if (term === "usage") {
      const feeMinor = fee ? parseMoneyInput(fee) : null;
      if (fee && feeMinor === null) { setError(MONEY_INPUT_ERROR); return; }
      patch = usage === "organic" ? { usage: "Organic only", usageEndsAt: null, usageFeeMinor: null } : { usage: `Ads too, ${count} ${count === 1 ? "month" : "months"}`, usageEndsAt: endsAt, usageFeeMinor: feeMinor };
      name = "Usage rights";
    } else if (term === "exclusivity") {
      if (!what.trim()) { setError("Say what you won't do."); return; }
      patch = { exclusivity: what.trim(), exclusivityEndsAt: until ? endOfDayIso(until, ctx.timeZone) : null };
      name = "Exclusivity";
    } else {
      patch = rounds === "none" ? { revisionsUnlimited: true, revisionsIncluded: null } : { revisionsUnlimited: false, revisionsIncluded: Number(rounds) };
      name = "Revisions";
    }
    setBusy(true);
    const before: TermPatch = { usage: terms.usage, usageEndsAt: terms.usageEndsAt, usageFeeMinor: terms.usageFeeMinor ?? null, exclusivity: terms.exclusivity, exclusivityEndsAt: terms.exclusivityEndsAt, revisionsIncluded: terms.revisionsIncluded, revisionsUnlimited: terms.revisionsUnlimited ?? false };
    const done = await toastAction(() => appStore.updateDeal(deal.id, { terms: patch }), { fallback: "That didn't save. Try again." });
    setBusy(false);
    if (!done) return;
    onClose();
    runUndoable({ message: `${name} added`, commit: async () => {}, reverse: () => appStore.updateDeal(deal.id, { terms: before }), onUndo: () => toast(`${name}: not agreed again.`) });
  };

  const segment = <T extends string>(value: T, options: ReadonlyArray<{ id: T; label: string }>, set: (next: T) => void, label: string) => (
    <div role="radiogroup" aria-label={label} className="dd-seg self-start">
      {options.map((option) => <button key={option.id} type="button" role="radio" aria-checked={value === option.id} onClick={() => set(option.id)}  >{option.label}</button>)}
    </div>
  );

  return (
    <Sheet
      open
      onClose={onClose}
      title={`Add ${QUESTION[term].label.toLowerCase()}`}
      description={<bdi>{dealWith(deal)}</bdi>}
      placement="dialog"
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="primary" loading={busy} loadingLabel="Saving…" onClick={() => void save()}>Save</Button></>}
    >
      <div className="flex flex-col gap-4 pb-1">
        {term === "usage" && (
          <>
            <p className="text-[14px] font-semibold text-ink">How can they use the reels?</p>
            {segment(usage, [{ id: "organic", label: "Organic only" }, { id: "ads", label: "Ads too" }], setUsage, "How they can use it")}
            {usage === "ads" && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField label="For how long (months)" type="number" inputMode="numeric" min={1} max={36} value={months} onChange={(event) => setMonths(event.target.value)} />
                  <MoneyField label="Extra fee" optional value={fee} error={error ?? undefined} onChange={(text) => setFee(text)} />
                </div>
                <p className="flex items-start gap-2 text-caption text-ink-3"><Check aria-hidden size={14} className="mt-0.5 shrink-0" />Ends {weekdayDate(endsAt, ctx.locale ?? "en-IN", ctx.timeZone)}, {count} {count === 1 ? "month" : "months"} after the last post goes live. Docky reminds you a week before, so you can ask to renew.</p>
              </>
            )}
          </>
        )}
        {term === "exclusivity" && (
          <>
            <TextField label="What you won't do" placeholder="Promote other race or running events" value={what} error={error ?? undefined} onChange={(event) => setWhat(event.target.value)} />
            <TextField label="Until" type="date" value={until} onChange={(event) => setUntil(event.target.value)} />
          </>
        )}
        {term === "revisions" && (
          <>
            <p className="text-[14px] font-semibold text-ink">Rounds of changes per reel</p>
            {segment(rounds, [{ id: "1", label: "1" }, { id: "2", label: "2" }, { id: "3", label: "3" }, { id: "none", label: "No limit" }], setRounds, "Rounds of changes")}
            <p className="text-caption text-ink-3">The facts line then says how many are used, and a request past it writes a polite note about the extra round.</p>
          </>
        )}
        <p className="flex items-center gap-1.5 text-caption text-ink-3"><Lock aria-hidden size={13} />Only your deal changes. Nothing is sent to the brand.</p>
      </div>
    </Sheet>
  );
}

/** "Ask Riya" (10 · A2): one message about every open term, to copy and send yourself. */
function AskSheet({ deal, open, onClose }: { deal: DealDto; open: OpenTerm[]; onClose: () => void }) {
  const [picked, setPicked] = useState<OpenTerm[]>(open);
  useEffect(() => setPicked(open), [open.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const who = contactNameOf(deal);
  const text = askAboutTerms(open.filter((id) => picked.includes(id)), deal, who);
  return (
    <Sheet
      open
      onClose={onClose}
      title={`Ask ${who ?? "the brand"} about what's open`}
      description="Pick what to ask. We write the question; you send it."
      placement="dialog"
      footer={<><span className="mr-auto flex items-center gap-1.5 text-caption text-ink-3"><Lock aria-hidden size={13} />Paste it in your chat. DealDock never sends it.</span><Button variant="primary" icon={Copy} disabled={picked.length === 0} onClick={() => void copyText(text, "Question copied. Paste it in your reply.")}>Copy message</Button></>}
    >
      <div className="flex flex-col gap-3 pb-1">
        <ul className="flex flex-col">
          {open.map((id) => (
            <li key={id}>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5 text-[14px] text-ink">
                <input type="checkbox" className="mt-0.5 dd-check" checked={picked.includes(id)} onChange={(event) => setPicked((list) => (event.target.checked ? [...list, id] : list.filter((entry) => entry !== id)))} />
                <span><span className="block font-semibold">{QUESTION[id].label}</span><span className="block text-caption text-ink-3">{id === "exclusivity" ? `Other ${exclusivityKind(deal)}, and for how long` : QUESTION[id].ask}</span></span>
              </label>
            </li>
          ))}
        </ul>
        {text && <p data-testid="ask-message" className="whitespace-pre-wrap break-words rounded-xl bg-inset px-3 py-2.5 text-[13.5px] leading-5 text-ink">{text}</p>}
        {deal.threadId && <Link href={`/thread/${encodeURIComponent(deal.threadId)}`} className={buttonClasses({ variant: "ghost", className: "self-start" })}>Open the conversation</Link>}
      </div>
    </Sheet>
  );
}

/**
 * What was agreed (06 · 6, 10 · A): the five terms every deal has in one row, the extras agreed on top, and one amber
 * strip for what wasn't agreed, each with "+ Add". Nothing guesses a value: not agreed stays in the strip.
 */
export function TermsSection({ deal, ctx, taxPercent, onEditDeal }: { deal: DealDto; ctx: MoneyWordsContext; taxPercent: number; onEditDeal: () => void }) {
  const [adding, setAdding] = useState<OpenTerm | null>(null);
  const [asking, setAsking] = useState(false);
  const words = agreedWords(deal, ctx, taxPercent);
  const open = openTerms(deal.terms);
  const who = contactNameOf(deal);
  const row = (label: string, value: string, change?: () => void) => (
    <div key={label} className="min-w-0 px-4 pb-[13px] pt-3">
      <p className="flex items-center gap-[5px] text-[11.8px] leading-4 text-ink-3"><CircleCheck aria-hidden size={12} className="text-recovered" />{label}{change && <button type="button" onClick={change} aria-label={`Change ${label.toLowerCase()}`} className="dd-press ml-auto text-ink-3 hover:text-ink"><Pencil size={12} /></button>}</p>
      <p className="mt-[3px] break-words text-[13.3px] font-semibold leading-[18px] text-ink">{value}</p>
    </div>
  );
  return (
    <section id="terms" aria-labelledby="terms-heading" className="scroll-mt-28">
      <SectionHead
        id="terms-heading"
        title="What was agreed"
        summary={open.length > 0 ? <>Agreed {weekdayDate(deal.agreedAt, ctx.locale ?? "en-IN", ctx.timeZone)}. <b className="font-[650] text-ink">{NUMBER[open.length] ?? open.length} {open.length === 1 ? "thing wasn't" : "things weren't"} agreed.</b> Add {open.length === 1 ? "it" : "each one"} when you settle it, or ask {who ?? "the brand"} first.</> : `Agreed ${weekdayDate(deal.agreedAt, ctx.locale ?? "en-IN", ctx.timeZone)}. Nothing is left open.`}
        action={<Button size="sm" variant="ghost" icon={Pencil} onClick={onEditDeal}>Edit terms</Button>}
      />
      <div className="overflow-hidden rounded-card bg-surface shadow-card">
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 lg:divide-x lg:divide-hairline">
          {row("Fee", words.fee)}{row("Payment", words.payment)}{row("Pieces", words.pieces)}{row("Results", words.results)}{row("Post as", words.postAs)}
        </div>
        {words.extras.length > 0 && (
          <div className="grid border-t border-hairline sm:grid-cols-3 sm:divide-x sm:divide-hairline">
            {words.extras.map((extra) => row(extra.label, extra.value, () => setAdding(extra.id)))}
          </div>
        )}
        {open.length > 0 && (
          <div data-testid="not-agreed" className="flex flex-wrap items-center gap-2.5 border-t border-[color-mix(in_oklab,var(--dd-hero-waiting)_35%,var(--dd-hairline))] bg-[color-mix(in_oklab,var(--dd-waiting-tint)_42%,var(--dd-surface))] px-4 py-2.5">
            <span className="flex items-center gap-1.5 pr-1 text-eyebrow uppercase text-waiting"><CircleAlert aria-hidden size={13} />Not agreed</span>
            {open.map((id) => (
              <div key={id} className="flex min-w-0 flex-1 basis-40 items-center gap-1.5 rounded-[10px] bg-surface py-1.5 pl-2.5 pr-1.5 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-hero-waiting)_35%,var(--dd-hairline))]">
                <div className="min-w-0 flex-1">
                  <p className="text-[12.8px] font-[650] leading-[18px] text-ink">{QUESTION[id].label}</p>
                  <p className="truncate text-[11.5px] leading-4 text-ink-3">{id === "revisions" ? revisionsHint(deal) : id === "exclusivity" ? `Other ${exclusivityKind(deal)}?` : QUESTION[id].ask}</p>
                </div>
                <Button size="sm" variant="secondary" icon={Plus} onClick={() => setAdding(id)} aria-label={`Add ${QUESTION[id].label.toLowerCase()}`} className="!h-6 !gap-1 !rounded-[7px] !px-2 !text-[11.8px]">Add</Button>
              </div>
            ))}
            <Button size="sm" variant="secondary" icon={MessageCircleQuestionMark} onClick={() => setAsking(true)}>Ask {who ?? "the brand"}</Button>
          </div>
        )}
      </div>
      {adding && <TermDialog deal={deal} term={adding} ctx={ctx} onClose={() => setAdding(null)} />}
      {asking && <AskSheet deal={deal} open={open} onClose={() => setAsking(false)} />}
    </section>
  );
}

function revisionsHint(deal: DealDto): string {
  const used = Math.max(0, ...deal.terms.deliverables.map((item) => item.revisionsUsed ?? 0));
  return used > 0 ? `${used} used, no limit agreed` : "How many rounds per reel?";
}
