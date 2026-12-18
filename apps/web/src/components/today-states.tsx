"use client";

import { WifiOff } from "lucide-react";
import { Button } from "./ui/button";
import { formatTime } from "../lib/format";

/**
 * Offline (Today guide 02 · C2): a dark bar above the hero. Today keeps what was here; nothing is queued, so
 * Approve & send waits (and says why where it sits).
 */
export function OfflineBar({ since, locale, timeZone, onRetry }: { since: number | null; locale: string; timeZone: string; onRetry: () => void }) {
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card bg-hero px-4 py-3 text-label text-on-hero shadow-card">
      <WifiOff aria-hidden size={16} className="shrink-0 text-on-hero/70" />
      <p className="min-w-0 flex-1 basis-60">
        You&apos;re offline. Today shows what was here{since ? ` at ${formatTime(since, locale, timeZone)}` : ""}. Approve &amp; send waits until you&apos;re back: nothing is queued.
      </p>
      <Button size="sm" variant="secondary" onClick={onRetry}>Retry</Button>
    </div>
  );
}

/** One part failed (sheet 02 · C3): the card keeps its place and its last numbers, and says what's missing. */
export function CardNote({ children }: { children: string }) {
  return <p role="status" className="border-t border-hairline px-4 py-2.5 text-caption text-ink-3 md:px-[18px]">{children}</p>;
}
