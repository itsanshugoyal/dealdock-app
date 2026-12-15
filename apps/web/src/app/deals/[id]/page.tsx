"use client";

import Link from "next/link";
import { use } from "react";
import { useState } from "react";
import { ArrowLeft, ChartNoAxesCombined, ChevronRight, Handshake, MessagesSquare } from "lucide-react";
import { dealProgress } from "@dealdock/core";
import { dealWith, dueWords } from "../../../lib/deals";
import { dealMoney } from "../../../lib/deal-work";
import { atHandle } from "../../../lib/format";
import { useMinuteClock } from "../../../lib/keyboard";
import { appStore, useApp, useDeals, useFeature, useMoneyContext } from "../../../lib/use-demo";
import { BriefChecklist, DeliverableCard } from "../../../components/deal-work";
import { DealCards, ProofSheet } from "../../../components/deals";
import { PaymentHintLine } from "../../../components/detection";
import { MoneyValue } from "../../../components/ui/money-value";
import { LargeTitle } from "../../../components/kit";
import { buttonClasses } from "../../../components/ui/button-classes";
import { EmptyState, ErrorState, Skeleton } from "../../../components/ui/feedback";
import NotFound from "../../not-found";

/** One deal (flag dealsWorkspace): its deliverables, the brief to tick before posting, and its money and terms. */
export default function DealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const dealId = decodeURIComponent(id);
  const enabled = useFeature("dealsWorkspace");
  const { state, settings } = useApp();
  const deals = useDeals("all", undefined);
  const now = useMinuteClock() || Date.now();
  const { locale, timezone } = useMoneyContext();
  const [proofing, setProofing] = useState(false);

  if (state === "idle" || state === "loading") return <div className="mx-auto w-full max-w-[1200px] px-4 pt-9 md:px-8"><Skeleton className="h-40 rounded-card" /></div>;
  if (!enabled) return <NotFound />;
  if (deals.status === "error" && !deals.data) {
    return <ErrorState as="h1" thing="this deal" reason={deals.error} onRetry={() => void appStore.loadDeals({ status: "all" })} className="min-h-[60dvh] justify-center" />;
  }
  if (!deals.data) return <div className="mx-auto w-full max-w-[1200px] px-4 pt-9 md:px-8"><Skeleton className="h-64 rounded-card" /></div>;

  const deal = deals.data.find((item) => item.id === dealId);
  if (!deal) {
    return (
      <EmptyState
        as="h1"
        icon={Handshake}
        title="This deal isn't here."
        description="It may have been deleted, or it belongs to another workspace."
        action={<Link href="/deals" className={buttonClasses({ variant: "primary" })}>See all deals</Link>}
        className="min-h-[60dvh] justify-center"
      />
    );
  }

  const accounts = settings.data?.accounts ?? [];
  const creator = accounts.length > 1 ? accounts.find((item) => item.id === deal.igAccountId)?.handle : null;
  const { delivered, total } = dealProgress(deal);
  const money = dealMoney(deal);
  const anyDelivered = deal.terms.deliverables.some((item) => item.done || item.postUrl || item.status === "posted" || item.status === "results");
  const withLink = deal.terms.deliverables.filter((item) => item.postUrl).length;
  return (
    <div className="mx-auto w-full max-w-[1200px] pb-12">
      <div className="px-4 pt-4 md:px-8 md:pt-6">
        <Link href="/deals" className="inline-flex items-center gap-1.5 text-label font-semibold text-ink-2 hover:text-ink"><ArrowLeft aria-hidden size={16} />Deals</Link>
      </div>
      <LargeTitle
        className="pt-3 md:pt-4"
        eyebrow={creator ? atHandle(creator) : undefined}
        title={<bdi>{dealWith(deal)}</bdi>}
        subtitle={deal.title}
        accessory={deal.threadId ? <Link href={`/thread/${encodeURIComponent(deal.threadId)}`} className={buttonClasses({ variant: "secondary", size: "sm" })}><MessagesSquare aria-hidden size={16} />Conversation</Link> : undefined}
      />
      {/* The money first: the fee, what came in and what's still owed. */}
      <p data-testid="deal-money" className="-mt-2 mb-5 flex flex-wrap items-center gap-x-2 gap-y-1 px-4 text-[14px] text-ink-2 md:px-8">
        <span><MoneyValue minor={deal.amountMinor} mode="exact" kind="neutral" className="font-semibold text-ink" /> fee</span>
        {money.receivedMinor > 0 && <><span aria-hidden>·</span><span><MoneyValue minor={money.receivedMinor} mode="exact" kind="confirmed" className="font-semibold" /> received</span></>}
        {money.owedMinor > 0 && <><span aria-hidden>·</span><span><MoneyValue minor={money.owedMinor} mode="exact" kind="neutral" className="font-semibold text-ink" /> {money.nextDueAt ? <>due {dueWords(money.nextDueAt, now, locale, timezone)}{money.withTax && <span className="text-ink-3"> (incl. GST)</span>}</> : "still to invoice"}</span></>}
        {money.owedMinor === 0 && deal.stage === "paid" && <><span aria-hidden>·</span><span className="font-semibold text-recovered">Paid in full</span></>}
      </p>
      {/* Large screens: the work on the left, the money beside it. */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 px-4 md:px-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-6">
        <section aria-labelledby="deliverables-heading" className="rounded-card bg-surface px-4 py-4 shadow-card md:px-5">
          <h2 id="deliverables-heading" className="text-[17px] font-semibold text-ink">Deliverables</h2>
          <p className="text-caption text-ink-3">{total ? `${delivered} of ${total} delivered. Only your deal changes: nothing is sent to the brand.` : "This deal lists no deliverables. Add them with Edit deal below."}</p>
          {total > 0 && <ul className="mt-3 flex flex-col gap-2">{deal.terms.deliverables.map((item) => <DeliverableCard key={item.id} deal={deal} item={item} now={now} />)}</ul>}
          {anyDelivered && (
            <button type="button" onClick={() => setProofing(true)} className="dd-press mt-2 flex min-h-11 w-full min-w-0 items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-inset">
              <ChartNoAxesCombined aria-hidden size={18} className="shrink-0 text-ink-3" />
              <span className="min-w-0 flex-1 text-[14px] font-medium text-ink">Post links and results</span>
              <span className="shrink-0 text-caption text-ink-3">{withLink} of {total} linked</span>
              <ChevronRight aria-hidden size={16} className="shrink-0 text-ink-3" />
            </button>
          )}
        </section>
        <BriefChecklist deal={deal} />
        </div>
        <div className="flex min-w-0 flex-col gap-6 lg:sticky lg:top-6">
        <PaymentHintLine deal={deal} now={now} />
        <section aria-labelledby="money-heading">
          <h2 id="money-heading" className="mb-2 px-1 text-heading text-ink">Money and terms</h2>
          <DealCards deals={[deal]} now={now} moneyOnly />
        </section>
        </div>
      </div>
      <ProofSheet deal={proofing ? deal : null} onClose={() => setProofing(false)} />
    </div>
  );
}
