import { Check } from "lucide-react";
import { DEAL_PILL_TEXT, DEAL_PILL_TONE, type DealPill as Pill } from "@dealdock/core";
import { cx } from "../ui/cx";

const TONE = {
  neutral: { box: "bg-inset text-ink-2", dot: "bg-ink-3" },
  review: { box: "bg-review-tint text-review", dot: "bg-review" },
  info: { box: "bg-info-tint text-info", dot: "bg-info" },
  ink: { box: "bg-primary text-on-primary", dot: "bg-on-primary" },
  waiting: { box: "bg-waiting-tint text-waiting", dot: "bg-waiting" },
  money: { box: "bg-money-tint text-recovered", dot: "bg-recovered" },
} as const;

/** Where the deal is, in a word: "With the brand", "Payment late". One tone per state (colour only where it means something). */
export function DealPill({ pill, className }: { pill: Pill; className?: string }) {
  const tone = TONE[DEAL_PILL_TONE[pill]];
  return (
    <span data-testid="deal-pill" className={cx("inline-flex h-[22px] shrink-0 items-center gap-[5px] rounded-full px-[9px] text-[12px] font-semibold leading-none", tone.box, className)}>
      {pill === "paid" ? <Check aria-hidden size={11} strokeWidth={2.5} /> : <span aria-hidden className={cx("h-1.5 w-1.5 rounded-full", tone.dot)} />}
      {DEAL_PILL_TEXT[pill]}
    </span>
  );
}
