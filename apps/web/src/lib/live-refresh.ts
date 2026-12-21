"use client";

import { useEffect, useRef } from "react";
import { appStore } from "./use-demo";
import type { BriefItem } from "./docky-brief";

/** How often an open, visible page asks again (design guide rule 15). */
export const LIVE_REFRESH_MS = 60_000;

/** On focus, or 60 s after the last refresh; never while hidden, offline or already asking. */
export function shouldRefresh(input: { visible: boolean; online: boolean; inFlight: boolean; lastAt: number; now: number; focused: boolean }): boolean {
  if (!input.visible || !input.online || input.inFlight) return false;
  return input.focused || input.now - input.lastAt >= LIVE_REFRESH_MS;
}

/**
 * While a Tonight draft is being edited, new items wait behind a "N new for tonight" pill and the ones on
 * screen keep their place. Otherwise the plan is the new one, in its own order.
 */
export function holdNewItems(shownIds: readonly string[], next: readonly BriefItem[], editing: boolean): { shown: BriefItem[]; waiting: number } {
  if (!editing || !shownIds.length) return { shown: [...next], waiting: 0 };
  const known = new Set(shownIds);
  const kept = shownIds.map((id) => next.find((item) => keyOf(item) === id)).filter((item): item is BriefItem => !!item);
  const waiting = next.filter((item) => !known.has(keyOf(item))).length;
  return { shown: kept, waiting };
}

/** The identity of a plan item across refreshes: its kind plus what it is about. */
export function keyOf(item: BriefItem): string {
  return `${item.id}:${[item.threadId, item.dealId, item.invoiceId, item.pieceId, item.threadIds?.join(",")].filter(Boolean).join("/")}`;
}

/**
 * Calls `appStore.refreshLive()` when the window gains focus and every 60 s while visible and online.
 * It never throws and shows nothing when a refresh fails: the last data stays.
 */
export function useLiveRefresh(enabled: boolean): void {
  const state = useRef({ lastAt: 0, inFlight: false });
  useEffect(() => {
    if (!enabled || typeof document === "undefined") return;
    state.current.lastAt = Date.now();
    const run = (focused: boolean) => {
      const now = Date.now();
      const s = state.current;
      if (!shouldRefresh({ visible: document.visibilityState === "visible", online: navigator.onLine, inFlight: s.inFlight, lastAt: s.lastAt, now, focused })) return;
      s.inFlight = true;
      s.lastAt = now;
      void appStore.refreshLive().catch(() => undefined).finally(() => { s.inFlight = false; });
    };
    const tick = window.setInterval(() => run(false), 5_000);
    const onFocus = () => run(true);
    const onVisible = () => { if (document.visibilityState === "visible") run(true); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.clearInterval(tick); window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onVisible); };
  }, [enabled]);
}
