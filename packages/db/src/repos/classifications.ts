import { DealReadExtractSchema, describeSharedContent, DomainError, REVIEW_CONFIDENCE_THRESHOLD, type DealReadExtract, type EstimateSource } from "@dealdock/core";
import { prisma } from "../client";
import { Prisma } from "@prisma/client";
import type { OrgId } from "../org-id";
import { writeAudit } from "../audit-log";
import { requireSeatInOrg } from "../seat-scope";
import { pickTopClassification } from "../sender-context";
import { lockThread } from "../thread-writes";
import { creatorAccountId, threadsOfCreator } from "./deals";
import { refreshEstimatesQuietly } from "./estimates";

/** Rebuild the inbox denormalization under the thread lock from persisted rows. */
async function refreshThreadClassificationState(
  tx: Prisma.TransactionClient,
  threadId: string,
) {
  const classifications = await tx.classification.findMany({
    where: { message: { threadId } },
    select: { label: true, valueMaxMinor: true, valueSource: true, currencyCode: true, routedTo: true, reviewOutcome: true, message: { select: { sentAt: true } } },
  });
  const pendingReview = classifications.some(
    (row) => row.routedTo === "review_queue" && row.reviewOutcome === null,
  );
  // The same pick the inbox row and thread detail read the estimate back with.
  const top = pickTopClassification(classifications.map((row) => ({ ...row, sentAt: row.message.sentAt })));
  await tx.thread.update({
    where: { id: threadId },
    data: {
      hasPendingReview: pendingReview,
      topLabel: top?.label ?? null,
      estValueMaxMinor: top?.valueMaxMinor ?? null,
      estValueSource: top?.valueSource ?? null,
      estCurrencyCode: top?.valueMaxMinor === null || !top ? null : top.currencyCode,
    },
  });
}

export interface ClassificationInput {
  messageId: string;
  label:
    | "brand_deal"
    | "coaching_lead"
    | "course_inquiry"
    | "other_commerce"
    | "fan"
    | "spam"
    | "personal"
    | "uncertain";
  confidence: number;
  language: "en" | "hi" | "hinglish" | "mixed";
  valueMinMinor: number | null;
  valueMaxMinor: number | null;
  /** Where the estimate came from (estimateForMessage). */
  valueSource?: EstimateSource | null;
  /** Defaults to the org's current currency for newly-created estimates. */
  currencyCode?: string;
  rationale: string | null;
  modelVersion: string;
  promptVersion: string;
  routedTo: "inbox" | "review_queue";
  source?: "live" | "leak_scan";
  /** Docky's read (flag dealRead); validated against core DealReadExtractSchema, null clears it. */
  dealRead?: DealReadExtract | null;
}

/**
 * Persists a classification and updates the thread's denormalized sort fields
 * (topLabel + estValueMaxMinor keep the Revenue Inbox join-free).
 */
export async function saveClassification(orgId: OrgId, input: ClassificationInput) {
  if (!Number.isFinite(input.confidence) || input.confidence < 0 || input.confidence > 1) {
    throw new Error("classification_confidence_out_of_range");
  }
  if (input.confidence < REVIEW_CONFIDENCE_THRESHOLD && input.routedTo !== "review_queue") {
    throw new Error("low_confidence_must_route_to_review_queue");
  }
  if (input.label === "uncertain" && input.routedTo !== "review_queue") {
    throw new Error("uncertain_must_route_to_review_queue");
  }
  for (const [field, value] of [["valueMinMinor", input.valueMinMinor], ["valueMaxMinor", input.valueMaxMinor]] as const) {
    if (value !== null && (!Number.isSafeInteger(value) || value < 0)) {
      throw new Error(`${field}_must_be_a_nonnegative_safe_integer`);
    }
  }
  if (input.valueMinMinor !== null && input.valueMaxMinor !== null && input.valueMinMinor > input.valueMaxMinor) {
    throw new Error("classification_value_range_invalid");
  }
  return prisma.$transaction(async (tx) => {
    const [message, org] = await Promise.all([
      tx.message.findFirst({
      where: { id: input.messageId, orgId },
      select: { id: true, threadId: true },
      }),
      tx.organization.findUnique({ where: { id: orgId }, select: { currencyCode: true } }),
    ]);
    if (!message) throw new Error(`message ${input.messageId} not in org`);
    if (!org) throw new Error(`org ${orgId} not found`);
    if (input.currencyCode && input.currencyCode !== org.currencyCode) {
      throw new Error("classification_currency_must_match_org_currency");
    }
    await lockThread(tx, message.threadId);

    const fields = {
      label: input.label,
      confidence: input.confidence,
      language: input.language,
      valueMinMinor: input.valueMinMinor,
      valueMaxMinor: input.valueMaxMinor,
      valueSource: input.valueSource ?? null,
      currencyCode: input.currencyCode ?? org.currencyCode,
      rationale: input.rationale,
      modelVersion: input.modelVersion,
      promptVersion: input.promptVersion,
      routedTo: input.routedTo,
      source: input.source ?? "live",
      // A read that doesn't validate is dropped, never stored half-formed.
      ...(input.dealRead === undefined
        ? {}
        : { dealRead: input.dealRead === null ? Prisma.DbNull : (DealReadExtractSchema.safeParse(input.dealRead).data ?? Prisma.DbNull) }),
    };

    // Upsert with a real update — a genuine classification MUST overwrite an
    // earlier error/placeholder row (F2), so a retry that finally succeeds wins.
    // The one thing we never clobber is a human review outcome: once a seat has
    // confirmed/overridden, re-runs leave the reviewed row untouched.
    const existing = await tx.classification.findUnique({
      where: { messageId: message.id },
      select: { reviewOutcome: true },
    });
    const classification =
      existing && existing.reviewOutcome !== null
        ? await tx.classification.findUniqueOrThrow({ where: { messageId: message.id } })
        : await tx.classification.upsert({
            where: { messageId: message.id },
            create: { orgId, messageId: message.id, ...fields },
            update: fields,
          });

    // Always derive the summary from the persisted classifications while the
    // thread is locked. This prevents late/retried jobs from leaving a stale
    // max estimate or exposing a thread with a newly queued review item.
    await refreshThreadClassificationState(tx, message.threadId);

    return classification;
  });
}

/** One row per conversation: its newest undecided message. Oldest classification first. */
export async function listReviewQueuePage(orgId: OrgId, limit = 50, cursor?: string) {
  let after: { at: Date; id: string } | undefined;
  if (cursor) {
    try {
      const value: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
      if (!Array.isArray(value) || value.length !== 2 || typeof value[0] !== "string" || typeof value[1] !== "string" || !value[1] || value[1].length > 64) throw new Error();
      const at = new Date(value[0]);
      if (!Number.isFinite(at.getTime()) || at.toISOString() !== value[0]) throw new Error();
      after = { at, id: value[1] };
    } catch {
      throw new DomainError("invalid_cursor", 400);
    }
  }
  const newest = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT c."id"
    FROM "Classification" c
    JOIN "Message" m ON m."id" = c."messageId"
    WHERE c."orgId" = ${orgId} AND c."routedTo" = 'review_queue' AND c."reviewOutcome" IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM "Message" later
        JOIN "Classification" lc ON lc."messageId" = later."id"
        WHERE later."orgId" = ${orgId} AND later."threadId" = m."threadId"
          AND lc."routedTo" = 'review_queue' AND lc."reviewOutcome" IS NULL
          AND (later."sentAt", later."id") > (m."sentAt", m."id")
      )
      ${after ? Prisma.sql`AND (c."createdAt", c."id") > (${after.at.toISOString()}::timestamp, ${after.id})` : Prisma.empty}
    ORDER BY c."createdAt", c."id"
    LIMIT ${limit + 1}::int`;
  const rows = await prisma.classification.findMany({
    where: { orgId, id: { in: newest.map((row) => row.id) } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      message: {
        select: {
          id: true,
          text: true,
          contentType: true,
          raw: true,
          sentAt: true,
          thread: { select: { id: true, participantHandle: true, igAccountId: true, igAccount: { select: { ownerAccountId: true } } } },
        },
      },
    },
  });
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  const nextCursor = rows.length > limit && last ? Buffer.from(JSON.stringify([last.createdAt.toISOString(), last.id])).toString("base64url") : null;
  return { nextCursor, rows: page.map((c) => ({
    classificationId: c.id,
    threadId: c.message.thread.id,
    igAccountId: creatorAccountId(c.message.thread),
    handle: c.message.thread.participantHandle,
    text: c.message.text,
    sentAt: c.message.sentAt,
    bestGuess: c.label,
    confidence: c.confidence,
    rationale: c.rationale,
    // Only what the message holds, in words; the payload itself never leaves the repository.
    ...(c.message.contentType === "attachment" && !c.message.text.trim() ? { shared: describeSharedContent(c.message.raw) } : {}),
  })) };
}

/** Legacy bounded read for internal consumers. */
export async function listReviewQueue(orgId: OrgId, limit = 50) {
  return (await listReviewQueuePage(orgId, limit)).rows;
}

/**
 * Review Queue action (PRD §6.6): confirm or override. Outcomes are the
 * labelled training data for per-creator personalization. The queue lists a
 * conversation once, so the decision also files its other undecided messages;
 * those carry no outcome of their own, so they never count as corrections.
 */
export async function reviewClassification(
  orgId: OrgId,
  input: {
    classificationId: string;
    seatId: string;
    outcome: "confirmed" | "overridden";
    overrideLabel?: ClassificationInput["label"];
  }
) {
  const reviewed = await prisma.$transaction(async (tx) => {
    await requireSeatInOrg(orgId, input.seatId, tx, "reviewer_seat_not_in_org");
    let c = await tx.classification.findFirst({
      where: { id: input.classificationId, orgId },
      include: { message: { select: { threadId: true } } },
    });
    if (!c) throw new DomainError("classification not in org", 404);
    await lockThread(tx, c.message.threadId);
    // Re-read after acquiring the per-thread lock: another reviewer may have
    // completed the decision while this transaction waited for the lock.
    c = await tx.classification.findFirst({
      where: { id: input.classificationId, orgId },
      include: { message: { select: { threadId: true } } },
    });
    if (!c) throw new DomainError("classification not in org", 404);
    // An HTTP retry must not overwrite the first human decision, or reassign
    // attribution to a different seat.
    if (c.reviewOutcome !== null) return c;
    if (input.outcome === "overridden" && !input.overrideLabel) {
      throw new DomainError("override requires overrideLabel", 400);
    }

    const effectiveLabel =
      input.outcome === "overridden" ? input.overrideLabel! : c.label;
    // A review routes the message to the Revenue Inbox, so it has to say what the
    // message is: "uncertain" stays in the queue (PRD §6.6; same rule as saveClassification).
    if (effectiveLabel === "uncertain") {
      throw new DomainError("review_needs_a_label", 409);
    }

    const updated = await tx.classification.update({
      where: { id: c.id },
      data: {
        reviewOutcome: input.outcome,
        overrideLabel: input.outcome === "overridden" ? input.overrideLabel : null,
        reviewedBySeatId: input.seatId,
        reviewedAt: new Date(),
        routedTo: "inbox",
        label: effectiveLabel,
      },
    });

    await tx.classification.updateMany({
      where: { orgId, id: { not: c.id }, message: { threadId: c.message.threadId }, routedTo: "review_queue", reviewOutcome: null },
      data: { routedTo: "inbox", label: effectiveLabel, confidence: 1, rationale: "Sorted with the rest of this conversation." },
    });

    await refreshThreadClassificationState(tx, c.message.threadId);

    await writeAudit(tx, {
      orgId,
      seatId: input.seatId,
      action: "classification.reviewed",
      entityType: "classification",
      entityId: c.id,
      detail: { outcome: input.outcome, from: c.label, to: effectiveLabel },
    });

    return { ...updated, message: c.message };
  });
  // Now that someone has said what it is, work out what it could be worth.
  await refreshEstimatesQuietly(orgId, { threadId: reviewed.message.threadId });
  return reviewed;
}

/** Recent overrides → few-shot corrections for the classify prompt (ADR-5). */
export async function listRecentOverrides(orgId: OrgId, igAccountId: string, limit = 10) {
  const rows = await prisma.classification.findMany({
    where: {
      orgId,
      reviewOutcome: "overridden",
      // A creator's corrections include those made on threads of the email inboxes they own.
      // A reel or photo has no words to learn from.
      message: { thread: threadsOfCreator(igAccountId), text: { not: "" } },
    },
    orderBy: { reviewedAt: "desc" },
    take: limit,
    include: { message: { select: { text: true } } },
  });
  return rows.map((c) => ({
    text: c.message.text,
    correctLabel: c.overrideLabel ?? c.label,
  }));
}
