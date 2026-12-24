import { isClosingSoon } from "@dealdock/core";
import { readyReply } from "./send-check";
import type { DemoThread } from "./use-demo";

export type ReplyFilter = "biggest" | "draft" | "closing" | "followups";

/** Reply next shows at most this many rows (Today guide rule 11), then "N more in your inbox". */
export const REPLY_ROWS = 7;

export interface ReplyNextView {
  rows: DemoThread[];
  /** Waiting conversations the list doesn't show (Biggest first only), for "N more in your inbox". */
  more: number;
  counts: Record<ReplyFilter, number>;
  /** An empty filter says why (and offers Biggest first); null when there are rows. */
  empty: string | null;
}

/**
 * Which conversations Reply next lists. Biggest first: the waiting ones by worth, then follow-ups due once
 * there is room; the other filters list their own. Pure, so the seven-row cap and the counts are pinned in tests.
 */
export function replyNextRows(input: { waiting: readonly DemoThread[]; followUps: readonly DemoThread[]; filter: ReplyFilter; now: number }): ReplyNextView {
  const { waiting, followUps, filter, now } = input;
  const drafts = waiting.filter((thread) => readyReply(thread, now));
  const closing = waiting.filter((thread) => isClosingSoon(thread.replyWindow, now))
    .sort((a, b) => Date.parse(a.replyWindow.standardClosesAt!) - Date.parse(b.replyWindow.standardClosesAt!));
  const counts: Record<ReplyFilter, number> = { biggest: waiting.length, draft: drafts.length, closing: closing.length, followups: followUps.length };
  const seen = new Set(waiting.map((thread) => thread.id));
  const rows = filter === "draft" ? drafts.slice(0, REPLY_ROWS)
    : filter === "closing" ? closing.slice(0, REPLY_ROWS)
    : filter === "followups" ? followUps.slice(0, REPLY_ROWS)
    : [...waiting, ...followUps.filter((thread) => !seen.has(thread.id))].slice(0, REPLY_ROWS);
  const more = filter === "biggest" ? Math.max(0, waiting.length + followUps.filter((thread) => !seen.has(thread.id)).length - rows.length) : 0;
  const empty = rows.length > 0 ? null
    : filter === "draft" ? "No drafts are ready right now."
    : filter === "closing" ? "No reply window is closing soon."
    : filter === "followups" ? "No follow-ups are due."
    : "You're all caught up. New money DMs land here first.";
  return { rows, more, counts, empty };
}
