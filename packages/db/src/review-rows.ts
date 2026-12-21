import type { Prisma } from "@prisma/client";
import type { ReviewLinkDto } from "@dealdock/core";

/** A brand review link (flag brandReview) as the deal and its creator read it. */
export const REVIEW_SELECT = {
  id: true,
  dealId: true,
  deliverableId: true,
  token: true,
  draftUrl: true,
  round: true,
  status: true,
  note: true,
  decisionNote: true,
  decidedBy: true,
  decidedAt: true,
  createdAt: true,
  expiresAt: true,
} satisfies Prisma.DeliverableReviewSelect;
export type ReviewRow = Prisma.DeliverableReviewGetPayload<{ select: typeof REVIEW_SELECT }>;

export function toReviewDto(row: ReviewRow): ReviewLinkDto {
  return {
    id: row.id,
    dealId: row.dealId,
    deliverableId: row.deliverableId,
    token: row.token,
    draftUrl: row.draftUrl,
    round: row.round,
    status: row.status,
    note: row.note,
    decisionNote: row.decisionNote,
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  };
}
