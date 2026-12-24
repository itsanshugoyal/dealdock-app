"use client";

import { useSyncExternalStore } from "react";
import { isNews, type ReadyFind } from "./today-finds";

/**
 * Docky's finds put off with "Not now" (Today guide 06 · B5, B6, B8). A note to self kept in this browser: it changes
 * no deal, invoice or message, and the find comes back by itself after three days, or at once with Undo or "Bring back".
 */
export const PUT_OFF_DAYS = 3;
/** "Got it" on news: longer than a brand's answer stays a find (brandAnswers, 7 days), so it doesn't come back. */
export const SEEN_DAYS = 8;
const KEY = "dealdock.putOff";
const EMPTY: Readonly<Record<string, number>> = {};
const listeners = new Set<() => void>();
let current: Readonly<Record<string, number>> | null = null;

function read(): Readonly<Record<string, number>> {
  if (typeof window === "undefined") return EMPTY;
  if (current) return current;
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    current = stored && typeof stored === "object" && !Array.isArray(stored) ? Object.fromEntries(Object.entries(stored).filter((entry): entry is [string, number] => typeof entry[1] === "number")) : EMPTY;
  } catch {
    current = EMPTY;
  }
  return current;
}

/** Put a find off until `until`, or bring it back with null. Those already back are forgotten. */
export function putOff(key: string, until: number | null, now = Date.now()): void {
  const next = Object.fromEntries(Object.entries(read()).filter(([other, at]) => other !== key && at > now));
  if (until !== null) next[key] = until;
  current = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* lasts for this page only */ }
  listeners.forEach((listener) => listener());
}

export function usePutOff(): Readonly<Record<string, number>> {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, read, () => EMPTY);
}

/** The finds to show now and the ones put off, in their order. News that was read is neither: there's nothing to bring back. */
export function splitPutOff(finds: readonly ReadyFind[], off: Readonly<Record<string, number>>, now: number): { ready: ReadyFind[]; later: ReadyFind[] } {
  const isOff = (find: ReadyFind) => (off[find.key] ?? 0) > now;
  return { ready: finds.filter((find) => !isOff(find)), later: finds.filter((find) => isOff(find) && !isNews(find)) };
}
