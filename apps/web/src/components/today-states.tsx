"use client";

// Offline (Today guide 02 · C2) is the app's one strip under the top bar (ui/feedback OfflineBanner, 21 Dec).

/** One part failed (sheet 02 · C3): the card keeps its place and its last numbers, and says what's missing. */
export function CardNote({ children }: { children: string }) {
  return <p role="status" className="border-t border-hairline px-4 py-2.5 text-caption text-ink-3 md:px-[18px]">{children}</p>;
}
