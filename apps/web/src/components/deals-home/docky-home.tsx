"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, ChevronRight, Clapperboard, IndianRupee, ListChecks, MessageSquareText, MessagesSquare } from "lucide-react";
import { formatMoneyExact, type DealDto } from "@dealdock/core";
import { dealWith, deliverableName } from "../../lib/deals";
import type { MoneyWordsContext } from "../../lib/deal-words";
import { dockyHref } from "../../lib/frame";
import { looksAgreed, readyFinds, type ReadyFind } from "../../lib/today-finds";
import { agoText, displayName } from "../../lib/format";
import { useApp, useFeature, usePaymentHints, usePostSuggestions } from "../../lib/use-demo";
import { Docky } from "../docky";
import { DockyHead, FindingCard, FindingNav, FindingQuote, FindingRow, FindingWhy } from "../docky-finding";
import { usePostScan } from "../detection";
import { DealSheet, PaidSheet, type Paying } from "../deals";
import { PaymentFinding, PostFinding } from "../deal/docky-noticed";
import { MarkPaidDialog, type MarkPaid } from "../deal/mark-paid-dialog";
import { Button } from "../ui/button";
import { buttonClasses } from "../ui/button-classes";
import { ChannelMark } from "../ui/channel-mark";
import { Count } from "../ui/card-head";
import { cx } from "../ui/cx";

type Shown = Extract<ReadyFind, { kind: "payment" | "post" | "agreed" }>;

function title(find: Shown, ctx: MoneyWordsContext): string {
  if (find.kind === "payment") return find.hint.amountMinor !== null ? `${formatMoneyExact(find.hint.amountMinor, ctx.money)} looks paid` : `${dealWith(find.deal)} says they paid`;
  if (find.kind === "post") return `A post looks like ${deliverableName(find.item.label)}`;
  return find.amountMinor ? `${displayName(find.thread.participant, find.thread.handle)} named a fee: ${formatMoneyExact(find.amountMinor, ctx.money)}` : `${displayName(find.thread.participant, find.thread.handle)} said yes`;
}

/** What Docky is asking about a find, after its title. */
function ask(find: Shown): string {
  if (find.kind === "payment") return "mark it paid?";
  if (find.kind === "post") return `for ${dealWith(find.deal)}?`;
  return "record the deal?";
}

/**
 * Docky noticed, across every deal (01 · C): the payments that look paid, the posts that look like a deliverable and
 * the conversations that read like a yes, one open at a time. Docky only asks; every yes goes through the sheet or
 * the button it has everywhere else. Hidden findings kinds follow their flags.
 */
export function DockyHome({ deals, now, ctx }: { deals: readonly DealDto[]; now: number; ctx: MoneyWordsContext }) {
  const paymentOn = useFeature("paymentDetection");
  const postOn = useFeature("postDetection");
  const page = useFeature("dockyPage");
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
  const summary = current ? `${title(current, ctx)}${count > 1 ? ` · and ${count - 1} more` : ""}` : watching ? "Nothing new. Docky is watching." : "Nothing new.";
  return (
    <section aria-labelledby="docky-home-heading" data-testid="docky-home" className={cx("flex min-w-0 flex-col rounded-card shadow-card", expanded || !current ? "bg-surface" : "bg-docky-tint lg:bg-surface")}>
      {!expanded && (
        <button type="button" data-testid="docky-home-line" aria-expanded={false} onClick={() => setExpanded(true)} className="dd-press flex min-h-14 w-full items-center gap-3 rounded-card px-4 py-3 text-left lg:hidden">
          <Docky mood={current ? "curious" : "happy"} size={36} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-[15px] font-[650] text-ink">Docky noticed <Count>{count}</Count></span>
            <span className="block truncate text-caption text-ink-2">{summary}</span>
          </span>
          {current && <span className="inline-flex shrink-0 items-center gap-0.5 text-[14px] font-semibold text-docky-ink">Review<ChevronRight aria-hidden size={15} /></span>}
        </button>
      )}
      <div className={cx("min-w-0 flex-1 flex-col", expanded ? "flex" : "hidden lg:flex")}>
      <DockyHead id="docky-home-heading" count={count} mood={current ? "curious" : "happy"} className="px-4 pb-2.5 pt-3.5" nav={<FindingNav at={at} count={count} onStep={(by) => setIndex(at + by)} />} />
      {!current ? (
        <div className="flex flex-1 flex-col items-center gap-2 px-6 py-8 text-center">
          <Docky mood="happy" size={56} />
          <p className="text-[15px] font-semibold text-ink">Nothing new</p>
          <p className="max-w-[36ch] text-[13.5px] text-ink-2">{watching ? "Docky reads your messages and your posts, and only suggests. Nothing changes until you say so." : "When a conversation reads like a yes, Docky offers to record the deal here. Nothing changes until you say so."}</p>
        </div>
      ) : (
        <>
          <div className="mx-3.5" key={current.key}>
            {current.kind === "payment" && <PaymentFinding hint={current.hint} deal={current.deal} now={now} ctx={ctx} onMarkPaid={setMarking} onPayDeal={setPaying} deep={count > 1} />}
            {current.kind === "post" && <PostFinding suggestion={current.suggestion} deal={current.deal} now={now} ctx={ctx} deep={count > 1} />}
            {current.kind === "agreed" && (
              <FindingCard deep={count > 1} tone="plain" icon={<ChannelMark channel={current.thread.channel ?? "instagram"} size={19} />} title={title(current, ctx)}
                detail={<>{current.thread.channel === "email" ? "In their email" : "In their DM"}{current.thread.lastMessageAt ? `, ${agoText(current.thread.lastMessageAt, now, ctx.locale ?? "en-IN", ctx.timeZone)}` : ""}</>}>
                {!current.thread.previewOutbound && current.thread.preview && <FindingQuote>&ldquo;<bdi>{current.thread.preview}</bdi>&rdquo;</FindingQuote>}
                <FindingWhy icon={<Check size={13} />}>It reads like a yes, and no deal is recorded yet</FindingWhy>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <Button size="sm" variant="primary" icon={Check} onClick={() => setRecording(current)}>Record a deal</Button>
                  <Link href={`/thread/${encodeURIComponent(current.thread.id)}`} aria-label={`See the message from ${displayName(current.thread.participant, current.thread.handle)}`} className={buttonClasses({ variant: "ghost", size: "sm" })}>See the message</Link>
                </div>
              </FindingCard>
            )}
          </div>
          {count > 1 && (
            <ul className="px-2 pb-1 [&>li+li]:border-t [&>li+li]:border-hairline">
              {finds.map((find, position) => position === at ? null : (
                <li key={find.key}>
                  <FindingRow onClick={() => setIndex(position)} title={title(find, ctx)} ask={ask(find)}
                    icon={find.kind === "payment" ? <IndianRupee size={14} /> : find.kind === "post" ? <Clapperboard size={14} /> : find.thread.channel === "email" ? <MessageSquareText size={14} /> : <MessagesSquare size={14} />} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <p className="mt-auto flex items-center justify-between gap-3 border-t border-hairline px-4 pb-3 pt-2.5 text-[12.5px] leading-5 text-ink-3">
        <Link href={dockyHref(page)} className="dd-press dd-hit inline-flex items-center gap-1.5 font-semibold text-brand hover:text-brand-strong"><ListChecks aria-hidden size={13} />{count > 1 ? "Review one at a time" : "See all his finds"}</Link>
        {expanded ? <button type="button" onClick={() => setExpanded(false)} className="font-semibold text-ink-2 hover:underline lg:hidden">Close</button> : null}
        <span className={cx(expanded && "max-lg:hidden")}>Docky only suggests</span>
      </p>
      </div>
      <MarkPaidDialog paying={marking} ctx={ctx} onClose={() => setMarking(null)} />
      <PaidSheet paying={paying} onClose={() => setPaying(null)} />
      {recording && <DealSheet open onClose={() => setRecording(null)} thread={recording.thread} />}
    </section>
  );
}
