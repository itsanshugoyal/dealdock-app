import {
  askFrom, audienceMissing, BrandPageSchema, creatorNumbers, CREATOR_NOTE_MAX, dayIn, DomainError, exclusivitiesAgainst, hasPaymentDetails, isQuestion, offersForCreator,
  parseBrandPage, parseDealReadExtract, parseInstagramProfile, parseKnowledge, READ_CARRY_DAYS, termsMissing, TIER_LIMITS,
  type BrandPage, type BrandPageResponse, type CreatorAsk, type CreatorNoteDto, type CreatorPatch, type CreatorPerson, type CreatorQuestion, type CreatorsResponse, type CreatorSummary, type PaymentDetails,
} from "@dealdock/core";
import type { Prisma } from "@prisma/client";
import { prisma } from "../client";
import type { OrgId } from "../org-id";
import { writeAudit } from "../audit-log";
import { minorUnitsToNumber } from "../money";
import { requireSeatInOrg } from "../seat-scope";
import { messageBody } from "../sender-context";
import { startOfZonedMonth, zonedMonthKey, zonedMonthKeys } from "../zoned-time";
import { dealsWithTerms } from "./deals";

/**
 * Creators (flag creatorPages): one row per creator for the main page and
 * their own page. Money, setup, what only they can answer and which dates
 * brands ask for, in a fixed number of queries however many creators there are.
 */

/** Which flagged features may show in a creator's row. A feature that's off leaves its fields empty. */
export interface CreatorsScope {
  knowledge: boolean;
  profile: boolean;
  dealRead: boolean;
  invoices: boolean;
}

/** Creators only: an email inbox is a channel of the creator who owns it, never one of its own. */
const CREATOR = { ownerAccountId: null, NOT: { platform: "email" } } satisfies Prisma.IgAccountWhereInput;
const MONTHS = 6;
/** Open conversations read for questions and dates: the newest ones. */
const THREADS = 300;

const PERSON = { select: { id: true, user: { select: { name: true, email: true } } } } as const;
const personOf = (seat: { id: string; user: { name: string | null; email: string } } | null): CreatorPerson | null => (seat ? { seatId: seat.id, name: seat.user.name ?? seat.user.email } : null);

export async function countCreators(orgId: OrgId): Promise<number> {
  return prisma.igAccount.count({ where: { orgId, ...CREATOR } });
}

async function requireCreator(orgId: OrgId, igAccountId: string, client: Pick<Prisma.TransactionClient, "igAccount"> = prisma) {
  const account = await client.igAccount.findFirst({ where: { id: igAccountId, orgId, ...CREATOR } });
  if (!account) throw new DomainError("ig_account_not_in_org", 404);
  return account;
}

export async function listCreators(orgId: OrgId, scope: CreatorsScope, now = new Date()): Promise<CreatorsResponse> {
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { tier: true, timezone: true, currencyCode: true, monthlyGoalMinor: true } });
  if (!org) throw new DomainError("org_not_found", 404);
  const timeZone = org.timezone;
  const [accounts, entries, offers, billing, threads, deals] = await Promise.all([
    prisma.igAccount.findMany({
      where: { orgId, ...CREATOR },
      orderBy: [{ connectedAt: "asc" }, { id: "asc" }],
      select: {
        id: true, handle: true, status: true, connectedAt: true, rateCardToken: true, knowledge: true, instagramProfile: true, monthlyGoalMinor: true,
        coverFrom: true, coverTo: true, lookedAfterBy: PERSON, coveredBy: PERSON,
        voice: { select: { enabled: true, consentedAt: true, revokedAt: true } },
        channelAccounts: { where: { platform: "email", status: "active" }, select: { id: true } },
      },
    }),
    prisma.ledgerEntry.findMany({
      where: { orgId, deletedAt: null, currencyCode: org.currencyCode, closedAt: { gte: startOfZonedMonth(now, timeZone, MONTHS - 1) } },
      select: { igAccountId: true, amountMinor: true, closedAt: true },
    }),
    prisma.offer.findMany({ where: { orgId, active: true, currencyCode: org.currencyCode }, select: { igAccountId: true, name: true, dealType: true } }),
    scope.invoices ? prisma.billingProfile.findMany({ where: { orgId }, select: { igAccountId: true, payment: true } }) : Promise.resolve([]),
    openConversations(orgId, scope.dealRead),
    scope.dealRead ? dealsWithTerms(orgId) : Promise.resolve([]),
  ]);

  const today = dayIn(now, timeZone);
  const months = zonedMonthKeys(now, timeZone, MONTHS);
  const earned = new Map<string, number>();
  for (const entry of entries) {
    const key = `${entry.igAccountId}|${zonedMonthKey(entry.closedAt, timeZone)}`;
    earned.set(key, (earned.get(key) ?? 0) + minorUnitsToNumber(entry.amountMinor));
  }
  const workspacePayment = billing.find((row) => row.igAccountId === null);

  const creators = accounts.map((account): CreatorSummary => {
    const knowledge = scope.knowledge ? parseKnowledge(account.knowledge) : null;
    const profile = scope.profile ? parseInstagramProfile(account.instagramProfile) : null;
    const numbers = creatorNumbers(knowledge?.audience ?? null, profile);
    const own = threads.filter((thread) => (thread.igAccount.ownerAccountId ?? thread.igAccountId) === account.id);
    const cover = account.coveredBy && account.coverFrom && account.coverTo && account.coverTo >= today ? { ...personOf(account.coveredBy)!, from: account.coverFrom, to: account.coverTo } : null;
    const payment = billing.find((row) => row.igAccountId === account.id) ?? workspacePayment;
    return {
      id: account.id,
      handle: account.handle,
      name: profile?.name || null,
      connected: account.status === "active",
      since: account.connectedAt.toISOString(),
      niche: knowledge?.you.niche ?? null,
      city: knowledge?.you.city ?? null,
      bio: knowledge?.you.bio ?? (profile?.biography || null),
      numbers,
      // One creator's goal is the workspace's until they have their own.
      goalMinor: account.monthlyGoalMinor !== null ? minorUnitsToNumber(account.monthlyGoalMinor) : accounts.length === 1 && org.monthlyGoalMinor !== null ? minorUnitsToNumber(org.monthlyGoalMinor) : null,
      earned: months.map((month) => ({ month, minor: earned.get(`${account.id}|${month}`) ?? 0 })),
      lookedAfterBy: personOf(account.lookedAfterBy),
      cover,
      questions: own.flatMap(questionsOf),
      asks: own.flatMap((thread) => {
        const ask = askOf(thread, exclusivitiesAgainst(deals, { igAccountId: account.id, counterpartyHandle: thread.participantHandle }, now), timeZone);
        return ask && ask.to >= today ? [ask] : [];
      }),
      busy: (knowledge?.busy ?? []).filter((range) => range.to >= today && range.from <= range.to),
      wontDo: knowledge?.wontDo ?? [],
      setup: {
        instagram: account.status === "active",
        email: account.channelAccounts.length > 0,
        voice: Boolean(account.voice?.enabled && account.voice.consentedAt && !account.voice.revokedAt),
        offers: offersForCreator(offers, account.id).length,
        audienceMissing: knowledge ? audienceMissing(numbers, knowledge.audience.topCities) : null,
        termsMissing: knowledge ? termsMissing(knowledge.defaults) : null,
        payment: scope.invoices ? hasPaymentDetails(payment?.payment as Partial<PaymentDetails> | null | undefined) : null,
      },
      rateCardToken: account.rateCardToken,
    };
  });
  return { limit: TIER_LIMITS[org.tier].igAccounts, creators };
}

/** Open conversations with their live draft's missing facts and, with the deal read on, the newest message Docky read dates from. */
function openConversations(orgId: OrgId, withReads: boolean) {
  return prisma.thread.findMany({
    where: { orgId, state: "open", hasPendingReview: false, topLabel: { not: null }, lastInboundAt: { not: null } },
    orderBy: [{ lastInboundAt: "desc" }, { id: "desc" }],
    take: THREADS,
    select: {
      id: true, igAccountId: true, participantHandle: true, participantName: true, topLabel: true, lastInboundAt: true, lastOutboundAt: true,
      igAccount: { select: { ownerAccountId: true } },
      drafts: { where: { status: { in: ["ready", "edited"] } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { generationContext: true } },
      messages: {
        where: { direction: "inbound", classification: { is: { label: "brand_deal" } } },
        orderBy: [{ sentAt: "desc" }, { id: "desc" }],
        take: withReads ? 5 : 0,
        select: { text: true, transcript: true, sentAt: true, classification: { select: { dealRead: true } } },
      },
      deals: { where: { deletedAt: null, stage: { not: "cancelled" } }, orderBy: { agreedAt: "desc" }, take: 1, select: { agreedAt: true } },
    },
  });
}
type Conversation = Awaited<ReturnType<typeof openConversations>>[number];

/** What a waiting reply needs that only the creator knows. */
function questionsOf(thread: Conversation): CreatorQuestion[] {
  if (thread.lastOutboundAt && thread.lastInboundAt! <= thread.lastOutboundAt) return [];
  const context = thread.drafts[0]?.generationContext as { missingFacts?: unknown } | null | undefined;
  const facts = Array.isArray(context?.missingFacts) ? context.missingFacts.filter((fact): fact is string => typeof fact === "string" && isQuestion(fact)).slice(0, 5) : [];
  return facts.map((fact) => ({ threadId: thread.id, handle: thread.participantHandle, name: thread.participantName, fact: fact.trim(), askedAt: thread.lastInboundAt!.toISOString() }));
}

/** The days a brand asks for, until a deal is recorded for them: from its newest message that names any, no older than the ask itself (READ_CARRY_DAYS). */
function askOf(thread: Conversation, exclusivities: Parameters<typeof askFrom>[0]["exclusivities"], timeZone: string): CreatorAsk | null {
  const newest = thread.messages[0];
  for (const message of thread.messages) {
    if (thread.deals[0] && thread.deals[0].agreedAt >= message.sentAt) return null;
    if (newest!.sentAt.getTime() - message.sentAt.getTime() > READ_CARRY_DAYS * 86_400_000) return null;
    const read = parseDealReadExtract(message.classification?.dealRead);
    const ask = read && askFrom({ threadId: thread.id, handle: thread.participantHandle, name: thread.participantName, read, text: messageBody(message), askedAt: message.sentAt, exclusivities, timeZone });
    if (ask) return ask;
  }
  return null;
}

/** The goal, who looks after them and who covers. Seats must be this workspace's; what isn't sent stays. */
export async function updateCreator(orgId: OrgId, seatId: string, igAccountId: string, patch: CreatorPatch): Promise<void> {
  await requireSeatInOrg(orgId, seatId);
  await prisma.$transaction(async (tx) => {
    await requireCreator(orgId, igAccountId, tx);
    for (const id of [patch.lookedAfterBySeatId, patch.cover?.seatId]) if (id) await requireSeatInOrg(orgId, id, tx);
    const { goalMinor, lookedAfterBySeatId, cover } = patch;
    await tx.igAccount.update({
      where: { id: igAccountId },
      data: {
        ...(goalMinor === undefined ? {} : { monthlyGoalMinor: goalMinor === null ? null : BigInt(goalMinor) }),
        ...(lookedAfterBySeatId === undefined ? {} : { lookedAfterBySeatId }),
        ...(cover === undefined ? {} : { coverSeatId: cover?.seatId ?? null, coverFrom: cover?.from ?? null, coverTo: cover?.to ?? null }),
      },
    });
    const base = { orgId, seatId, entityType: "ig_account", entityId: igAccountId } as const;
    if (goalMinor !== undefined) await writeAudit(tx, { ...base, action: "creator.goal_changed", detail: { goalMinor } });
    if (lookedAfterBySeatId !== undefined) await writeAudit(tx, { ...base, action: "creator.looked_after_changed", detail: { to: lookedAfterBySeatId } });
    if (cover !== undefined) await writeAudit(tx, { ...base, action: "creator.cover_changed", detail: cover ? { to: cover.seatId, from: cover.from, until: cover.to } : { to: null } });
  });
}

// ── The team's notes ─────────────────────────────────────────────────────

type NoteRow = { id: string; body: string; createdAt: Date; createdBy: { id: string; user: { name: string | null; email: string } } | null };
const noteDto = (note: NoteRow, seatId: string): CreatorNoteDto => ({ id: note.id, body: note.body, createdAt: note.createdAt.toISOString(), author: personOf(note.createdBy), mine: note.createdBy?.id === seatId });

export async function listCreatorNotes(orgId: OrgId, igAccountId: string, seatId: string): Promise<CreatorNoteDto[]> {
  await requireCreator(orgId, igAccountId);
  const notes = await prisma.creatorNote.findMany({ where: { orgId, igAccountId, deletedAt: null }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100, include: { createdBy: PERSON } });
  return notes.map((note) => noteDto(note, seatId));
}

/** A retry with the same key returns the same note. The audit row never holds the words. */
export async function addCreatorNote(orgId: OrgId, igAccountId: string, seatId: string, input: { body: string; idempotencyKey: string }): Promise<CreatorNoteDto> {
  await requireSeatInOrg(orgId, seatId);
  const body = input.body.trim();
  if (!body || body.length > CREATOR_NOTE_MAX) throw new DomainError("invalid_note", 400);
  return prisma.$transaction(async (tx) => {
    await requireCreator(orgId, igAccountId, tx);
    const existing = await tx.creatorNote.findUnique({ where: { orgId_idempotencyKey: { orgId, idempotencyKey: input.idempotencyKey } }, include: { createdBy: PERSON } });
    if (existing) {
      if (existing.igAccountId !== igAccountId || existing.body !== body) throw new DomainError("note_idempotency_key_conflict", 409);
      return noteDto(existing, seatId);
    }
    const note = await tx.creatorNote.create({ data: { orgId, igAccountId, body, idempotencyKey: input.idempotencyKey, createdBySeatId: seatId }, include: { createdBy: PERSON } });
    await writeAudit(tx, { orgId, seatId, action: "creator.note_added", entityType: "ig_account", entityId: igAccountId, detail: { noteId: note.id } });
    return noteDto(note, seatId);
  });
}

/** A soft delete, by whoever wrote it or the owner. */
export async function deleteCreatorNote(orgId: OrgId, igAccountId: string, noteId: string, seatId: string): Promise<void> {
  const seat = await requireSeatInOrg(orgId, seatId);
  await prisma.$transaction(async (tx) => {
    const note = await tx.creatorNote.findFirst({ where: { id: noteId, orgId, igAccountId, deletedAt: null }, select: { id: true, createdBySeatId: true } });
    if (!note) throw new DomainError("note_not_found", 404);
    if (note.createdBySeatId !== seatId && seat.role !== "creator") throw new DomainError("not_your_note", 403);
    await tx.creatorNote.update({ where: { id: note.id }, data: { deletedAt: new Date() } });
    await writeAudit(tx, { orgId, seatId, action: "creator.note_deleted", entityType: "ig_account", entityId: igAccountId, detail: { noteId: note.id } });
  });
}

// ── What brands see (flag brandPage) ─────────────────────────────────────

export async function getBrandPage(orgId: OrgId, igAccountId: string): Promise<BrandPageResponse> {
  return { igAccountId, page: parseBrandPage((await requireCreator(orgId, igAccountId)).brandPage) };
}

/** Saves which posts, dates and brands the public link shows. Whether a post is still out or a brand really paid is checked each time the link opens. */
export async function saveBrandPage(orgId: OrgId, igAccountId: string, seatId: string, input: BrandPage): Promise<BrandPageResponse> {
  await requireSeatInOrg(orgId, seatId);
  const parsed = BrandPageSchema.safeParse(input);
  if (!parsed.success) throw new DomainError("invalid_brand_page", 400);
  await prisma.$transaction(async (tx) => {
    await requireCreator(orgId, igAccountId, tx);
    await tx.igAccount.update({ where: { id: igAccountId }, data: { brandPage: parsed.data as unknown as Prisma.InputJsonValue } });
    await writeAudit(tx, {
      orgId, seatId, action: "brand_page.updated", entityType: "ig_account", entityId: igAccountId,
      detail: { posts: parsed.data.posts.length, brands: parsed.data.brands.length, freeDates: parsed.data.freeDates },
    });
  });
  return { igAccountId, page: parsed.data };
}
