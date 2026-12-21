import { percentOfMinor, TDS_PERCENT, type DeliverableFormat } from "@dealdock/core";

/*
 * Recording a deal (sheet 05), no React: "2 reels + 1 story" becomes one row per piece, and the money under the fee is
 * worked out live in paise with the invoice maths. Pure, so both are tested.
 */

export interface SplitPiece { label: string; format: DeliverableFormat | null }

const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const FORMATS: Array<[DeliverableFormat, RegExp]> = [
  ["reel", /\breels?\b/i], ["story", /\b(?:story|stories)\b/i], ["carousel", /\bcarousels?\b/i], ["post", /\bposts?\b/i],
  ["short", /\bshorts?\b/i], ["video", /\bvideos?\b/i], ["ugc", /\bugc\b/i], ["live", /\blives?\b/i],
];
const MAX_PIECES = 20;

/** "reels" to "reel", "stories" to "story": the last word, made singular. */
function singular(text: string): string {
  return text.replace(/(\w+?)(ies|s)?$/i, (whole, stem: string, tail: string | undefined) => {
    if (!tail) return whole;
    if (tail.toLowerCase() === "ies") return `${stem}y`;
    // "glass", "address" and the like keep their s; plain plurals lose it.
    return /s$/i.test(stem) ? whole : stem;
  });
}
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * One row per piece from the deal's "what": "2 reels + 1 story" gives Reel 1, Reel 2 and Story. A name that appears
 * more than once is numbered, one that appears once is not. A piece with its own words ("Expo stage session") keeps
 * them. Blank text gives no rows.
 */
export function splitPieces(text: string): SplitPiece[] {
  const parts = text.split(/\s*(?:\+|,|&|\band\b)\s*/i).map((part) => part.trim()).filter(Boolean);
  const entries: Array<{ base: string; format: DeliverableFormat | null; count: number }> = [];
  for (const part of parts) {
    const match = /^(?:(\d{1,2})|(a|an|one|two|three|four|five|six|seven|eight|nine|ten))\b\s*(?:x\s*)?(.*)$/i.exec(part);
    const count = match ? (match[1] ? Number(match[1]) : NUMBER_WORDS[match[2]!.toLowerCase()]!) : 1;
    const rest = (match ? match[3]! : part).trim();
    if (!rest || count < 1) continue;
    const format = FORMATS.find(([, pattern]) => pattern.test(rest))?.[0] ?? null;
    const words = rest.split(/\s+/);
    const last = words.at(-1)!;
    // Only the last word is a plural ("stage sessions"); the rest of a name is left alone.
    const base = sentence([...words.slice(0, -1), count > 1 || /^(?:reels|stories|posts|carousels|shorts|videos|lives)$/i.test(last) ? singular(last) : last].join(" "));
    entries.push({ base, format, count });
  }
  const totals = new Map<string, number>();
  for (const entry of entries) totals.set(entry.base.toLowerCase(), (totals.get(entry.base.toLowerCase()) ?? 0) + entry.count);
  const seen = new Map<string, number>();
  const rows: SplitPiece[] = [];
  for (const entry of entries) {
    for (let index = 0; index < entry.count && rows.length < MAX_PIECES; index += 1) {
      const key = entry.base.toLowerCase();
      const n = (seen.get(key) ?? 0) + 1;
      seen.set(key, n);
      rows.push({ label: totals.get(key)! > 1 ? `${entry.base} ${n}` : entry.base, format: entry.format });
    }
  }
  return rows;
}

export interface DealMoneyPreview {
  feeMinor: number;
  gstMinor: number;
  /** The fee with GST: what the brand pays. */
  totalMinor: number;
  /** The advance invoice (its share of the fee, with GST on that share) and the balance invoice that follows. */
  advanceMinor: number;
  balanceMinor: number;
  /** What a brand that withholds TDS holds back: 10% of the fee, never of the GST. */
  tdsMinor: number;
  /** The total less the TDS: what reaches the bank once everything is paid. */
  reachesMinor: number;
}

/** The sums under "Money" (05 · A2), in paise: GST on the fee, the advance and balance invoices, and what reaches you. */
export function dealMoneyPreview(input: { feeMinor: number; taxPercent: number; advancePercent: number | null; tds: boolean }): DealMoneyPreview {
  const feeMinor = Math.max(0, Math.trunc(input.feeMinor));
  const gstMinor = percentOfMinor(feeMinor, input.taxPercent);
  const totalMinor = feeMinor + gstMinor;
  const advanceFee = input.advancePercent ? percentOfMinor(feeMinor, Math.min(100, input.advancePercent)) : 0;
  const advanceMinor = advanceFee + percentOfMinor(advanceFee, input.taxPercent);
  const tdsMinor = input.tds ? percentOfMinor(feeMinor, TDS_PERCENT) : 0;
  return { feeMinor, gstMinor, totalMinor, advanceMinor, balanceMinor: totalMinor - advanceMinor, tdsMinor, reachesMinor: totalMinor - tdsMinor };
}
