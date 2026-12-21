import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { ShortlistRequestSchema, type PublicShortlist, type ShortlistDto, type ShortlistsResponse } from "@dealdock/core";
import { createShortlist, getPublicShortlist, listShortlists, revokeShortlist } from "@dealdock/db";
import { requireAuth } from "../auth";
import { FEATURE_DISABLED, isFeatureEnabled } from "../feature-flags";
import { requireFeature, requirePermission, requireWritable } from "../guards";

/** A shortlist link token: 192 random bits, base64url (32 characters), like the rate card's. */
export const newShortlistToken = (): string => randomBytes(24).toString("base64url");
/** What a token can look like; anything else is a 404 without a database read. */
const TOKEN = /^[A-Za-z0-9_-]{22,64}$/;

/**
 * Shortlist for a brand (flag brandShortlist): a few creators on one private
 * page. Making one sends nothing: the link goes into a reply a person
 * approves, or is copied.
 */
export async function shortlistRoutes(app: FastifyInstance) {
  app.get("/shortlists", { preHandler: [requireAuth, requireFeature("brandShortlist"), requirePermission("view_roster")] }, async (req) => {
    return { shortlists: await listShortlists(req.auth!.orgId) } satisfies ShortlistsResponse;
  });

  app.post("/shortlists", { preHandler: [requireAuth, requireFeature("brandShortlist"), requireWritable, requirePermission("view_roster")] }, async (req, reply) => {
    const body = ShortlistRequestSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "invalid_body", detail: body.error.flatten() });
    return reply.code(201).send((await createShortlist(req.auth!.orgId, req.auth!.seatId, body.data, newShortlistToken())) satisfies ShortlistDto);
  });

  app.delete("/shortlists/:id", { preHandler: [requireAuth, requireFeature("brandShortlist"), requireWritable, requirePermission("view_roster")] }, async (req) => {
    return (await revokeShortlist(req.auth!.orgId, req.auth!.seatId, (req.params as { id: string }).id)) satisfies ShortlistDto;
  });

  /** The brand's page behind a link: no session, the token is the capability. Never cached or indexed. */
  app.get("/public/shortlists/:token", { logLevel: "silent", config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async (req, reply) => {
    reply.header("cache-control", "no-store").header("x-robots-tag", "noindex, nofollow");
    if (!isFeatureEnabled("brandShortlist")) return reply.code(404).send(FEATURE_DISABLED);
    const { token } = req.params as { token: string };
    const page = TOKEN.test(token) ? await getPublicShortlist(token, { knowledge: isFeatureEnabled("creatorKnowledge"), profile: isFeatureEnabled("instagramProfileSync") }) : null;
    if (!page) return reply.code(404).send({ error: "not_found" });
    return page satisfies PublicShortlist;
  });
}
