import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { CreatorKnowledgeSchema, PROFILE_REFRESH_MS, type KnowledgeResponse } from "@dealdock/core";
import { creatorAccountIdOf, getKnowledge, instagramProfileFetchedAt, resolveInboxOwner, saveKnowledge } from "@dealdock/db";
import { syncInstagramProfile } from "../instagram-profile";
import { requireAuth } from "../auth";
import { FEATURE_DISABLED, isFeatureEnabled } from "../feature-flags";
import { IgAccountId, requirePermission, requireWritable } from "../guards";

const KnowledgeQuery = z.object({ igAccountId: IgAccountId.optional() });
const KnowledgeBody = z.object({ igAccountId: IgAccountId, knowledge: CreatorKnowledgeSchema }).strict();
const RefreshBody = z.object({ igAccountId: IgAccountId.optional() }).strict();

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

  /**
   * Instagram profile sync (flag instagramProfileSync): read the creator's
   * own profile and recent engagement again. At most once per ten minutes per
   * account; sooner, it answers with what's stored.
   */
  app.post("/knowledge/instagram/refresh", { preHandler: [requireAuth, requireWritable, requirePermission("manage_settings")] }, async (req, reply) => {
    if (!isFeatureEnabled("instagramProfileSync")) return reply.code(404).send(FEATURE_DISABLED);
    const parsed = RefreshBody.safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body" });
    const orgId = req.auth!.orgId;
    const accountId = parsed.data.igAccountId ?? (await resolveInboxOwner(orgId))?.id;
    if (!accountId) return reply.code(404).send({ error: "no_creator_account" });
    // An email inbox reads its creator's Instagram account.
    const igAccountId = await creatorAccountIdOf(orgId, accountId);
    const last = await instagramProfileFetchedAt(orgId, igAccountId);
    if (!last || Date.now() - last.getTime() >= PROFILE_REFRESH_MS) {
      const synced = await syncInstagramProfile(orgId, igAccountId, req.log);
      if (!synced.ok) return reply.code(synced.status).send({ error: synced.error });
    }
    return (await getKnowledge(orgId, igAccountId)) satisfies KnowledgeResponse;
  });
}
