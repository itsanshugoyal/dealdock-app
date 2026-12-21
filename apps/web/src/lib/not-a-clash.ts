"use client";

import { useSyncExternalStore } from "react";

/**
 * Clashes a person said aren't one (Creators, "Not a clash"). A note to self,
 * kept in this browser: it changes no deal and no draft, and a new ask or a
 * different promise warns again because its key differs.
 */
const KEY = "dealdock.notClashes";
const EMPTY: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
let current: ReadonlySet<string> | null = null;

function read(): ReadonlySet<string> {
  if (typeof window === "undefined") return EMPTY;
  if (current) return current;
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    current = new Set(Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string") : []);
  } catch {
    current = EMPTY;
  }
  return current;
}

export function setNotAClash(key: string, dismissed: boolean): void {
  const next = new Set(read());
  if (dismissed) next.add(key); else next.delete(key);
  current = next;
  // Bounded: only the latest are worth remembering.
  try { window.localStorage.setItem(KEY, JSON.stringify([...next].slice(-100))); } catch { /* lasts for this page only */ }
  listeners.forEach((listener) => listener());
}

export function useNotClashes(): ReadonlySet<string> {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, read, () => EMPTY);
}
