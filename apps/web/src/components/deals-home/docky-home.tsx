"use client";

import { useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, CircleDollarSign, MessagesSquare } from "lucide-react";
import { formatMoneyExact, type DealDto } from "@dealdock/core";
import { dealWith, deliverableName } from "../../lib/deals";
import type { MoneyWordsContext } from "../../lib/deal-words";
import { looksAgreed, readyFinds, type ReadyFind } from "../../lib/today-finds";
import { agoText, displayName } from "../../lib/format";
import { useApp, useFeature, usePaymentHints, usePostSuggestions } from "../../lib/use-demo";
import { Docky } from "../docky";
import { usePostScan } from "../detection";
import { DealSheet, PaidSheet, type Paying } from "../deals";
import { PaymentFinding, PostFinding } from "../deal/docky-noticed";
import { MarkPaidDialog, type MarkPaid } from "../deal/mark-paid-dialog";
import { Button, IconButton } from "../ui/button";
import { ChannelMark } from "../ui/channel-mark";
import { cx } from "../ui/cx";

type Shown = Extract<ReadyFind, { kind: "payment" | "post" | "agreed" }>;

function title(find: Shown, ctx: MoneyWordsContext): string {
  if (find.kind === "payment") return find.hint.amountMinor !== null ? `${formatMoneyExact(find.hint.amountMinor, ctx.money)} looks paid` : `${dealWith(find.deal)} says they paid`;
  if (find.kind === "post") return `A post looks like ${deliverableName(find.item.label)}`;
  return find.amountMinor ? `${displayName(find.thread.participant, find.thread.handle)} named a fee: ${formatMoneyExact(find.amountMinor, ctx.money)}` : `${displayName(find.thread.participant, find.thread.handle)} said yes`;
}

/**
 * Docky noticed, across every deal (01 · C): the payments that look paid, the posts that look like a deliverable and
 * the conversations that read like a yes, one open at a time. Docky only asks; every yes goes through the sheet or
 * the button it has everywhere else. Hidden findings kinds follow their flags.
 */
export function DockyHome({ deals, now, ctx }: { deals: readonly DealDto[]; now: number; ctx: MoneyWordsContext }) {
  const paymentOn = useFeature("paymentDetection");
  const postOn = useFeature("postDetection");
  const { threads } = useApp();
  usePostScan(postOn);
  const hints = usePaymentHints(paymentOn);
  const suggestions = usePostSuggestions(postOn);
  const [index, setIndex] = useState(0);
  // On a phone Docky is one line until the person opens it; from tablets up the card is always open.
  const [expanded, setExpanded] = useState(false);
  const [marking, setMarking] = useState<MarkPaid | null>(null);
  const [paying, setPaying] = useState<Paying | null>(null);
  const [recording, setRecording] = useState<Extract<ReadyFind, { kind: "agreed" }> | null>(null);
  const finds = readyFinds({
    now,
    closed: threads.filter(looksAgreed),
    deals,
    hints: paymentOn ? hints.data ?? [] : null,
    suggestions: postOn ? suggestions.data ?? [] : null,
    brandReview: false,
    readyToInvoice: false,
  }).filter((find): find is Shown => find.kind === "payment" || find.kind === "post" || find.kind === "agreed");
  const count = finds.length;
  useEffect(() => { if (index >= count && count > 0) setIndex(count - 1); }, [index, count]);
  const at = Math.min(index, Math.max(0, count - 1));
  const current = finds[at];

  const watching = paymentOn || postOn;
  const summary = current ? `${title(current, ctx)}${count > 1 ? ` · and ${count - 1} more` : ""}` : watching ? "Nothing new. Docky checks hourly." : "Nothing new.";
  return (
    <section aria-labelledby="docky-home-heading" data-testid="docky-home" className={cx("flex min-w-0 flex-col rounded-card shadow-card", expanded || !current ? "bg-surface" : "bg-docky-tint lg:bg-surface")}>
      {!expanded && (
        <button type="button" data-testid="docky-home-line" aria-expanded={false} onClick={() => setExpanded(true)} className="dd-press flex min-h-14 w-full items-center gap-3 rounded-card px-4 py-3 text-left lg:hidden">
          <Docky mood={current ? "curious" : "happy"} size={36} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-[15px] font-semibold text-ink">Docky noticed <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-docky-tint px-1.5 text-label font-semibold text-docky-ink">{count}</span></span>
            <span className="block truncate text-caption text-ink-2">{summary}</span>
          </span>
          {current && <span className="inline-flex shrink-0 items-center gap-0.5 text-[14px] font-semibold text-docky-ink">Review<ChevronRight aria-hidden size={15} /></span>}
        </button>
      )}
      <div className={cx("min-w-0 flex-col", expanded ? "flex" : "hidden lg:flex")}>
      <div className="flex items-center gap-3 px-5 pt-4">
        <Docky mood={current ? "curious" : "happy"} size={40} />
        <div className="min-w-0 flex-1">
          <h2 id="docky-home-heading" className="flex items-center gap-2 text-[17px] font-semibold text-ink">Docky noticed <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-docky-tint px-1.5 text-label font-semibold text-docky-ink">{count}</span></h2>
          <p className="text-caption text-ink-3">Nothing changes until you say so</p>
        </div>
        {count > 1 && (
          <div className="flex items-center gap-1.5">
            <span className="text-label text-ink-2">{at + 1} of {count}</span>
            <IconButton label="Previous finding" icon={ChevronLeft} variant="secondary" size="sm" disabled={at <= 0} onClick={() => setIndex(at - 1)} />
            <IconButton label="Next finding" icon={ChevronRight} variant="secondary" size="sm" disabled={at >= count - 1} onClick={() => setIndex(at + 1)} />
          </div>
        )}
      </div>
      {!current ? (
        <div className="flex flex-1 flex-col items-center gap-2 px-6 py-8 text-center">
          <Docky mood="happy" size={56} />
          <p className="text-[15px] font-semibold text-ink">Nothing new</p>
          <p className="max-w-[36ch] text-[13.5px] text-ink-2">{watching ? "Docky checks your inbox and posts hourly and only suggests; nothing changes until you say so." : "When a conversation reads like a yes, Docky offers to record the deal here. Nothing changes until you say so."}</p>
        </div>
      ) : (
        <>
          <div className="mx-3 mt-3" key={current.key}>
            {current.kind === "payment" && <PaymentFinding hint={current.hint} deal={current.deal} now={now} ctx={ctx} onMarkPaid={setMarking} onPayDeal={setPaying} />}
            {current.kind === "post" && <PostFinding suggestion={current.suggestion} deal={current.deal} now={now} ctx={ctx} />}
            {current.kind === "agreed" && (
              <div className="rounded-2xl bg-docky-tint p-3">
                <div className="flex items-start gap-3">
                  <span aria-hidden className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface"><ChannelMark channel={current.thread.channel ?? "instagram"} size={20} /></span>
                  <div className="min-w-0">
                    <p className="text-[16px] font-semibold text-ink">{title(current, ctx)}</p>
                    <p className="text-[13px] text-ink-2">{current.thread.lastMessageAt ? agoText(current.thread.lastMessageAt, now, ctx.locale ?? "en-IN", ctx.timeZone) : ""} · no deal recorded yet</p>
                  </div>
                </div>
                <div className="mt-3"><Button size="sm" variant="primary" icon={Check} onClick={() => setRecording(current)}>Record a deal</Button></div>
              </div>
            )}
          </div>
          {count > 1 && (
            <ul className="mt-2 px-3 pb-2">
              {finds.map((find, position) => position === at ? null : (
                <li key={find.key}>
                  <button type="button" onClick={() => setIndex(position)} className={cx("dd-press flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-inset")}>
                    <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-docky-tint text-docky-ink">{find.kind === "payment" ? <CircleDollarSign size={15} /> : <MessagesSquare size={15} />}</span>
                    <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-ink">{title(find, ctx)}</span>
                    <ChevronRight aria-hidden size={15} className="shrink-0 text-ink-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <p className="mt-auto flex items-center justify-between border-t border-hairline px-5 py-3 text-caption text-ink-3">{watching ? "Docky checks hourly" : "Docky only suggests"}{expanded && <button type="button" onClick={() => setExpanded(false)} className="font-semibold text-ink-2 hover:underline lg:hidden">Close</button>}</p>
      </div>
      <MarkPaidDialog paying={marking} ctx={ctx} onClose={() => setMarking(null)} />
      <PaidSheet paying={paying} onClose={() => setPaying(null)} />
      {recording && <DealSheet open onClose={() => setRecording(null)} thread={recording.thread} />}
    </section>
  );
}
