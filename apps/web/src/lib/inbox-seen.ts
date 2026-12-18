import { useSyncExternalStore } from "react";
import type { DemoThread } from "./types";

/**
 * The inbox row's unread dot (Inbox redesign, 16 December): a message that came
 * in after the conversation was last opened in this browser. Kept in this
 * browser as a UI preference, never data; a new browser starts from now, so it
 * opens calm, with no dot on everything (DESIGN §1: calm by default).
 */
export interface InboxSeen {
  /** When this browser started keeping track: anything older counts as seen. */
  since: number;
  /** Conversation id → the newest inbound message seen when it was opened. */
  at: Record<string, number>;
}

const KEY = "dealdock.inboxSeen";
const EVENT = "dealdock:inbox-seen";
const MAX = 400;
let cached: { raw: string | null; value: InboxSeen } | null = null;

function read(): InboxSeen {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    // Storage blocked (private mode): nothing persists, nothing is unread.
  }
  if (cached && cached.raw === raw) return cached.value;
  let value: InboxSeen | null = null;
  try {
    const parsed = raw ? (JSON.parse(raw) as Partial<InboxSeen>) : null;
    if (parsed && typeof parsed.since === "number" && parsed.at && typeof parsed.at === "object") value = { since: parsed.since, at: parsed.at };
  } catch {
    value = null;
  }
  if (!value) {
    value = { since: Date.now(), at: {} };
    raw = write(value);
  }
  cached = { raw, value };
  return value;
}

function write(value: InboxSeen): string | null {
  const raw = JSON.stringify(value);
  try {
    window.localStorage.setItem(KEY, raw);
    return raw;
  } catch {
    return null;
  }
}

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => { if (event.key === KEY) onChange(); };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(EVENT, onChange); window.removeEventListener("storage", onStorage); };
}

/** Null while server rendering: no dots until the browser's record is read. */
export function useInboxSeen(): InboxSeen | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

/** Opening a conversation reads it up to its newest inbound message. */
export function markSeen(threadId: string, lastInboundAt: number | null) {
  if (typeof window === "undefined" || lastInboundAt === null) return;
  const current = read();
  if ((current.at[threadId] ?? 0) >= lastInboundAt) return;
  const entries = Object.entries({ ...current.at, [threadId]: lastInboundAt }).sort((a, b) => b[1] - a[1]).slice(0, MAX);
  write({ since: current.since, at: Object.fromEntries(entries) });
  window.dispatchEvent(new Event(EVENT));
}

/** Unanswered, and a message came in after it was last opened here. */
export function isUnread(thread: Pick<DemoThread, "id" | "unreplied" | "lastInboundAt" | "state">, seen: InboxSeen | null): boolean {
  if (!seen || !thread.unreplied || thread.state !== "open" || thread.lastInboundAt === null) return false;
  return thread.lastInboundAt > Math.max(seen.since, seen.at[thread.id] ?? 0);
}
