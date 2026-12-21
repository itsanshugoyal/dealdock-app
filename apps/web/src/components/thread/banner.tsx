"use client";

import { CheckCheck, Handshake, Hourglass, IndianRupee } from "lucide-react";
import { useMemo, useState } from "react";
import { approvalSignalFor, isDealOpen, type DealDto, type PaymentHintDto } from "@dealdock/core";
import { bannerFor } from "../../lib/inbox-rules";
import { agoText, displayName } from "../../lib/format";
import { appStore, useFeature, useMoneyContext, usePaymentHints, type DemoThread } from "../../lib/use-demo";
import { ApprovalSuggestion } from "../brand-review";
import { PaidSheet, type Paying } from "../deals";
import { payingFor, useHintDismiss } from "../detection";
import { PaymentBanner } from "../pipeline";
import { NoticeBar } from "./notice-bar";
import { Button } from "../ui/button";
import { MoneyValue } from "../ui/money-value";
import { toastAction } from "../ui/toast";

/** "Looks paid": the message says money was sent. Mark paid opens Deals' dialog with the hint's amount and TDS. */
function LooksPaid({ hint, deal, name, now }: { hint: PaymentHintDto; deal: DealDto | null; name: string; now: number }) {
  const { busy, dismiss } = useHintDismiss(hint);
  const [paying, setPaying] = useState<Paying | null>(null);
  const { locale, timezone } = useMoneyContext();
  const invoice = hint.invoiceId ? deal?.invoices?.find((item) => item.id === hint.invoiceId) ?? null : null;
  const at = Date.parse(hint.at);
  // Where it was said, so a bank's message isn't read as theirs: this conversation is the one in front of you.
  const from = [hint.sameThread ? null : "from another message", invoice ? `invoice ${invoice.number}` : null, Number.isFinite(at) ? agoText(at, now, locale, timezone) : null].filter(Boolean).join(" · ");
  return (
    <>
      <NoticeBar
        tone="money"
        icon={IndianRupee}
        label="Looks paid"
        title={hint.amountMinor !== null ? <><MoneyValue minor={hint.amountMinor} mode="exact" kind="neutral" /> from <bdi>{name}</bdi> looks paid</> : <><bdi>{name}</bdi> says they paid</>}
        detail={<>&ldquo;{hint.excerpt}&rdquo;{from && <> · {from}</>}</>}
      >
        {deal && <Button size="sm" variant="money" icon={CheckCheck} onClick={() => setPaying(payingFor(hint, deal))} aria-label={`Mark paid: ${name}`}>Mark paid</Button>}
        <Button size="sm" variant="ghost" loading={busy} onClick={() => void dismiss()} aria-label={`Not a payment: ${name}`}>Not a payment</Button>
      </NoticeBar>
      <PaidSheet paying={paying} onClose={() => setPaying(null)} />
    </>
  );
}

/**
 * The one banner above the composer (design guide 08 · A). bannerFor says which applies, so banners never stack; each
 * quotes what it read, offers one main action and a way to say no.
 */
export function ThreadBanner({ view, thread, now, sending, windowClosed, suppressed, onRecord, onRecordPayment }: {
  view: DemoThread;
  thread: DemoThread | null;
  now: number;
  sending: boolean;
  windowClosed: boolean;
  /** The composer already says something more important (a reconnect, a closed conversation). */
  suppressed: boolean;
  onRecord: () => void;
  onRecordPayment: (payment: NonNullable<DemoThread["leadPayments"]>[number]) => void;
}) {
  const paymentDetection = useFeature("paymentDetection");
  const brandReview = useFeature("brandReview");
  const hints = usePaymentHints(paymentDetection).data ?? [];
  const [notYet, setNotYet] = useState<string | null>(null);
  const deals = thread?.deals ?? [];
  const lastInbound = useMemo(() => [...view.messages].reverse().find((message) => message.direction === "inbound" && message.text) ?? null, [view.messages]);
  const approval = useMemo(() => {
    if (!brandReview || !lastInbound?.text) return null;
    for (const deal of deals) { const signal = approvalSignalFor({ id: lastInbound.id, text: lastInbound.text }, deal); if (signal) return signal; }
    return null;
  }, [brandReview, lastInbound, deals]);
  const yesKey = view.dealSignal ? `${view.id}:${view.dealSignal.phrase}` : null;
  const banner = suppressed ? null : bannerFor({
    thread: { ...view, dealSignal: yesKey && notYet === yesKey ? null : view.dealSignal, hasDealSignal: yesKey && notYet === yesKey ? false : view.hasDealSignal, leadPayments: thread?.leadPayments ?? view.leadPayments },
    deals: deals.filter((deal) => deal.threadId === view.id),
    paymentHints: hints,
    approval,
    flags: { paymentDetection, brandReview },
    sending,
    now,
    windowClosed,
  });
  if (!banner) return null;
  const name = displayName(view.participant, view.handle);

  if (banner.kind === "looks_paid") {
    const hint = hints.find((entry) => entry.id === banner.hintId) ?? hints.find((entry) => entry.threadId === view.id);
    if (!hint) return null;
    const deal = deals.find((entry) => entry.id === (banner.dealId ?? hint.dealId)) ?? null;
    return <LooksPaid hint={hint} deal={deal} name={name} now={now} />;
  }
  if (banner.kind === "paid_link") {
    const payment = thread?.leadPayments?.[0];
    return payment ? <PaymentBanner payment={payment} onRecord={() => onRecordPayment(payment)} /> : null;
  }
  if (banner.kind === "sounds_yes" && view.dealSignal) {
    const amount = view.dealSignal.suggestedAmountMinor;
    return (
      <NoticeBar tone="money" icon={Handshake} label="Sounds like a yes" title="Sounds like a yes" detail={<>&ldquo;{view.dealSignal.phrase}&rdquo;</>}>
        <Button size="sm" variant="money" icon={Handshake} onClick={onRecord}>Record {amount ? <MoneyValue minor={amount} mode="exact" kind="neutral" className="text-on-money" /> : null} deal</Button>
        <Button size="sm" variant="ghost" onClick={() => setNotYet(yesKey)}>Not yet</Button>
      </NoticeBar>
    );
  }
  if (banner.kind === "approval") return <ApprovalSuggestion deals={deals.filter(isDealOpen)} lastInbound={lastInbound ? { id: lastInbound.id, text: lastInbound.text ?? null } : null} />;
  if (banner.kind === "quiet") {
    const days = view.waitingSince ? Math.max(1, Math.floor((now - view.waitingSince) / 86_400_000)) : 3;
    return (
      <NoticeBar tone="waiting" icon={Hourglass} label="Quiet for a while" title={`Quiet for ${days} days`} detail={view.draft ? "Docky wrote a follow-up below. It sends only when you approve it." : "A follow-up is due. Docky is writing it."}>
        <Button size="sm" variant="ghost" onClick={() => void toastAction(() => appStore.dismissNudge(view.id), { fallback: "Couldn't skip the follow-up. Try again." })}>Skip this follow-up</Button>
      </NoticeBar>
    );
  }
  return null;
}
