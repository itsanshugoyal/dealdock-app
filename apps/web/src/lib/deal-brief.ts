import type { ClassificationLabel, DealReadDto, EstimateSource } from "@dealdock/core";
import { isCommerceLabel, replyWindowInfo } from "./format";
import type { DemoThread } from "./types";

/**
 * Docky's brief above the reply: what a money conversation could be worth,
 * how long there is to answer, what an agreed deal asks for, and what the
 * draft still needs from the creator. Built only from what the app already
 * has; nothing here calls a model.
 */
export interface DealBrief {
  label: ClassificationLabel;
  /** DealDock's estimate (never confirmed money) and where it came from; null when it has none. */
  estimate: { minMinor: number | null; maxMinor: number | null; source: EstimateSource | null } | null;
  /** "Reply window · 2h left"; null for email and when Instagram's window isn't known. */
  windowText: string | null;
  /** Six hours or less left to reply. */
  windowUrgent: boolean;
  /** The newest open deal's outstanding deliverables and usage. */
  asks: string[];
  /** Facts the draft needed but the creator hasn't given ("your price for a brand deal"). Empty with a read: the composer lists them. */
  missing: string[];
  /** Docky's read of the newest money message (flag dealRead), until a deal is recorded here. */
  read: DealReadDto | null;
}

/**
 * Null for anything that isn't money, a closed conversation, a possible scam
 * (the scam warning speaks, and a scam never shows money), and when there is
 * nothing worth saying.
 */
export function dealBrief(thread: DemoThread, now: number, withRead = false): DealBrief | null {
  const label = thread.topLabel;
  if (!label || !isCommerceLabel(label) || thread.state === "closed" || thread.scamReason) return null;
  const estimate = thread.estValueMinMinor !== null || thread.estValueMaxMinor !== null
    ? { minMinor: thread.estValueMinMinor, maxMinor: thread.estValueMaxMinor, source: thread.estValueSource ?? null }
    : null;
  const window = thread.channel === "email" ? null : replyWindowInfo(thread.replyWindow, now, "header");
  const windowText = window?.visible && !window.closed ? window.text : null;
  const windowUrgent = Boolean(windowText && window?.tone !== "muted");
  const deal = [...(thread.deals ?? [])]
    .filter((item) => item.stage === "agreed" || item.stage === "invoiced")
    .sort((a, b) => Date.parse(b.agreedAt) - Date.parse(a.agreedAt))[0];
  const asks = deal
    ? [...deal.terms.deliverables.filter((item) => !item.done).map((item) => item.label), ...(deal.terms.usage ? [`Usage: ${deal.terms.usage}`] : [])]
    : [];
  // Once a deal is recorded the deal speaks for the conversation, not the first ask.
  const read = withRead && !deal && (thread.deals ?? []).length === 0 ? thread.dealRead ?? null : null;
  const missing = read ? [] : thread.draft?.context?.missingFacts ?? [];
  if (!read && !estimate && !windowUrgent && asks.length === 0 && missing.length === 0) return null;
  return { label, estimate, windowText, windowUrgent, asks, missing, read };
}
