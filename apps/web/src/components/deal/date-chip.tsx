import { CalendarDays, Clock } from "lucide-react";
import { cx } from "../ui/cx";

/** A small dated chip ("before Sat 19", "6 days late"): amber when the date is at risk, grey otherwise. */
export function DateChip({ words, tone = "neutral", className }: { words: string; tone?: "neutral" | "waiting"; className?: string }) {
  const Icon = tone === "waiting" ? Clock : CalendarDays;
  return (
    <span className={cx("inline-flex h-6 shrink-0 items-center gap-[5px] rounded-lg px-2 text-[12px] font-semibold leading-4", tone === "waiting" ? "bg-waiting-tint text-waiting" : "bg-inset text-ink-2", className)}>
      <Icon aria-hidden size={12} />
      {words}
    </span>
  );
}
