import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { CreatorKnowledgeSchema, type KnowledgeResponse } from "@dealdock/core";
import { getKnowledge, resolveInboxOwner, saveKnowledge } from "@dealdock/db";
import { requireAuth } from "../auth";
import { FEATURE_DISABLED, isFeatureEnabled } from "../feature-flags";
import { IgAccountId, requirePermission, requireWritable } from "../guards";

const KnowledgeQuery = z.object({ igAccountId: IgAccountId.optional() });
const KnowledgeBody = z.object({ igAccountId: IgAccountId, knowledge: CreatorKnowledgeSchema }).strict();

/**
 * About you (flag creatorKnowledge): what drafts know about a creator. Read
 * by any seat; changed by those who manage settings, like Offers & rates.
 */
export async function knowledgeRoutes(app: FastifyInstance) {
  app.get("/knowledge", { preHandler: requireAuth }, async (req, reply) => {
    if (!isFeatureEnabled("creatorKnowledge")) return reply.code(404).send(FEATURE_DISABLED);
    const query = KnowledgeQuery.safeParse(req.query);
    if (!query.success) return reply.code(400).send({ error: "invalid_query" });
    const orgId = req.auth!.orgId;
    // Without an account: the solo creator's (Roster workspaces must say which creator).
    const igAccountId = query.data.igAccountId ?? (await resolveInboxOwner(orgId))?.id;
    if (!igAccountId) return reply.code(404).send({ error: "no_creator_account" });
    return (await getKnowledge(orgId, igAccountId)) satisfies KnowledgeResponse;
  });

  app.put("/knowledge", { preHandler: [requireAuth, requireWritable, requirePermission("manage_settings")] }, async (req, reply) => {
    if (!isFeatureEnabled("creatorKnowledge")) return reply.code(404).send(FEATURE_DISABLED);
    const parsed = KnowledgeBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body", detail: parsed.error.flatten() });
    return (await saveKnowledge(req.auth!.orgId, parsed.data.igAccountId, req.auth!.seatId, parsed.data.knowledge)) satisfies KnowledgeResponse;
  });
}
