"use client";

import { useEffect, useState, type RefObject } from "react";
import type { DealDto, DealMoneyFact, DealPill as Pill } from "@dealdock/core";
import { dealWith } from "../../lib/deals";
import { moneyHeadline, type MoneyWordsContext } from "../../lib/deal-words";
import { cx } from "../ui/cx";
import { DealPill } from "./deal-pill";

/** True while the element is scrolled above the top of the screen: the deal card has left the viewport. */
export function useScrolledPast(target: RefObject<HTMLElement | null>): boolean {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const element = target.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setPast(Boolean(entry && !entry.isIntersecting && entry.boundingClientRect.top < 0)), { threshold: 0 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [target]);
  return past;
}

/** The jump chips and where they go. */
export const JUMPS = [
  { id: "next-up", label: "Next up" },
  { id: "pieces", label: "Pieces" },
  { id: "money", label: "Money" },
  { id: "terms", label: "Terms" },
  { id: "history", label: "History" },
] as const;

/**
 * The folded bar (11 · D): once the deal card scrolls away, the deal's name, pill and a short money line stay
 * under the top bar, with jump chips. It slides in over 340 ms, or fades with reduced motion.
 */
export function FoldedBar({ deal, pill, fact, ctx, visible, onJump }: { deal: DealDto; pill: Pill; fact: DealMoneyFact; ctx: MoneyWordsContext; visible: boolean; onJump: (id: string) => void }) {
  const headline = moneyHeadline(fact, ctx);
  return (
    <div
      aria-hidden={!visible}
      inert={!visible}
      data-testid="folded-bar"
      className={cx(
        "dd-glass fixed inset-x-0 top-0 z-20 border-b border-hairline md:left-[var(--dd-rail-w)] md:top-[var(--dd-topbar-h)]",
        "transition-[transform,opacity] duration-[var(--dd-dur-sheet)] ease-[var(--ease-dd-sheet)] motion-reduce:transition-opacity motion-reduce:duration-[var(--dd-dur-fade)]",
        visible ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-full opacity-0 motion-reduce:translate-y-0",
      )}
    >
      <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2 md:px-8">
        <span className="min-w-0 truncate text-[15px] font-semibold text-ink"><bdi>{dealWith(deal)}</bdi></span>
        <DealPill pill={pill} />
        <span className="money text-[14px] text-ink-2">{headline.amountMinor === null ? headline.text : `${headline.text} ${headline.of}`}</span>
        <nav aria-label="Jump to" className="ml-auto flex items-center gap-1">
          {JUMPS.map((jump) => (
            <button key={jump.id} type="button" onClick={() => onJump(jump.id)} className="dd-press rounded-full px-2.5 py-1 text-label font-semibold text-ink-2 hover:bg-inset hover:text-ink">{jump.label}</button>
          ))}
        </nav>
      </div>
    </div>
  );
}
