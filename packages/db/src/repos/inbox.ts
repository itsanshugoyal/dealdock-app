import { Prisma, type ClassificationLabel, type LeadStage, type ThreadState } from "@prisma/client";
import { checkScam, describeSharedContent, DEAL_SIGNAL_LOOKBACK, DomainError, findDealSignal, HIGH_INTENT_LABELS, isDealOpen, parseDealReadExtract, readInConversation, type Channel, type DealReadExtract, type EstimateSource } from "@dealdock/core";
import { prisma } from "../client";
import type { OrgId } from "../org-id";
import { minorUnitsToNumber } from "../money";
import { isNudgeDue } from "../schedule-rules";
import { messageBody, participantOf, pickTopClassification, senderLedger, type InboxParticipant } from "../sender-context";
import { channelOf, creatorAccountId } from "./deals";

export type { InboxParticipant };

/**
 * Messages per thread the row reads: core findDealSignal looks for a
 * confirmation among a thread's last DEAL_SIGNAL_LOOKBACK, so the row and the
 * thread banner see the same window. The newest is the preview.
 */
const RECENT_MESSAGES = DEAL_SIGNAL_LOOKBACK;
/** Reads looked at per conversation: the newest and what they said just before it. */
const RECENT_READS = 5;

export interface InboxRow {
  threadId: string;
  igAccountId: string;
  participantHandle: string;
  participant: InboxParticipant;
  state: ThreadState;
  lastMessageAt: Date;
  lastInboundAt: Date | null;
  topLabel: ClassificationLabel | null;
  estValueMinMinor: number | null;
  estValueMaxMinor: number | null;
  estCurrencyCode: string | null;
  estValueSource: EstimateSource | null;
  preview: string;
  /** The preview is our own outbound message (the creator replied last). */
  previewOutbound: boolean;
  messageCount: number;
  unreplied: boolean;
  waitingSince: Date | null;
  nudgeDue: boolean;
  draftReady: boolean;
  hasAudio: boolean;
  dealSignal: boolean;
  source: string | null;
  channel: Channel;
  /** Email subject; null for DMs. */
  subject: string | null;
  /** Why the latest inbound message looks like a scam; null when it doesn't. */
  scamReason: string | null;
  /** Coach pipeline stage as stored (null: a coaching or course conversation is a lead). */
  leadStage: LeadStage | null;
  /** The creator's last reply (null: they haven't replied yet, so a "no price in a first reply" rule holds). */
  lastOutboundAt: Date | null;
  /**
   * Docky's stored read of the newest inbound message that has one, as the thread detail picks it; null without
   * one, or unless the query asked for it (withDealRead: the API asks only while the dealRead flag is on).
   */
  dealRead: { extract: DealReadExtract; label: ClassificationLabel } | null;
  /** The latest live draft's missing facts ("your fee for a 90-minute team workshop"); empty without a draft. */
  draftMissingFacts: string[];
  /** The latest live draft is only the creator's holding line (Leave to me): the topic is theirs to answer. Absent in older callers. */
  draftLeftToYou?: boolean;
}

export interface InboxQuery {
  state?: ThreadState;
  label?: ClassificationLabel;
  /** Case-insensitive match on handle, profile name or any message text/transcript. */
  q?: string;
  limit?: number;
  /** Opaque value from a previous page's nextCursor. */
  cursor?: string;
  now?: Date;
  /** Also load Docky's stored read per row (the dealRead flag); one batched query, never one per row. */
  withDealRead?: boolean;
}

type Cursor = { value: string | null; at: number; id: string };

function encodeCursor(row: { estValueMaxMinor: bigint | null; lastMessageAt: Date; id: string }): string {
  return Buffer.from(JSON.stringify([row.estValueMaxMinor?.toString() ?? null, row.lastMessageAt.getTime(), row.id])).toString("base64url");
}

function decodeCursor(cursor: string): Cursor {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (Array.isArray(parsed) && parsed.length === 3) {
      const [value, at, id] = parsed as unknown[];
      if (
        (value === null || (typeof value === "string" && /^\d{1,19}$/.test(value))) &&
        Number.isSafeInteger(at) &&
        typeof id === "string" &&
        id.length > 0 &&
        id.length <= 64
      ) {
        return { value, at: at as number, id };
      }
    }
  } catch {
    // fall through: any malformed cursor is the caller's error
  }
  throw Object.assign(new DomainError("invalid_cursor", 400), { statusCode: 400 });
}

function groupByThread<T extends { threadId: string }>(rows: T[]): Map<string, T[]> {
  const byThread = new Map<string, T[]>();
  for (const row of rows) {
    const list = byThread.get(row.threadId);
    if (list) list.push(row);
    else byThread.set(row.threadId, [row]);
  }
  return byThread;
}

/** Rows strictly after the cursor in (estValueMaxMinor desc nulls last, lastMessageAt desc, id desc). */
function afterCursor(cursor: Cursor): Prisma.ThreadWhereInput {
  const at = new Date(cursor.at);
  const sameValueAfter = { OR: [{ lastMessageAt: { lt: at } }, { lastMessageAt: at, id: { lt: cursor.id } }] };
  if (cursor.value === null) return { AND: [{ estValueMaxMinor: null }, sameValueAfter] };
  const value = BigInt(cursor.value);
  return {
    OR: [
      { estValueMaxMinor: { lt: value } },
      { estValueMaxMinor: null },
      { AND: [{ estValueMaxMinor: value }, sameValueAfter] },
    ],
  };
}

/**
 * Revenue Inbox v2 (PRD §6.3): commerce threads by money then recency, with
 * state/label filters, search and a stable keyset cursor. Threads holding an
 * unreviewed item stay out entirely (the Review Queue owns them). Every row
 * field is computed in a fixed number of queries, whatever the page size.
 */
export async function listInboxPage(orgId: OrgId, query: InboxQuery = {}): Promise<{ rows: InboxRow[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(query.limit ?? 100, 1), 200);
  const where: Prisma.ThreadWhereInput[] = [
    {
      orgId,
      state: query.state ?? "open",
      hasPendingReview: false,
      topLabel: query.label ?? { not: null },
    },
  ];
  const q = query.q?.trim();
  if (q) {
    where.push({
      OR: [
        { participantHandle: { contains: q, mode: "insensitive" } },
        { participantName: { contains: q, mode: "insensitive" } },
        {
          messages: {
            some: { orgId, OR: [{ text: { contains: q, mode: "insensitive" } }, { transcript: { contains: q, mode: "insensitive" } }] },
          },
        },
      ],
    });
  }
  if (query.cursor) where.push(afterCursor(decodeCursor(query.cursor)));

  const threads = await prisma.thread.findMany({
    where: { AND: where },
    orderBy: [{ estValueMaxMinor: { sort: "desc", nulls: "last" } }, { lastMessageAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: {
      id: true,
      igAccountId: true,
      participantHandle: true,
      participantIgId: true,
      participantName: true,
      participantAvatarUrl: true,
      participantFollowerCount: true,
      participantVerified: true,
      participantFollowsYou: true,
      profileFetchedAt: true,
      source: true,
      state: true,
      lastMessageAt: true,
      lastInboundAt: true,
      lastOutboundAt: true,
      waitingSince: true,
      nudgeDismissedAt: true,
      topLabel: true,
      estValueMaxMinor: true,
      estCurrencyCode: true,
      estValueSource: true,
      subject: true,
      leadStage: true,
      igAccount: { select: { platform: true, ownerAccountId: true } },
      _count: { select: { messages: true } },
    },
  });
  const page = threads.slice(0, limit);
  const last = page[page.length - 1];
  const nextCursor = threads.length > limit && last ? encodeCursor(last) : null;
  if (page.length === 0) return { rows: [], nextCursor: null };

  const ids = page.map((thread) => thread.id);
  const [org, recent, latestInbound, classifications, liveDrafts, audio, ledger, dealTimes, reads] = await Promise.all([
    prisma.organization.findUnique({ where: { id: orgId }, select: { nudgeDelayDays: true, currencyCode: true } }),
    // Each thread's last RECENT_MESSAGES messages through the (orgId, threadId,
    // sentAt) index, oldest first within a thread.
    prisma.$queryRaw<Array<{ id: string; threadId: string; direction: string; text: string; transcript: string | null; sentAt: Date }>>`
      SELECT m."id", m."threadId", m."direction"::text AS "direction", m."text", m."transcript", m."sentAt"
      FROM unnest(${ids}::text[]) AS t("threadId")
      CROSS JOIN LATERAL (
        SELECT "id", "threadId", "direction", "text", "transcript", "sentAt"
        FROM "Message"
        WHERE "orgId" = ${orgId} AND "threadId" = t."threadId"
        ORDER BY "sentAt" DESC, "id" DESC
        LIMIT ${RECENT_MESSAGES}::int
      ) m
      ORDER BY m."threadId", m."sentAt", m."id"`,
    // Each thread's latest inbound message (the scam check), which can be older than that window.
    prisma.$queryRaw<Array<{ threadId: string; text: string; transcript: string | null }>>`
      SELECT m."threadId", m."text", m."transcript"
      FROM unnest(${ids}::text[]) AS t("threadId")
      CROSS JOIN LATERAL (
        SELECT "threadId", "text", "transcript"
        FROM "Message"
        WHERE "orgId" = ${orgId} AND "threadId" = t."threadId" AND "direction" = 'inbound'
        ORDER BY "sentAt" DESC, "id" DESC
        LIMIT 1
      ) m`,
    prisma.classification.findMany({
      where: { orgId, routedTo: "inbox", label: { in: [...HIGH_INTENT_LABELS] }, message: { threadId: { in: ids } } },
      select: { label: true, routedTo: true, valueMinMinor: true, valueMaxMinor: true, valueSource: true, message: { select: { threadId: true, sentAt: true } } },
    }),
    // Each thread's latest live draft (its existence is draftReady), with only the missing facts out of its context.
    prisma.$queryRaw<Array<{ threadId: string; missingFacts: unknown; leftToYou: boolean | null }>>`
      SELECT d."threadId", d."generationContext" -> 'missingFacts' AS "missingFacts",
        jsonb_typeof(d."generationContext" -> 'leftToYou') = 'object' AS "leftToYou"
      FROM unnest(${ids}::text[]) AS t("threadId")
      CROSS JOIN LATERAL (
        SELECT "threadId", "generationContext"
        FROM "Draft"
        WHERE "orgId" = ${orgId} AND "threadId" = t."threadId" AND "status" IN ('ready', 'edited')
        ORDER BY "createdAt" DESC, "id" DESC
        LIMIT 1
      ) d`,
    prisma.message.groupBy({ by: ["threadId"], where: { orgId, threadId: { in: ids }, contentType: "audio" } }),
    senderLedger(orgId, page),
    prisma.deal.groupBy({ by: ["threadId", "stage"], where: { orgId, threadId: { in: ids }, deletedAt: null }, _max: { agreedAt: true } }),
    // Docky's read (flag dealRead): the newest inbound message with a stored read, as getThreadDetail picks it, and the few before it.
    query.withDealRead
      ? prisma.$queryRaw<StoredRead[]>`
          SELECT r."threadId", r."dealRead", r."label", r."sentAt"
          FROM unnest(${ids}::text[]) AS t("threadId")
          CROSS JOIN LATERAL (
            SELECT m."threadId", c."dealRead", c."label", m."sentAt", m."id"
            FROM "Message" m
            JOIN "Classification" c ON c."messageId" = m."id"
            WHERE m."orgId" = ${orgId} AND m."threadId" = t."threadId" AND m."direction" = 'inbound'
              AND c."dealRead" IS NOT NULL AND jsonb_typeof(c."dealRead") = 'object'
            ORDER BY m."sentAt" DESC, m."id" DESC
            LIMIT ${RECENT_READS}::int
          ) r
          ORDER BY r."threadId", r."sentAt" DESC, r."id" DESC`
      : Promise.resolve([]),
  ]);
  if (!org) throw new DomainError("org_not_found", 404);

  const now = query.now ?? new Date();
  const recentBy = groupByThread(recent);
  // A reel or photo as the newest message has no text to preview: say what it is.
  const wordless = [...recentBy.values()].map((messages) => messages[messages.length - 1]!).filter((message) => !messageBody(message).trim()).map((message) => message.id);
  const sharedBy = new Map(
    (wordless.length ? await prisma.message.findMany({ where: { orgId, id: { in: wordless }, contentType: "attachment" }, select: { id: true, raw: true } }) : [])
      .map((message) => [message.id, describeSharedContent(message.raw).label]),
  );
  const inboundBy = new Map(latestInbound.map((message) => [message.threadId, message]));
  const liveDraftBy = new Map(liveDrafts.map((row) => [row.threadId, row]));
  const readsBy = groupByThread(reads);
  const withAudio = new Set(audio.map((row) => row.threadId));
  const classificationsBy = groupByThread(classifications.map((row) => ({ ...row, threadId: row.message.threadId, sentAt: row.message.sentAt })));

  const rows = page.map((thread): InboxRow => {
    const top = pickTopClassification(classificationsBy.get(thread.id) ?? []);
    const messages = recentBy.get(thread.id) ?? [];
    const latestMessage = messages[messages.length - 1];
    const inbound = inboundBy.get(thread.id);
    const lastClosedAt = ledger.lastClosedAt.get(thread.id);
    const dealsHere = dealTimes.filter((row) => row.threadId === thread.id);
    const lastDealAt = dealsHere.reduce<Date | null>((last, { _max: { agreedAt } }) => (agreedAt && (!last || agreedAt > last) ? agreedAt : last), null);
    return {
      threadId: thread.id,
      igAccountId: creatorAccountId(thread),
      participantHandle: thread.participantHandle,
      participant: participantOf(thread, ledger.totals),
      state: thread.state,
      lastMessageAt: thread.lastMessageAt,
      lastInboundAt: thread.lastInboundAt,
      topLabel: thread.topLabel,
      estValueMinMinor: top?.valueMinMinor == null ? null : minorUnitsToNumber(top.valueMinMinor),
      estValueMaxMinor: thread.estValueMaxMinor === null ? null : minorUnitsToNumber(thread.estValueMaxMinor),
      estCurrencyCode: thread.estCurrencyCode,
      estValueSource: thread.estValueSource as EstimateSource | null,
      preview: latestMessage ? messageBody(latestMessage) || sharedBy.get(latestMessage.id) || "" : "",
      previewOutbound: latestMessage?.direction === "outbound",
      messageCount: thread._count.messages,
      unreplied: thread.lastInboundAt !== null && (thread.lastOutboundAt === null || thread.lastInboundAt > thread.lastOutboundAt),
      waitingSince: thread.waitingSince,
      nudgeDue: isNudgeDue(thread, org.nudgeDelayDays, now),
      draftReady: liveDraftBy.has(thread.id),
      hasAudio: withAudio.has(thread.id),
      // A sale recorded at/after the confirmation hides it; the latest close-out decides that.
      dealSignal:
        findDealSignal({
          messages: messages.map((message) => ({ id: message.id, direction: message.direction, text: messageBody(message), sentAt: message.sentAt })),
          state: thread.state,
          label: thread.topLabel,
          currencyCode: org.currencyCode,
          recordedAt: [lastClosedAt, lastDealAt].filter((at): at is Date => at instanceof Date),
          openDeal: dealsHere.some(isDealOpen),
        }) !== null,
      source: thread.source,
      channel: channelOf(thread.igAccount.platform),
      subject: thread.subject,
      scamReason: checkScam(inbound ? messageBody(inbound) : null).reason,
      leadStage: thread.leadStage,
      lastOutboundAt: thread.lastOutboundAt,
      dealRead: storedRead(readsBy.get(thread.id) ?? [], lastDealAt),
      draftMissingFacts: factList(liveDraftBy.get(thread.id)?.missingFacts),
      draftLeftToYou: liveDraftBy.get(thread.id)?.leftToYou === true,
    };
  });
  return { rows, nextCursor };
}

interface StoredRead { threadId: string; dealRead: unknown; label: ClassificationLabel; sentAt: Date }

/** A stored read that still parses, with what they said in the reads before it (an older shape is simply not shown, as in the thread detail). */
function storedRead(rows: readonly StoredRead[], lastDealAt: Date | null): InboxRow["dealRead"] {
  const newest = rows[0];
  if (!newest || !parseDealReadExtract(newest.dealRead)) return null;
  const extract = readInConversation(rows.flatMap((row) => { const read = parseDealReadExtract(row.dealRead); return read ? [{ extract: read, label: row.label, sentAt: row.sentAt }] : []; }), lastDealAt);
  return extract ? { extract, label: newest.label } : null;
}

/** A draft context's missingFacts, read defensively: strings only, a bounded list. */
function factList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 20) : [];
}

/** First inbox page as plain rows (scripts and tests; the API pages with listInboxPage). */
export async function listInboxThreads(
  orgId: OrgId,
  opts: { limit?: number; state?: ThreadState; label?: ClassificationLabel } = {},
): Promise<InboxRow[]> {
  return (await listInboxPage(orgId, { ...opts, limit: opts.limit ?? 50 })).rows;
}

export async function countMessages(orgId: OrgId) {
  return prisma.message.count({ where: { orgId } });
}

export async function countClassifications(orgId: OrgId) {
  const [total, review, drafts] = await Promise.all([
    prisma.classification.count({ where: { orgId } }),
    prisma.classification.count({ where: { orgId, routedTo: "review_queue" } }),
    prisma.draft.count({ where: { orgId } }),
  ]);
  return { total, review, drafts };
}
