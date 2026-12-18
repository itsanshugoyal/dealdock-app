import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { DealHistoryEntry, DealHistoryResponse } from "@dealdock/core";
import { addDealNote, deleteDealNote, getDealHistory, updateDealNote } from "@dealdock/db";
import { requireAuth } from "../auth";
import { FEATURE_DISABLED, isFeatureEnabled } from "../feature-flags";
import { requirePermission, requireWritable } from "../guards";

/** Same shape as the deal and close-out keys (routes/deals.ts). */
const IdempotencyKey = z.string().regex(/^[A-Za-z0-9._:-]{16,200}$/);
const Body = z.string().trim().min(1).max(2000);
const CreateBody = z.object({ body: Body, idempotencyKey: IdempotencyKey }).strict();
const PatchBody = z.object({ body: Body }).strict();

/**
 * A deal's History and the dated notes in it (flag dealsWorkspace). Every route here answers 404
 * feature_disabled while the flag is off, and another workspace's deal is a plain 404.
 */
export async function dealHistoryRoutes(app: FastifyInstance) {
  app.addHook("onRequest", async (_req, reply) => {
    if (!isFeatureEnabled("dealsWorkspace")) return reply.code(404).send(FEATURE_DISABLED);
  });

  const write = { preHandler: [requireAuth, requireWritable, requirePermission("close")] };

  app.get("/deals/:id/history", { preHandler: requireAuth }, async (req) => {
    const { id } = req.params as { id: string };
    const entries = await getDealHistory(req.auth!.orgId, id, req.auth!.seatId, {
      brandReview: isFeatureEnabled("brandReview"),
      invoices: isFeatureEnabled("invoices"),
      paymentDetection: isFeatureEnabled("paymentDetection"),
      postDetection: isFeatureEnabled("postDetection"),
    });
    return { entries } satisfies DealHistoryResponse;
  });

  app.post("/deals/:id/notes", write, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = CreateBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body", detail: parsed.error.flatten() });
    return reply.code(201).send((await addDealNote(req.auth!.orgId, id, req.auth!.seatId, parsed.data)) satisfies DealHistoryEntry);
  });

  app.patch("/deals/:id/notes/:noteId", write, async (req, reply) => {
    const { id, noteId } = req.params as { id: string; noteId: string };
    const parsed = PatchBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body", detail: parsed.error.flatten() });
    return (await updateDealNote(req.auth!.orgId, id, noteId, req.auth!.seatId, parsed.data)) satisfies DealHistoryEntry;
  });

  app.delete("/deals/:id/notes/:noteId", write, async (req) => {
    const { id, noteId } = req.params as { id: string; noteId: string };
    await deleteDealNote(req.auth!.orgId, id, noteId, req.auth!.seatId);
    return { deleted: true };
  });
}
