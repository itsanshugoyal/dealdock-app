"use client";

import { useState } from "react";
import { LEAD_PROVIDER_NAME, LEAD_STAGES, formatEventAmount, pipelineStage, type LeadEventDto, type LeadStage } from "@dealdock/core";
import { CheckCheck, ChevronDown, HandCoins } from "lucide-react";
import { formatDate } from "../lib/format";
import { errorMessage } from "../lib/snapshot";
import { appStore, useMoneyContext, type DemoThread } from "../lib/use-demo";
import { NoticeBar } from "./thread/notice-bar";
import { Button } from "./ui/button";
import { cx } from "./ui/cx";
import { Menu } from "./ui/menu";
import { toast, toastAction } from "./ui/toast";

/** The coach pipeline in creator words. */
export const STAGE_TEXT: Record<LeadStage, string> = { lead: "Lead", qualified: "Qualified", booked: "Booked", paid: "Paid" };

/** A conversation's stage on its inbox row: a quiet word, money-coloured only once they paid. */
export function StageChip({ stage }: { stage: LeadStage }) {
  return (
    <span className={cx("inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[12px] font-semibold", stage === "paid" ? "bg-money-tint text-recovered" : "bg-inset text-ink-2")}>
      <span className="sr-only">Stage: </span>{STAGE_TEXT[stage]}
    </span>
  );
}

/**
 * Where a coaching or course conversation stands, set by hand in the
 * conversation. Any stage can be chosen; a booking or payment tool that
 * reports back only ever moves it forward. Compact (Inbox redesign): a small
 * menu in the conversation header, its button naming the stage.
 */
export function StageControl({ thread, className }: { thread: Pick<DemoThread, "id" | "topLabel" | "leadStage">; className?: string }) {
  const current = pipelineStage(thread);
  const [pending, setPending] = useState<LeadStage | null>(null);
  if (!current) return null;
  const change = async (stage: LeadStage) => {
    if (stage === (pending ?? current)) return;
    setPending(stage);
    try {
      await appStore.setLeadStage(thread.id, stage);
    } catch (failure) {
      toast(errorMessage(failure, "The stage didn't change. Try again."), { tone: "error" });
    } finally {
      setPending(null);
    }
  };
  const shown = pending ?? current;
  return (
    <Menu
      label="Stage"
      items={LEAD_STAGES.map((stage) => ({ label: STAGE_TEXT[stage], checked: stage === shown, onSelect: () => void change(stage) }))}
      trigger={(props) => (
        <button
          type="button"
          {...props}
          aria-label={`Stage: ${STAGE_TEXT[shown]}`}
          className={cx("dd-press inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-surface pl-2.5 pr-2 text-label font-semibold shadow-[inset_0_0_0_1px_var(--dd-border)] hover:bg-inset", shown === "paid" ? "text-recovered" : "text-ink", className)}
        >
          <span className="text-ink-2 max-sm:hidden">Stage:</span>{STAGE_TEXT[shown]}
          <ChevronDown aria-hidden size={15} className="shrink-0 text-ink-3" />
        </button>
      )}
    />
  );
}

/** "Paid ₹4,999 through Razorpay" in the payment's own currency. */
export function paidWords(event: Pick<LeadEventDto, "amountMinor" | "currencyCode" | "provider">, locale: string): string {
  const amount = event.amountMinor !== null && event.currencyCode ? ` ${formatEventAmount(event.amountMinor, event.currencyCode, locale)}` : "";
  return event.provider === "other" ? `Paid${amount}, reported by your automation` : `Paid${amount} through ${LEAD_PROVIDER_NAME[event.provider]}`;
}

/** In the conversation: a payment a tool reported, with one next step (record the sale) and a way to let it go. */
export function PaymentBanner({ payment, onRecord }: { payment: LeadEventDto; onRecord: () => void }) {
  const { locale, timezone } = useMoneyContext();
  const [busy, setBusy] = useState(false);
  const dismiss = async () => {
    setBusy(true);
    await toastAction(() => appStore.dismissLeadEvent(payment.id), { success: "Okay. It won't ask to be recorded again.", fallback: "That didn't save. Try again." });
    setBusy(false);
  };
  return (
    <NoticeBar
      tone="money"
      icon={HandCoins}
      label="Paid through your link"
      title={paidWords(payment, locale)}
      detail={[payment.payerName, formatDate(payment.occurredAt, locale, timezone, { day: "numeric", month: "short" })].filter(Boolean).join(" · ")}
    >
      <Button size="sm" variant="money" icon={CheckCheck} onClick={onRecord}>Record {payment.amountMinor !== null && payment.currencyCode ? `${formatEventAmount(payment.amountMinor, payment.currencyCode, locale)} sale` : "the sale"}</Button>
      <Button size="sm" variant="ghost" loading={busy} loadingLabel="Saving…" onClick={() => void dismiss()}>Don&apos;t record</Button>
    </NoticeBar>
  );
}
