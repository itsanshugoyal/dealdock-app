import { Prisma } from "@prisma/client";
import { checkScam, describeSharedContent, DomainError, findDealSignal, isDealOpen, parseDealReadExtract, readInConversation, type DealReadExtract, type DraftContextSummary, type EstimateSource, type MessageAttachment, type SharedContent } from "@dealdock/core";
import { prisma } from "../client";
import type { OrgId } from "../org-id";
import { writeAudit } from "../audit-log";
import { minorUnitsToNumber } from "../money";
import { isNudgeDue } from "../schedule-rules";
import { messageBody, participantOf, pickTopClassification, senderLedger } from "../sender-context";
import { channelOf, creatorAccountId, listDeals } from "./deals";
import { listLeadPayments } from "./lead-sources";

function money(value: bigint | null): number | null {
  return value === null ? null : minorUnitsToNumber(value);
}

/**
 * Thread read model. The v1 fields (participantHandle, messages, currentDraft,
 * closedDeals, sendInFlight…) keep their shape — the drafting worker and the
 * draft route read them — and the redesign fields are additive.
 */
export async function getThreadDetail(orgId: OrgId, threadId: string, now = new Date()) {
  const thread = await prisma.thread.findFirst({
    where: { id: threadId, orgId },
    select: {
      id: true,
      igAccountId: true,
      igThreadId: true,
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
      igAccount: { select: { platform: true, ownerAccountId: true, org: { select: { nudgeDelayDays: true, currencyCode: true } } } },
      messages: {
        // The id tiebreak matches the inbox row's message window (deal signal).
        orderBy: [{ sentAt: "asc" }, { id: "asc" }],
        // Never the raw webhook/Graph payload, nor the audio bytes: playback
        // goes through the signed /media route.
        select: {
          id: true,
          direction: true,
          contentType: true,
          text: true,
          sentAt: true,
          origin: true,
          audioAssetId: true,
          mediaStatus: true,
          durationMs: true,
          transcript: true,
          transcriptLanguage: true,
          classification: {
            select: {
              id: true,
              label: true,
              confidence: true,
              valueMinMinor: true,
              valueMaxMinor: true,
              valueSource: true,
              rationale: true,
              routedTo: true,
              reviewedAt: true,
              createdAt: true,
              dealRead: true,
              modelVersion: true,
            },
          },
          audioAsset: { select: { mimeType: true } },
        },
      },
      drafts: {
        where: { status: { in: ["ready", "edited", "sending"] } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          body: true,
          kind: true,
          status: true,
          version: true,
          label: true,
          instruction: true,
          chips: true,
          alternatives: true,
          chosenAlternative: true,
          generationContext: true,
          invoiceId: true,
          replyToMessageId: true,
        },
      },
      ledger: {
        where: { deletedAt: null },
        orderBy: { closedAt: "asc" },
        select: { id: true, amountMinor: true, currencyCode: true, dealType: true, note: true, closedAt: true },
      },
    },
  });
  if (!thread) return null;

  const org = thread.igAccount.org;
  const [{ totals }, deals, attachments, leadPayments, shared] = await Promise.all([
    senderLedger(orgId, [thread]),
    listDeals(orgId, { status: "all", threadId: thread.id }),
    thread.igAccount.platform === "email" ? emailAttachments(orgId, thread.id) : Promise.resolve(new Map<string, MessageAttachment[]>()),
    listLeadPayments(orgId, thread.id),
    sharedContent(orgId, thread.messages.filter((m) => m.contentType === "attachment" && !m.text.trim()).map((m) => m.id)),
  ]);
  const top = pickTopClassification(thread.messages.flatMap((m) => (m.classification ? [{ ...m.classification, sentAt: m.sentAt }] : [])));
  const draft = thread.drafts[0];
  const latestInbound = thread.messages.filter((m) => m.direction === "inbound").at(-1);
  // Docky's read is of the newest inbound message that has one (the API decides whether to show it).
  const readMessages = thread.messages.filter((m) => m.direction === "inbound" && m.classification?.dealRead != null).reverse();
  const readMessage = readMessages[0];
  // With what they said just before it, so a date given one message ago isn't asked for again.
  const readExtract = readMessage && parseDealReadExtract(readMessage.classification!.dealRead)
    ? readInConversation(
        readMessages.flatMap((m) => { const extract = parseDealReadExtract(m.classification!.dealRead); return extract ? [{ extract, label: m.classification!.label, sentAt: m.sentAt }] : []; }),
        deals.reduce<Date | null>((last, deal) => { const at = new Date(deal.agreedAt); return !last || at > last ? at : last; }, null),
      )
    : null;
  const dealRead: { messageId: string; extract: DealReadExtract; label: string; modelVersion: string; generatedAt: string } | null =
    readMessage && readExtract
      ? { messageId: readMessage.id, extract: readExtract, label: readMessage.classification!.label, modelVersion: readMessage.classification!.modelVersion, generatedAt: readMessage.classification!.createdAt.toISOString() }
      : null;

  return {
    id: thread.id,
    participantHandle: thread.participantHandle,
    participant: participantOf(thread, totals),
    state: thread.state,
    waitingSince: thread.waitingSince,
    nudgeDue: isNudgeDue(thread, org.nudgeDelayDays, now),
    topLabel: thread.topLabel,
    estValueMinMinor: money(top?.valueMinMinor ?? null),
    estValueMaxMinor: money(thread.estValueMaxMinor),
    estCurrencyCode: thread.estCurrencyCode,
    estValueSource: thread.estValueSource as EstimateSource | null,
    rationale: top?.rationale ?? null,
    lastInboundAt: thread.lastInboundAt,
    lastOutboundAt: thread.lastOutboundAt,
    source: thread.source,
    igAccountId: creatorAccountId(thread),
    igThreadRemoteId: thread.igThreadId,
    messages: thread.messages.map((m) => ({
      id: m.id,
      direction: m.direction,
      contentType: m.contentType,
      text: m.text,
      sentAt: m.sentAt,
      origin: m.origin,
      audioAssetId: m.audioAssetId,
      audioMimeType: m.audioAsset?.mimeType ?? null,
      mediaStatus: m.mediaStatus,
      durationMs: m.durationMs,
      transcript: m.transcript,
      transcriptLanguage: m.transcriptLanguage,
      attachments: attachments.get(m.id) ?? [],
      shared: shared.get(m.id) ?? null,
      classification: m.classification
        ? {
            id: m.classification.id,
            label: m.classification.label,
            confidence: m.classification.confidence,
            rationale: m.classification.rationale,
            valueMinMinor: money(m.classification.valueMinMinor),
            valueMaxMinor: money(m.classification.valueMaxMinor),
            reviewedAt: m.classification.reviewedAt,
          }
        : null,
    })),
    sendInFlight: draft?.status === "sending",
    currentDraft:
      draft && draft.status !== "sending"
        ? {
            id: draft.id,
            body: draft.body,
            kind: draft.kind,
            status: draft.status,
            version: draft.version,
            label: draft.label,
            instruction: draft.instruction,
            chips: draft.chips,
            alternatives: draft.alternatives,
            chosenAlternative: draft.chosenAlternative,
            generationContext: draft.generationContext,
            invoiceId: draft.invoiceId,
            replyToMessageId: draft.replyToMessageId,
          }
        : null,
    closedDeals: thread.ledger.map((l) => ({
      id: l.id,
      amountMinor: minorUnitsToNumber(l.amountMinor),
      currencyCode: l.currencyCode,
      dealType: l.dealType,
      note: l.note,
      closedAt: l.closedAt,
    })),
    dealSignal: findDealSignal({
      messages: thread.messages.map((m) => ({ id: m.id, direction: m.direction, text: messageBody(m), sentAt: m.sentAt })),
      state: thread.state,
      label: thread.topLabel,
      currencyCode: org.currencyCode,
      // A recorded deal, paid or not, answers the "looks like a deal" prompt just as a sale does.
      recordedAt: [...thread.ledger.map((l) => l.closedAt), ...deals.map((deal) => new Date(deal.agreedAt))],
      openDeal: deals.some(isDealOpen),
    }),
    channel: channelOf(thread.igAccount.platform),
    subject: thread.subject,
    scamReason: checkScam(latestInbound ? messageBody(latestInbound) : null).reason,
    deals,
    leadStage: thread.leadStage,
    leadPayments,
    dealRead,
  };
}

const MAX_CONTEXT_ITEMS = 50;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.length > 0).slice(0, MAX_CONTEXT_ITEMS)
    : [];
}

function records<T>(value: unknown, pick: (item: Record<string, unknown>) => T | null): T[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const picked = isRecord(item) ? pick(item) : null;
    return picked === null ? [] : [picked];
  }).slice(0, MAX_CONTEXT_ITEMS);
}

/** Rows fetched by id, back in the order the generation used them. */
function inOrder<T>(ids: string[], rows: T[], idOf: (row: T) => string): T[] {
  const byId = new Map(rows.map((row) => [idOf(row), row]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    return row ? [row] : [];
  });
}

/**
 * "Why this draft" (DraftDto.context) from Draft.generationContext. Accepts
 * the resolved summary ({rules, exemplars, offers, lessons, missingFacts}) or
 * the id form documented on the schema ({ruleIds, exemplarMessageIds,
 * offerIds}), resolving ids inside this org only. Null for drafts generated
 * before context was recorded.
 */
export async function resolveDraftContext(orgId: OrgId, generationContext: unknown): Promise<DraftContextSummary | null> {
  if (!isRecord(generationContext)) return null;
  const ctx = generationContext;
  const keys = ["rules", "exemplars", "offers", "lessons", "missingFacts", "ruleIds", "exemplarMessageIds", "offerIds"];
  if (!keys.some((key) => key in ctx)) return null;

  const rules = records(ctx.rules, (o) => (typeof o.id === "string" && typeof o.text === "string" ? { id: o.id, text: o.text } : null));
  const exemplars = records(ctx.exemplars, (o) =>
    typeof o.messageId === "string" && typeof o.text === "string"
      ? { messageId: o.messageId, text: o.text, inboundText: typeof o.inboundText === "string" ? o.inboundText : null }
      : null,
  );
  const offers = records(ctx.offers, (o) => (typeof o.id === "string" && typeof o.name === "string" ? { id: o.id, name: o.name } : null));
  const ruleIds = strings(ctx.ruleIds).filter((id) => !rules.some((rule) => rule.id === id));
  const exemplarIds = strings(ctx.exemplarMessageIds).filter((id) => !exemplars.some((exemplar) => exemplar.messageId === id));
  const offerIds = strings(ctx.offerIds).filter((id) => !offers.some((offer) => offer.id === id));

  const [ruleRows, exemplarRows, offerRows] = await Promise.all([
    ruleIds.length ? prisma.voiceRule.findMany({ where: { orgId, id: { in: ruleIds } }, select: { id: true, text: true } }) : [],
    exemplarIds.length
      ? prisma.$queryRaw<Array<{ messageId: string; text: string; inboundText: string | null }>>`
          SELECT e."id" AS "messageId", e."text",
            (SELECT i."text" FROM "Message" i
              WHERE i."orgId" = e."orgId" AND i."threadId" = e."threadId" AND i."direction" = 'inbound' AND i."sentAt" <= e."sentAt"
              ORDER BY i."sentAt" DESC, i."id" DESC LIMIT 1) AS "inboundText"
          FROM "Message" e
          WHERE e."orgId" = ${orgId} AND e."id" IN (${Prisma.join(exemplarIds)})`
      : [],
    offerIds.length ? prisma.offer.findMany({ where: { orgId, id: { in: offerIds } }, select: { id: true, name: true } }) : [],
  ]);

  return {
    rules: [...rules, ...inOrder(ruleIds, ruleRows, (row) => row.id)],
    exemplars: [...exemplars, ...inOrder(exemplarIds, exemplarRows, (row) => row.messageId)],
    offers: [...offers, ...inOrder(offerIds, offerRows, (row) => row.id)],
    lessons: strings(ctx.lessons),
    missingFacts: strings(ctx.missingFacts),
    ...(Array.isArray(ctx.knowledge) ? { knowledge: strings(ctx.knowledge) } : {}),
    ...leftToYouOf(ctx.leftToYou),
  };
}

/** Leave to me: the topic this draft left to the creator, read defensively. */
function leftToYouOf(value: unknown): Pick<DraftContextSummary, "leftToYou"> {
  return isRecord(value) && typeof value.id === "string" && typeof value.label === "string" ? { leftToYou: { id: value.id, label: value.label } } : {};
}

/**
 * "Not now" on a due follow-up (PRD §5.3/§6.5): the thread stays waiting, its
 * nudge clock restarts (the follow-up returns after another nudgeDelayDays of
 * silence), and the drafted nudge is discarded. The restart replaces the old
 * forever-suppression marker, so nudgeDismissedAt is cleared.
 */
export async function dismissNudge(orgId: OrgId, threadId: string, seatId: string) {
  return prisma.$transaction(async (tx) => {
    const thread = await tx.thread.findFirst({
      where: { id: threadId, orgId },
      select: { id: true, state: true },
    });
    if (!thread) throw new DomainError("thread not in org", 404);

    if (thread.state === "waiting") {
      await tx.thread.update({
        where: { id: thread.id },
        data: { waitingSince: new Date(), nudgeDismissedAt: null },
      });
    }
    await tx.draft.updateMany({
      where: { orgId, threadId, kind: "nudge", status: { in: ["ready", "edited"] } },
      data: { status: "discarded" },
    });
    await writeAudit(tx, {
      orgId,
      seatId,
      action: "nudge.dismissed",
      entityType: "thread",
      entityId: thread.id,
    });
  });
}

/**
 * Whether the sender wrote again after `sentAt` (a message in the same thread
 * sent strictly later), e.g. so a reply or nudge drafted against an older
 * message can be recognised as stale.
 */
export async function hasNewerInbound(orgId: OrgId, threadId: string, sentAt: Date): Promise<boolean> {
  const newer = await prisma.message.findFirst({
    where: { orgId, threadId, direction: "inbound", sentAt: { gt: sentAt } },
    select: { id: true },
  });
  return newer !== null;
}

/** Thread state machine: open ↔ waiting → closed. Waiting starts the nudge clock (PRD §6.5). */
export async function setThreadState(
  orgId: OrgId,
  input: { threadId: string; seatId: string; state: "open" | "waiting" | "closed" }
) {
  return prisma.$transaction(async (tx) => {
    const thread = await tx.thread.findFirst({
      where: { id: input.threadId, orgId },
      select: { id: true, state: true },
    });
    if (!thread) throw new DomainError("thread not in org", 404);

    const updated = await tx.thread.update({
      where: { id: thread.id },
      data: {
        state: input.state,
        waitingSince: input.state === "waiting" ? new Date() : null,
        ...(input.state !== "waiting" ? { nudgeDismissedAt: null } : {}),
      },
    });

    await writeAudit(tx, {
      orgId,
      seatId: input.seatId,
      action: "thread.state_changed",
      entityType: "thread",
      entityId: thread.id,
      detail: { from: thread.state, to: input.state },
    });

    return updated;
  });
}

/**
 * "I sent it in Instagram": the creator answered outside DealDock (the reply window had closed, or they
 * simply preferred to). Records what they did and sends nothing: the thread counts as answered now, moves to
 * waiting with a fresh follow-up clock, and any live draft is discarded.
 */
export async function markThreadSentElsewhere(orgId: OrgId, input: { threadId: string; seatId: string }) {
  return prisma.$transaction(async (tx) => {
    const thread = await tx.thread.findFirst({
      where: { id: input.threadId, orgId },
      select: { id: true, state: true },
    });
    if (!thread) throw new DomainError("thread not in org", 404);
    const at = new Date();
    const updated = await tx.thread.update({
      where: { id: thread.id },
      data: { state: "waiting", waitingSince: at, lastOutboundAt: at, nudgeDismissedAt: null },
    });
    await tx.draft.updateMany({
      where: { orgId, threadId: thread.id, status: { in: ["ready", "edited"] } },
      data: { status: "discarded" },
    });
    await writeAudit(tx, {
      orgId,
      seatId: input.seatId,
      action: "thread.sent_elsewhere",
      entityType: "thread",
      entityId: thread.id,
      detail: { from: thread.state },
    });
    return updated;
  });
}

/**
 * Attachment metadata for one email thread's messages, read from the stored Gmail
 * payload without loading the payload itself (the detail never selects raw).
 */
/** What this conversation's messages without text hold, in words. Their payloads are read here and go no further. */
async function sharedContent(orgId: OrgId, messageIds: string[]): Promise<Map<string, SharedContent>> {
  if (!messageIds.length) return new Map();
  const rows = await prisma.message.findMany({ where: { orgId, id: { in: messageIds } }, select: { id: true, raw: true } });
  return new Map(rows.map((row) => [row.id, describeSharedContent(row.raw)]));
}

async function emailAttachments(orgId: OrgId, threadId: string): Promise<Map<string, MessageAttachment[]>> {
  const rows = await prisma.$queryRaw<Array<{ id: string; attachments: unknown }>>`
    SELECT "id", "raw"->'attachments' AS "attachments"
    FROM "Message"
    WHERE "orgId" = ${orgId} AND "threadId" = ${threadId} AND jsonb_typeof("raw"->'attachments') = 'array'`;
  const byMessage = new Map<string, MessageAttachment[]>();
  for (const row of rows) {
    const list = (Array.isArray(row.attachments) ? row.attachments : []).flatMap((item): MessageAttachment[] => {
      const a = item as Record<string, unknown>;
      return typeof a.partId === "string" && a.partId && typeof a.filename === "string"
        ? [{ partId: a.partId, filename: a.filename, mimeType: typeof a.mimeType === "string" ? a.mimeType : "application/octet-stream", size: typeof a.size === "number" ? a.size : 0 }]
        : [];
    });
    if (list.length) byMessage.set(row.id, list);
  }
  return byMessage;
}
