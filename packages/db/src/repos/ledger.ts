import type { DealType } from "@prisma/client";
import { daysBetween, DomainError } from "@dealdock/core";
import { prisma } from "../client";
import type { OrgId } from "../org-id";
import { writeAudit } from "../audit-log";
import { requireIgAccountInOrg, requireSeatInOrg } from "../seat-scope";
import { minorUnitsToNumber, requireMinorUnits } from "../money";
import { zonedMonthKey, zonedParts, zonedTimeToUtc } from "../zoned-time";
import { channelOf, creatorAccountId } from "./deals";

/** One-tap "Mark closed for [amount]" (PRD §5.4) — entry + thread close + audit. */
export async function closeDeal(
  orgId: OrgId,
  input: {
    threadId: string;
    seatId: string;
    amountMinor: number;
    dealType: "brand" | "coaching" | "course" | "other";
    /** Caller-generated request key; retries must resolve to the same close-out. */
    idempotencyKey: string;
    note?: string;
  }
) {
  await requireSeatInOrg(orgId, input.seatId);
  return prisma.$transaction(async (tx) => {
    const [thread, org] = await Promise.all([
      tx.thread.findFirst({
        where: { id: input.threadId, orgId },
        select: { id: true, igAccountId: true, participantHandle: true, igAccount: { select: { ownerAccountId: true } } },
      }),
      tx.organization.findUnique({ where: { id: orgId }, select: { currencyCode: true } }),
    ]);
    if (!thread || !org) throw new DomainError("thread not in org", 404);

    const amountMinor = requireMinorUnits(input.amountMinor);
    if (!input.idempotencyKey.trim()) throw new DomainError("idempotency_key_required", 400);
    // createMany + the compound unique index makes a request retry a true
    // no-op, rather than a second ledger row and duplicate audit entry.
    const created = await tx.ledgerEntry.createMany({
      data: [{
        orgId,
        threadId: thread.id,
        igAccountId: creatorAccountId(thread),
        counterpartyHandle: thread.participantHandle,
        dealType: input.dealType,
        amountMinor,
        currencyCode: org.currencyCode, // frozen at write time (ADR-9)
        idempotencyKey: input.idempotencyKey,
        note: input.note,
        createdBySeatId: input.seatId,
      }],
      skipDuplicates: true,
    });
    const entry = await tx.ledgerEntry.findUniqueOrThrow({
      where: { orgId_idempotencyKey: { orgId, idempotencyKey: input.idempotencyKey } },
    });
    if (created.count === 0) {
      if (entry.threadId !== input.threadId || entry.amountMinor !== amountMinor || entry.dealType !== input.dealType || (entry.note ?? "") !== (input.note ?? "")) throw new DomainError("close_idempotency_key_conflict", 409);
      return { ...entry, amountMinor: minorUnitsToNumber(entry.amountMinor) };
    }

    await tx.thread.update({
      where: { id: thread.id },
      data: { state: "closed", waitingSince: null },
    });

    await writeAudit(tx, {
      orgId,
      seatId: input.seatId,
      action: "ledger.created",
      entityType: "ledger_entry",
      entityId: entry.id,
      detail: { amountMinor: input.amountMinor, dealType: input.dealType },
    });

    return { ...entry, amountMinor: minorUnitsToNumber(entry.amountMinor) };
  });
}

export async function updateLedgerEntry(
  orgId: OrgId,
  input: {
    entryId: string;
    seatId: string;
    amountMinor?: number;
    dealType?: "brand" | "coaching" | "course" | "other";
    note?: string;
    /** "YYYY-MM-DD": the day the money arrived, stored at 12:00 in the workspace's time zone. Never in the future. */
    closedOn?: string;
  }
) {
  await requireSeatInOrg(orgId, input.seatId);
  const entry = await prisma.ledgerEntry.findFirst({
    where: { id: input.entryId, orgId, deletedAt: null },
  });
  if (!entry) throw new DomainError("ledger entry not in org", 404);

  if (input.amountMinor !== undefined) requireMinorUnits(input.amountMinor);
  let closedAt: Date | undefined;
  if (input.closedOn !== undefined) {
    const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { timezone: true } });
    if (!org) throw new DomainError("org_not_found", 404);
    const [year, month, day] = input.closedOn.split("-").map(Number) as [number, number, number];
    const today = zonedParts(new Date(), org.timezone);
    const key = (y: number, m: number, d: number) => y * 10_000 + m * 100 + d;
    if (key(year, month, day) > key(today.year, today.month, today.day)) throw new DomainError("future_date", 400);
    closedAt = zonedTimeToUtc(year, month, day, 12, 0, org.timezone);
  }
  const updated = await prisma.ledgerEntry.update({
    where: { id: entry.id },
    data: {
      ...(input.amountMinor !== undefined ? { amountMinor: BigInt(input.amountMinor) } : {}),
      ...(input.dealType ? { dealType: input.dealType } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
      ...(closedAt ? { closedAt } : {}),
    },
  });

  await writeAudit(prisma, {
    orgId,
    seatId: input.seatId,
    action: "ledger.updated",
    entityType: "ledger_entry",
    entityId: entry.id,
    detail: { amountMinor: input.amountMinor, dealType: input.dealType, ...(input.closedOn ? { closedOn: input.closedOn } : {}) },
  });

  return { ...updated, amountMinor: minorUnitsToNumber(updated.amountMinor) };
}

/**
 * Soft delete (refunds — PRD §6.7). A deal's payment entry reopens that deal,
 * and an invoice's reopens the invoice too: the money no longer stands.
 */
export async function deleteLedgerEntry(orgId: OrgId, entryId: string, seatId: string) {
  await requireSeatInOrg(orgId, seatId);
  await prisma.$transaction(async (tx) => {
    const entry = await tx.ledgerEntry.findFirst({
      where: { id: entryId, orgId, deletedAt: null },
      select: { id: true, dealId: true, invoiceId: true },
    });
    if (!entry) throw new DomainError("ledger entry not in org", 404);

    // Unlinked, so a deleted payment no longer counts toward its invoice or its deal.
    await tx.ledgerEntry.update({
      where: { id: entry.id },
      data: { deletedAt: new Date(), dealId: null, invoiceId: null },
    });
    if (entry.invoiceId) {
      // The payment goes; an invoice's other payments stay. It reopens unless what is left still covers its total.
      await tx.invoicePayment.deleteMany({ where: { orgId, ledgerEntryId: entry.id } });
      const invoice = await tx.invoice.findFirst({ where: { id: entry.invoiceId, orgId }, select: { status: true, totalMinor: true, payments: { select: { receivedMinor: true, tdsMinor: true } } } });
      if (invoice?.status === "paid") {
        const received = invoice.payments.reduce((sum, part) => sum + minorUnitsToNumber(part.receivedMinor), 0);
        const tds = invoice.payments.reduce((sum, part) => sum + (part.tdsMinor === null ? 0 : minorUnitsToNumber(part.tdsMinor)), 0);
        const covered = received + tds >= minorUnitsToNumber(invoice.totalMinor);
        await tx.invoice.update({
          where: { id: entry.invoiceId },
          data: covered
            ? { receivedMinor: BigInt(received), tdsMinor: invoice.payments.some((part) => part.tdsMinor !== null) ? BigInt(tds) : null }
            : { status: "issued", paidAt: null, receivedMinor: null, tdsMinor: null },
        });
      }
    }
    const deal = entry.dealId
      ? await tx.deal.findFirst({ where: { id: entry.dealId, orgId, stage: "paid", deletedAt: null }, select: { id: true, invoicedAt: true } })
      : null;
    if (deal) {
      await tx.deal.update({
        where: { id: deal.id },
        data: { stage: deal.invoicedAt ? "invoiced" : "agreed", paidAt: null, receivedMinor: null, tdsMinor: null },
      });
    }
    await writeAudit(tx, {
      orgId,
      seatId,
      action: "ledger.deleted",
      entityType: "ledger_entry",
      entityId: entry.id,
      ...(entry.dealId ? { detail: { dealId: entry.dealId, ...(entry.invoiceId ? { invoiceId: entry.invoiceId } : {}) } } : {}),
    });
  });
}

export interface LedgerMonth {
  month: string; // "2026-07"
  totalMinor: number;
  count: number;
}

/** Ledger view: month rollups + entries for the selected month (PRD §6.7). */
export async function getLedger(orgId: OrgId, month?: string, igAccountId?: string) {
  if (igAccountId !== undefined) await requireIgAccountInOrg(orgId, igAccountId);
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { currencyCode: true, timezone: true },
  });
  if (!org) throw new DomainError("org_not_found", 404);
  const entries = await prisma.ledgerEntry.findMany({
    where: { orgId, deletedAt: null, ...(igAccountId !== undefined ? { igAccountId } : {}) },
    orderBy: { closedAt: "desc" },
    include: {
      thread: { select: { participantHandle: true, igAccount: { select: { platform: true } } } },
      deal: { select: { counterpartyName: true, title: true, agreedAt: true, invoicedAt: true, tdsMinor: true } },
      invoice: { select: { number: true, issuedAt: true, tdsMinor: true } },
      invoicePayment: { select: { tdsMinor: true } },
      igAccount: { select: { handle: true } },
    },
  });

  // Each close-out's org-local month, computed once (zoned-time caches the formatter).
  const keyed = entries.map((e) => ({ ...e, month: zonedMonthKey(e.closedAt, org.timezone) }));
  const byMonth = new Map<string, { totalMinor: number; count: number }>();
  for (const e of keyed) {
    const key = e.month;
    const agg = byMonth.get(key) ?? { totalMinor: 0, count: 0 };
    const amount = minorUnitsToNumber(e.amountMinor);
    if (!Number.isSafeInteger(agg.totalMinor + amount)) {
      throw new Error("ledger_total_exceeds_javascript_safe_integer");
    }
    agg.totalMinor += amount;
    agg.count += 1;
    byMonth.set(key, agg);
  }

  const months: LedgerMonth[] = [...byMonth.entries()]
    .map(([m, v]) => ({ month: m, ...v }))
    .sort((a, b) => a.month.localeCompare(b.month));

  const selected = month ?? zonedMonthKey(new Date(), org.timezone);
  const monthEntries = keyed.filter((e) => e.month === selected);

  const amounts = monthEntries.map((e) => minorUnitsToNumber(e.amountMinor));
  const total = amounts.reduce((sum, amount) => {
    if (!Number.isSafeInteger(sum + amount)) {
      throw new Error("ledger_total_exceeds_javascript_safe_integer");
    }
    return sum + amount;
  }, 0);

  return {
    months,
    selectedMonth: selected,
    timezone: org.timezone,
    currencyCode: org.currencyCode,
    totalMinor: total,
    biggestMinor: amounts.length ? Math.max(...amounts) : 0,
    avgMinor: amounts.length ? Math.round(total / amounts.length) : 0,
    byType: monthEntries.reduce<Record<string, number>>((acc, e) => {
      const next = (acc[e.dealType] ?? 0) + minorUnitsToNumber(e.amountMinor);
      if (!Number.isSafeInteger(next)) throw new Error("ledger_total_exceeds_javascript_safe_integer");
      acc[e.dealType] = next;
      return acc;
    }, {}),
    entries: monthEntries.map(toEntry),
    /** The selected month's five biggest sales (ties: newest first). */
    topDeals: [...monthEntries]
      .sort((a, b) => (a.amountMinor === b.amountMinor ? b.closedAt.getTime() - a.closedAt.getTime() : a.amountMinor > b.amountMinor ? -1 : 1))
      .slice(0, 5)
      .map(toEntry),
  };
}

function toEntry(e: {
  id: string;
  closedAt: Date;
  threadId: string | null;
  igAccountId: string;
  dealId: string | null;
  invoiceId: string | null;
  counterpartyHandle: string;
  thread: { participantHandle: string; igAccount: { platform: string } } | null;
  deal: { counterpartyName: string | null; title: string; agreedAt: Date; invoicedAt: Date | null; tdsMinor: bigint | null } | null;
  invoice: { number: string | null; issuedAt: Date; tdsMinor: bigint | null } | null;
  invoicePayment: { tdsMinor: bigint | null } | null;
  igAccount: { handle: string };
  dealType: DealType;
  amountMinor: bigint;
  currencyCode: string;
  note: string | null;
  tdsMinor: bigint | null;
}) {
  // A payment against an invoice carries its own TDS; one paid straight to the deal, its own too (older entries, the deal's).
  const tds = e.invoicePayment ? e.invoicePayment.tdsMinor : e.invoice ? e.invoice.tdsMinor : e.tdsMinor ?? e.deal?.tdsMinor ?? null;
  // Paid within: from the invoice, else the deal's invoiced or agreed date (as the year report counts it).
  const start = e.invoice?.issuedAt ?? e.deal?.invoicedAt ?? e.deal?.agreedAt ?? null;
  return {
    id: e.id,
    closedAt: e.closedAt,
    // Money from a deal agreed outside DealDock has no conversation; its stored counterparty names it.
    handle: e.thread?.participantHandle ?? e.counterpartyHandle,
    threadId: e.threadId,
    channel: e.thread ? channelOf(e.thread.igAccount.platform) : null,
    dealType: e.dealType,
    amountMinor: minorUnitsToNumber(e.amountMinor),
    currencyCode: e.currencyCode,
    note: e.note,
    igAccountId: e.igAccountId,
    creatorHandle: e.igAccount.handle,
    dealId: e.dealId,
    invoiceId: e.invoiceId,
    counterpartyName: e.deal?.counterpartyName ?? null,
    dealTitle: e.deal?.title ?? null,
    invoiceNumber: e.invoice?.number ?? null,
    tdsMinor: tds === null ? null : minorUnitsToNumber(tds),
    daysToPay: start ? daysBetween(start, e.closedAt) : null,
  };
}

/** Dashboard tile: month-to-date recovered + supporting numbers (PRD §5.2.2). */
export async function getDashboard(orgId: OrgId) {
  const [org, ledger, openHighValue, reviewCount] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: orgId },
      select: { currencyCode: true, locale: true, name: true },
    }),
    getLedger(orgId),
    prisma.thread.findMany({
      where: { orgId, state: "open", hasPendingReview: false, estValueMaxMinor: { not: null } },
      orderBy: { estValueMaxMinor: "desc" },
      take: 3,
      select: {
        id: true,
        participantHandle: true,
        topLabel: true,
        estValueMaxMinor: true,
        lastMessageAt: true,
      },
    }),
    // Conversations, as the review queue lists them, not messages.
    prisma.thread.count({ where: { orgId, hasPendingReview: true } }),
  ]);

  const [year, calendarMonth] = ledger.selectedMonth.split("-").map(Number);
  const previous = new Date(Date.UTC(year!, calendarMonth! - 2, 1));
  const prevMonthKey = `${previous.getUTCFullYear()}-${String(previous.getUTCMonth() + 1).padStart(2, "0")}`;
  const prev = ledger.months.find((m) => m.month === prevMonthKey);

  return {
    org,
    mtdRecoveredMinor: ledger.totalMinor,
    mtdDealCount: ledger.entries.length,
    prevMonthMinor: prev?.totalMinor ?? 0,
    biggestMinor: ledger.biggestMinor,
    avgMinor: ledger.avgMinor,
    needsYou: openHighValue.map((t) => ({
      threadId: t.id,
      handle: t.participantHandle,
      label: t.topLabel,
      estValueMaxMinor: t.estValueMaxMinor === null ? null : Number(t.estValueMaxMinor),
      lastMessageAt: t.lastMessageAt,
    })),
    reviewQueueCount: reviewCount,
  };
}
