import { useSyncExternalStore } from "react";

/** Check, one at a time (/review): which message is on screen, so the list beside it can follow along. */
export interface Sorting { id: string; position: number; total: number }

let current: Sorting | null = null;
const listeners = new Set<() => void>();

export function setSorting(next: Sorting | null): void {
  if (next === current || (next && current && next.id === current.id && next.position === current.position && next.total === current.total)) return;
  current = next;
  for (const listener of listeners) listener();
}

/** Null unless `on`: only the sorting page's own list follows it. */
export function useSorting(on: boolean): Sorting | null {
  const value = useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => current,
    () => null,
  );
  return on ? value : null;
}
