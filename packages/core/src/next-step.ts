import type { Channel } from "./api-types";
import type { ThreadState } from "./index";

/**
 * The one next step an inbox row suggests (the Inbox redesign, 16 December:
 * docs/redesign/2026-12-16-inbox-audit.md §7). A code from a closed list: the
 * web owns the words ("Ask for the brief"), so the API never sends display text.
 * The order of this list is the order the rules are tried in.
 */
export const NEXT_STEPS = [
  "reconnect",
  "check_scam",
  "record_deal",
  "check_label",
  "reply_in_instagram",
  "answer_yourself",
  "ask_brief",
  "set_price",
  "fill_details",
  "send_rate",
  "review_draft",
  "follow_up",
  "write_reply",
] as const;
export type NextStep = (typeof NEXT_STEPS)[number];

/** The steps only Docky's read or the draft itself can give (rules 6 to 9): the server works them out. */
export const READ_NEXT_STEPS: readonly NextStep[] = ["answer_yourself", "ask_brief", "set_price", "fill_details", "send_rate"];

/**
 * What the rules need from Docky's read (flag dealRead): what the message left
 * out, and the rate-card quote with the creator's rule that holds it back. A
 * DealReadDto fits as it is.
 */
export interface NextStepRead {
  missing: ReadonlyArray<string | { text: string }>;
  quote: { holdBack?: string | null } | null;
}

export interface NextStepInput {
  /** The conversation's account is connected. Accounts aren't on the row, so the web works this out; unknown counts as connected. */
  accountActive?: boolean;
  state?: ThreadState;
  scamReason: string | null;
  /** The latest message reads like a confirmed deal. */
  dealSignal: boolean;
  /** Still waiting in the review queue (Check these). */
  inReview?: boolean;
  channel: Channel;
  /** Instagram's reply window has closed. */
  windowClosed: boolean;
  unreplied: boolean;
  draftReady: boolean;
  nudgeDue: boolean;
  /** The draft holds only the creator's holding line, because the message is about a topic they keep (flag leaveToMe). */
  leftToYou?: boolean;
  /** Docky's read: only while dealRead is on, and never for a likely scam. */
  read?: NextStepRead | null;
  /** The latest live draft's missing facts ("your fee for a 90-minute team workshop"). */
  missingFacts?: readonly string[] | null;
}

/** A fact about the creator's own price; any other is a detail to fill in. */
const PRICE_FACT = /\b(price|prices|pricing|fee|fees|rate|rates|cost|costs|charge|charges)\b/i;
/** The read's "Payment terms": something to settle with the price, not a hole in the brief. */
const PAYMENT_FACT = /^\s*(?:the\s+|your\s+)?payment\b/i;
/** "check this brand doesn't compete…" is something to confirm, not a fact the draft lacks (lib/draft-notes on the web). */
const CHECK_FACT = /^\s*check\b/i;

/**
 * The first rule that matches wins (§7):
 *  1. the account isn't connected → reconnect
 *  2. a likely scam → check_scam
 *  3. a deal signal → record_deal
 *  4. waiting in the review queue → check_label
 *  5. Instagram's reply window closed on an unanswered message → reply_in_instagram
 *  6. unanswered, and about a topic the creator keeps (Leave to me) → answer_yourself
 *  7. unanswered, and the read says the brief is incomplete → ask_brief (payment terms alone don't make it incomplete: the work is known)
 *  8. unanswered, and the draft lacks a price → set_price; lacks another fact → fill_details
 *  9. unanswered, and the rate card has a quote no rule holds back → send_rate
 * 10. a draft is ready → review_draft
 * 11. a follow-up is due → follow_up
 * 12. unanswered → write_reply
 * A closed conversation has no next step.
 */
export function nextStep(input: NextStepInput): NextStep | null {
  if (input.state === "closed") return null;
  if (input.accountActive === false) return "reconnect";
  if (input.scamReason) return "check_scam";
  if (input.dealSignal) return "record_deal";
  if (input.inReview) return "check_label";
  if (input.unreplied && input.channel !== "email" && input.windowClosed) return "reply_in_instagram";
  if (input.unreplied && input.leftToYou) return "answer_yourself";
  if (input.unreplied) {
    if (input.read && input.read.missing.some((item) => !PAYMENT_FACT.test(typeof item === "string" ? item : item.text))) return "ask_brief";
    const facts = (input.missingFacts ?? []).filter((fact) => fact.trim() && !CHECK_FACT.test(fact));
    if (facts.some((fact) => PRICE_FACT.test(fact))) return "set_price";
    if (facts.length > 0) return "fill_details";
    if (input.read?.quote && !input.read.quote.holdBack) return "send_rate";
  }
  if (input.draftReady) return "review_draft";
  if (input.nudgeDue) return "follow_up";
  if (input.unreplied) return "write_reply";
  return null;
}

export function isNextStep(value: unknown): value is NextStep {
  return typeof value === "string" && (NEXT_STEPS as readonly string[]).includes(value);
}
