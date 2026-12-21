import { randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import {
  BillingProfileInputSchema,
  INVOICE_KINDS,
  invoiceProof,
  InvoicePartySchema,
  publicInvoice,
  type BillingProfileDto,
  type BillingProfileResponse,
  type InvoiceDto,
  type InvoicePaidResponse,
  type InvoicesResponse,
  type PublicInvoiceDto,
} from "@dealdock/core";
import {
  createInvoice,
  deleteDraftInvoice,
  getBillingProfile,
  getInvoice,
  getInvoiceByLink,
  getInvoiceDealTerms,
  getInvoiceForDelivery,
  issueInvoice,
  listDealInvoices,
  markInvoicePaid,
  markInvoiceReminded,
  markInvoiceSent,
  setInvoiceLink,
  upsertBillingProfile,
  voidInvoice,
} from "@dealdock/db";
import { requireAuth } from "../auth";
import { FEATURE_DISABLED, isFeatureEnabled } from "../feature-flags";
import { AccountRef, requireFeature, requirePermission, requireWritable } from "../guards";
import { invoiceFileName, renderInvoicePdf } from "../invoice-pdf";
import { verifyInvoiceSignature } from "../media-sign";

const When = z.string().datetime({ offset: true });
const Minor = z.number().int().nonnegative().safe();
/** Same shape as the deal and close-out keys (routes/deals.ts). */
const IdempotencyKey = z.string().regex(/^[A-Za-z0-9._:-]{16,200}$/);

const CreateBody = z.object({
  kind: z.enum(INVOICE_KINDS),
  dueAt: When.optional(),
  billTo: InvoicePartySchema,
  notes: z.string().trim().max(500).nullish().transform((value) => value || null),
  /** Save as draft: no number until it is issued. */
  draft: z.boolean().optional(),
});
/** How the reminder went: sent from the conversation, or copied to send elsewhere. */
const RemindedBody = z.object({ via: z.enum(["sent", "copied"]).optional() }).strict();
/** `close: false` is "Only part arrived": a payment short of what is left keeps the invoice open. */
const PaidBody = z.object({ receivedMinor: Minor.optional(), tdsMinor: Minor.optional(), paidAt: When.optional(), idempotencyKey: IdempotencyKey, close: z.boolean().optional() });
/** A private reason for withdrawing the invoice: trimmed, at most 300 characters. */
const VoidBody = z.object({ reason: z.string().trim().max(300).nullish() }).strict();

/** An invoice link's token: 192 random bits, base64url (32 characters), like the rate card's. Anything else is a 404 without a database read. */
export const newInvoiceToken = (): string => randomBytes(24).toString("base64url");
const LINK_TOKEN = /^[A-Za-z0-9_-]{32}$/;

export async function invoiceRoutes(app: FastifyInstance) {
  // Every route here (billing details, invoices, the signed PDF) is the Invoices feature; scoped to this plugin.
  app.addHook("onRequest", async (_req, reply) => {
    if (!isFeatureEnabled("invoices")) return reply.code(404).send(FEATURE_DISABLED);
  });

  const write = { preHandler: [requireAuth, requireWritable, requirePermission("close")] };

  /** The workspace's billing profile, or a creator account's own (falling back to the workspace's). */
  app.get("/settings/billing-profile", { preHandler: [requireAuth, requirePermission("manage_settings")] }, async (req, reply) => {
    const query = AccountRef.safeParse(req.query);
    if (!query.success) return reply.code(400).send({ error: "invalid_query" });
    return (await getBillingProfile(req.auth!.orgId, query.data.igAccountId)) satisfies BillingProfileResponse;
  });

  /** Replace it; ?igAccountId= saves a creator account's own (Roster plan). */
  app.put("/settings/billing-profile", { preHandler: [requireAuth, requireWritable, requirePermission("manage_settings")] }, async (req, reply) => {
    const query = AccountRef.safeParse(req.query);
    const body = BillingProfileInputSchema.safeParse(req.body);
    if (!query.success) return reply.code(400).send({ error: "invalid_query" });
    if (!body.success) return reply.code(400).send({ error: "invalid_body", detail: body.error.flatten() });
    return (await upsertBillingProfile(req.auth!.orgId, req.auth!.seatId, query.data.igAccountId, body.data)) satisfies BillingProfileDto;
  });

  /** Issue an invoice for the whole fee, its advance or the balance; or save it as a draft, with no number. */
  app.post("/deals/:id/invoices", write, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = CreateBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body", detail: parsed.error.flatten() });
    const invoice: InvoiceDto = await createInvoice(req.auth!.orgId, id, req.auth!.seatId, parsed.data);
    return reply.code(201).send(invoice);
  });

  app.get("/deals/:id/invoices", { preHandler: requireAuth }, async (req) => {
    const { id } = req.params as { id: string };
    return { invoices: await listDealInvoices(req.auth!.orgId, id) } satisfies InvoicesResponse;
  });

  app.get("/invoices/:id", { preHandler: requireAuth }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const invoice = await getInvoice(req.auth!.orgId, id);
    if (!invoice) return reply.code(404).send({ error: "not_found" });
    return invoice satisfies InvoiceDto;
  });

  app.post("/invoices/:id/void", write, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = VoidBody.safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body", detail: parsed.error.flatten() });
    return (await voidInvoice(req.auth!.orgId, id, req.auth!.seatId, parsed.data)) satisfies InvoiceDto;
  });

  /** "I reminded them" or Copy reminder: records when, how, and one more to the count; nothing is sent. 409 invoice_not_open once paid or void. */
  app.post("/invoices/:id/reminded", write, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = RemindedBody.safeParse(req.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body" });
    return (await markInvoiceReminded(req.auth!.orgId, id, req.auth!.seatId, parsed.data.via ?? "sent")) satisfies InvoiceDto;
  });

  /** Finish a draft: it takes the next number now. 409 not_draft otherwise. */
  app.post("/invoices/:id/issue", write, async (req) => {
    const { id } = req.params as { id: string };
    return (await issueInvoice(req.auth!.orgId, id, req.auth!.seatId)) satisfies InvoiceDto;
  });

  /** Throw away a draft (it never had a number). 409 not_draft otherwise. */
  app.delete("/invoices/:id", write, async (req) => {
    const { id } = req.params as { id: string };
    await deleteDraftInvoice(req.auth!.orgId, id, req.auth!.seatId);
    return { deleted: true };
  });

  /** Mark as sent: the creator sent the invoice themselves. Sets sentAt once. 409 not_issued unless issued. */
  app.post("/invoices/:id/sent", write, async (req) => {
    const { id } = req.params as { id: string };
    return (await markInvoiceSent(req.auth!.orgId, id, req.auth!.seatId)) satisfies InvoiceDto;
  });

  /** Copy invoice link (flag invoiceLinks): its private page, made once and kept. Nothing is sent, and it doesn't mark the invoice sent. 409 not_issued for a draft or void one. */
  const link = { preHandler: [requireAuth, requireFeature("invoiceLinks"), requireWritable, requirePermission("close")] };
  app.post("/invoices/:id/link", link, async (req) => {
    const { id } = req.params as { id: string };
    return (await setInvoiceLink(req.auth!.orgId, id, req.auth!.seatId, newInvoiceToken())) satisfies InvoiceDto;
  });

  /** Turn off invoice link: the old address never works again; copying makes a new one. */
  app.delete("/invoices/:id/link", link, async (req) => {
    const { id } = req.params as { id: string };
    return (await setInvoiceLink(req.auth!.orgId, id, req.auth!.seatId, null)) satisfies InvoiceDto;
  });

  /** The invoice behind a link: no session, the token is the capability. Never cached, indexed or logged. */
  const open = (max: number) => ({ logLevel: "silent", config: { rateLimit: { max, timeWindow: "1 minute" } } }) as const;
  app.get("/public/invoices/:token", open(60), async (req, reply) => {
    reply.header("cache-control", "no-store").header("x-robots-tag", "noindex, nofollow");
    if (!isFeatureEnabled("invoiceLinks")) return reply.code(404).send(FEATURE_DISABLED);
    const { token } = req.params as { token: string };
    const invoice = LINK_TOKEN.test(token) ? await getInvoiceByLink(token) : null;
    if (!invoice) return reply.code(404).send({ error: "not_found" });
    const terms = await getInvoiceDealTerms(invoice.id);
    return publicInvoice(invoice, terms ? invoiceProof(terms) : null) satisfies PublicInvoiceDto;
  });

  /** Its PDF; a void invoice has none, as with the signed link. */
  app.get("/public/invoices/:token/pdf", open(20), async (req, reply) => {
    reply.header("x-robots-tag", "noindex, nofollow");
    if (!isFeatureEnabled("invoiceLinks")) return reply.code(404).send(FEATURE_DISABLED);
    const { token } = req.params as { token: string };
    const invoice = LINK_TOKEN.test(token) ? await getInvoiceByLink(token) : null;
    if (!invoice || invoice.status === "void") return reply.code(404).send({ error: "not_found" });
    return sendPdf(reply, invoice, "private, no-store");
  });

  /** One payment, one Revenue entry; the invoice closes once paid (or with Close it anyway), the deal once its paid invoices cover the fee. */
  app.post("/invoices/:id/paid", write, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = PaidBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body", detail: parsed.error.flatten() });
    return (await markInvoicePaid(req.auth!.orgId, id, req.auth!.seatId, parsed.data)) satisfies InvoicePaidResponse;
  });

  /** Preview and download. */
  app.get("/invoices/:id/pdf", { preHandler: requireAuth }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const invoice = await getInvoice(req.auth!.orgId, id);
    if (!invoice) return reply.code(404).send({ error: "not_found" });
    // A draft has no number yet: it isn't printable until it is issued.
    if (invoice.status === "draft") return reply.code(409).send({ error: "not_issued" });
    return sendPdf(reply, invoice, "private, no-store");
  });

  /**
   * The PDF behind a signed link, for Meta's fetcher when the invoice goes in
   * a DM. Same capability model as /media/a/:id: the HMAC is the auth, every
   * failure is a plain 404, and it stays out of request logs.
   */
  app.get(
    "/media/invoices/:id/:file",
    { logLevel: "silent", helmet: { crossOriginResourcePolicy: { policy: "cross-origin" } } },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const { exp, sig } = req.query as { exp?: unknown; sig?: unknown };
      const invoice = verifyInvoiceSignature(id, exp, sig) ? await getInvoiceForDelivery(id) : null;
      if (!invoice) return reply.code(404).send({ error: "not_found" });
      return sendPdf(reply, invoice, "private, max-age=300");
    },
  );
}

async function sendPdf(reply: FastifyReply, invoice: InvoiceDto, cacheControl: string) {
  // Proof of delivery reads the deal as it is now: posts and results added after issuing still go to the brand.
  const terms = await getInvoiceDealTerms(invoice.id);
  const pdf = await renderInvoicePdf(invoice, terms ? invoiceProof(terms) : null);
  return reply
    .header("content-type", "application/pdf")
    .header("content-disposition", `inline; filename="${invoiceFileName(invoice)}"`)
    .header("cache-control", cacheControl)
    .send(Buffer.from(pdf.buffer, pdf.byteOffset, pdf.byteLength));
}
