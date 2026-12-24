"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus, Bell, ChevronRight, CircleCheck, Handshake } from "lucide-react";
import { dealPill, isDealOpen, nextUp, taxPercentOf, type DealDto } from "@dealdock/core";
import { nextUpRows } from "../../lib/next-up-rows";
import { useBillingProfile, useCan, useFeature, useMoneyContext, type DemoThread } from "../../lib/use-demo";
import { weekdayDate, type MoneyWordsContext } from "../../lib/deal-words";
import { useNextUpActions } from "../deal/next-up-actions";
import { DateChip } from "../deal/date-chip";
import { DealPill } from "../deal/deal-pill";
import { Button } from "../ui/button";
import { MoneyValue } from "../ui/money-value";

/**
 * The deal strip (design guide 05 · D): one 44 px line pinned under the header, only when a deal exists on this
 * conversation. The deal's pill, what and the fee (plus GST when the deal carries it), the next to-do with its date and one
 * action. The way in to the deal is the header's Open deal, so the strip has no link of its own.
 * With Deals off it is one quiet line that points to Revenue.
 */
export function DealStrip({ thread, now, onRemind }: { thread: DemoThread; now: number; onRemind: (deal: DealDto, invoiceId: string | null) => void }) {
  const workspace = useFeature("dealsWorkspace");
  const deals = thread.deals ?? [];
  if (deals.length === 0) return null;
  const deal = deals.find(isDealOpen) ?? deals[0]!;

  if (!workspace) {
    return (
      <div role="note" className="mx-auto flex h-[42px] max-w-[1040px] items-center gap-2 px-3 text-[13.5px] text-ink-2 md:px-5">
        <Handshake aria-hidden size={15} className="shrink-0 text-ink-3" />
        <span className="min-w-0 flex-1 truncate">Deal recorded · {deal.title} · <MoneyValue minor={deal.amountMinor} mode="exact" kind="neutral" /></span>
        <Link href="/ledger" className="dd-hit shrink-0 font-semibold text-brand">See in Revenue</Link>
      </div>
    );
  }
  return <OpenStrip deal={deal} now={now} onRemind={onRemind} />;
}

function OpenStrip({ deal, now, onRemind }: { deal: DealDto; now: number; onRemind: (deal: DealDto, invoiceId: string | null) => void }) {
  const router = useRouter();
  const invoices = useFeature("invoices");
  const brandReview = useFeature("brandReview");
  const money = useMoneyContext();
  const canBilling = useCan("manage_settings");
  const billing = useBillingProfile(deal.igAccountId, canBilling !== false);
  const taxPercent = taxPercentOf(billing.data?.profile ?? null);
  const ctx: MoneyWordsContext = { now, timeZone: money.timezone, money: money.money, locale: money.locale };
  // "Mark done" is the deal page's own Next up action; a piece that needs a sheet opens the deal.
  const { run, sheets } = useNextUpActions(deal, ctx, { onOpenPiece: (pieceId) => router.push(`/deals/${encodeURIComponent(deal.id)}?piece=${encodeURIComponent(pieceId)}`), onReminder: (invoiceId) => onRemind(deal, invoiceId) });
  const rows = nextUpRows(deal, nextUp(deal, now, { invoices, brandReview, timeZone: money.timezone }), { now, timeZone: money.timezone, locale: money.locale, money: money.money, taxPercent, brandReview });
  const row = rows[0] ?? null;
  const done = rows.find((item) => item.action?.id === "mark_done") ?? null;
  const pill = dealPill(deal, now);
  const remind = row?.action?.id === "reminder";
  const gst = taxPercent > 0 ? " + GST" : "";
  const day = (at: string) => weekdayDate(at, money.locale, money.timezone);
  const late = row?.kind === "payment_late" ? (deal.invoices ?? []).find((invoice) => invoice.id === row.invoiceId) ?? null : null;
  const next = deal.stage === "cancelled"
    ? <>{deal.cancelledAt ? `Cancelled ${day(deal.cancelledAt)}` : "Cancelled"} · nothing owed</>
    : deal.stage === "paid"
    ? <>{deal.paidAt ? `Paid ${day(deal.paidAt)}` : "Paid in full"}{deal.tdsMinor ? <> · <MoneyValue minor={deal.tdsMinor} mode="exact" kind="neutral" /> TDS held</> : null}</>
    : late ? <>Invoice <b className="font-semibold text-ink">{late.number}</b> · <MoneyValue minor={Math.max(0, late.totalMinor - late.paidGrossMinor)} mode="exact" kind="neutral" /></>
    : row && (row.kind !== "nothing" || row.action?.id === "add_dates") ? <>Next: <b className="font-semibold text-ink">{row.title}</b></>
    : "Nothing to do right now";
  return (
    <div data-testid="deal-strip" className="border-t border-hairline">
      {/* 42 px plus its top line: the header (68) and the strip stay within the 112 px the conversation pins (06 · E). */}
      <div className="mx-auto flex h-[42px] max-w-[1040px] items-center gap-2.5 px-3 text-[13.5px] text-ink-2 md:px-5">
        <DealPill pill={pill} />
        {/* Phones: the pill and the title, and the whole line opens the deal (08 · C2). */}
        <Link href={`/deals/${encodeURIComponent(deal.id)}`} aria-label={`${deal.title}: see the deal`} className="flex min-w-0 flex-1 items-center gap-2 self-stretch sm:hidden">
          <b className="min-w-0 flex-1 truncate font-semibold text-ink">{deal.title}</b><ChevronRight aria-hidden size={16} className="shrink-0 text-ink-3" />
        </Link>
        <b className="min-w-0 truncate font-semibold text-ink max-sm:hidden" title={deal.title}>{deal.title}</b>
        <span className="shrink-0 max-sm:hidden"><MoneyValue minor={deal.amountMinor} mode="exact" kind="neutral" />{gst}</span>
        <span aria-hidden className="h-[18px] w-px shrink-0 bg-hairline max-md:hidden" />
        <span className="min-w-0 truncate max-md:hidden">{next}</span>
        {row?.chip && isDealOpen(deal) && <DateChip words={row.chip.words} tone={row.chip.tone} className="max-md:hidden" />}
        <span className="ml-auto flex shrink-0 items-center gap-2 max-sm:hidden">
          {remind && <Button size="sm" variant="secondary" icon={Bell} onClick={() => onRemind(deal, row?.invoiceId ?? null)}>Remind</Button>}
          {row?.action?.id === "add_dates" && <Button size="sm" variant="secondary" icon={CalendarPlus} onClick={() => void run(row)}>Add dates</Button>}
          {done && <Button size="sm" variant="secondary" icon={CircleCheck} onClick={() => void run(done)}>Mark done</Button>}
        </span>
      </div>
      {sheets}
    </div>
  );
}
