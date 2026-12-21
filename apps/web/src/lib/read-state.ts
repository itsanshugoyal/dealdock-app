import type { DealReadDto, ReadCheck } from "@dealdock/core";

/**
 * Docky's read, open or folded (design guide 06): it stays open until a reply goes after the message it reads, then
 * folds to one line that says what the reply covered. Never claims coverage it can't see.
 */
export type ReadView =
  | { state: "open"; columns: { asks: ReadCheck[]; missing: ReadCheck[]; flags: ReadCheck[] }; more: number }
  | { state: "folded"; text: string; /** How many of the missing things the reply asked. */ asked: number; stillToAsk: ReadCheck[] };

/** At most this many items in a column; the rest wait behind "N more". */
export const READ_COLUMN_CAP = 3;

const STOP_WORDS = new Set([
  "and", "how", "long", "which", "what", "when", "where", "that", "this", "with", "from", "have", "your", "their", "they", "them", "will",
  "need", "needs", "does", "about", "into", "than", "then", "also", "some", "such", "much", "many", "more", "most", "well", "just",
]);

/** Lower-case words of 4+ letters that aren't stop words: what a reply must contain to count as asking this item. */
export function keyWords(text: string): string[] {
  return (text.toLowerCase().match(/\p{L}{4,}/gu) ?? []).filter((word) => !STOP_WORDS.has(word));
}

function lowerFirst(text: string): string {
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

/**
 * `readAt` is when the message it reads was sent; only replies after it count. A missing item counts as asked when
 * a reply contains one of its key words.
 */
export function readState(read: DealReadDto, replies: ReadonlyArray<{ at: number; text: string }>, readAt: number): ReadView {
  const after = replies.filter((reply) => reply.at > readAt);
  if (after.length === 0) {
    const cap = (items: ReadCheck[]) => items.slice(0, READ_COLUMN_CAP);
    const hidden = (items: ReadCheck[]) => Math.max(0, items.length - READ_COLUMN_CAP);
    return {
      state: "open",
      columns: { asks: cap(read.asks), missing: cap(read.missing), flags: cap(read.flags) },
      more: hidden(read.asks) + hidden(read.missing) + hidden(read.flags),
    };
  }
  const text = after.map((reply) => reply.text.toLowerCase()).join("\n");
  const asked = (item: ReadCheck) => keyWords(item.text).some((word) => text.includes(word));
  const stillToAsk = read.missing.filter((item) => !asked(item));
  const done = read.missing.length - stillToAsk.length;
  if (read.missing.length === 0 || done === 0) return { state: "folded", text: "You replied", asked: 0, stillToAsk };
  if (stillToAsk.length === 0) return { state: "folded", text: read.missing.length === 1 ? "Your reply asked it" : `Your reply asked all ${read.missing.length}`, asked: done, stillToAsk };
  return { state: "folded", text: `${stillToAsk.length} still to ask: ${lowerFirst(stillToAsk[0]!.text)}${stillToAsk.length > 1 ? ` and ${stillToAsk.length - 1} more` : ""}`, asked: done, stillToAsk };
}
