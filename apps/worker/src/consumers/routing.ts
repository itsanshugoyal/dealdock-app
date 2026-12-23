import { checkScam, REVIEW_CONFIDENCE_THRESHOLD, type ClassificationLabel, type ClassificationResult } from "@dealdock/core";

/**
 * Where one classified message goes. A likely scam (fee to join, outside login,
 * locked file…) never reaches the inbox as money: it waits in Check as spam,
 * with the reason, and gets no estimate, draft or push. "Ok, works" says little
 * on its own, but in a money conversation (`threadLabel`) it belongs to that
 * conversation; Check would take the whole conversation out of the inbox.
 */
export function routeClassification(result: ClassificationResult, text: string, threadLabel: ClassificationLabel | null = null): { result: ClassificationResult; routedTo: "inbox" | "review_queue" } {
  const scam = checkScam(text);
  if (scam.likely) {
    return {
      // A scam never carries money or a read.
      result: { ...result, label: "spam", confidence: Math.min(result.confidence, 0.5), valueRange: null, rationale: scam.reason ?? result.rationale, read: null },
      routedTo: "review_queue",
    };
  }
  const unsure = result.label === "uncertain" || result.confidence < REVIEW_CONFIDENCE_THRESHOLD;
  if (unsure && threadLabel && result.label !== "spam") {
    return {
      result: { ...result, label: threadLabel, confidence: Math.max(result.confidence, REVIEW_CONFIDENCE_THRESHOLD), rationale: "Part of a conversation you already have." },
      routedTo: "inbox",
    };
  }
  return { result, routedTo: unsure ? "review_queue" : "inbox" };
}
