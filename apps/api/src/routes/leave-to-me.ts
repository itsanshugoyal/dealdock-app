import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { LeaveToMeSchema, type LeaveToMeResponse } from "@dealdock/core";
import { getLeaveToMe, resolveInboxOwner, saveLeaveToMe } from "@dealdock/db";
import { requireAuth } from "../auth";
import { FEATURE_DISABLED, isFeatureEnabled } from "../feature-flags";
import { IgAccountId, requirePermission, requireWritable } from "../guards";

const Query = z.object({ igAccountId: IgAccountId.optional() });
const Body = z.object({ igAccountId: IgAccountId, settings: LeaveToMeSchema }).strict();

/**
 * Leave to me (flag leaveToMe): the topics a creator answers themselves and
 * the line that holds the conversation. Read by any seat; changed by those who
 * manage settings. It shapes drafts only: nothing here sends.
 */
export async function leaveToMeRoutes(app: FastifyInstance) {
  app.get("/leave-to-me", { preHandler: requireAuth }, async (req, reply) => {
    if (!isFeatureEnabled("leaveToMe")) return reply.code(404).send(FEATURE_DISABLED);
    const query = Query.safeParse(req.query);
    if (!query.success) return reply.code(400).send({ error: "invalid_query" });
    const orgId = req.auth!.orgId;
    const igAccountId = query.data.igAccountId ?? (await resolveInboxOwner(orgId))?.id;
    if (!igAccountId) return reply.code(404).send({ error: "no_creator_account" });
    return (await getLeaveToMe(orgId, igAccountId)) satisfies LeaveToMeResponse;
  });

  app.put("/leave-to-me", { preHandler: [requireAuth, requireWritable, requirePermission("manage_settings")] }, async (req, reply) => {
    if (!isFeatureEnabled("leaveToMe")) return reply.code(404).send(FEATURE_DISABLED);
    const parsed = Body.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body", detail: parsed.error.flatten() });
    return (await saveLeaveToMe(req.auth!.orgId, parsed.data.igAccountId, req.auth!.seatId, parsed.data.settings)) satisfies LeaveToMeResponse;
  });
}
