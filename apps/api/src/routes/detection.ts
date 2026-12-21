import type { FastifyInstance } from "fastify";
import type { DealDto, PaymentHintDto, PostSuggestionDto } from "@dealdock/core";
import { confirmPostSuggestion, dismissPaymentHint, dismissPostSuggestion, listPaymentHints, listPostSuggestions, restorePaymentHint, restorePostSuggestion } from "@dealdock/db";
import { requireAuth } from "../auth";
import { FEATURE_DISABLED, isFeatureEnabled } from "../feature-flags";
import { requirePermission, requireWritable } from "../guards";
import { scanRecentPosts } from "../post-detection";

/**
 * Posts and payments noticed for the creator (flags postDetection and
 * paymentDetection). Both are questions only: nothing changes until a seat
 * answers yes, and nothing is ever sent.
 */
export async function detectionRoutes(app: FastifyInstance) {
  const write = { preHandler: [requireAuth, requireWritable, requirePermission("close")] };

  /** Posts waiting for a yes or no, without reading Instagram. */
  app.get("/posts/suggestions", { preHandler: [requireAuth] }, async (req, reply) => {
    if (!isFeatureEnabled("postDetection")) return reply.code(404).send(FEATURE_DISABLED);
    return { suggestions: await listPostSuggestions(req.auth!.orgId) } satisfies { suggestions: PostSuggestionDto[] };
  });

  /** Read the accounts' recent posts (each at most every 30 minutes), then list what's waiting. */
  app.post("/posts/scan", { ...write, config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    if (!isFeatureEnabled("postDetection")) return reply.code(404).send(FEATURE_DISABLED);
    const orgId = req.auth!.orgId;
    await scanRecentPosts(orgId, req.log);
    return { suggestions: await listPostSuggestions(orgId) } satisfies { suggestions: PostSuggestionDto[] };
  });

  app.post("/posts/suggestions/:id/confirm", write, async (req, reply) => {
    if (!isFeatureEnabled("postDetection")) return reply.code(404).send(FEATURE_DISABLED);
    const { id } = req.params as { id: string };
    return (await confirmPostSuggestion(req.auth!.orgId, req.auth!.seatId, id)) satisfies DealDto;
  });

  app.post("/posts/suggestions/:id/dismiss", write, async (req, reply) => {
    if (!isFeatureEnabled("postDetection")) return reply.code(404).send(FEATURE_DISABLED);
    const { id } = req.params as { id: string };
    await dismissPostSuggestion(req.auth!.orgId, req.auth!.seatId, id);
    return { ok: true };
  });

  app.post("/posts/suggestions/:id/restore", write, async (req, reply) => {
    if (!isFeatureEnabled("postDetection")) return reply.code(404).send(FEATURE_DISABLED);
    const { id } = req.params as { id: string };
    await restorePostSuggestion(req.auth!.orgId, req.auth!.seatId, id);
    return { ok: true };
  });

  /** Messages from the last 30 days that read like a payment, matched to the deal they pay. */
  app.get("/deals/payment-hints", { preHandler: [requireAuth] }, async (req, reply) => {
    if (!isFeatureEnabled("paymentDetection")) return reply.code(404).send(FEATURE_DISABLED);
    return { hints: await listPaymentHints(req.auth!.orgId) } satisfies { hints: PaymentHintDto[] };
  });

  app.post("/deals/payment-hints/:messageId/dismiss", write, async (req, reply) => {
    if (!isFeatureEnabled("paymentDetection")) return reply.code(404).send(FEATURE_DISABLED);
    const { messageId } = req.params as { messageId: string };
    await dismissPaymentHint(req.auth!.orgId, req.auth!.seatId, messageId);
    return { ok: true };
  });

  app.post("/deals/payment-hints/:messageId/restore", write, async (req, reply) => {
    if (!isFeatureEnabled("paymentDetection")) return reply.code(404).send(FEATURE_DISABLED);
    const { messageId } = req.params as { messageId: string };
    await restorePaymentHint(req.auth!.orgId, req.auth!.seatId, messageId);
    return { ok: true };
  });
}
