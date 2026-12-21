import type { ReactNode } from "react";
import { cx } from "./cx";

/** A count beside a heading: a small grey pill, never a colour. */
export function Count({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "docky" | "surface"; className?: string }) {
  return <span className={cx("inline-flex h-5 min-w-5 items-center justify-center rounded-full px-2 text-[12px] font-semibold leading-none tracking-normal tabular-nums", tone === "docky" ? "bg-docky-tint text-docky-ink" : tone === "surface" ? "bg-surface text-ink-2" : "bg-inset text-ink-2", className)}>{children}</span>;
}

/**
 * A card's heading row (design guides, foundations): 15 px, the count beside it, one quiet line or link on the right.
 * Every card in the workspace uses it, so headings line up and read at one size.
 */
export function CardHead({ id, title, count, countTone, aside, as: Tag = "h2", className }: { id?: string; title: ReactNode; count?: ReactNode; countTone?: "neutral" | "docky"; aside?: ReactNode; as?: "h2" | "h3"; className?: string }) {
  return (
    <div className={cx("flex items-center justify-between gap-3 px-[18px] pb-2.5 pt-4", className)}>
      <Tag id={id} className="flex min-w-0 items-center gap-2 text-[15px] font-[650] leading-5 tracking-[-0.015em] text-ink">{title}{count !== undefined && count !== null && <> <Count tone={countTone}>{count}</Count></>}</Tag>
      {aside && <span className="shrink-0 text-[12.5px] leading-5 text-ink-3">{aside}</span>}
    </div>
  );
}

/** The small capitals over a figure ("OWED TO YOU"). */
export const FIGURE_LABEL = "text-[11px] font-bold uppercase leading-4 tracking-[0.07em] text-ink-3";
