"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleCheck, Hourglass, Handshake } from "lucide-react";
import { dealPill, isDealOpen, nextUp, taxPercentOf, type DealDto } from "@dealdock/core";
import { nextUpRows } from "../../lib/next-up-rows";
import { useBillingProfile, useCan, useFeature, useMoneyContext, type DemoThread } from "../../lib/use-demo";
import type { MoneyWordsContext } from "../../lib/deal-words";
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
      <div role="note" className="mx-auto flex h-11 max-w-[1040px] items-center gap-2 px-3 text-[13.5px] text-ink-2 md:px-5">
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
  const rows = nextUpRows(deal, nextUp(deal, now, { invoices, brandReview }), { now, timeZone: money.timezone, locale: money.locale, money: money.money, taxPercent, brandReview });
  const row = rows[0] ?? null;
  const done = rows.find((item) => item.action?.id === "mark_done") ?? null;
  const pill = dealPill(deal, now);
  const remind = row?.action?.id === "reminder";
  const fee = taxPercent > 0 ? <> + GST</> : null;
  return (
    <div data-testid="deal-strip" className="mx-auto flex h-11 max-w-[1040px] items-center gap-2.5 px-3 md:px-5">
      <DealPill pill={pill} />
      <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink-2 max-sm:hidden"><b className="font-semibold text-ink">{deal.title}</b> · <MoneyValue minor={deal.amountMinor} mode="exact" kind="neutral" />{fee}{row && row.kind !== "nothing" && <> · <span className="text-ink-3">Next:</span> {row.title}</>}</span>
      <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink sm:hidden">{deal.title}</span>
      {row?.chip && <DateChip words={row.chip.words} tone={row.chip.tone} className="max-md:hidden" />}
      {remind && <Button size="sm" variant="secondary" icon={Hourglass} className="max-sm:hidden" onClick={() => onRemind(deal, row?.invoiceId ?? null)}>Remind</Button>}
      {done && <Button size="sm" variant="secondary" icon={CircleCheck} onClick={() => void run(done)}>Mark done</Button>}
      {sheets}
    </div>
  );
}
