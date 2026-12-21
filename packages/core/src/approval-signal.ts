import type { DealDto } from "./api-types";
import { pieceStage } from "./deal-view";

/**
 * A brand's message that reads like an approval of a piece that is with them (flag brandReview): "Reel 2 looks
 * great! Go ahead and post it on Saturday". Only ever a suggestion: the creator confirms it through the Brand
 * approved flow. Pure and conservative, like deal-signals: a negation or a change request vetoes the match,
 * because a missed approval costs one tap and a false one marks work as signed off.
 */
export interface ApprovalSignal {
  dealId: string;
  pieceId: string;
  messageId: string;
  /** The wording that matched, lower case. */
  phrase: string;
}

const APPROVAL = [
  /\bapproved\b/i,
  /\blooks? (?:great|good|perfect|amazing|fantastic|lovely|fab)\b/i,
  /\bgo(?:ing)? ahead\b/i,
  /\bgood to go\b/i,
  /\ball good\b/i,
  /\bpost it\b/i,
  /\bgo live\b/i,
];
/** "not approved", "don't post", "not yet", "hold off", and the like. */
const NEGATION = /\b(?:not|no|never|don['’]?t|do not|won['’]?t|can['’]?t|isn['’]?t|wasn['’]?t|aren['’]?t|hold off|wait|yet to|before (?:you )?post)\b/i;
/** A change request: they want something different, so it isn't an approval. */
const CHANGE = /\b(?:change|changes|can you|could you|would you|please (?:re|add|remove|fix|swap|update)|instead|rework|redo|re-?shoot|re-?do|tweak|replace|swap)\b|\?/i;

/** The piece a message names: "Reel 2", "reel two", "the second reel". */
function namedPiece(text: string, deal: DealDto, candidates: readonly { id: string; label: string }[]): string | null {
  const lower = text.toLowerCase();
  const words = ["one", "two", "three", "four", "five", "six"];
  for (const item of candidates) {
    const label = item.label.toLowerCase();
    if (lower.includes(label)) return item.id;
    const m = /^(\w+)\s+(\d+)$/.exec(label);
    if (m) {
      const word = words[Number(m[2]) - 1];
      if (word && new RegExp(`\\b${m[1]}\\s+${word}\\b`).test(lower)) return item.id;
    }
  }
  void deal;
  return null;
}

/** The newest inbound message's approval of a piece that is with the brand; null when it isn't one. */
export function approvalSignalFor(message: { id: string; text: string }, deal: DealDto): ApprovalSignal | null {
  const withBrand = deal.terms.deliverables.filter((item) => pieceStage(deal, item) === "with_brand");
  if (withBrand.length === 0) return null;
  const sentences = message.text.split(/(?<=[.!?])\s+|\n+/).map((line) => line.trim()).filter(Boolean);
  for (const sentence of sentences) {
    const hit = APPROVAL.find((pattern) => pattern.test(sentence));
    if (!hit || NEGATION.test(sentence) || CHANGE.test(sentence)) continue;
    // "Go ahead" in a sentence that carries a change request elsewhere in the message still counts only when that sentence is clean.
    const phrase = hit.exec(sentence)![0].toLowerCase();
    const named = namedPiece(message.text, deal, withBrand);
    if (named) return { dealId: deal.id, pieceId: named, messageId: message.id, phrase };
    // Two pieces with the brand and none named: the one shared last (the later review round, else the later in the list).
    const shared = [...withBrand].sort((a, b) => lastShared(deal, a.id) - lastShared(deal, b.id));
    return { dealId: deal.id, pieceId: shared[shared.length - 1]!.id, messageId: message.id, phrase };
  }
  return null;
}

function lastShared(deal: DealDto, pieceId: string): number {
  const links = (deal.reviews ?? []).filter((link) => link.deliverableId === pieceId && link.status !== "revoked");
  return links.reduce((latest, link) => Math.max(latest, Date.parse(link.createdAt) || 0), 0);
}
