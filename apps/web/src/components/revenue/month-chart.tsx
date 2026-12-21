"use client";

import { useEffect, useState } from "react";
import { sharePcts, type DealType } from "@dealdock/core";
import { dealTypeText } from "../../lib/format";
import { cx } from "../ui/cx";
import { DEAL_TYPE_FILL } from "../ui/label-chip";
import { Skeleton } from "../ui/feedback";

export interface MonthBar {
  key: string;
  short: string;
  long: string;
  minor: number;
  count: number;
}

// Bars grow once per page load (10 · E), never on a month change.
let grown = false;

/**
 * "Earned by month" (03 · E): six months ending on the month on screen, the
 * selected one emerald, the rest grey, short labels above, and a solid goal
 * line only for the current month with all creators. Each bar is a button
 * that opens its month; hover or focus shows its exact figure.
 */
export function MonthChart({ bars, selected, goal, onSelect, money, short, title = "Earned by month", hint = "Click a month to open it" }: {
  bars: MonthBar[] | null;
  selected: string | undefined;
  goal: { minor: number; label: string } | null;
  onSelect: (key: string) => void;
  money: (minor: number) => string;
  short: (minor: number) => string;
  title?: string;
  hint?: string;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const [grow] = useState(() => !grown);
  useEffect(() => { if (bars) grown = true; }, [bars]);
  const H = 156;
  const max = Math.max(1, goal?.minor ?? 0, ...(bars ?? []).map((bar) => bar.minor)) * 1.14;
  const shown = bars?.find((bar) => bar.key === hover);
  return (
    <section aria-labelledby="rev-chart-title" className="flex min-w-0 flex-col rounded-card bg-surface p-4 shadow-card md:px-6 md:py-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="rev-chart-title" className="text-[15px] font-[650] leading-5 tracking-[-0.015em] text-ink">{title}</h2>
        <p className="text-[13px] text-ink-3 max-md:hidden">{hint}</p><p className="text-[12.5px] text-ink-3 md:hidden">Tap a month</p>
      </div>
      {!bars ? <Skeleton className="mt-5 h-[200px] w-full" /> : (
        <div className="relative mt-5" onMouseLeave={() => setHover(null)}>
          <div className="relative" style={{ height: H }}>
            {goal && (
              <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-ink-3/45" style={{ bottom: (goal.minor / max) * H }}>
                <span className="absolute -top-5 left-0 text-[11px] font-semibold text-ink-3">{goal.label}</span>
              </div>
            )}
            <div role="group" aria-label="Earned by month" className="absolute inset-0 flex items-end justify-around gap-2 border-b border-hairline">
              {bars.map((bar) => {
                const on = bar.key === selected;
                const height = bar.minor > 0 ? Math.max(4, (bar.minor / max) * H) : 3;
                return (
                  <button
                    key={bar.key}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${bar.long}: ${money(bar.minor)}, ${bar.count} ${bar.count === 1 ? "sale" : "sales"}. Open ${bar.long}`}
                    onClick={() => onSelect(bar.key)}
                    onMouseEnter={() => setHover(bar.key)}
                    onFocus={() => setHover(bar.key)}
                    onBlur={() => setHover(null)}
                    className="dd-press group relative flex h-full w-full max-w-[54px] flex-col items-center justify-end rounded-t-md focus-visible:outline-offset-4"
                  >
                    {bar.minor > 0 && <span aria-hidden className={cx("mb-1.5 whitespace-nowrap text-[11.5px]", on ? "font-bold text-ink" : "font-semibold text-ink-3")}>{short(bar.minor)}</span>}
                    <span aria-hidden className={cx("block w-full rounded-t-md transition-colors duration-140", grow && "dd-grow-y", on ? "bg-recovered" : "bg-chart-muted group-hover:bg-[color-mix(in_oklab,var(--dd-chart-muted)_80%,var(--dd-ink))]")} style={{ height }} />
                  </button>
                );
              })}
            </div>
          </div>
          <div aria-hidden className="mt-2 flex justify-around gap-2">
            {bars.map((bar) => <span key={bar.key} className={cx("w-full max-w-[54px] text-center text-[12px]", bar.key === selected ? "font-bold text-ink" : "font-medium text-ink-3")}>{bar.short}</span>)}
          </div>
          {shown && (
            <div role="tooltip" style={{ left: `clamp(92px, ${((bars.indexOf(shown) + 0.5) / bars.length) * 100}%, calc(100% - 92px))`, bottom: Math.min(H - 8, (shown.minor / max) * H + 34) + 26 }} className="pointer-events-none absolute z-10 w-max -translate-x-1/2 rounded-lg bg-primary px-3 py-2 text-[12.5px] text-on-primary shadow-lg dd-xfade">
              <b className="font-semibold">{shown.long} · {money(shown.minor)}</b>
              <span className="block text-on-primary/70">{shown.count} {shown.count === 1 ? "sale" : "sales"} · Click to open {shown.long.split(" ")[0]}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * "Where December came from" (03 · F): each type with a bar scaled to the
 * biggest, its amount and its share (largest remainder, adding up to 100).
 * Clicking a type opens Sales filtered to it.
 */
export function TypesCard({ monthName, byType, onType, money, active = null }: {
  monthName: string;
  byType: Partial<Record<DealType, number>> | null;
  onType: (type: DealType) => void;
  money: (minor: number) => string;
  /** The type Sales is filtered to: marked here until it's cleared. */
  active?: DealType | null;
}) {
  const rows = (Object.entries(byType ?? {}) as Array<[DealType, number]>).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]);
  const pcts = sharePcts(rows.map(([, value]) => value));
  const top = rows[0]?.[1] ?? 1;
  return (
    <section aria-labelledby="rev-types-title" className="flex min-w-0 flex-col rounded-card bg-surface p-4 shadow-card max-md:order-last md:px-6 md:py-5">
      <h2 id="rev-types-title" className="text-[15px] font-[650] leading-5 tracking-[-0.015em] text-ink">Where {monthName} came from</h2>
      {!byType ? <Skeleton className="mt-5 h-32 w-full" /> : rows.length === 0 ? (
        <p className="mt-5 text-[14px] text-ink-3">No sales in {monthName} yet.</p>
      ) : (
        <ul className="-mx-1.5 mt-4 space-y-1">
          {rows.map(([type, value], index) => (
            <li key={type}>
              <button type="button" aria-pressed={active === type} onClick={() => onType(type)} aria-label={`${dealTypeText(type)}: ${money(value)}, ${pcts[index]}%. Show these sales`} className={cx(active === type && "bg-inset", "dd-press grid w-full grid-cols-[92px_minmax(0,1fr)_80px_32px] items-center gap-2.5 md:grid-cols-[110px_minmax(0,1fr)_92px_36px] md:gap-3 rounded-lg px-1.5 py-1.5 text-left hover:bg-inset")}>
                <span className="inline-flex items-center gap-2 text-[14px] text-ink"><span aria-hidden className={cx("h-2 w-2 shrink-0 rounded-full", DEAL_TYPE_FILL[type])} />{dealTypeText(type)}</span>
                <span aria-hidden className="h-2 overflow-hidden rounded-full bg-inset"><span className={cx("dd-grow-x block h-full rounded-full", DEAL_TYPE_FILL[type])} style={{ width: `${Math.max(2, (value / top) * 100)}%` }} /></span>
                <span className="text-right text-[14px] font-semibold tabular-nums text-ink">{money(value)}</span>
                <span className="text-right text-[12.5px] tabular-nums text-ink-3">{pcts[index]}%</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto pt-3"><p className="border-t border-hairline pt-3 text-[12.5px] leading-snug text-ink-3">Fees only, without GST. Products you kept from gifted deals aren&apos;t counted.</p></div>
    </section>
  );
}
