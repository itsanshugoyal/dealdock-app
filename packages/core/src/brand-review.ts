import { z } from "zod";
import type { DealDeliverable, DealDto } from "./api-types";
import { deliverableStage } from "./deal-work";

/**
 * Brand review (flag brandReview): a creator sends a brand one private link
 * to their draft; the brand approves it or asks for changes there, with no
 * login. The link is the capability: unguessable, revocable, and it expires.
 * Nothing is sent by DealDock: the creator puts the link in their own reply.
 */

export const REVIEW_STATUSES = ["open", "approved", "changes", "revoked"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

/** How long a review link stays open: long enough for a slow brand, short enough not to linger. */
export const REVIEW_LINK_DAYS = 30;

/** The link token: 192 random bits, base64url (32 characters), like the rate card's. */
export const REVIEW_TOKEN = /^[A-Za-z0-9_-]{32}$/;

const HttpsUrl = z.string().trim().min(1).max(500).refine((value) => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}, "Draft links must start with https://");

/** POST /deals/:id/deliverables/:deliverableId/review-links: the draft to show the brand. */
export const ReviewLinkRequestSchema = z.object({ draftUrl: HttpsUrl, note: z.string().trim().max(500).nullable().optional() }).strict();
export type ReviewLinkRequest = z.infer<typeof ReviewLinkRequestSchema>;

/** POST /public/reviews/:token/decision: the brand's answer. A change request says what to change. */
export const ReviewDecisionSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("approved"), note: z.string().trim().max(1000).nullable().optional(), name: z.string().trim().max(80).nullable().optional() }).strict(),
  z.object({ decision: z.literal("changes"), note: z.string().trim().min(3).max(1000), name: z.string().trim().max(80).nullable().optional() }).strict(),
]);
export type ReviewDecision = z.infer<typeof ReviewDecisionSchema>;

/** A review link as the creator sees it. */
export interface ReviewLinkDto {
  id: string;
  dealId: string;
  deliverableId: string;
  token: string;
  draftUrl: string;
  /** Which draft this is for the deliverable: 1 for the first, 2 after one round of changes. */
  round: number;
  status: ReviewStatus;
  /** The creator's note to the brand, shown on the page. */
  note: string | null;
  /** The brand's note: what to change, or a word with the approval. */
  decisionNote: string | null;
  /** The name the brand gave, if any. */
  decidedBy: string | null;
  decidedAt: string | null;
  createdAt: string;
  expiresAt: string;
}

/** GET /public/reviews/:token: what the brand sees. Public data only: no amounts, no contact details. */
export interface PublicReviewDto {
  creatorHandle: string;
  brand: string;
  deliverable: string;
  draftUrl: string;
  note: string | null;
  round: number;
  /** Revisions the deal includes, and how many are used, so the brand sees where a change request stands. */
  revisionsIncluded: number | null;
  revisionsUsed: number;
  /** The brief the draft was made to, so the brand checks against what they asked. */
  brief: { mustInclude: string[]; hashtags: string[]; mentions: string[]; promoCode: string | null } | null;
  status: ReviewStatus;
  decisionNote: string | null;
  decidedAt: string | null;
  expiresAt: string;
}

/** A link is answerable while open and before it expires. */
export function reviewAnswerable(link: Pick<ReviewLinkDto, "status" | "expiresAt">, now: number): boolean {
  return link.status === "open" && Date.parse(link.expiresAt) > now;
}

/** "Expired" reads as its own state on the creator's side; stored, it stays open. */
export function reviewState(link: Pick<ReviewLinkDto, "status" | "expiresAt">, now: number): ReviewStatus | "expired" {
  return link.status === "open" && Date.parse(link.expiresAt) <= now ? "expired" : link.status;
}

/** The revision a change request uses, and whether it is past what the deal includes. Never extra when the deal has no limit. */
export function revisionAfterChanges(revisionsUsed: number | null | undefined, revisionsIncluded: number | null, unlimited = false): { used: number; extra: boolean } {
  const used = (revisionsUsed ?? 0) + 1;
  return { used, extra: !unlimited && revisionsIncluded !== null && used > revisionsIncluded };
}

/** The words the creator sends with the link, in their own reply. */
export function reviewMessage(deliverable: string, reviewUrl: string, round: number): string {
  return round > 1
    ? `Here's the updated ${deliverable}. You can approve it or ask for changes here: ${reviewUrl}`
    : `Here's the draft for the ${deliverable}. You can approve it or ask for changes here: ${reviewUrl}`;
}

const NEGATED = /\b(not|isn'?t|aren'?t|don'?t|doesn'?t|won'?t|can'?t|no)\b[^.!?\n]{0,20}\b(approved?|good|fine|okay|ok|great)\b/i;
const APPROVED = /\b(approved?|approving|looks? (great|good|perfect|amazing|fab)|good to go|go ahead and post|you can post|please post|ok to post|okay to post|all good|go live|lgtm)\b/i;
const CHANGES = /\b(change|changes|revise|revision|tweak|re-?shoot|re-?edit|edit (the|this)|can you (add|remove|cut|swap|redo)|instead of)\b/i;

/**
 * What a brand's message says about a draft out for approval: "approved",
 * "changes", or null when it says neither (or both). A suggestion the creator
 * confirms with a tap, never a status change by itself.
 */
export function approvalSignal(text: string | null | undefined): "approved" | "changes" | null {
  if (!text) return null;
  const approved = APPROVED.test(text) && !NEGATED.test(text);
  const changes = CHANGES.test(text) || NEGATED.test(text);
  if (approved && !changes) return "approved";
  if (changes && !approved) return "changes";
  return null;
}

/**
 * The note for a change request past the revisions the deal includes: polite,
 * and it asks rather than bills. The creator copies it into their own reply.
 */
export function extraRevisionNote(deliverable: string, used: number, included: number): string {
  return `Happy to make these changes to the ${deliverable}. Just a heads-up: our deal includes ${included} ${included === 1 ? "revision" : "revisions"} and this would be revision ${used}, so extra rounds are charged separately. Shall I share the fee for this one, or would you like to go with the current version?`;
}

const ANSWER_DAYS = 7;

/**
 * Brands' answers from the last week that still need the creator: an approval
 * not yet posted, or a change request with no new draft sent. Newest first.
 */
export function brandAnswers<D extends Pick<DealDto, "stage" | "terms" | "reviews">>(deals: readonly D[], now: number): Array<{ deal: D; item: DealDeliverable; link: ReviewLinkDto }> {
  const since = now - ANSWER_DAYS * 86_400_000;
  const answers: Array<{ deal: D; item: DealDeliverable; link: ReviewLinkDto }> = [];
  for (const deal of deals) {
    if (deal.stage === "cancelled") continue;
    for (const item of deal.terms.deliverables) {
      const links = (deal.reviews ?? []).filter((link) => link.deliverableId === item.id && link.status !== "revoked");
      const link = links[links.length - 1];
      if (!link?.decidedAt || Date.parse(link.decidedAt) < since) continue;
      const stage = deliverableStage(item);
      if ((link.status === "approved" && stage === "ready") || (link.status === "changes" && stage === "make")) answers.push({ deal, item, link });
    }
  }
  return answers.sort((a, b) => Date.parse(b.link.decidedAt!) - Date.parse(a.link.decidedAt!));
}
