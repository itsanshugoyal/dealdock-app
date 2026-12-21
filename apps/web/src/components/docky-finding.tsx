"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Docky, type DockyMood } from "./docky";
import { Count } from "./ui/card-head";
import { IconButton } from "./ui/button";
import { cx } from "./ui/cx";

/**
 * The pieces every Docky card shares (Deals guide 01 · 3, Today guide 06): his face in a small tile, the heading with a
 * count, ‹ 1 of 4 ›, and the peach card that holds the one open find. Docky only suggests; the buttons inside a find
 * are the same ones the page has elsewhere.
 */
export function DockyFace({ size = 38, mood = "happy", className }: { size?: number; mood?: DockyMood; className?: string }) {
  return (
    <span aria-hidden className={cx("flex shrink-0 items-end justify-center overflow-hidden bg-docky-tint", className)} style={{ width: size, height: size, borderRadius: Math.round(size * 0.32) }}>
      <Docky mood={mood} size={Math.round(size * 0.8)} still className="translate-y-[8%]" />
    </span>
  );
}

export function FindingNav({ at, count, onStep, what = "finding" }: { at: number; count: number; onStep: (by: 1 | -1) => void; what?: string }) {
  if (count < 2) return null;
  return (
    <div className="flex shrink-0 items-center gap-1">
      <span className="mr-0.5 whitespace-nowrap text-[12px] font-semibold tabular-nums text-ink-3">{at + 1} of {count}</span>
      <IconButton label={`Previous ${what}`} icon={ChevronLeft} variant="secondary" size="sm" disabled={at <= 0} onClick={() => onStep(-1)} className="!h-[26px] !w-[26px] !rounded-lg max-md:!h-11 max-md:!w-11" />
      <IconButton label={`Next ${what}`} icon={ChevronRight} variant="secondary" size="sm" disabled={at >= count - 1} onClick={() => onStep(1)} className="!h-[26px] !w-[26px] !rounded-lg max-md:!h-11 max-md:!w-11" />
    </div>
  );
}

export function DockyHead({ id, title = "Docky noticed", count, note = "Nothing changes until you say so", mood, nav, className }: { id?: string; title?: string; count: number | null; note?: ReactNode; mood?: DockyMood; nav?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-center gap-2.5", className)}>
      <DockyFace mood={mood} />
      <div className="min-w-0 flex-1">
        <h2 id={id} className="flex items-center gap-[7px] text-[15px] font-[650] leading-5 tracking-[-0.015em] text-ink">{title}{count !== null && <Count>{count}</Count>}</h2>
        <p className="truncate text-[12px] leading-4 text-ink-3">{note}</p>
      </div>
      {nav}
    </div>
  );
}

/** The one open find. `deep` draws the edges of the others behind it. */
export function FindingCard({ icon, tone = "docky", title, detail, children, deep = false }: { icon: ReactNode; tone?: "money" | "docky" | "plain"; title: ReactNode; detail: ReactNode; children?: ReactNode; deep?: boolean }) {
  return (
    <div className={cx("relative", deep && "mb-3")}>
      {deep && <span aria-hidden className="absolute inset-x-5 -bottom-3 h-6 rounded-b-[14px] bg-[color-mix(in_oklab,var(--dd-docky-tint)_30%,var(--dd-surface))] shadow-[0_0_0_1px_color-mix(in_oklab,var(--dd-docky)_11%,transparent)]" />}
      {deep && <span aria-hidden className="absolute inset-x-2.5 -bottom-1.5 h-6 rounded-b-[14px] bg-[color-mix(in_oklab,var(--dd-docky-tint)_60%,var(--dd-surface))] shadow-[0_0_0_1px_color-mix(in_oklab,var(--dd-docky)_14%,transparent)]" />}
      <div className="dd-find relative rounded-[14px] p-3">
        <div className="grid grid-cols-[36px_minmax(0,1fr)] items-center gap-2.5">
          <span aria-hidden className={cx("flex h-9 w-9 items-center justify-center rounded-[11px]", tone === "money" ? "bg-money-tint text-recovered" : tone === "docky" ? "bg-docky-tint text-docky-ink" : "bg-surface text-ink-2")}>{icon}</span>
          <div className="min-w-0">
            <p className="text-[13.5px] font-[650] leading-[19px] text-ink">{title}</p>
            <p className="text-[12px] leading-[17px] text-ink-3">{detail}</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

export function FindingQuote({ children, lang }: { children: ReactNode; lang?: string }) {
  return <p lang={lang} className="mt-2.5 line-clamp-3 rounded-[10px] bg-surface px-2.5 py-2 text-[12px] leading-[1.45] text-ink-2 shadow-[inset_0_0_0_1px_var(--dd-hairline)]">{children}</p>;
}

export function FindingWhy({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return <p className="mt-2 flex items-start gap-1.5 text-[12px] font-medium leading-[17px] text-ink-2"><span aria-hidden className="mt-0.5 shrink-0">{icon}</span><span className="min-w-0">{children}</span></p>;
}

/** The other finds, one line each: what it is, and what Docky is asking. */
export function FindingRow({ icon, title, ask, onClick }: { icon: ReactNode; title: ReactNode; ask?: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="dd-press grid min-h-[42px] w-full grid-cols-[28px_minmax(0,1fr)_16px] items-center gap-[9px] rounded-[10px] px-2 py-[7px] text-left hover:bg-inset max-md:min-h-11">
      <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-docky-tint text-docky-ink">{icon}</span>
      <span className="truncate text-[12.8px] leading-5 text-ink-2"><span className="font-semibold text-ink">{title}</span>{ask ? <> · {ask}</> : null}</span>
      <ChevronRight aria-hidden size={14} className="text-ink-3" />
    </button>
  );
}
