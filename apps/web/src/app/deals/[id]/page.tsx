"use client";

import Link from "next/link";
import { use } from "react";
import { ArrowLeft, Handshake, MessagesSquare } from "lucide-react";
import { dealProgress } from "@dealdock/core";
import { dealWith } from "../../../lib/deals";
import { atHandle } from "../../../lib/format";
import { useMinuteClock } from "../../../lib/keyboard";
import { appStore, useApp, useDeals, useFeature } from "../../../lib/use-demo";
import { BriefChecklist, DeliverableCard } from "../../../components/deal-work";
import { DealCards } from "../../../components/deals";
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

  if (state === "idle" || state === "loading") return <div className="mx-auto w-full max-w-[880px] px-4 pt-9 md:px-8"><Skeleton className="h-40 rounded-[20px]" /></div>;
  if (!enabled) return <NotFound />;
  if (deals.status === "error" && !deals.data) {
    return <ErrorState as="h1" thing="this deal" reason={deals.error} onRetry={() => void appStore.loadDeals({ status: "all" })} className="min-h-[60dvh] justify-center" />;
  }
  if (!deals.data) return <div className="mx-auto w-full max-w-[880px] px-4 pt-9 md:px-8"><Skeleton className="h-64 rounded-[20px]" /></div>;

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
  return (
    <div className="mx-auto w-full max-w-[880px] pb-12">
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
      <div className="flex flex-col gap-6 px-4 md:px-8">
        <section aria-labelledby="deliverables-heading" className="rounded-[20px] bg-surface px-4 py-4 shadow-card md:px-5">
          <h2 id="deliverables-heading" className="text-[17px] font-semibold text-ink">Deliverables</h2>
          <p className="text-caption text-ink-3">{total ? `${delivered} of ${total} delivered. Only your deal changes: nothing is sent to the brand.` : "This deal lists no deliverables. Add them with Edit deal below."}</p>
          {total > 0 && <ul className="mt-3 flex flex-col gap-2">{deal.terms.deliverables.map((item) => <DeliverableCard key={item.id} deal={deal} item={item} now={now} />)}</ul>}
        </section>
        <BriefChecklist deal={deal} />
        <section aria-labelledby="money-heading">
          <h2 id="money-heading" className="mb-2 px-1 text-heading text-ink">Money and terms</h2>
          <DealCards deals={[deal]} now={now} />
        </section>
      </div>
    </div>
  );
}
