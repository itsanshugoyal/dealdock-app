import type { DealMoneyFact } from "@dealdock/core";
import { cx } from "../ui/cx";

/**
 * The deal's money in one bar (09 · A): emerald for what arrived, pale emerald for invoiced and waiting,
 * pale amber for the part that is late, grey for what isn't invoiced yet. Widths follow the fee with tax.
 * A decorative figure: the words beside it say the same thing.
 */
export function MoneyBar({ fact, className }: { fact: DealMoneyFact; className?: string }) {
  const total = Math.max(1, fact.totalMinor);
  const pct = (minor: number) => `${Math.max(0, Math.min(100, (minor / total) * 100))}%`;
  const waiting = Math.max(0, fact.owedMinor - fact.lateMinor);
  const cancelled = fact.state === "cancelled";
  const grey = cancelled ? Math.max(0, fact.totalMinor - fact.paidMinor - fact.owedMinor) : fact.notInvoicedMinor;
  const parts = [
    { key: "paid", minor: fact.paidMinor, className: "bg-recovered" },
    { key: "waiting", minor: waiting, className: "bg-[color-mix(in_oklab,var(--dd-money)_17%,var(--dd-surface))]" },
    { key: "late", minor: fact.lateMinor, className: "bg-[color-mix(in_oklab,var(--dd-hero-waiting)_48%,var(--dd-surface))]" },
    { key: "grey", minor: grey, className: "bg-inset" },
  ];
  return (
    <div aria-hidden data-testid="money-bar" className={cx("flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-inset", className)}>
      {parts.map((part) => (
        <span key={part.key} data-part={part.key} className={cx("h-full shrink-0 transition-[width] duration-[var(--dd-dur-stamp)] ease-[var(--ease-dd-out)]", part.className)} style={{ width: pct(part.minor) }} />
      ))}
    </div>
  );
}
