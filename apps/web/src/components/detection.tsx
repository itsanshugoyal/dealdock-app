"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, CheckCheck, ExternalLink } from "lucide-react";
import {
  matchReasonText,
  type BriefItemId, type DealDeliverable, type DealDto, type DisclosureItemId, type PaymentHintDto, type PostSuggestionDto,
} from "@dealdock/core";
import { dealWith, deliverableName } from "../lib/deals";
import { hintInvoice } from "../lib/today-finds";
import { agoText } from "../lib/format";
import { appStore, useFeature, useMoneyContext, usePaymentHints, usePostSuggestions } from "../lib/use-demo";
import { PaidSheet, type Paying } from "./deals";
import { Button } from "./ui/button";
import { MoneyValue } from "./ui/money-value";
import { toast, toastAction } from "./ui/toast";

/**
 * Posts and payments DealDock noticed (flags postDetection and
 * paymentDetection), on the deal page; Today lists them among Docky's finds
 * (components/today-finds.tsx) with the same handlers. Questions only: a yes
 * sets a deliverable live or opens the usual Mark paid sheet. Nothing changes
 * by itself, and nothing is sent.
 */

let scannedEpoch: number | null = null;
/** Read the creator's recent posts once per visit; the API reads each account at most every 30 minutes anyway. */
export function usePostScan(enabled: boolean) {
  useEffect(() => {
    const epoch = appStore.getSnapshot().epoch;
    if (!enabled || scannedEpoch === epoch) return;
    scannedEpoch = epoch;
    // A seat that can't write, or an account that needs reconnecting, just sees what's already waiting.
    void appStore.scanPosts().catch(() => undefined);
  }, [enabled]);
}

const TICK_WORDS: Record<BriefItemId | DisclosureItemId, string> = {
  hashtags: "hashtags", mentions: "accounts tagged", promo_code: "the code", label_upfront: "#ad at the start", brand_tagged: "brand tagged",
  must_include: "talking points", links: "link", avoid: "nothing to avoid", paid_partnership: "Paid partnership label", in_video: "said in the video",
};

export function tickedText(suggestion: PostSuggestionDto): string {
  const words = [...suggestion.checks.brief, ...suggestion.checks.disclosure].map((id) => TICK_WORDS[id]);
  return words.length ? ` Ticked from the caption: ${words.join(", ")}.` : "";
}

/** Yes (the deliverable goes live, the caption's ticks with it) or no (never asked again) to a post Docky spotted. */
export function usePostAnswer(suggestion: PostSuggestionDto, item: DealDeliverable) {
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const name = deliverableName(item.label);
  const answer = async (yes: boolean) => {
    setBusy(yes ? "yes" : "no");
    await toastAction(
      () => (yes ? appStore.confirmPostSuggestion(suggestion.id) : appStore.dismissPostSuggestion(suggestion.id)),
      { success: yes ? `${name}: live.${tickedText(suggestion)}` : "Got it. Docky won't ask about that post again.", fallback: "That didn't save. Try again." },
    );
    setBusy(null);
  };
  return { busy, answer };
}

/** The deal page: a post DealDock thinks is this deliverable, with yes and no. */
function PostQuestion({ suggestion, deal, item, now }: { suggestion: PostSuggestionDto; deal: DealDto; item: DealDeliverable; now: number }) {
  const { locale, timezone } = useMoneyContext();
  const { busy, answer } = usePostAnswer(suggestion, item);
  const name = deliverableName(item.label);
  const brand = dealWith(deal);
  return (
    <div className="mt-3 border-t border-hairline pt-3">
      <div className="min-w-0 flex-1">
        <p className="text-caption font-semibold text-ink">Docky spotted a post that looks like this one.</p>
        {suggestion.caption && <p className="mt-0.5 line-clamp-2 text-caption text-ink-2">“{suggestion.caption}”</p>}
        <p className="mt-0.5 text-caption text-ink-3">
          {suggestion.postedAt ? <>Posted {agoText(Date.parse(suggestion.postedAt), now, locale, timezone)} · </> : null}
          <a href={suggestion.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-ink-2 underline underline-offset-2 hover:text-ink" aria-label={`View post on Instagram: ${name}, ${brand}`}>
            View post<ExternalLink aria-hidden size={12} className="shrink-0" />
          </a>
        </p>
        <p className="mt-0.5 text-caption text-ink-3">{matchReasonText(suggestion.reasons)}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" icon={Check} loading={busy === "yes"} disabled={busy !== null} onClick={() => void answer(true)} aria-label={`Yes, it's live: ${name}, ${brand}`}>Yes, it&apos;s live</Button>
          <Button size="sm" variant="ghost" loading={busy === "no"} disabled={busy !== null} onClick={() => void answer(false)} aria-label={`Not this post: ${name}, ${brand}`}>Not this</Button>
        </div>
      </div>
    </div>
  );
}

/** The deal page: the question under the deliverable it's about. */
export function PostQuestionLine({ deal, item, now }: { deal: DealDto; item: DealDeliverable; now: number }) {
  const on = useFeature("postDetection");
  usePostScan(on);
  const suggestions = usePostSuggestions(on);
  const suggestion = on ? suggestions.data?.find((entry) => entry.dealId === deal.id && entry.deliverableId === item.id) : undefined;
  return suggestion ? <PostQuestion suggestion={suggestion} deal={deal} item={item} now={now} /> : null;
}

/** What a payment hint's Mark paid settles: the invoice the amount matched, else the deal's open one, else the deal. */
export function payingFor(hint: PaymentHintDto, deal: DealDto): Paying {
  return { deal, invoice: hintInvoice(hint, deal), tdsMinor: hint.tdsMinor };
}

/** "Not a payment": Docky stops reading that message as one. */
export function useHintDismiss(hint: Pick<PaymentHintDto, "id">) {
  const [busy, setBusy] = useState(false);
  const dismiss = async () => {
    setBusy(true);
    try {
      await appStore.dismissPaymentHint(hint.id);
      toast("Got it. Docky won't read that message as a payment again.", { tone: "success", action: { label: "Undo", onClick: () => void toastAction(() => appStore.restorePaymentHint(hint.id), { fallback: "That didn't undo. Try again." }) } });
    } catch {
      toast("That didn't save. Try again.", { tone: "error" });
    }
    setBusy(false);
  };
  return { busy, dismiss };
}

function PaymentHintRow({ hint, deal, now, onPay }: { hint: PaymentHintDto; deal: DealDto; now: number; onPay: () => void }) {
  const { locale, timezone } = useMoneyContext();
  const { busy, dismiss } = useHintDismiss(hint);
  const brand = dealWith(deal);
  return (
    <div className="flex flex-col gap-3 px-5 py-4">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold leading-5 text-ink">
          {hint.amountMinor !== null ? <><MoneyValue minor={hint.amountMinor} mode="exact" kind="neutral" /> from <bdi>{brand}</bdi> looks paid</> : <><bdi>{brand}</bdi> says they paid</>}
        </p>
        <p className="mt-0.5 line-clamp-2 text-caption text-ink-2">“{hint.excerpt}”</p>
        <p className="mt-0.5 text-caption text-ink-3">
          {hint.sameThread ? "In your conversation" : "In your messages"} · {agoText(Date.parse(hint.at), now, locale, timezone)}
          {hint.threadId && !hint.sameThread ? <> · <Link href={`/thread/${encodeURIComponent(hint.threadId)}`} className="underline underline-offset-2">Open it</Link></> : null}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="money" icon={CheckCheck} onClick={onPay} aria-label={`Mark paid: ${brand}`}>Mark paid</Button>
        <Button size="sm" variant="ghost" loading={busy} onClick={() => void dismiss()} aria-label={`Not a payment: ${brand}`}>Not a payment</Button>
      </div>
    </div>
  );
}

/** The deal page: a message that reads like this deal's payment, above its money. */
export function PaymentHintLine({ deal, now }: { deal: DealDto; now: number }) {
  const on = useFeature("paymentDetection");
  const hints = usePaymentHints(on);
  const [paying, setPaying] = useState<Paying | null>(null);
  const hint = on ? hints.data?.find((entry) => entry.dealId === deal.id) : undefined;
  return (
    <>
      {hint && (
        <section aria-label="Looks paid" className="rounded-card bg-surface shadow-card">
          <PaymentHintRow hint={hint} deal={deal} now={now} onPay={() => setPaying(payingFor(hint, deal))} />
        </section>
      )}
      <PaidSheet paying={paying} onClose={() => setPaying(null)} />
    </>
  );
}
