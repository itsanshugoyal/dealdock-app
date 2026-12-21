"use client";

import type { ReactNode } from "react";
import type { DealType } from "@dealdock/core";
import { cx } from "./cx";
import { DEAL_TYPE_FILL } from "./label-chip";

/**
 * Hand-written SVG/HTML charts (DESIGN §3.4) — no chart library. Every chart
 * carries its information in text too (aria-label, value labels, sr tables);
 * colour is never the only carrier.
 */

export interface BarDatum {
  key: string;
  /** Short axis label under the bar ("Oct"). */
  label: string;
  value: number;
  /** Value label above the bar — pass a <MoneyValue mode="compact"/>. */
  top?: ReactNode;
  /** Full accessible name: "October 2026, ₹3.2L recovered, 4 sales". */
  ariaLabel: string;
}

/** Vertical bars; each bar is a button that selects its key (Revenue month trend). */
/** `fill` lets the bars grow to the height of their container (at least the usual 112px). */
/** `dense` fits a year or two of months on a phone: narrower gaps, no minimum bar width, values above the bars from md up. */
export function Bars({ data, selectedKey, onSelect, label, className, fill = false, dense = false }: { data: BarDatum[]; selectedKey?: string; onSelect?: (key: string) => void; label: string; className?: string; fill?: boolean; dense?: boolean }) {
  const max = Math.max(1, ...data.map((item) => item.value));
  return (
    <div role="group" aria-label={label} className={cx("flex justify-between", dense ? "min-w-0 gap-1 md:gap-2" : "min-w-[200px] gap-2", fill ? "items-stretch" : "items-end", className)}>
      {data.map((item) => {
        const selected = item.key === selectedKey;
        return (
          <button
            key={item.key}
            type="button"
            aria-label={item.ariaLabel}
            aria-pressed={onSelect ? selected : undefined}
            disabled={!onSelect}
            onClick={() => onSelect?.(item.key)}
            className={cx("dd-press flex max-w-10 flex-1 flex-col items-center gap-1 rounded-sm disabled:cursor-default", dense ? "min-w-0" : "min-w-6")}
          >
            <span aria-hidden className={cx("text-caption text-ink-3", dense && "whitespace-nowrap max-md:hidden")}>{item.top}</span>
            <span aria-hidden className={cx("flex w-full items-end", fill ? "min-h-28 flex-1" : "h-28")}>
              <span className={cx("block w-full rounded-t-[4px]", selected ? "bg-recovered" : "bg-chart-muted")} style={{ height: `${Math.max(item.value > 0 ? 3 : 1, (item.value / max) * 100)}%` }} />
            </span>
            <span aria-hidden className={cx(dense ? "whitespace-nowrap text-[11px] md:text-caption" : "text-caption", selected ? "text-ink" : "text-ink-3")}>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** One 12 px bar split by deal type; pair it with a legend list that carries the numbers. */
export function StackedBar({ segments, label, className }: { segments: Array<{ type: DealType; value: number }>; label: string; className?: string }) {
  const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0);
  return (
    <div role="img" aria-label={label} className={cx("flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-inset", className)}>
      {total > 0 && segments.filter((segment) => segment.value > 0).map((segment) => (
        <span key={segment.type} className={cx("h-full", DEAL_TYPE_FILL[segment.type])} style={{ width: `${(segment.value / total) * 100}%` }} />
      ))}
    </div>
  );
}

