import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { buildDealRead, CLASSIFICATION_LABELS, HIGH_INTENT_LABELS, isFeatureEnabled, type ClassificationLabel, type InboxResponse, type NextStepRead } from "@dealdock/core";
import { listInboxPage, listOffers, listVoiceRulesByAccount, markActiveUseStarted, type InboxRow as InboxRecord } from "@dealdock/db";
import { requireAuth } from "../auth";
import { toInboxRow } from "../dto/inbox";
import { isHumanAgentEnabled } from "../feature-flags";

const InboxQuery = z.object({
  // v1 clients sent anything here; unknown states still mean the open inbox.
  state: z.enum(["open", "waiting", "closed"]).catch("open"),
  label: z.enum(CLASSIFICATION_LABELS).optional(),
  q: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  cursor: z.string().min(1).max(512).optional(),
});

/** Docky's read goes on money conversations only, and never on a likely scam (as GET /threads/:id). */
const readable = (row: InboxRecord) => Boolean(row.dealRead && !row.scamReason && row.topLabel && HIGH_INTENT_LABELS.includes(row.topLabel));

export async function inboxRoutes(app: FastifyInstance) {
  /** Revenue Inbox v2 (PRD §6.3): state/label filters, search, keyset paging. */
  app.get("/inbox", { preHandler: requireAuth }, async (req, reply) => {
    const parsed = InboxQuery.safeParse(req.query);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_query" });
    const auth = req.auth!;
    // First real inbox interaction starts the 7-day billing clock (PRD §6.12).
    await markActiveUseStarted(auth.orgId);
    const now = new Date();
    // Docky's read (flag dealRead) feeds each row's next step; while it's off the read isn't even loaded.
    const withDealRead = isFeatureEnabled("dealRead");
    const page = await listInboxPage(auth.orgId, { ...parsed.data, q: parsed.data.q || undefined, now, withDealRead });
    const humanAgentEnabled = isHumanAgentEnabled();
    // The read's price comes from the creator's active offers and their rules in use, loaded once for the page.
    const reads = withDealRead ? page.rows.filter(readable) : [];
    const [offers, rules] = reads.length
      ? await Promise.all([listOffers(auth.orgId), listVoiceRulesByAccount(auth.orgId, [...new Set(reads.map((row) => row.igAccountId))], { statuses: ["active", "pinned"] })])
      : [[], new Map()];
    const readOf = (row: InboxRecord): NextStepRead | null => {
      if (!withDealRead || !readable(row)) return null;
      const stored = row.dealRead!;
      // The same read GET /threads/:id serves, so the row and the conversation agree on the next step.
      return buildDealRead(stored.extract, {
        messageId: "",
        modelVersion: "",
        generatedAt: now.toISOString(),
        label: (HIGH_INTENT_LABELS.includes(stored.label) ? stored.label : row.topLabel) as ClassificationLabel,
        offers: offers.filter((offer) => offer.active && (offer.igAccountId === null || offer.igAccountId === row.igAccountId)),
        exclusivities: [],
        rules: rules.get(row.igAccountId) ?? [],
        firstReply: row.lastOutboundAt === null,
      });
    };
    return {
      rows: page.rows.map((row) => toInboxRow(row, now, humanAgentEnabled, readOf(row))),
      nextCursor: page.nextCursor,
    } satisfies InboxResponse;
  });

  app.get("/me", { preHandler: requireAuth }, async (req) => {
    const { clerkUserId, orgId, role } = req.auth!;
    return { clerkUserId, orgId, role };
  });
}
