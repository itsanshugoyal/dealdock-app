import type { Prisma } from "@prisma/client";
import { DomainError, normalizeDealTerms, type DealHistoryEntry, type DealHistoryKind } from "@dealdock/core";
import { prisma } from "../client";
import type { OrgId } from "../org-id";
import { writeAudit } from "../audit-log";
import { requireSeatInOrg } from "../seat-scope";
import { listPaymentHints, listPostSuggestions } from "./deals";

/**
 * A deal's History: what happened and when, read from the audit rows about the deal and its invoices,
 * plus the creator's own dated notes (DealNote) and, where their flags are on, what Docky noticed.
 * Newest first. Notes are private to the workspace. The words are made on the web.
 */

/** Which of a deal's History each feature flag shows. Brand entries need brandReview; money entries need invoices, except deal.paid. */
export interface DealHistoryScope {
  brandReview: boolean;
  invoices: boolean;
  paymentDetection: boolean;
  postDetection: boolean;
}

const NOTE_MAX = 2000;

const KIND_OF: Record<string, DealHistoryKind> = {
  "deal.created": "deal.created",
  "deal.cancelled": "deal.cancelled",
  "deal.paid": "deal.paid",
  "deal.part_paid": "deal.part_paid",
  "invoice.created": "invoice.created",
  "invoice.paid": "invoice.paid",
  "invoice.part_paid": "invoice.part_paid",
  "invoice.voided": "invoice.voided",
  "invoice.reminded": "invoice.reminded",
  "review.link_created": "review.link_created",
  "review.approved": "review.approved",
  "review.changes_requested": "review.changes_requested",
  "review.link_revoked": "review.link_revoked",
  "post.confirmed": "piece.posted",
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const scalar = (value: unknown): string | number | null => (typeof value === "string" || typeof value === "number" ? value : null);

function permitted(kind: DealHistoryKind, scope: DealHistoryScope): boolean {
  if (kind.startsWith("review.")) return scope.brandReview;
  if (kind.startsWith("invoice.")) return scope.invoices;
  if (kind === "docky.payment_seen") return scope.paymentDetection;
  if (kind === "docky.post_seen") return scope.postDetection;
  return true;
}

/** The piece moves History tells: posted and results sent have their own words; the rest are a status change. */
function pieceKind(status: unknown): DealHistoryKind {
  return status === "posted" ? "piece.posted" : status === "results" ? "piece.results" : "piece.status";
}

const noteEntry = (note: { id: string; createdAt: Date; body: string; createdBySeatId: string | null }, viewerSeatId: string): DealHistoryEntry => ({
  id: `note:${note.id}`,
  at: note.createdAt.toISOString(),
  kind: "note",
  actor: note.createdBySeatId === viewerSeatId ? "you" : "teammate",
  actorName: null,
  data: { body: note.body },
  noteId: note.id,
});

async function requireDeal(orgId: OrgId, dealId: string) {
  const deal = await prisma.deal.findFirst({ where: { id: dealId, orgId, deletedAt: null }, select: { id: true, terms: true, invoices: { select: { id: true } } } });
  if (!deal) throw new DomainError("deal not in org", 404);
  return deal;
}

export async function getDealHistory(orgId: OrgId, dealId: string, viewerSeatId: string, scope: DealHistoryScope): Promise<DealHistoryEntry[]> {
  const deal = await requireDeal(orgId, dealId);
  const labels = new Map(normalizeDealTerms(deal.terms).deliverables.map((item) => [item.id, item.label]));
  const invoiceIds = deal.invoices.map((invoice) => invoice.id);
  const [rows, notes, reviews, hints, suggestions] = await Promise.all([
    prisma.auditLog.findMany({
      where: { orgId, OR: [{ entityType: "deal", entityId: dealId }, ...(invoiceIds.length ? [{ entityType: "invoice", entityId: { in: invoiceIds } }] : [])] },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 500,
      select: { id: true, action: true, entityType: true, detail: true, createdAt: true, seatId: true, seat: { select: { user: { select: { name: true, email: true } } } } },
    }),
    prisma.dealNote.findMany({ where: { orgId, dealId, deletedAt: null }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 200, select: { id: true, body: true, createdAt: true, createdBySeatId: true } }),
    scope.brandReview ? prisma.deliverableReview.findMany({ where: { orgId, dealId }, select: { deliverableId: true, round: true, decidedBy: true } }) : Promise.resolve([]),
    scope.paymentDetection ? listPaymentHints(orgId) : Promise.resolve([]),
    scope.postDetection ? listPostSuggestions(orgId) : Promise.resolve([]),
  ]);
  const reviewer = new Map(reviews.map((link) => [`${link.deliverableId}|${link.round}`, link.decidedBy]));

  const entries: DealHistoryEntry[] = [];
  for (const row of rows) {
    const detail = isRecord(row.detail) ? row.detail : {};
    let kind = KIND_OF[row.action];
    // A piece's own moves are deal.updated rows that name a piece and where it went.
    if (!kind && row.action === "deal.updated" && typeof detail.deliverableId === "string" && typeof detail.status === "string") kind = pieceKind(detail.status);
    if (!kind || !permitted(kind, scope)) continue;
    const data: DealHistoryEntry["data"] = {};
    for (const [key, value] of Object.entries(detail)) {
      const kept = scalar(value);
      if (kept !== null) data[key] = kept;
    }
    if (typeof detail.deliverableId === "string") data.label = typeof detail.label === "string" ? detail.label : (labels.get(detail.deliverableId) ?? null);
    const brandSide = row.action === "review.approved" || row.action === "review.changes_requested";
    const name = row.seat ? (row.seat.user.name ?? row.seat.user.email) : null;
    entries.push({
      id: row.id,
      at: row.createdAt.toISOString(),
      kind,
      actor: brandSide ? "brand" : row.seatId === viewerSeatId ? "you" : "teammate",
      actorName: brandSide ? (reviewer.get(`${String(detail.deliverableId)}|${String(detail.round)}`) ?? null) : row.seatId === viewerSeatId ? null : name,
      data,
    });
  }
  for (const note of notes) entries.push(noteEntry(note, viewerSeatId));
  for (const hint of hints.filter((entry) => entry.dealId === dealId)) {
    entries.push({ id: `hint:${hint.id}`, at: hint.at, kind: "docky.payment_seen", actor: "docky", actorName: null, data: { amountMinor: hint.amountMinor, excerpt: hint.excerpt } });
  }
  for (const suggestion of suggestions.filter((entry) => entry.dealId === dealId)) {
    entries.push({ id: `post:${suggestion.id}`, at: suggestion.createdAt, kind: "docky.post_seen", actor: "docky", actorName: null, data: { label: labels.get(suggestion.deliverableId) ?? null, permalink: suggestion.permalink } });
  }
  return entries.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || (a.id < b.id ? 1 : -1));
}

function cleanNote(body: string): string {
  const text = body.trim();
  if (!text) throw new DomainError("note_required", 400);
  if (text.length > NOTE_MAX) throw new DomainError("note_too_long", 400);
  return text;
}

/** A dated note in the deal's History. A retry with the same key returns the same note. */
export async function addDealNote(orgId: OrgId, dealId: string, seatId: string, input: { body: string; idempotencyKey: string }): Promise<DealHistoryEntry> {
  await requireSeatInOrg(orgId, seatId);
  const body = cleanNote(input.body);
  if (!input.idempotencyKey.trim()) throw new DomainError("idempotency_key_required", 400);
  await requireDeal(orgId, dealId);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.dealNote.findUnique({ where: { orgId_idempotencyKey: { orgId, idempotencyKey: input.idempotencyKey } } });
    if (existing) {
      if (existing.dealId !== dealId || existing.body !== body) throw new DomainError("note_idempotency_key_conflict", 409);
      return noteEntry(existing, seatId);
    }
    const note = await tx.dealNote.create({ data: { orgId, dealId, body, idempotencyKey: input.idempotencyKey, createdBySeatId: seatId } });
    await writeAudit(tx, { orgId, seatId, action: "deal.note_added", entityType: "deal_note", entityId: note.id, detail: { dealId } satisfies Prisma.InputJsonValue });
    return noteEntry(note, seatId);
  });
}

async function liveNote(tx: Prisma.TransactionClient, orgId: OrgId, dealId: string, noteId: string) {
  const note = await tx.dealNote.findFirst({ where: { id: noteId, orgId, dealId, deletedAt: null } });
  if (!note) throw new DomainError("note not found", 404);
  return note;
}

export async function updateDealNote(orgId: OrgId, dealId: string, noteId: string, seatId: string, input: { body: string }): Promise<DealHistoryEntry> {
  await requireSeatInOrg(orgId, seatId);
  const body = cleanNote(input.body);
  await requireDeal(orgId, dealId);
  return prisma.$transaction(async (tx) => {
    await liveNote(tx, orgId, dealId, noteId);
    const note = await tx.dealNote.update({ where: { id: noteId }, data: { body } });
    await writeAudit(tx, { orgId, seatId, action: "deal.note_edited", entityType: "deal_note", entityId: note.id, detail: { dealId } satisfies Prisma.InputJsonValue });
    return noteEntry(note, seatId);
  });
}

/** Soft delete: the note leaves History, and its row stays. */
export async function deleteDealNote(orgId: OrgId, dealId: string, noteId: string, seatId: string): Promise<void> {
  await requireSeatInOrg(orgId, seatId);
  await requireDeal(orgId, dealId);
  await prisma.$transaction(async (tx) => {
    await liveNote(tx, orgId, dealId, noteId);
    await tx.dealNote.update({ where: { id: noteId }, data: { deletedAt: new Date() } });
    await writeAudit(tx, { orgId, seatId, action: "deal.note_deleted", entityType: "deal_note", entityId: noteId, detail: { dealId } satisfies Prisma.InputJsonValue });
  });
}
