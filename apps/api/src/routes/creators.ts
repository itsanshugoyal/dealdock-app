import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { BrandPageSchema, CreatorNoteRequestSchema, CreatorPatchSchema, type AuditRow, type BrandPageResponse, type CreatorNoteDto, type CreatorNotesResponse, type CreatorsResponse } from "@dealdock/core";
import { addCreatorNote, countCreators, deleteCreatorNote, getBrandPage, listAuditRows, listCreatorNotes, listCreators, saveBrandPage, updateCreator } from "@dealdock/db";
import { requireAuth } from "../auth";
import { isFeatureEnabled } from "../feature-flags";
import { IgAccountId, requireFeature, requirePermission, requireWritable } from "../guards";
import { can } from "../permissions";

const Params = z.object({ id: IgAccountId });
const NoteParams = Params.extend({ noteId: z.string().min(1).max(64) });

/** A workspace with one creator is everyone's; several creators are for those who see the roster. */
async function requireCreatorView(req: FastifyRequest, reply: FastifyReply) {
  if (!req.auth) return reply.code(401).send({ error: "unauthenticated" });
  if (!can(req.auth.role, "view_roster") && (await countCreators(req.auth.orgId)) > 1) return reply.code(403).send({ error: "forbidden", action: "view_roster" });
}

/**
 * Creators (flag creatorPages): the main page, a creator's own page, the
 * team's labels and notes; and, with its own flag (brandPage), what the
 * public link shows. Who looks after a creator is a label: it changes no
 * permission, and nothing here writes to the creator or a brand.
 */
export async function creatorRoutes(app: FastifyInstance) {
  const view = { preHandler: [requireAuth, requireFeature("creatorPages"), requireCreatorView] };
  const note = { preHandler: [requireAuth, requireFeature("creatorPages"), requireWritable, requireCreatorView] };
  const manage = { preHandler: [requireAuth, requireFeature("creatorPages"), requireWritable, requirePermission("view_roster")] };

  const everyone = (req: FastifyRequest): Promise<CreatorsResponse> =>
    listCreators(req.auth!.orgId, {
      knowledge: isFeatureEnabled("creatorKnowledge"),
      profile: isFeatureEnabled("instagramProfileSync"),
      dealRead: isFeatureEnabled("dealRead"),
      invoices: isFeatureEnabled("invoices"),
    });

  app.get("/creators", view, async (req) => everyone(req));

  /** The goal, who looks after them, who covers. Answers with everyone, so the page never mixes old and new. */
  app.put("/creators/:id", manage, async (req, reply) => {
    const params = Params.safeParse(req.params);
    const body = CreatorPatchSchema.safeParse(req.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: "invalid_body", ...(body.success ? {} : { detail: body.error.flatten() }) });
    await updateCreator(req.auth!.orgId, req.auth!.seatId, params.data.id, body.data);
    return everyone(req);
  });

  app.get("/creators/:id/notes", view, async (req, reply) => {
    const params = Params.safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: "invalid_params" });
    return { igAccountId: params.data.id, notes: await listCreatorNotes(req.auth!.orgId, params.data.id, req.auth!.seatId) } satisfies CreatorNotesResponse;
  });

  app.post("/creators/:id/notes", note, async (req, reply) => {
    const params = Params.safeParse(req.params);
    const body = CreatorNoteRequestSchema.safeParse(req.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: "invalid_body" });
    return reply.code(201).send((await addCreatorNote(req.auth!.orgId, params.data.id, req.auth!.seatId, body.data)) satisfies CreatorNoteDto);
  });

  app.delete("/creators/:id/notes/:noteId", note, async (req, reply) => {
    const params = NoteParams.safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: "invalid_params" });
    await deleteCreatorNote(req.auth!.orgId, params.data.id, params.data.noteId, req.auth!.seatId);
    return { deleted: true };
  });

  /** One creator's part of the activity log, for those who can read the log at all. */
  app.get("/creators/:id/activity", { preHandler: [requireAuth, requireFeature("creatorPages"), requirePermission("export_data")] }, async (req, reply) => {
    const params = Params.safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: "invalid_params" });
    return { rows: await listAuditRows(req.auth!.orgId, 100, params.data.id) } satisfies { rows: AuditRow[] };
  });

  app.get("/creators/:id/brand-page", { preHandler: [requireAuth, requireFeature("brandPage"), requireCreatorView] }, async (req, reply) => {
    const params = Params.safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: "invalid_params" });
    return (await getBrandPage(req.auth!.orgId, params.data.id)) satisfies BrandPageResponse;
  });

  app.put("/creators/:id/brand-page", { preHandler: [requireAuth, requireFeature("brandPage"), requireWritable, requirePermission("view_roster")] }, async (req, reply) => {
    const params = Params.safeParse(req.params);
    const body = BrandPageSchema.safeParse(req.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: "invalid_body" });
    return (await saveBrandPage(req.auth!.orgId, params.data.id, req.auth!.seatId, body.data)) satisfies BrandPageResponse;
  });
}
