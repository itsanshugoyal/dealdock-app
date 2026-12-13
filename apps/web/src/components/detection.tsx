"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, CheckCheck, ChevronRight, ExternalLink, FilePlus2 } from "lucide-react";
import {
  dealOwedMinor, dealProgress, dealWorkStage, matchReasonText,
  type BriefItemId, type DealDeliverable, type DealDto, type DisclosureItemId, type PaymentHintDto, type PostSuggestionDto,
} from "@dealdock/core";
import { dealWith, deliverableName, openInvoice } from "../lib/deals";
import { agoText, atHandle } from "../lib/format";
import { appStore, useFeature, useMoneyContext, usePaymentHints, usePostSuggestions } from "../lib/use-demo";
import { PaidSheet, type Paying } from "./deals";
import { Group } from "./kit";
import { Button } from "./ui/button";
import { buttonClasses } from "./ui/button-classes";
import { MoneyValue } from "./ui/money-value";
import { Avatar } from "./ui/sender";
import { toastAction } from "./ui/toast";

/**
 * Posts and payments DealDock noticed (flags postDetection and
 * paymentDetection). Questions only: a yes sets a deliverable live or opens
 * the usual Mark paid sheet. Nothing changes by itself, and nothing is sent.
 */

const dealHref = (dealId: string) => `/deals/${encodeURIComponent(dealId)}`;

let scannedEpoch: number | null = null;
/** Read the creator's recent posts once per visit; the API reads each account at most every 30 minutes anyway. */
function usePostScan(enabled: boolean) {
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

function tickedText(suggestion: PostSuggestionDto): string {
  const words = [...suggestion.checks.brief, ...suggestion.checks.disclosure].map((id) => TICK_WORDS[id]);
  return words.length ? ` Ticked from the caption: ${words.join(", ")}.` : "";
}

/** One post DealDock thinks is a deliverable: "Is this the 2 reels for Pune Run Expo?", with yes and no. */
function PostQuestion({ suggestion, deal, item, now, creator, compact = false }: { suggestion: PostSuggestionDto; deal: DealDto; item: DealDeliverable; now: number; creator?: string | null; compact?: boolean }) {
  const { locale, timezone } = useMoneyContext();
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const name = deliverableName(item.label);
  const brand = dealWith(deal);
  const answer = async (yes: boolean) => {
    setBusy(yes ? "yes" : "no");
    await toastAction(
      () => (yes ? appStore.confirmPostSuggestion(suggestion.id) : appStore.dismissPostSuggestion(suggestion.id)),
      { success: yes ? `${name}: live.${tickedText(suggestion)}` : "Got it. Docky won't ask about that post again.", fallback: "That didn't save. Try again." },
    );
    setBusy(null);
  };
  return (
    <div className={compact ? "mt-3 border-t border-hairline pt-3" : "flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3"}>
      {!compact && <Avatar handle={deal.counterpartyHandle} name={deal.counterpartyName} size={40} />}
      <div className="min-w-0 flex-1">
        <p className={compact ? "text-caption font-semibold text-ink" : "text-[15px] font-semibold leading-5 text-ink"}>
          {compact ? <>Docky spotted a post that looks like this one.</> : <>Is this the {name} for <bdi>{brand}</bdi>?</>}
        </p>
        {suggestion.caption && <p className="mt-0.5 line-clamp-2 text-caption text-ink-2">“{suggestion.caption}”</p>}
        <p className="mt-0.5 text-caption text-ink-3">
          {creator ? <>{atHandle(creator)} · </> : null}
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

/** Today: posts that look like deliverables. Hidden while the flag is off or nothing's waiting. */
export function NewPosts({ deals, now, creatorOf }: { deals: DealDto[]; now: number; creatorOf: (igAccountId: string) => string | null | undefined }) {
  const on = useFeature("postDetection");
  usePostScan(on);
  const suggestions = usePostSuggestions(on);
  if (!on) return null;
  const rows = (suggestions.data ?? []).flatMap((suggestion) => {
    const deal = deals.find((entry) => entry.id === suggestion.dealId);
    const item = deal?.terms.deliverables.find((entry) => entry.id === suggestion.deliverableId);
    return deal && item ? [{ suggestion, deal, item }] : [];
  });
  if (rows.length === 0) return null;
  return (
    <Group id="new-posts" title={<>New posts <span className="ml-1 text-ink-3">{rows.length}</span></>} description="Docky spotted these on your Instagram. Say if they're your deliverables.">
      <ul className="divide-y divide-hairline">
        {rows.slice(0, 3).map((row) => <li key={row.suggestion.id}><PostQuestion {...row} now={now} creator={creatorOf(row.deal.igAccountId)} /></li>)}
      </ul>
    </Group>
  );
}

/** The deal page: the question under the deliverable it's about. */
export function PostQuestionLine({ deal, item, now }: { deal: DealDto; item: DealDeliverable; now: number }) {
  const on = useFeature("postDetection");
  usePostScan(on);
  const suggestions = usePostSuggestions(on);
  const suggestion = on ? suggestions.data?.find((entry) => entry.dealId === deal.id && entry.deliverableId === item.id) : undefined;
  return suggestion ? <PostQuestion suggestion={suggestion} deal={deal} item={item} now={now} compact /> : null;
}

/** What a payment hint's Mark paid settles: the invoice the amount matched, else the deal's open one, else the deal. */
function payingFor(hint: PaymentHintDto, deal: DealDto): Paying {
  const invoice = (hint.invoiceId ? deal.invoices?.find((entry) => entry.id === hint.invoiceId) : null) ?? openInvoice(deal) ?? null;
  return { deal, invoice };
}

function PaymentHintRow({ hint, deal, now, creator, onPay, compact = false }: { hint: PaymentHintDto; deal: DealDto; now: number; creator?: string | null; onPay: () => void; compact?: boolean }) {
  const { locale, timezone } = useMoneyContext();
  const [busy, setBusy] = useState(false);
  const brand = dealWith(deal);
  const dismiss = async () => {
    setBusy(true);
    await toastAction(() => appStore.dismissPaymentHint(hint.id), { success: "Got it. Docky won't read that message as a payment again.", fallback: "That didn't save. Try again." });
    setBusy(false);
  };
  return (
    <div className={compact ? "flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-4" : "flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3"}>
      {!compact && <Avatar handle={deal.counterpartyHandle} name={deal.counterpartyName} size={40} />}
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold leading-5 text-ink">
          {hint.amountMinor !== null ? <><MoneyValue minor={hint.amountMinor} mode="exact" kind="neutral" /> from <bdi>{brand}</bdi> looks paid</> : <><bdi>{brand}</bdi> says they paid</>}
        </p>
        <p className="mt-0.5 line-clamp-2 text-caption text-ink-2">“{hint.excerpt}”</p>
        <p className="mt-0.5 text-caption text-ink-3">
          {creator ? <>{atHandle(creator)} · </> : null}
          {hint.sameThread ? "In your conversation" : "In your messages"} · {agoText(Date.parse(hint.at), now, locale, timezone)}
          {hint.threadId && !hint.sameThread ? <> · <Link href={`/thread/${encodeURIComponent(hint.threadId)}`} className="underline underline-offset-2">Open it</Link></> : null}
        </p>
      </div>
      <div className={compact ? "flex flex-wrap items-center gap-2 max-sm:basis-full" : "flex flex-wrap items-center gap-2 max-sm:basis-full max-sm:pl-[52px]"}>
        <Button size="sm" variant="money" icon={CheckCheck} onClick={onPay} aria-label={`Mark paid: ${brand}`}>Mark paid</Button>
        <Button size="sm" variant="ghost" loading={busy} onClick={() => void dismiss()} aria-label={`Not a payment: ${brand}`}>Not a payment</Button>
      </div>
    </div>
  );
}

/** Today: messages that read like a payment on an open deal. Mark paid opens the usual sheet, where the creator says what arrived. */
export function PaymentHints({ deals, now, creatorOf }: { deals: DealDto[]; now: number; creatorOf: (igAccountId: string) => string | null | undefined }) {
  const on = useFeature("paymentDetection");
  const hints = usePaymentHints(on);
  const [paying, setPaying] = useState<Paying | null>(null);
  if (!on) return null;
  const rows = (hints.data ?? []).flatMap((hint) => {
    const deal = deals.find((entry) => entry.id === hint.dealId);
    return deal ? [{ hint, deal }] : [];
  });
  return (
    <>
      {rows.length > 0 && (
        <Group id="looks-paid" title={<>Looks paid <span className="ml-1 text-ink-3">{rows.length}</span></>} description="Messages that read like money arrived. Check your bank, then mark it paid.">
          <ul className="divide-y divide-hairline">
            {rows.slice(0, 3).map(({ hint, deal }) => <li key={hint.id}><PaymentHintRow hint={hint} deal={deal} now={now} creator={creatorOf(deal.igAccountId)} onPay={() => setPaying(payingFor(hint, deal))} /></li>)}
          </ul>
        </Group>
      )}
      <PaidSheet paying={paying} onClose={() => setPaying(null)} />
    </>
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
        <section aria-label="Looks paid" className="rounded-[20px] bg-surface shadow-card">
          <PaymentHintRow hint={hint} deal={deal} now={now} onPay={() => setPaying(payingFor(hint, deal))} compact />
        </section>
      )}
      <PaidSheet paying={paying} onClose={() => setPaying(null)} />
    </>
  );
}

/** Today: deals with everything delivered and nothing billed yet, so the invoice is the next step. */
export function ReadyToInvoice({ deals, creatorOf }: { deals: DealDto[]; creatorOf: (igAccountId: string) => string | null | undefined }) {
  const workspace = useFeature("dealsWorkspace");
  const invoices = useFeature("invoices");
  if (!workspace || !invoices) return null;
  const ready = deals.filter((deal) => deal.terms.deliverables.length > 0 && dealWorkStage(deal) === "to_invoice" && dealOwedMinor(deal) > 0);
  if (ready.length === 0) return null;
  return (
    <Group id="ready-to-invoice" title={<>Ready to invoice <span className="ml-1 text-ink-3">{ready.length}</span></>} description="Everything on these deals is delivered. The invoice is next.">
      <ul className="divide-y divide-hairline">
        {ready.slice(0, 3).map((deal) => {
          const { total } = dealProgress(deal);
          const creator = creatorOf(deal.igAccountId);
          return (
            <li key={deal.id}>
              <Link href={dealHref(deal.id)} className="flex items-center gap-3 px-4 py-3 hover:bg-inset">
                <Avatar handle={deal.counterpartyHandle} name={deal.counterpartyName} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-ink"><bdi>{dealWith(deal)}</bdi></span>
                  <span className="block truncate text-caption text-ink-2">
                    {creator ? <>{atHandle(creator)} · </> : null}{total === 1 ? "It's delivered" : `All ${total} delivered`} · <MoneyValue minor={dealOwedMinor(deal)} mode="exact" kind="neutral" className="font-semibold text-ink" /> to invoice
                  </span>
                </span>
                <span className={buttonClasses({ variant: "secondary", size: "sm", className: "shrink-0 max-sm:hidden" })}><FilePlus2 aria-hidden size={16} className="shrink-0" />Invoice</span>
                <ChevronRight aria-hidden size={18} className="shrink-0 text-ink-3 sm:hidden" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Group>
  );
}
