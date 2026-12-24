"use client";

import Link from "next/link";
import { Suspense, use, useCallback, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Handshake } from "lucide-react";
import { dealPill, taxPercentOf, type PieceTab } from "@dealdock/core";
import { pieceAndTabFromSearch, dealPosition, searchFor } from "../../../lib/deal-page";
import { moneyFactOf, type MoneyWordsContext } from "../../../lib/deal-words";
import { useMinuteClock } from "../../../lib/keyboard";
import { appStore, useApp, useBillingProfile, useCan, useDeals, useFeature, useMoneyContext, usePaymentHints } from "../../../lib/use-demo";
import { CancelDealDialog } from "../../../components/deal/cancel-deal-dialog";
import { DealCard } from "../../../components/deal/deal-card";
import { FoldedBar, useScrolledPast } from "../../../components/deal/folded-bar";
import { MoneySection } from "../../../components/deal/money-section";
import type { MarkPaid } from "../../../components/deal/mark-paid-dialog";
import { ReminderSheet } from "../../../components/deal/reminder-sheet";
import { DetailsCard } from "../../../components/deal/details-card";
import { DockyNoticed } from "../../../components/deal/docky-noticed";
import { HistoryCard } from "../../../components/deal/history-card";
import { NextUp } from "../../../components/deal/next-up";
import { Pieces } from "../../../components/deal/pieces";
import { TermsSection } from "../../../components/deal/terms-section";
import { DealSheet } from "../../../components/deals";
import { buttonClasses } from "../../../components/ui/button-classes";
import { EmptyState, ErrorState, Skeleton } from "../../../components/ui/feedback";
import { ConfirmDialog } from "../../../components/ui/sheet";
import { toastAction } from "../../../components/ui/toast";
import { dealWith } from "../../../lib/deals";
import NotFound from "../../not-found";

/** The page's loading state: the real layout in skeletons, so nothing jumps when the deal arrives. */
function DealSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the deal" className="mx-auto w-full max-w-[var(--dd-page-w)] px-4 pt-6 md:px-8">
      <Skeleton className="h-6 w-40 rounded-lg" />
      <Skeleton className="mt-4 h-[260px] rounded-card" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-6"><Skeleton className="h-40 rounded-card" /><Skeleton className="h-96 rounded-card" /></div>
        <div className="flex flex-col gap-6"><Skeleton className="h-48 rounded-card" /><Skeleton className="h-64 rounded-card" /></div>
      </div>
    </div>
  );
}

/**
 * One deal (flag dealsWorkspace), as the design guide's sheet 06 draws it: the deal card, Next up, the pieces with their
 * tabs, then the money, what was agreed, and in the side column what Docky noticed, the details and the history.
 * `?piece=&tab=` says which piece and tab are open; changing either updates the address.
 */
export default function DealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <Suspense fallback={<DealSkeleton />}>
      <DealView dealId={decodeURIComponent(id)} />
    </Suspense>
  );
}

function DealView({ dealId }: { dealId: string }) {
  const enabled = useFeature("dealsWorkspace");
  const invoicesOn = useFeature("invoices");
  const brandReview = useFeature("brandReview");
  const paymentDetection = useFeature("paymentDetection");
  const { state, settings } = useApp();
  const deals = useDeals("all", undefined);
  const hints = usePaymentHints(paymentDetection);
  const now = useMinuteClock() || Date.now();
  const { money, timezone, locale } = useMoneyContext();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const card = useRef<HTMLElement>(null);
  const folded = useScrolledPast(card);
  const [editing, setEditing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const canBilling = useCan("manage_settings");
  const deal = deals.data?.find((item) => item.id === dealId) ?? null;
  const billing = useBillingProfile(deal?.igAccountId, Boolean(deal) && canBilling !== false);
  const taxPercent = taxPercentOf(billing.data?.profile ?? null);
  const [reminding, setReminding] = useState<string | null>(null);
  const [marking, setMarking] = useState<MarkPaid | null>(null);

  const flags = { invoices: invoicesOn, brandReview, timeZone: timezone };
  const open = deal ? pieceAndTabFromSearch(search, deal, now, flags) : { pieceId: null, tab: "post" as PieceTab };
  const select = useCallback((pieceId: string, tab?: PieceTab) => {
    if (!deal) return;
    const next = pieceAndTabFromSearch(new URLSearchParams({ piece: pieceId, ...(tab ? { tab } : {}) }), deal, now, flags);
    router.replace(`${pathname}${searchFor(next.pieceId, next.tab)}`, { scroll: false });
    // `flags` is rebuilt each render from the two values below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deal, now, router, pathname, invoicesOn, brandReview]);

  if (state === "idle" || state === "loading") return <DealSkeleton />;
  if (!enabled) return <NotFound />;
  if (deals.status === "error" && !deals.data) {
    return <ErrorState as="h1" thing="this deal" reason={deals.error} onRetry={() => void appStore.loadDeals({ status: "all" })} className="min-h-[60dvh] justify-center" />;
  }
  if (!deals.data) return <DealSkeleton />;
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
  const creator = accounts.length > 1 ? accounts.find((item) => item.id === deal.igAccountId)?.handle ?? null : null;
  const ctx: MoneyWordsContext = { now, timeZone: timezone, money, locale, invoices: invoicesOn };
  const fact = moneyFactOf(deal, now, taxPercent);
  const pill = dealPill(deal, now);
  const position = dealPosition(deals.data, deal.id);
  const hint = paymentDetection ? hints.data?.find((entry) => entry.dealId === deal.id) : undefined;
  const remindingInvoice = reminding ? (deal.invoices ?? []).find((invoice) => invoice.id === reminding) ?? null : null;
  const jump = (target: string) => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });

  const remove = async () => {
    setBusy(true);
    const done = await toastAction(() => appStore.deleteDeal(deal.id), { success: "Deal deleted.", fallback: "That didn't save. Try again." });
    setBusy(false);
    if (done) router.push("/deals");
  };

  return (
    <div className="mx-auto w-full max-w-[var(--dd-page-w)] pb-32 md:pb-16">
      <FoldedBar deal={deal} pill={pill} fact={fact} ctx={ctx} visible={folded} onJump={jump} />
      <div className="mt-5 flex flex-col gap-8 px-4 md:px-8">
        <DealCard
          ref={card}
          deal={deal}
          pill={pill}
          fact={fact}
          ctx={ctx}
          creator={creator}
          position={position}
          looksPaid={Boolean(hint)}
          onOpenDeal={(target) => router.push(`/deals/${encodeURIComponent(target)}`)}
          onOpenPiece={(pieceId) => { select(pieceId); jump("pieces"); }}
          onEdit={() => setEditing(true)}
          onCancel={() => setCancelling(true)}
          onDelete={() => setDeleting(true)}
        />
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-8">
            <div className="order-2 min-w-0 empty:hidden lg:order-none"><NextUp deal={deal} now={now} ctx={ctx} taxPercent={taxPercent} onOpenPiece={(pieceId, tab) => { select(pieceId, tab); jump("pieces"); }} onReminder={(invoiceId) => setReminding(invoiceId ?? deal.invoices?.find((invoice) => invoice.status === "issued")?.id ?? null)} /></div>
            <div className="order-3 min-w-0 empty:hidden lg:order-none"><Pieces deal={deal} now={now} ctx={ctx} taxPercent={taxPercent} pieceId={open.pieceId} tab={open.tab} onSelect={(pieceId) => select(pieceId)} onTab={(tab) => router.replace(`${pathname}${searchFor(open.pieceId, tab)}`, { scroll: false })} onAddPiece={() => setEditing(true)} /></div>
            <div className="order-4 min-w-0 empty:hidden lg:order-none"><MoneySection deal={deal} fact={fact} ctx={ctx} taxPercent={taxPercent} hint={hint} onReminder={(invoice) => setReminding(invoice.id)} marking={marking} onMarkPaid={setMarking} onCloseMarkPaid={() => setMarking(null)} /></div>
            <div className="order-5 min-w-0 empty:hidden lg:order-none"><TermsSection deal={deal} ctx={ctx} taxPercent={taxPercent} onEditDeal={() => setEditing(true)} /></div>
          </div>
          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
            <div className="order-1 min-w-0 empty:hidden lg:order-none"><DockyNoticed deal={deal} now={now} ctx={ctx} onMarkPaid={setMarking} /></div>
            <div className="order-6 min-w-0 empty:hidden lg:order-none"><DetailsCard deal={deal} ctx={ctx} creator={creator} /></div>
            <div className="order-7 min-w-0 empty:hidden lg:order-none"><HistoryCard deal={deal} now={now} ctx={ctx} /></div>
          </div>
        </div>
      </div>
      <DealSheet open={editing} deal={deal} onClose={() => setEditing(false)} />
      <CancelDealDialog deal={cancelling ? deal : null} onClose={() => setCancelling(false)} />
      <ConfirmDialog open={deleting} onClose={() => setDeleting(false)} title="Delete this deal?" confirmLabel="Delete deal" cancelLabel="Keep it" destructive busy={busy} busyLabel="Deleting…" onConfirm={() => void remove()}>
        DealDock forgets <bdi>{deal.title}</bdi>. Nothing is sent to <bdi>{dealWith(deal)}</bdi>.
      </ConfirmDialog>
      <ReminderSheet deal={remindingInvoice ? deal : null} invoice={remindingInvoice} ctx={ctx} onClose={() => setReminding(null)} />
    </div>
  );
}
