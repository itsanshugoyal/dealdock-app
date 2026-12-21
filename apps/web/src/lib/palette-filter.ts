import { defaultFilter } from "cmdk";

/**
 * The palette matches what was typed as written, never cmdk's scattered fuzzy match: "voice" should
 * open Your voice, not every message with a v, an o, an i, a c and an e in it. Conversations rank by
 * handle and name first, then the preview and subject; pages and actions by their name, then their
 * keywords (scored by cmdk).
 */
export function paletteFilter(value: string, search: string, keywords?: string[]): number {
  const query = search.trim().toLowerCase();
  if (!query) return 1;
  if (!value.startsWith("conversation ")) {
    // What an item is called beats the other words it answers to: "voice" opens Your voice before
    // Pause or resume learning, which only lists voice among its keywords.
    const words = ` ${value.toLowerCase()}`;
    if (words.includes(` ${query}`)) return 1;
    // Otherwise only what contains the text as typed, never letters scattered through it.
    const typed = [words, ...(keywords ?? []).map((word) => word.toLowerCase())].some((text) => text.includes(query));
    return typed ? defaultFilter(value, search, keywords) * 0.9 : 0;
  }
  const [name = "", preview = "", subject = ""] = (keywords ?? []).map((word) => word.toLowerCase());
  const handle = value.split(" ").slice(2).join(" ").toLowerCase();
  const who = `${handle} ${name}`;
  if (handle.replace(/^@/, "").startsWith(query.replace(/^@/, "")) || name.startsWith(query)) return 0.95;
  if (who.includes(query)) return 0.7;
  return preview.includes(query) || subject.includes(query) ? 0.3 : 0;
}
