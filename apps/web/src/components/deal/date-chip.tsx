import { CalendarDays } from "lucide-react";
import { cx } from "../ui/cx";

/** A small dated chip ("before Sat 19", "6 days late"): amber when the date is at risk, grey otherwise. */
export function DateChip({ words, tone = "neutral", className }: { words: string; tone?: "neutral" | "waiting"; className?: string }) {
  return (
    <span className={cx("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-label font-semibold", tone === "waiting" ? "bg-waiting-tint text-waiting" : "bg-inset text-ink-2", className)}>
      <CalendarDays aria-hidden size={14} />
      {words}
    </span>
  );
}
