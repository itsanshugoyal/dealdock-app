"use client";

import { useEffect, useState } from "react";
import { Check, CheckCheck, ChevronLeft, ChevronRight, ExternalLink, IndianRupee } from "lucide-react";
import { formatMoneyExact, matchReasonText, type DealDeliverable, type DealDto, type PaymentHintDto, type PostSuggestionDto } from "@dealdock/core";
import { dealWith, deliverableName } from "../../lib/deals";
import { agoText } from "../../lib/format";
import { hintInvoice } from "../../lib/today-finds";
import { runUndoable } from "../../lib/undo";
import { useMediaQuery } from "../../lib/keyboard";
import { appStore, useFeature, usePaymentHints, usePostSuggestions } from "../../lib/use-demo";
import { Docky } from "../docky";
import { ChannelMark } from "../ui/channel-mark";
import { usePopover } from "../ui/popover";
import { Sheet } from "../ui/sheet";
import { toast, toastAction } from "../ui/toast";
import { payingFor, tickedText, usePostScan } from "../detection";
import { PaidSheet, type Paying } from "../deals";
import { cx } from "../ui/cx";
import { Button, IconButton } from "../ui/button";
import { buttonClasses } from "../ui/button-classes";
import type { MoneyWordsContext } from "../../lib/deal-words";
import type { MarkPaid } from "./mark-paid-dialog";

type Finding = { kind: "payment"; key: string; hint: PaymentHintDto } | { kind: "post"; key: string; suggestion: PostSuggestionDto };

/**
 * Docky noticed (06 · 7, 10 · B): what DealDock found on this deal, one at a time. A payment that looks like this deal's
 * opens Mark paid; a post that looks like one of its pieces asks "Yes, it's live". Hidden when both detection flags are
 * off; with them on but nothing found it says "All caught up". Docky only asks: nothing changes until the person says so.
 */
export function DockyNoticed({ deal, now, ctx, onMarkPaid }: { deal: DealDto; now: number; ctx: MoneyWordsContext; onMarkPaid: (paying: MarkPaid) => void }) {
  const paymentOn = useFeature("paymentDetection");
  const postOn = useFeature("postDetection");
  usePostScan(postOn);
  const hints = usePaymentHints(paymentOn);
  const suggestions = usePostSuggestions(postOn);
  const [index, setIndex] = useState(0);
  const [paying, setPaying] = useState<Paying | null>(null);
  const [reviewing, setReviewing] = useState(false);
  // A phone sees Docky as one line; Review opens the finding in a bottom sheet (12). From tablets up the card sits in the side column.
  const wide = useMediaQuery("(min-width: 1024px)");
  const findings: Finding[] = [
    ...(paymentOn ? (hints.data ?? []).filter((hint) => hint.dealId === deal.id).map((hint): Finding => ({ kind: "payment", key: `pay-${hint.id}`, hint })) : []),
    ...(postOn ? (suggestions.data ?? []).filter((found) => found.dealId === deal.id).map((suggestion): Finding => ({ kind: "post", key: `post-${suggestion.id}`, suggestion })) : []),
  ];
  const count = findings.length;
  useEffect(() => { if (index >= count && count > 0) setIndex(count - 1); }, [index, count]);
  useEffect(() => { if (count === 0) setReviewing(false); }, [count]);
  if (!paymentOn && !postOn) return null;
  const current = findings[Math.min(index, Math.max(0, count - 1))];
  const money = (minor: number) => formatMoneyExact(minor, ctx.money);
  const summary = (find: Finding) => find.kind === "payment"
    ? (find.hint.amountMinor !== null ? `${money(find.hint.amountMinor)} looks paid` : "A message says they paid")
    : `A post looks like ${deliverableName(deal.terms.deliverables.find((entry) => entry.id === find.suggestion.deliverableId)?.label ?? "a piece")}`;
  const pay = (value: MarkPaid) => { setReviewing(false); onMarkPaid(value); };
  const payDeal = (value: Paying) => { setReviewing(false); setPaying(value); };

  const found = current && (
    <>
      <div className="flex items-center gap-3">
        <Docky mood="curious" size={40} />
        <div className="min-w-0 flex-1">
          <h2 id={wide ? "docky-heading" : undefined} className="flex items-center gap-2 text-[17px] font-semibold text-ink">Docky noticed <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-docky-tint px-1.5 text-label font-semibold text-docky-ink">{count}</span></h2>
          <p className="text-caption text-ink-3">Nothing changes until you say so</p>
        </div>
        {count > 1 && (
          <div className="flex items-center gap-1.5">
            <span className="text-label text-ink-2">{Math.min(index, count - 1) + 1} of {count}</span>
            <IconButton label="Previous finding" icon={ChevronLeft} variant="secondary" size="sm" disabled={index <= 0} onClick={() => setIndex((value) => Math.max(0, value - 1))} />
            <IconButton label="Next finding" icon={ChevronRight} variant="secondary" size="sm" disabled={index >= count - 1} onClick={() => setIndex((value) => Math.min(count - 1, value + 1))} />
          </div>
        )}
      </div>
      <div className="mt-3" key={current.key}>
        {current.kind === "payment"
          ? <PaymentFinding hint={current.hint} deal={deal} now={now} ctx={ctx} onMarkPaid={pay} onPayDeal={payDeal} />
          : <PostFinding suggestion={current.suggestion} deal={deal} now={now} ctx={ctx} />}
      </div>
    </>
  );

  if (!wide) {
    return (
      <section aria-labelledby="docky-heading" data-testid="docky-noticed" className={cx("rounded-card shadow-card", current ? "bg-docky-tint" : "bg-surface")}>
        {current ? (
          <button type="button" onClick={() => setReviewing(true)} className="dd-press flex min-h-14 w-full items-center gap-3 rounded-card px-4 py-3 text-left">
            <Docky mood="curious" size={36} />
            <span className="min-w-0 flex-1">
              <span id="docky-heading" className="block text-[15px] font-semibold text-ink">Docky noticed {count}</span>
              <span className="block truncate text-caption text-ink-2">{summary(current)}{count > 1 ? ` · and ${count - 1} more` : ""}</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-0.5 text-[14px] font-semibold text-docky-ink">Review<ChevronRight aria-hidden size={15} /></span>
          </button>
        ) : (
          <div className="flex items-center gap-3 px-4 py-3">
            <Docky mood="happy" size={36} />
            <p id="docky-heading" className="text-[14px] text-ink-2"><span className="font-semibold text-ink">All caught up.</span> Nothing to check on this deal.</p>
          </div>
        )}
        <Sheet open={reviewing} onClose={() => setReviewing(false)} title="Docky noticed" placement="side" initialFocus="title">{found}</Sheet>
        <PaidSheet paying={paying} onClose={() => setPaying(null)} />
      </section>
    );
  }

  return (
    <section aria-labelledby="docky-heading" data-testid="docky-noticed" className="rounded-card bg-surface p-4 shadow-card">
      {!current ? (
        <div className="flex flex-col items-center gap-2 px-2 py-3 text-center">
          <Docky mood="happy" size={72} />
          <h2 id="docky-heading" className="text-[16px] font-semibold text-ink">All caught up</h2>
          <p className="max-w-[34ch] text-[14px] text-ink-2">Docky reads your inbox{paymentOn ? ", the bank emails you forward" : ""}{postOn ? " and your new posts" : ""}. When something looks like money or a deliverable, it shows up here.</p>
        </div>
      ) : found}
      <PaidSheet paying={paying} onClose={() => setPaying(null)} />
    </section>
  );
}

export function PaymentFinding({ hint, deal, now, ctx, onMarkPaid, onPayDeal }: { hint: PaymentHintDto; deal: DealDto; now: number; ctx: MoneyWordsContext; onMarkPaid: (paying: MarkPaid) => void; onPayDeal: (paying: Paying) => void }) {
  const [busy, setBusy] = useState(false);
  const popover = usePopover("start");
  const invoice = hintInvoice(hint, deal);
  const notPayment = async () => {
    setBusy(true);
    try {
      await appStore.dismissPaymentHint(hint.id);
      popover.close();
      runUndoable({ message: "Docky won't read that message as a payment again", commit: async () => {}, reverse: () => appStore.restorePaymentHint(hint.id), onUndo: () => toast("Docky is reading it again.") });
    } catch (error) {
      toast(error instanceof Error && error.message ? error.message : "That didn't save. Try again.", { tone: "error" });
    }
    setBusy(false);
  };
  const money = (minor: number) => formatMoneyExact(minor, ctx.money);
  const tds = hint.tdsMinor ?? 0;
  const when = agoText(Date.parse(hint.at), now, ctx.locale ?? "en-IN", ctx.timeZone);
  const match = invoice && hint.amountMinor !== null ? `${money(hint.amountMinor)}${tds > 0 ? ` + 10% TDS (${money(tds)})` : ""} = invoice ${invoice.number}` : null;
  const open = () => {
    if (invoice && invoice.status === "issued") onMarkPaid({ deal, invoice, tdsMinor: hint.tdsMinor, source: { title: hint.sameThread ? "From your conversation" : "From a message", excerpt: hint.excerpt, when } });
    else onPayDeal(payingFor(hint, deal));
  };
  return (
    <div className="rounded-2xl bg-docky-tint p-3">
      <div className="flex items-start gap-3">
        <span aria-hidden className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface text-recovered"><IndianRupee size={16} /></span>
        <div className="min-w-0">
          <p className="text-[16px] font-semibold text-ink">{hint.amountMinor !== null ? `${money(hint.amountMinor)} looks paid` : `${dealWith(deal)} says they paid`}</p>
          <p className="text-[13px] text-ink-2">{dealWith(deal)} · {hint.sameThread ? "in your conversation" : "in your messages"}, {when}</p>
        </div>
      </div>
      <p className="mt-2 rounded-xl bg-surface px-3 py-2 text-[13px] text-ink-2">“{hint.excerpt}”</p>
      {match && <p className="mt-2 flex items-start gap-2 text-[13px] text-ink-2"><Check aria-hidden size={14} className="mt-0.5 shrink-0 text-ink-3" />{match}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="money" icon={CheckCheck} onClick={open} aria-label={`Mark paid: ${dealWith(deal)}`}>Mark paid</Button>
        <button type="button" {...popover.triggerProps} aria-haspopup="dialog" className={buttonClasses({ variant: "ghost", size: "sm" })} aria-label={`Not a payment: ${dealWith(deal)}`}>Not a payment</button>
      </div>
      <div {...popover.popoverProps} role="dialog" aria-label="Not a payment" className="dd-popover w-[min(320px,calc(100vw-16px))] p-4">
        <p className="text-[15px] font-semibold text-ink">Not a payment?</p>
        <p className="mt-1 text-[13.5px] text-ink-2">Docky stops reading this message as one. Nothing else changes, and you can undo it.</p>
        <div className="mt-3 flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => popover.close()}>Cancel</Button>
          <Button size="sm" variant="primary" loading={busy} onClick={() => void notPayment()}>Not a payment</Button>
        </div>
      </div>
    </div>
  );
}

export function PostFinding({ suggestion, deal, now, ctx }: { suggestion: PostSuggestionDto; deal: DealDto; now: number; ctx: MoneyWordsContext }) {
  const item: DealDeliverable | undefined = deal.terms.deliverables.find((entry) => entry.id === suggestion.deliverableId);
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const name = item ? deliverableName(item.label) : "the post";
  const answer = async (yes: boolean) => {
    setBusy(yes ? "yes" : "no");
    if (yes) {
      await toastAction(() => appStore.confirmPostSuggestion(suggestion.id), { success: `${name}: live.${tickedText(suggestion)}`, fallback: "That didn't save. Try again." });
    } else {
      try {
        await appStore.dismissPostSuggestion(suggestion.id);
        runUndoable({ message: "Docky won't ask about this post again", commit: async () => {}, reverse: () => appStore.restorePostSuggestion(suggestion.id), onUndo: () => toast("Docky will ask again.") });
      } catch (error) {
        toast(error instanceof Error && error.message ? error.message : "That didn't save. Try again.", { tone: "error" });
      }
    }
    setBusy(null);
  };
  return (
    <div className="rounded-2xl bg-docky-tint p-3">
      <div className="flex items-start gap-3">
        <span aria-hidden className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface text-docky-ink"><ChannelMark channel="instagram" size={20} /></span>
        <div className="min-w-0">
          <p className="text-[16px] font-semibold text-ink">A post looks like {name}</p>
          <p className="text-[13px] text-ink-2">{suggestion.postedAt ? `Posted ${agoText(Date.parse(suggestion.postedAt), now, ctx.locale ?? "en-IN", ctx.timeZone)} · ` : ""}<a href={suggestion.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium underline underline-offset-2">View post<ExternalLink aria-hidden size={11} /></a></p>
        </div>
      </div>
      {suggestion.caption && <p className="mt-2 line-clamp-3 rounded-xl bg-surface px-3 py-2 text-[13px] text-ink-2">“{suggestion.caption}”</p>}
      <p className="mt-2 flex items-start gap-2 text-[13px] text-ink-2"><Check aria-hidden size={14} className="mt-0.5 shrink-0 text-ink-3" />{matchReasonText(suggestion.reasons)}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" icon={Check} loading={busy === "yes"} disabled={busy !== null} onClick={() => void answer(true)} aria-label={`Yes, it's live: ${name}, ${dealWith(deal)}`}>Yes, it&apos;s live</Button>
        <Button size="sm" variant="ghost" loading={busy === "no"} disabled={busy !== null} onClick={() => void answer(false)} aria-label={`Not this post: ${name}, ${dealWith(deal)}`}>Not this</Button>
      </div>
    </div>
  );
}
