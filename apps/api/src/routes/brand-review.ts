import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { REVIEW_TOKEN, ReviewDecisionSchema, ReviewLinkRequestSchema, type DealDto, type PublicReviewDto, type ReviewLinkDto } from "@dealdock/core";
import { createReviewLink, decideReview, getPublicReview, reviewNotice, revokeReviewLink } from "@dealdock/db";
import { requireAuth } from "../auth";
import { FEATURE_DISABLED, isFeatureEnabled } from "../feature-flags";
import { requirePermission, requireWritable } from "../guards";
import { getNotificationsQueue } from "../queues";

/** A review link token: 192 random bits, base64url (32 characters), like the rate card's. */
export function newReviewToken(): string {
  return randomBytes(24).toString("base64url");
}

/**
 * Brand review (flag brandReview): the creator makes a private link to a
 * deliverable's draft and puts it in their own reply; the brand approves it
 * or asks for changes there, without signing in. DealDock never sends it.
 */
/** Push the creator once the brand has answered (a link answers once, so once per link). Best effort. */
async function notifyCreator(token: string) {
  try {
    const notice = await reviewNotice(token);
    if (notice) await getNotificationsQueue().add("review-answered", { kind: "review_answered", ...notice });
  } catch {
    // The answer is saved and shows on the deal; a missed push isn't worth failing it.
  }
}

export async function brandReviewRoutes(app: FastifyInstance) {
  const write = { preHandler: [requireAuth, requireWritable, requirePermission("close")] };

  app.post("/deals/:id/deliverables/:deliverableId/review-links", write, async (req, reply) => {
    if (!isFeatureEnabled("brandReview")) return reply.code(404).send(FEATURE_DISABLED);
    const { id, deliverableId } = req.params as { id: string; deliverableId: string };
    const parsed = ReviewLinkRequestSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body", detail: parsed.error.flatten() });
    const { orgId, seatId } = req.auth!;
    const made = await createReviewLink(orgId, seatId, id, deliverableId, { draftUrl: parsed.data.draftUrl, note: parsed.data.note || null }, newReviewToken());
    return reply.code(201).send(made satisfies { link: ReviewLinkDto; deal: DealDto });
  });

  app.delete("/deals/:id/review-links/:linkId", write, async (req, reply) => {
    if (!isFeatureEnabled("brandReview")) return reply.code(404).send(FEATURE_DISABLED);
    const { id, linkId } = req.params as { id: string; linkId: string };
    return (await revokeReviewLink(req.auth!.orgId, req.auth!.seatId, id, linkId)) satisfies DealDto;
  });

  /**
   * The brand's page behind a link: no session, the token is the capability.
   * Never cached or indexed, so turning the link off takes effect at once.
   */
  app.get("/public/reviews/:token", { logLevel: "silent", config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (req, reply) => {
    reply.header("cache-control", "no-store").header("x-robots-tag", "noindex, nofollow");
    if (!isFeatureEnabled("brandReview")) return reply.code(404).send(FEATURE_DISABLED);
    const { token } = req.params as { token: string };
    const review = REVIEW_TOKEN.test(token) ? await getPublicReview(token) : null;
    if (!review) return reply.code(404).send({ error: "not_found" });
    return review satisfies PublicReviewDto;
  });

  /** The brand's answer: once per link, before it expires. Tight per-IP limit: there's no login in front of it. */
  app.post("/public/reviews/:token/decision", { logLevel: "silent", config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    reply.header("cache-control", "no-store").header("x-robots-tag", "noindex, nofollow");
    if (!isFeatureEnabled("brandReview")) return reply.code(404).send(FEATURE_DISABLED);
    const { token } = req.params as { token: string };
    if (!REVIEW_TOKEN.test(token)) return reply.code(404).send({ error: "not_found" });
    const parsed = ReviewDecisionSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body", detail: parsed.error.flatten() });
    const result = await decideReview(token, parsed.data);
    if (result === null) return reply.code(404).send({ error: "not_found" });
    if (result === "closed") return reply.code(409).send({ error: "review_closed" });
    void notifyCreator(token);
    return result satisfies PublicReviewDto;
  });
}
