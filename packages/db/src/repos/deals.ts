import type { DealStage, Prisma } from "@prisma/client";
import {
  DomainError,
  GST_INVOICE_NUMBER_MAX,
  OPEN_DEAL_STAGES,
  byDealUrgency,
  computeInvoice,
  dealRevenueMinor,
  defaultInvoiceDueAt,
  defaultReceivedMinor,
  dueFromPaymentDays,
  exclusivitiesAgainst,
  invoiceLineDescription,
  invoiceShareMinor,
  isDealOpen,
  isFeatureEnabled,
  normalizeDealTerms,
  planInvoicePayment,
  renewalsDue,
  DELIVERABLE_STATUSES,
  REVIEW_LINK_DAYS,
  BRIEF_ITEM_IDS,
  DISCLOSURE_ITEMS,
  MATCH_REASONS,
  PAYMENT_HINT_DAYS,
  POST_SCAN_MINUTES,
  SUGGESTION_CAPTION_CHARS,
  captionChecks,
  matchPayment,
  matchPost,
  postShortcode,
  type CurrencyCode,
  type PaymentHintDto,
  type PostSuggestionDto,
  type RecentPost,
  deliverableStatus,
  isDelivered,
  reviewAnswerable,
  revisionAfterChanges,
  withStatus,
  type DeliverableStatus,
  type PublicReviewDto,
  type ReviewDecision,
  type ReviewLinkDto,
  type Channel,
  type DealCreateRequest,
  type DealDeliverable,
  type DealDto,
  type DealPaidInput,
  type DealPaidRequest,
  type DealTerms,
  type DealUpdateRequest,
  type ExclusivityNote,
  type InvoiceCreateRequest,
  type InvoiceDto,
  type InvoicePaidRequest,
  type InvoicePaidResponse,
  type InvoiceVoidRequest,
  type RenewalDto,
} from "@dealdock/core";
import { prisma } from "../client";
import type { OrgId } from "../org-id";
import { writeAudit } from "../audit-log";
import { creatorAccountOf, requireIgAccountInOrg, requireSeatInOrg } from "../seat-scope";
import { minorUnitsToNumber, requireMinorUnits } from "../money";
import { isUnsent } from "../sender-context";
import { INVOICE_SELECT, lockIssuerProfile, nextNumberOf, supplierOf, toInvoiceDto, toPaymentDto, type InvoiceRow } from "../invoice-rows";
import { REVIEW_SELECT, toReviewDto } from "../review-rows";

/**
 * Deals: one agreement carried from the conversation to the money
 * (agreed → invoiced → paid, or cancelled). "Overdue" is derived from dueAt,
 * never stored. Each payment records one Revenue (ledger) entry: one per paid
 * invoice (an advance, then the balance), and "Mark paid" records what the
 * paid invoices left.
 */

const DEAL_SELECT = {
  id: true,
  threadId: true,
  igAccountId: true,
  counterpartyHandle: true,
  counterpartyName: true,
  title: true,
  dealType: true,
  amountMinor: true,
  currencyCode: true,
  stage: true,
  terms: true,
  agreedAt: true,
  dueAt: true,
  invoicedAt: true,
  paidAt: true,
  receivedMinor: true,
  tdsMinor: true,
  usageHandledAt: true,
  renewalHandledAt: true,
  cancelReason: true,
  cancelledAt: true,
  idempotencyKey: true,
  createdAt: true,
  updatedAt: true,
  thread: { select: { participantHandle: true, participantName: true, igAccount: { select: { platform: true } } } },
  invoices: { select: INVOICE_SELECT, orderBy: [{ issuedAt: "asc" }, { id: "asc" }] },
  ledgerEntries: { where: { deletedAt: null }, select: { id: true, amountMinor: true, tdsMinor: true, closedAt: true, invoiceId: true, idempotencyKey: true }, orderBy: [{ closedAt: "asc" }, { id: "asc" }] },
  reviews: { select: REVIEW_SELECT, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
} satisfies Prisma.DealSelect;
type DealRow = Prisma.DealGetPayload<{ select: typeof DEAL_SELECT }>;

/** Email threads are email; every other platform shows as Instagram until it has its own channel. */
export function channelOf(platform: string): Channel {
  return platform === "email" ? "email" : "instagram";
}

/** The creator account a thread counts for: a channel inbox's owner (Gmail), else the thread's own account. */
export function creatorAccountId(thread: { igAccountId: string; igAccount: { ownerAccountId: string | null } }): string {
  return thread.igAccount.ownerAccountId ?? thread.igAccountId;
}

/** Threads that count for creator account X: its own and those of the channel inboxes it owns. */
export function threadsOfCreator(igAccountId: string): Prisma.ThreadWhereInput {
  return { OR: [{ igAccountId }, { igAccount: { ownerAccountId: igAccountId } }] };
}

function iso(date: Date | null): string | null {
  return date === null ? null : date.toISOString();
}

function toDealDto(row: DealRow): DealDto {
  return {
    id: row.id,
    threadId: row.threadId,
    igAccountId: row.igAccountId,
    // A conversation's participant stays current as their profile refreshes; the stored party covers deals without one.
    counterpartyHandle: row.thread?.participantHandle ?? row.counterpartyHandle,
    counterpartyName: row.thread?.participantName ?? row.counterpartyName,
    channel: row.thread ? channelOf(row.thread.igAccount.platform) : null,
    title: row.title,
    dealType: row.dealType,
    amountMinor: minorUnitsToNumber(row.amountMinor),
    currencyCode: row.currencyCode,
    stage: row.stage,
    // Stored JSON may predate a field; normalizing fills the gaps.
    terms: normalizeDealTerms(row.terms),
    agreedAt: row.agreedAt.toISOString(),
    dueAt: iso(row.dueAt),
    invoicedAt: iso(row.invoicedAt),
    paidAt: iso(row.paidAt),
    receivedMinor: row.receivedMinor === null ? null : minorUnitsToNumber(row.receivedMinor, "receivedMinor"),
    tdsMinor: row.tdsMinor === null ? null : minorUnitsToNumber(row.tdsMinor, "tdsMinor"),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    invoices: row.invoices.map(toInvoiceDto),
    paidMinor: row.ledgerEntries.reduce((sum, entry) => sum + minorUnitsToNumber(entry.amountMinor), 0),
    payments: directPayments(row).map(({ id, paidAt, receivedMinor, tdsMinor }) => ({ id, paidAt: paidAt.toISOString(), receivedMinor, tdsMinor })),
    usageHandledAt: iso(row.usageHandledAt),
    renewalHandledAt: iso(row.renewalHandledAt),
    cancelReason: row.cancelReason,
    cancelledAt: iso(row.cancelledAt),
    // Brand review (flag brandReview): the approval links, for the deliverables and the reply composer.
    ...(isFeatureEnabled("brandReview") ? { reviews: row.reviews.map(toReviewDto) } : {}),
  };
}

/** What arrived on the deal without an invoice, oldest first, from its Revenue entries: deleting one takes the payment back. */
function directPayments(row: Pick<DealRow, "ledgerEntries">) {
  return row.ledgerEntries.filter((entry) => entry.invoiceId === null).map((entry) => {
    const tdsMinor = entry.tdsMinor === null ? 0 : minorUnitsToNumber(entry.tdsMinor, "tdsMinor");
    // The entry is the gross; an edited one never says less than nothing reached the bank.
    return { id: entry.id, key: entry.idempotencyKey, paidAt: entry.closedAt, receivedMinor: Math.max(0, minorUnitsToNumber(entry.amountMinor) - tdsMinor), tdsMinor: tdsMinor || null };
  });
}

const grossOf = (payments: ReadonlyArray<{ receivedMinor: number; tdsMinor: number | null }>) => payments.reduce((sum, payment) => sum + payment.receivedMinor + (payment.tdsMinor ?? 0), 0);

/** What the deal's paid invoices brought in: their share of the fee, what arrived, and TDS (null when none was recorded). */
function invoicePayments(invoices: InvoiceRow[]) {
  const paid = invoices.filter((invoice) => invoice.status === "paid");
  const sum = (pick: (invoice: InvoiceRow) => bigint | null) => paid.reduce((total, invoice) => total + minorUnitsToNumber(pick(invoice) ?? 0n), 0);
  return {
    subtotalMinor: sum((invoice) => invoice.subtotalMinor),
    receivedMinor: sum((invoice) => invoice.receivedMinor),
    tdsMinor: paid.some((invoice) => invoice.tdsMinor !== null) ? sum((invoice) => invoice.tdsMinor) : null,
  };
}

/** A due date the deal took from this invoice moves to its next open invoice's, or clears; undefined leaves it alone. */
function dueAfter(deal: DealRow, settled: InvoiceRow): Date | null | undefined {
  if (deal.dueAt?.getTime() !== settled.dueAt.getTime()) return undefined;
  const next = deal.invoices
    .filter((invoice) => invoice.status === "issued" && invoice.id !== settled.id)
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())[0];
  return next?.dueAt ?? null;
}

function termsOf(input: unknown, base?: DealTerms): DealTerms {
  try {
    return normalizeDealTerms(input, base);
  } catch {
    throw new DomainError("invalid_deal_terms", 400);
  }
}

function nonNegativeMinor(value: number, field: string): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new DomainError(`${field}_must_be_a_non_negative_safe_integer`, 400);
  return value;
}

/**
 * What paying a deal (or an invoice) records: received defaults to the amount
 * billed less TDS; Revenue is received plus TDS, less any GST/VAT the invoice
 * collected for the government.
 */
export function paymentOf(amountMinor: number, input: DealPaidInput, now: Date, taxMinor = 0) {
  const tdsMinor = input.tdsMinor === undefined ? null : nonNegativeMinor(input.tdsMinor, "tdsMinor");
  const receivedMinor = input.receivedMinor === undefined ? defaultReceivedMinor(amountMinor, tdsMinor) : nonNegativeMinor(input.receivedMinor, "receivedMinor");
  return {
    paidAt: input.paidAt === undefined ? now : new Date(input.paidAt),
    receivedMinor,
    tdsMinor,
    revenueMinor: requireMinorUnits(dealRevenueMinor({ amountMinor, receivedMinor, tdsMinor }) - taxMinor, "revenueMinor"),
  };
}
type Payment = ReturnType<typeof paymentOf>;

const STAGE_MOVES: Record<DealStage, readonly DealStage[]> = {
  agreed: ["invoiced", "cancelled"],
  invoiced: ["agreed", "cancelled"],
  cancelled: ["agreed"],
  paid: [], // paid is entered by markDealPaid and left only when its Revenue entry is deleted
};

/**
 * The stage columns a PATCH writes. Invoicing stamps when payment was asked
 * for and, with no due date yet, dates it from the agreed payment days. Back
 * to agreed clears that stamp, so a reopened deal never reads as invoiced.
 */
export function stageChange(
  deal: { stage: DealStage; dueAt: Date | null },
  to: DealStage | undefined,
  paymentDays: number | null,
  now: Date,
): { stage?: DealStage; invoicedAt?: Date | null; dueAt?: Date } {
  if (to === undefined || to === deal.stage) return {};
  if (!STAGE_MOVES[deal.stage].includes(to)) throw new DomainError("deal_stage_change_not_allowed", 409);
  if (to === "invoiced") {
    const dueAt = deal.dueAt === null && paymentDays !== null ? { dueAt: new Date(dueFromPaymentDays(now, paymentDays)) } : {};
    return { stage: to, invoicedAt: now, ...dueAt };
  }
  return to === "agreed" ? { stage: to, invoicedAt: null } : { stage: to };
}

/**
 * Serialise one deal's writers (stage moves, terms merges, payment) on its
 * row, then read it: a double-submitted "Mark paid" then sees the first one's
 * result instead of racing it.
 */
async function lockDeal(tx: Prisma.TransactionClient, orgId: OrgId, dealId: string): Promise<DealRow> {
  await tx.$queryRaw`SELECT "id" FROM "Deal" WHERE "id" = ${dealId} AND "orgId" = ${orgId} FOR UPDATE`;
  const deal = await tx.deal.findFirst({ where: { id: dealId, orgId, deletedAt: null }, select: DEAL_SELECT });
  if (!deal) throw new DomainError("deal not in org", 404);
  return deal;
}

/** One Revenue entry for a payment on the deal (or one of its invoices), dated when the money arrived. */
async function recordRevenue(
  tx: Prisma.TransactionClient,
  orgId: OrgId,
  seatId: string,
  deal: DealRow,
  payment: Payment,
  idempotencyKey: string,
  invoice?: { id: string; number: string | null },
): Promise<string> {
  const created = await tx.ledgerEntry.createMany({
    data: [{
      orgId,
      threadId: deal.threadId,
      igAccountId: deal.igAccountId,
      counterpartyHandle: deal.counterpartyHandle,
      dealType: deal.dealType,
      amountMinor: payment.revenueMinor,
      currencyCode: deal.currencyCode,
      idempotencyKey,
      note: invoice ? `${deal.title} · ${invoice.number}` : deal.title,
      closedAt: payment.paidAt,
      createdBySeatId: seatId,
      dealId: deal.id,
      invoiceId: invoice?.id ?? null,
      // Always a number on a direct payment, so a deal's total is never read as each part's.
      tdsMinor: invoice ? null : BigInt(payment.tdsMinor ?? 0),
    }],
    skipDuplicates: true,
  });
  // A key (or deal link) already in the ledger must never leave a paid deal without its entry.
  if (created.count === 0) throw new DomainError("deal_idempotency_key_conflict", 409);
  const entry = await tx.ledgerEntry.findUniqueOrThrow({ where: { orgId_idempotencyKey: { orgId, idempotencyKey } }, select: { id: true } });
  await writeAudit(tx, {
    orgId,
    seatId,
    action: "ledger.created",
    entityType: "ledger_entry",
    entityId: entry.id,
    detail: { amountMinor: minorUnitsToNumber(payment.revenueMinor), dealType: deal.dealType, dealId: deal.id, ...(invoice ? { invoiceId: invoice.id } : {}) },
  });
  return entry.id;
}

/** Money can still arrive (core isMoneyOpen): an open deal, or a cancelled one whose invoice was kept open. */
const MONEY_OPEN = { OR: [{ stage: { in: [...OPEN_DEAL_STAGES] } }, { stage: "cancelled", invoices: { some: { status: "issued" } } }] } satisfies Prisma.DealWhereInput;

/** Deals with money still open by urgency (most overdue first), or every deal newest agreed first. Deleted ones never show. */
export async function listDeals(
  orgId: OrgId,
  opts: { status: "open" | "all"; igAccountId?: string; threadId?: string },
): Promise<DealDto[]> {
  if (opts.igAccountId !== undefined) await requireIgAccountInOrg(orgId, opts.igAccountId);
  // shortcut: unpaginated, fine for a creator's hundreds of deals; page it when an org reaches thousands.
  const rows = await prisma.deal.findMany({
    where: {
      orgId,
      deletedAt: null,
      ...(opts.status === "open" ? MONEY_OPEN : {}),
      ...(opts.threadId !== undefined ? { threadId: opts.threadId } : {}),
      ...(opts.igAccountId !== undefined ? { igAccountId: opts.igAccountId } : {}),
    },
    orderBy: [{ agreedAt: "desc" }, { id: "desc" }],
    select: DEAL_SELECT,
  });
  const deals = rows.map(toDealDto);
  return opts.status === "open" ? deals.sort(byDealUrgency) : deals;
}

/** One live deal, or null when it isn't this org's or was deleted. */
export async function getDeal(orgId: OrgId, dealId: string): Promise<DealDto | null> {
  const deal = await prisma.deal.findFirst({ where: { id: dealId, orgId, deletedAt: null }, select: DEAL_SELECT });
  return deal ? toDealDto(deal) : null;
}

/**
 * A conversation as deal work reads it (term suggestions, recap and payment
 * drafts): the last messages drafting reads too, oldest first, each with when
 * it was sent so "by Friday" counts from then, and the org's time zone for
 * calendar days. Null when the thread isn't this org's.
 */
export async function getDealConversation(orgId: OrgId, threadId: string) {
  const thread = await prisma.thread.findFirst({
    where: { id: threadId, orgId },
    select: {
      igAccountId: true,
      participantHandle: true,
      igAccount: { select: { org: { select: { timezone: true } } } },
      messages: {
        where: { orgId },
        orderBy: [{ sentAt: "desc" }, { id: "desc" }],
        take: 12, // getDraftThreadContext's window
        select: { direction: true, contentType: true, text: true, transcript: true, sentAt: true, raw: true },
      },
    },
  });
  if (!thread) return null;
  return {
    igAccountId: thread.igAccountId,
    participantHandle: thread.participantHandle,
    timezone: thread.igAccount.org.timezone,
    threadHistory: thread.messages.reverse().filter((message) => !isUnsent(message)).map(({ raw: _raw, ...message }) => ({ ...message, sentAt: message.sentAt.toISOString() })),
  };
}

/**
 * Who a new deal is with and which creator it counts for: its conversation's
 * participant and creator, or, for a deal agreed outside DealDock, the named
 * creator account (never an email inbox) and counterparty.
 */
async function dealParty(tx: Prisma.TransactionClient, orgId: OrgId, input: DealCreateRequest) {
  // Branch explicitly: Prisma reads `{ id: undefined }` as no filter, which would match any row.
  if (input.threadId !== undefined) {
    const thread = await tx.thread.findFirst({
      where: { id: input.threadId, orgId },
      select: { id: true, igAccountId: true, participantHandle: true, participantName: true, igAccount: { select: { ownerAccountId: true } } },
    });
    if (!thread) throw new DomainError("thread not in org", 404);
    return { threadId: thread.id, igAccountId: creatorAccountId(thread), counterpartyHandle: thread.participantHandle, counterpartyName: thread.participantName };
  }
  const counterpartyHandle = input.counterpartyHandle?.trim();
  if (input.igAccountId === undefined) throw new DomainError("ig_account_required", 400);
  if (!counterpartyHandle) throw new DomainError("counterparty_required", 400);
  const account = await tx.igAccount.findFirst({ where: { id: input.igAccountId, orgId }, select: { id: true, platform: true, ownerAccountId: true } });
  if (!account) throw new DomainError("ig_account_not_in_org", 404);
  // A creator account: Instagram, or the Gmail inbox of a creator with no Instagram at all (connectEmailAccount).
  // An inbox that lost its owner while the workspace has Instagram is no one's.
  const creator = account.ownerAccountId === null
    && (account.platform !== "email" || (await tx.igAccount.count({ where: { orgId, platform: "instagram" } })) === 0);
  if (!creator) throw new DomainError("creator_account_required", 400);
  return { threadId: null, igAccountId: account.id, counterpartyHandle, counterpartyName: input.counterpartyName?.trim() || null };
}

/**
 * Record a deal from a conversation, or one agreed outside DealDock (no
 * thread); `paid` records the money at once (the old "Record a sale").
 * Recording closes its thread, if any, exactly like closeDeal.
 */
export async function createDeal(orgId: OrgId, input: DealCreateRequest & { seatId: string }): Promise<DealDto> {
  await requireSeatInOrg(orgId, input.seatId);
  const amountMinor = requireMinorUnits(input.amountMinor);
  if (!input.idempotencyKey.trim()) throw new DomainError("idempotency_key_required", 400);
  const terms = termsOf(input.terms);
  const payment = input.paid ? paymentOf(input.amountMinor, input.paid, new Date()) : null;
  return prisma.$transaction(async (tx) => {
    const [party, org] = await Promise.all([
      dealParty(tx, orgId, input),
      tx.organization.findUnique({ where: { id: orgId }, select: { currencyCode: true } }),
    ]);
    if (!org) throw new DomainError("org_not_found", 404);

    // Same idempotency as closeDeal: a retry is a no-op that returns the same deal.
    const created = await tx.deal.createMany({
      data: [{
        orgId,
        ...party,
        title: input.title,
        dealType: input.dealType,
        amountMinor,
        currencyCode: org.currencyCode, // frozen at write time (ADR-9)
        terms: terms as unknown as Prisma.InputJsonValue,
        dueAt: input.dueAt ? new Date(input.dueAt) : null,
        idempotencyKey: input.idempotencyKey,
        createdBySeatId: input.seatId,
        ...(payment
          ? { stage: "paid" as const, paidAt: payment.paidAt, receivedMinor: BigInt(payment.receivedMinor), tdsMinor: payment.tdsMinor === null ? null : BigInt(payment.tdsMinor) }
          : {}),
      }],
      skipDuplicates: true,
    });
    const deal = await tx.deal.findUniqueOrThrow({
      where: { orgId_idempotencyKey: { orgId, idempotencyKey: input.idempotencyKey } },
      select: DEAL_SELECT,
    });
    if (created.count === 0) {
      if (
        deal.threadId !== party.threadId ||
        deal.igAccountId !== party.igAccountId ||
        deal.title !== input.title ||
        deal.dealType !== input.dealType ||
        deal.amountMinor !== amountMinor
      ) {
        throw new DomainError("deal_idempotency_key_conflict", 409);
      }
      return toDealDto(deal);
    }

    if (party.threadId !== null) await tx.thread.update({ where: { id: party.threadId }, data: { state: "closed", waitingSince: null } });
    await writeAudit(tx, {
      orgId,
      seatId: input.seatId,
      action: "deal.created",
      entityType: "deal",
      entityId: deal.id,
      detail: { amountMinor: input.amountMinor, dealType: input.dealType, stage: deal.stage },
    });
    // Recording the sale a payment tool reported in this conversation handles that payment.
    if (input.leadEventId && party.threadId !== null) {
      await tx.leadEvent.updateMany({ where: { id: input.leadEventId, orgId, threadId: party.threadId, handledAt: null }, data: { handledAt: new Date() } });
    }
    if (!payment) return toDealDto(deal);
    await recordRevenue(tx, orgId, input.seatId, deal, payment, `${input.idempotencyKey}:paid`);
    // Read back with its Revenue entry (paidMinor), as a retry will see it.
    return toDealDto(await tx.deal.findUniqueOrThrow({ where: { id: deal.id }, select: DEAL_SELECT }));
  });
}

/**
 * Edit a deal. Amount and type change only while it is open (an edit form
 * resending the same values is fine); terms merge into the stored ones. Stage
 * moves agreed ↔ invoiced, open → cancelled and cancelled → agreed; paid goes
 * through markDealPaid.
 */
export async function updateDeal(orgId: OrgId, dealId: string, seatId: string, input: DealUpdateRequest): Promise<DealDto> {
  await requireSeatInOrg(orgId, seatId);
  const amountMinor = input.amountMinor === undefined ? undefined : requireMinorUnits(input.amountMinor);
  return prisma.$transaction(async (tx) => {
    const deal = await lockDeal(tx, orgId, dealId);

    const current = normalizeDealTerms(deal.terms);
    const terms = input.terms === undefined ? undefined : termsOf(input.terms, current);
    const dueAt = input.dueAt === undefined ? deal.dueAt : input.dueAt === null ? null : new Date(input.dueAt);
    const now = new Date();
    const stage = stageChange({ stage: deal.stage, dueAt }, input.stage, (terms ?? current).paymentDays, now);
    // A private reason goes with cancelling and nothing else; reopening clears it.
    if (input.cancelReason !== undefined && input.stage !== "cancelled") throw new DomainError("cancel_reason_needs_cancelled_stage", 400);
    const cancelReason = input.cancelReason === undefined ? undefined : cleanReason(input.cancelReason);
    const cancelling = stage.stage === "cancelled";
    const reopening = deal.stage === "cancelled" && stage.stage !== undefined && stage.stage !== "cancelled";
    const moneyChanged = (amountMinor !== undefined && amountMinor !== deal.amountMinor) || (input.dealType !== undefined && input.dealType !== deal.dealType);
    if (moneyChanged && !isDealOpen({ stage: stage.stage ?? deal.stage })) throw new DomainError("deal_not_open", 409);
    // Invoices bill shares of this fee: void them before changing it.
    if (amountMinor !== undefined && amountMinor !== deal.amountMinor && deal.invoices.some((invoice) => invoice.status !== "void")) {
      throw new DomainError("deal_has_invoices", 409);
    }
    // What has already arrived can't be more than the fee.
    if (amountMinor !== undefined && amountMinor !== deal.amountMinor && amountMinor < grossOf(directPayments(deal))) throw new DomainError("deal_amount_below_paid", 409);
    // A cancelled deal must not leave an unpaid invoice standing by accident: the person says to keep it, or voids it first.
    if (input.keepInvoices !== undefined && input.stage !== "cancelled") throw new DomainError("keep_invoices_needs_cancelled_stage", 400);
    const openInvoices = deal.invoices.filter((invoice) => invoice.status === "issued").length;
    if (cancelling && openInvoices > 0 && !input.keepInvoices) throw new DomainError("void_invoices_first", 409);

    const updated = await tx.deal.update({
      where: { id: deal.id },
      data: {
        title: input.title,
        dealType: input.dealType,
        amountMinor,
        ...(terms ? { terms: terms as unknown as Prisma.InputJsonValue } : {}),
        ...(input.dueAt !== undefined ? { dueAt } : {}),
        ...stage,
        ...(cancelling ? { cancelledAt: now, cancelReason: cancelReason ?? null } : {}),
        ...(!cancelling && cancelReason !== undefined && deal.stage === "cancelled" ? { cancelReason } : {}),
        ...(reopening ? { cancelledAt: null, cancelReason: null } : {}),
      },
      select: DEAL_SELECT,
    });
    await writeAudit(tx, {
      orgId,
      seatId,
      action: cancelling ? "deal.cancelled" : "deal.updated",
      entityType: "deal",
      entityId: deal.id,
      detail: cancelling ? { from: deal.stage, ...(cancelReason ? { reason: cancelReason } : {}), ...(openInvoices > 0 ? { keptInvoices: openInvoices } : {}) } : { fields: Object.keys(input), from: deal.stage, to: updated.stage },
    });
    return toDealDto(updated);
  });
}

/**
 * Record the money for an open deal: stage paid plus a Revenue entry for what
 * its paid invoices and earlier payments left (all of it without either). A
 * deal with an unpaid invoice is paid through that invoice. With `close`
 * false and less than that arriving (an advance), the money is recorded and
 * the deal stays open. A retry of the same request returns the deal.
 */
export async function markDealPaid(orgId: OrgId, dealId: string, seatId: string, input: DealPaidRequest): Promise<DealDto> {
  await requireSeatInOrg(orgId, seatId);
  if (!input.idempotencyKey.trim()) throw new DomainError("idempotency_key_required", 400);
  return prisma.$transaction(async (tx) => {
    const deal = await lockDeal(tx, orgId, dealId);

    // Per request, so a deal reopened by deleting its payment can be paid again.
    const ledgerKey = `${deal.idempotencyKey}:paid:${input.idempotencyKey}`;
    const recorded = directPayments(deal);
    // A part payment sent twice is still one payment.
    if (input.close === false && recorded.some((payment) => payment.key === ledgerKey)) return toDealDto(deal);
    if (deal.stage === "paid") {
      const entry = await tx.ledgerEntry.findFirst({ where: { orgId, dealId: deal.id, idempotencyKey: ledgerKey }, select: { id: true } });
      if (!entry) throw new DomainError("deal_already_paid", 409);
    } else if (deal.invoices.some((invoice) => invoice.status === "issued")) {
      throw new DomainError("deal_has_open_invoices", 409);
    }
    const invoiced = invoicePayments(deal.invoices);
    // A retry is measured against the stored payment date, so a defaulted paidAt matches.
    const earlier = recorded.filter((payment) => payment.key !== ledgerKey);
    const remainingMinor = Math.max(0, minorUnitsToNumber(deal.amountMinor) - invoiced.subtotalMinor - grossOf(earlier));
    const payment = paymentOf(remainingMinor, input, deal.paidAt ?? new Date());
    if (input.close === false && deal.stage !== "paid" && payment.revenueMinor < remainingMinor) {
      if (!isDealOpen(deal)) throw new DomainError("deal_not_open", 409);
      await recordRevenue(tx, orgId, seatId, deal, payment, ledgerKey);
      const open = await tx.deal.update({ where: { id: deal.id }, data: { updatedAt: new Date() }, select: DEAL_SELECT });
      await writeAudit(tx, {
        orgId,
        seatId,
        action: "deal.part_paid",
        entityType: "deal",
        entityId: deal.id,
        detail: { receivedMinor: payment.receivedMinor, tdsMinor: payment.tdsMinor, revenueMinor: minorUnitsToNumber(payment.revenueMinor), leftMinor: remainingMinor - minorUnitsToNumber(payment.revenueMinor) },
      });
      return toDealDto(open);
    }
    // The deal's totals include what its paid invoices and earlier payments brought in.
    const anyTds = invoiced.tdsMinor !== null || payment.tdsMinor !== null || earlier.some((part) => part.tdsMinor !== null);
    const values = {
      paidAt: payment.paidAt,
      receivedMinor: BigInt(invoiced.receivedMinor + earlier.reduce((sum, part) => sum + part.receivedMinor, 0) + payment.receivedMinor),
      tdsMinor: anyTds ? BigInt((invoiced.tdsMinor ?? 0) + earlier.reduce((sum, part) => sum + (part.tdsMinor ?? 0), 0) + (payment.tdsMinor ?? 0)) : null,
    };
    if (deal.stage === "paid") {
      if (deal.paidAt?.getTime() !== values.paidAt.getTime() || deal.receivedMinor !== values.receivedMinor || deal.tdsMinor !== values.tdsMinor) {
        throw new DomainError("deal_idempotency_key_conflict", 409);
      }
      return toDealDto(deal);
    }
    if (!isDealOpen(deal)) throw new DomainError("deal_not_open", 409);

    // The Revenue entry first, so the paid deal reads back with it (paidMinor).
    await recordRevenue(tx, orgId, seatId, deal, payment, ledgerKey);
    const paid = await tx.deal.update({ where: { id: deal.id }, data: { stage: "paid", ...values }, select: DEAL_SELECT });
    await writeAudit(tx, {
      orgId,
      seatId,
      action: "deal.paid",
      entityType: "deal",
      entityId: deal.id,
      detail: { receivedMinor: payment.receivedMinor, tdsMinor: payment.tdsMinor, revenueMinor: minorUnitsToNumber(payment.revenueMinor) },
    });
    return toDealDto(paid);
  });
}

/** Today's usage-rights reminder dealt with (renewed, stopped or dismissed), or brought back with `handled` false. */
export async function setUsageHandled(orgId: OrgId, dealId: string, seatId: string, handled: boolean): Promise<DealDto> {
  await requireSeatInOrg(orgId, seatId);
  return prisma.$transaction(async (tx) => {
    const deal = await lockDeal(tx, orgId, dealId);
    const updated = await tx.deal.update({ where: { id: deal.id }, data: { usageHandledAt: handled ? new Date() : null }, select: DEAL_SELECT });
    await writeAudit(tx, { orgId, seatId, action: "deal.updated", entityType: "deal", entityId: deal.id, detail: { fields: ["usageHandledAt"], handled } });
    return toDealDto(updated);
  });
}

/**
 * The renewal prompt for a paid deal dealt with: "Not now", or the pitch copied
 * to send from Instagram or email. A pitch sent through DealDock marks it in
 * persistSendIntent instead. Doing it twice changes nothing.
 */
export async function handleRenewal(orgId: OrgId, dealId: string, seatId: string, how: "not_now" | "copied"): Promise<DealDto> {
  await requireSeatInOrg(orgId, seatId);
  return prisma.$transaction(async (tx) => {
    const deal = await lockDeal(tx, orgId, dealId);
    if (deal.stage !== "paid") throw new DomainError("deal_not_paid", 409);
    if (deal.renewalHandledAt) return toDealDto(deal);
    const updated = await tx.deal.update({ where: { id: deal.id }, data: { renewalHandledAt: new Date() }, select: DEAL_SELECT });
    await writeAudit(tx, { orgId, seatId, action: how === "copied" ? "deal.renewal_copied" : "deal.renewal_dismissed", entityType: "deal", entityId: deal.id });
    return toDealDto(updated);
  });
}

/** Brands to pitch again (core renewalsDue) on the org's calendar, one creator's with igAccountId. */
export async function listRenewals(orgId: OrgId, opts: { now?: Date; igAccountId?: string } = {}): Promise<RenewalDto[]> {
  const [deals, org] = await Promise.all([
    listDeals(orgId, { status: "all", igAccountId: opts.igAccountId }),
    prisma.organization.findUnique({ where: { id: orgId }, select: { timezone: true } }),
  ]);
  if (!org) throw new DomainError("org_not_found", 404);
  return renewalsDue(deals, opts.now ?? new Date(), org.timezone).map(({ deal, festive }) => ({ deal, festive }));
}

/**
 * One deliverable's post and results, merged into the stored terms under the
 * deal's lock (a fetch from Instagram, while the creator may be editing
 * another deliverable). 404 when the deliverable isn't on the deal.
 */
export async function updateDeliverable(
  orgId: OrgId,
  dealId: string,
  seatId: string,
  deliverableId: string,
  patch: Partial<Pick<DealDeliverable, "postUrl" | "postedAt" | "metrics" | "metricsAt" | "status" | "done" | "draftDueAt" | "goLiveAt" | "revisionsUsed" | "approvedVia" | "approvedAt" | "checked">>,
): Promise<DealDto> {
  await requireSeatInOrg(orgId, seatId);
  return prisma.$transaction(async (tx) => {
    const deal = await lockDeal(tx, orgId, dealId);
    const current = normalizeDealTerms(deal.terms);
    if (!current.deliverables.some((item) => item.id === deliverableId)) throw new DomainError("deliverable not on deal", 404);
    const terms = termsOf({ deliverables: current.deliverables.map((item) => (item.id === deliverableId ? { ...item, ...patch } : item)) }, current);
    const updated = await tx.deal.update({ where: { id: deal.id }, data: { terms: terms as unknown as Prisma.InputJsonValue }, select: DEAL_SELECT });
    // What History says about the piece: its name, and where it went when the status moved.
    const item = current.deliverables.find((entry) => entry.id === deliverableId)!;
    await writeAudit(tx, {
      orgId,
      seatId,
      action: "deal.updated",
      entityType: "deal",
      entityId: deal.id,
      detail: { fields: ["terms.deliverables"], deliverableId, label: item.label, ...(patch.status ? { status: patch.status } : {}), ...(patch.approvedVia ? { approvedVia: patch.approvedVia } : {}) },
    });
    return toDealDto(updated);
  });
}

/**
 * Exclusivities a conversation with `counterpartyHandle` could break: those
 * still running on the same creator account's other deals (an email inbox
 * counts as its creator). Never another creator's.
 */
export async function listActiveExclusivities(orgId: OrgId, accountId: string, counterpartyHandle: string, now = new Date()): Promise<ExclusivityNote[]> {
  const igAccountId = await creatorAccountOf(orgId, accountId);
  return exclusivitiesAgainst(await dealsWithTerms(orgId, igAccountId), { igAccountId, counterpartyHandle }, now);
}

/** The live deals an exclusivity can come from, for core exclusivitiesAgainst: one creator's, or every creator's. */
export async function dealsWithTerms(orgId: OrgId, igAccountId?: string) {
  // shortcut: reads live deals and filters in memory; move the end date into a column if a creator reaches thousands of deals.
  const rows = await prisma.deal.findMany({
    where: { orgId, ...(igAccountId === undefined ? {} : { igAccountId }), deletedAt: null, stage: { not: "cancelled" } },
    select: { id: true, threadId: true, igAccountId: true, counterpartyHandle: true, counterpartyName: true, stage: true, terms: true, thread: { select: { participantHandle: true, participantName: true } } },
  });
  return rows.flatMap((row) => {
    try {
      return [{
        ...row,
        counterpartyHandle: row.thread?.participantHandle ?? row.counterpartyHandle,
        counterpartyName: row.thread?.participantName ?? row.counterpartyName,
        terms: normalizeDealTerms(row.terms),
      }];
    } catch {
      return []; // A deal whose stored terms no longer validate can't hold an exclusivity.
    }
  });
}

/** SYSTEM CONTEXT: the terms of the deal an invoice belongs to, for the PDF's proof of delivery. The caller already authorised the invoice. */
export async function getInvoiceDealTerms(invoiceId: string): Promise<DealTerms | null> {
  const row = await prisma.invoice.findFirst({ where: { id: invoiceId }, select: { deal: { select: { terms: true } } } });
  if (!row) return null;
  try {
    return normalizeDealTerms(row.deal.terms);
  } catch {
    return null;
  }
}

/** Soft delete; the deal's Revenue entries go with it, as deleteLedgerEntry would. Its invoices stay, unread, with their numbers used. */
export async function deleteDeal(orgId: OrgId, dealId: string, seatId: string) {
  await requireSeatInOrg(orgId, seatId);
  await prisma.$transaction(async (tx) => {
    const deal = await lockDeal(tx, orgId, dealId);
    const now = new Date();
    await tx.deal.update({ where: { id: deal.id }, data: { deletedAt: now } });
    await writeAudit(tx, { orgId, seatId, action: "deal.deleted", entityType: "deal", entityId: deal.id });
    const entries = await tx.ledgerEntry.findMany({ where: { orgId, dealId: deal.id, deletedAt: null }, select: { id: true } });
    for (const entry of entries) {
      await tx.ledgerEntry.update({ where: { id: entry.id }, data: { deletedAt: now } });
      await writeAudit(tx, { orgId, seatId, action: "ledger.deleted", entityType: "ledger_entry", entityId: entry.id, detail: { dealId: deal.id } });
    }
  });
}

/**
 * Issue an invoice for (part of) a deal: numbered from the issuer's billing
 * profile (the creator account's own on Roster, else the workspace's) while
 * that profile is locked, taxed by core's rules and frozen as printed. An
 * agreed deal becomes invoiced and takes the invoice's due date when it has
 * none.
 */
export async function createInvoice(orgId: OrgId, dealId: string, seatId: string, input: InvoiceCreateRequest): Promise<InvoiceDto> {
  await requireSeatInOrg(orgId, seatId);
  if (input.draft) return createDraftInvoice(orgId, dealId, seatId, input);
  return prisma.$transaction(async (tx) => {
    const deal = await lockDeal(tx, orgId, dealId);
    if (!isDealOpen(deal)) throw new DomainError("deal_not_open", 409);
    const terms = normalizeDealTerms(deal.terms);
    const invoicedMinor = deal.invoices
      .filter((invoice) => invoice.status !== "void")
      .reduce((sum, invoice) => sum + minorUnitsToNumber(invoice.subtotalMinor), 0);
    const baseMinor = invoiceShareMinor(input.kind, { amountMinor: minorUnitsToNumber(deal.amountMinor), advancePercent: terms.advancePercent }, invoicedMinor + grossOf(directPayments(deal)));

    const [profile, org] = await Promise.all([
      lockIssuerProfile(tx, orgId, deal.igAccountId),
      tx.organization.findUniqueOrThrow({ where: { id: orgId }, select: { timezone: true, locale: true } }),
    ]);
    const now = new Date();
    const next = nextNumberOf(profile, org.timezone, now);
    if (profile.country === "IN" && next.number.length > GST_INVOICE_NUMBER_MAX) throw new DomainError("invoice_number_too_long", 409);
    const supplier = supplierOf(profile, org);
    const computed = computeInvoice({ baseMinor, description: invoiceLineDescription(input.kind, deal.title, terms.advancePercent), supplier, billTo: input.billTo });
    // A due date the deal took from an earlier invoice (an advance) is that invoice's, not the deal's.
    const borrowed = deal.invoices.some((invoice) => invoice.status !== "void" && invoice.dueAt.getTime() === deal.dueAt?.getTime());
    const dueAt = new Date(input.dueAt ?? defaultInvoiceDueAt(input.kind, { dueAt: borrowed ? null : iso(deal.dueAt), paymentDays: terms.paymentDays }, now));

    await tx.billingProfile.update({ where: { id: profile.id }, data: { numberYear: next.year, nextNumber: next.sequence + 1 } });
    const json = (value: unknown) => value as Prisma.InputJsonValue;
    let invoice: InvoiceRow;
    try {
      invoice = await tx.invoice.create({
        data: {
          orgId,
          dealId: deal.id,
          kind: input.kind,
          number: next.number,
          issuedAt: now,
          dueAt,
          currencyCode: deal.currencyCode,
          supplier: json(supplier),
          billTo: json(input.billTo),
          lines: json(computed.lines),
          taxes: json(computed.taxes),
          subtotalMinor: BigInt(computed.subtotalMinor),
          taxMinor: BigInt(computed.taxMinor),
          totalMinor: BigInt(computed.totalMinor),
          supplyType: computed.supplyType,
          placeOfSupply: computed.placeOfSupply,
          notes: input.notes ?? null,
          createdBySeatId: seatId,
        },
        select: INVOICE_SELECT,
      });
    } catch (err) {
      // Only an edited prefix or country can land on a number already issued.
      if ((err as { code?: string }).code === "P2002") throw new DomainError("invoice_number_conflict", 409);
      throw err;
    }

    if (deal.stage === "agreed" || deal.dueAt === null) {
      await tx.deal.update({
        where: { id: deal.id },
        data: { ...(deal.stage === "agreed" ? { stage: "invoiced" as const, invoicedAt: now } : {}), ...(deal.dueAt === null ? { dueAt } : {}) },
      });
    }
    await writeAudit(tx, {
      orgId,
      seatId,
      action: "invoice.created",
      entityType: "invoice",
      entityId: invoice.id,
      detail: { dealId: deal.id, number: invoice.number, kind: input.kind, totalMinor: computed.totalMinor },
    });
    return toInvoiceDto(invoice);
  });
}

/**
 * Save an invoice as a draft: priced and addressed like an issued one, but with no number, so a draft
 * thrown away leaves no gap in the series. The deal stays as it is until the draft is issued.
 */
async function createDraftInvoice(orgId: OrgId, dealId: string, seatId: string, input: InvoiceCreateRequest): Promise<InvoiceDto> {
  return prisma.$transaction(async (tx) => {
    const deal = await lockDeal(tx, orgId, dealId);
    if (!isDealOpen(deal)) throw new DomainError("deal_not_open", 409);
    const terms = normalizeDealTerms(deal.terms);
    const invoicedMinor = deal.invoices
      .filter((invoice) => invoice.status !== "void")
      .reduce((sum, invoice) => sum + minorUnitsToNumber(invoice.subtotalMinor), 0);
    const baseMinor = invoiceShareMinor(input.kind, { amountMinor: minorUnitsToNumber(deal.amountMinor), advancePercent: terms.advancePercent }, invoicedMinor + grossOf(directPayments(deal)));
    const [profile, org] = await Promise.all([
      lockIssuerProfile(tx, orgId, deal.igAccountId),
      tx.organization.findUniqueOrThrow({ where: { id: orgId }, select: { timezone: true, locale: true } }),
    ]);
    const now = new Date();
    const supplier = supplierOf(profile, org);
    const computed = computeInvoice({ baseMinor, description: invoiceLineDescription(input.kind, deal.title, terms.advancePercent), supplier, billTo: input.billTo });
    const borrowed = deal.invoices.some((invoice) => invoice.status !== "void" && invoice.dueAt.getTime() === deal.dueAt?.getTime());
    const dueAt = new Date(input.dueAt ?? defaultInvoiceDueAt(input.kind, { dueAt: borrowed ? null : iso(deal.dueAt), paymentDays: terms.paymentDays }, now));
    const json = (value: unknown) => value as Prisma.InputJsonValue;
    const invoice = await tx.invoice.create({
      data: {
        orgId,
        dealId: deal.id,
        kind: input.kind,
        number: null,
        status: "draft",
        issuedAt: now,
        dueAt,
        currencyCode: deal.currencyCode,
        supplier: json(supplier),
        billTo: json(input.billTo),
        lines: json(computed.lines),
        taxes: json(computed.taxes),
        subtotalMinor: BigInt(computed.subtotalMinor),
        taxMinor: BigInt(computed.taxMinor),
        totalMinor: BigInt(computed.totalMinor),
        supplyType: computed.supplyType,
        placeOfSupply: computed.placeOfSupply,
        notes: input.notes ?? null,
        createdBySeatId: seatId,
      },
      select: INVOICE_SELECT,
    });
    await writeAudit(tx, { orgId, seatId, action: "invoice.drafted", entityType: "invoice", entityId: invoice.id, detail: { dealId: deal.id, kind: input.kind, totalMinor: computed.totalMinor } });
    return toInvoiceDto(invoice);
  });
}

/**
 * Issue a draft: it takes the next number at this moment (so numbers follow the order drafts are
 * issued in), and its deal becomes invoiced. 409 not_draft for anything else.
 */
export async function issueInvoice(orgId: OrgId, invoiceId: string, seatId: string): Promise<InvoiceDto> {
  await requireSeatInOrg(orgId, seatId);
  return prisma.$transaction(async (tx) => {
    const { deal, invoice } = await lockInvoice(tx, orgId, invoiceId);
    if (invoice.status !== "draft") throw new DomainError("not_draft", 409);
    if (!isDealOpen(deal)) throw new DomainError("deal_not_open", 409);
    const [profile, org] = await Promise.all([
      lockIssuerProfile(tx, orgId, deal.igAccountId),
      tx.organization.findUniqueOrThrow({ where: { id: orgId }, select: { timezone: true } }),
    ]);
    const now = new Date();
    const next = nextNumberOf(profile, org.timezone, now);
    if (profile.country === "IN" && next.number.length > GST_INVOICE_NUMBER_MAX) throw new DomainError("invoice_number_too_long", 409);
    await tx.billingProfile.update({ where: { id: profile.id }, data: { numberYear: next.year, nextNumber: next.sequence + 1 } });
    let issued: InvoiceRow;
    try {
      issued = await tx.invoice.update({ where: { id: invoice.id }, data: { status: "issued", number: next.number, issuedAt: now }, select: INVOICE_SELECT });
    } catch (err) {
      if ((err as { code?: string }).code === "P2002") throw new DomainError("invoice_number_conflict", 409);
      throw err;
    }
    if (deal.stage === "agreed" || deal.dueAt === null) {
      await tx.deal.update({
        where: { id: deal.id },
        data: { ...(deal.stage === "agreed" ? { stage: "invoiced" as const, invoicedAt: now } : {}), ...(deal.dueAt === null ? { dueAt: invoice.dueAt } : {}) },
      });
    }
    await writeAudit(tx, { orgId, seatId, action: "invoice.issued", entityType: "invoice", entityId: invoice.id, detail: { dealId: deal.id, number: next.number, totalMinor: minorUnitsToNumber(invoice.totalMinor) } });
    return toInvoiceDto(issued);
  });
}

/** Throw away a draft. It never had a number, so nothing is skipped. 409 not_draft for anything else. */
export async function deleteDraftInvoice(orgId: OrgId, invoiceId: string, seatId: string): Promise<void> {
  await requireSeatInOrg(orgId, seatId);
  await prisma.$transaction(async (tx) => {
    const { deal, invoice } = await lockInvoice(tx, orgId, invoiceId);
    if (invoice.status !== "draft") throw new DomainError("not_draft", 409);
    await tx.invoice.delete({ where: { id: invoice.id } });
    await writeAudit(tx, { orgId, seatId, action: "invoice.draft_deleted", entityType: "invoice", entityId: invoice.id, detail: { dealId: deal.id } });
  });
}

/** Mark as sent: the creator sent the invoice themselves. Records when, once. 409 not_issued unless issued. */
export async function markInvoiceSent(orgId: OrgId, invoiceId: string, seatId: string): Promise<InvoiceDto> {
  await requireSeatInOrg(orgId, seatId);
  return prisma.$transaction(async (tx) => {
    const { deal, invoice } = await lockInvoice(tx, orgId, invoiceId);
    if (invoice.status !== "issued") throw new DomainError("not_issued", 409);
    if (invoice.sentAt) return toInvoiceDto(invoice);
    const sent = await tx.invoice.update({ where: { id: invoice.id }, data: { sentAt: new Date() }, select: INVOICE_SELECT });
    await writeAudit(tx, { orgId, seatId, action: "invoice.sent", entityType: "invoice", entityId: invoice.id, detail: { dealId: deal.id, number: invoice.number } });
    return toInvoiceDto(sent);
  });
}

/**
 * The invoice's private page (flag invoiceLinks): on with `token` (an existing link is kept), off with null, which ends
 * the old address for good. Only an issued or paid invoice gets one: 409 not_issued. Nothing is sent.
 */
export async function setInvoiceLink(orgId: OrgId, invoiceId: string, seatId: string, token: string | null): Promise<InvoiceDto> {
  await requireSeatInOrg(orgId, seatId);
  return prisma.$transaction(async (tx) => {
    const { deal, invoice } = await lockInvoice(tx, orgId, invoiceId);
    if (token !== null && invoice.status !== "issued" && invoice.status !== "paid") throw new DomainError("not_issued", 409);
    if ((token !== null) === (invoice.linkToken !== null)) return toInvoiceDto(invoice);
    const saved = await tx.invoice.update({ where: { id: invoice.id }, data: { linkToken: token }, select: INVOICE_SELECT });
    // The token itself is a capability: it never enters the audit log.
    await writeAudit(tx, { orgId, seatId, action: token === null ? "invoice.link_turned_off" : "invoice.link_created", entityType: "invoice", entityId: invoice.id, detail: { dealId: deal.id, number: invoice.number } });
    return toInvoiceDto(saved);
  });
}

/** The invoice and its deal, locked; the deal must still be live. */
async function lockInvoice(tx: Prisma.TransactionClient, orgId: OrgId, invoiceId: string) {
  const found = await tx.invoice.findFirst({ where: { id: invoiceId, orgId }, select: { dealId: true } });
  if (!found) throw new DomainError("invoice not in org", 404);
  const deal = await lockDeal(tx, orgId, found.dealId);
  return { deal, invoice: deal.invoices.find((invoice) => invoice.id === invoiceId)! };
}

/** A private reason (void or cancel): trimmed, at most 300 characters, null when blank. */
export function cleanReason(value: string | null | undefined): string | null {
  const reason = value?.trim() ?? "";
  if (reason.length > 300) throw new DomainError("reason_too_long", 400);
  return reason || null;
}

/**
 * Withdraw an unpaid invoice, with an optional private reason. Its number stays used; a due date the
 * deal took from it moves on. Voiding twice is a no-op. An invoice with a part payment is undone first.
 */
export async function voidInvoice(orgId: OrgId, invoiceId: string, seatId: string, input: InvoiceVoidRequest = {}): Promise<InvoiceDto> {
  await requireSeatInOrg(orgId, seatId);
  const reason = cleanReason(input.reason);
  return prisma.$transaction(async (tx) => {
    const { deal, invoice } = await lockInvoice(tx, orgId, invoiceId);
    if (invoice.status === "void") return toInvoiceDto(invoice);
    // A draft has no number yet: it is deleted, not voided.
    if (invoice.status === "draft") throw new DomainError("not_issued", 409);
    // A paid invoice's money stands until its Revenue entry is deleted.
    if (invoice.status === "paid") throw new DomainError("invoice_already_paid", 409);
    if (invoice.payments.length > 0) throw new DomainError("invoice_has_payments", 409);
    const voided = await tx.invoice.update({ where: { id: invoice.id }, data: { status: "void", voidedAt: new Date(), voidReason: reason }, select: INVOICE_SELECT });
    const dueAt = dueAfter(deal, invoice);
    if (dueAt !== undefined) await tx.deal.update({ where: { id: deal.id }, data: { dueAt } });
    await writeAudit(tx, { orgId, seatId, action: "invoice.voided", entityType: "invoice", entityId: invoice.id, detail: { dealId: deal.id, number: invoice.number, ...(reason ? { reason } : {}) } });
    return toInvoiceDto(voided);
  });
}

/**
 * "Mark reminded": the creator sent a payment reminder themselves, outside DealDock (nothing is sent
 * from here). Records when, on an invoice that is still open.
 */
export async function markInvoiceReminded(orgId: OrgId, invoiceId: string, seatId: string, via: "sent" | "copied" = "sent"): Promise<InvoiceDto> {
  await requireSeatInOrg(orgId, seatId);
  return prisma.$transaction(async (tx) => {
    const { deal, invoice } = await lockInvoice(tx, orgId, invoiceId);
    if (invoice.status !== "issued") throw new DomainError("invoice_not_open", 409);
    const reminded = await tx.invoice.update({ where: { id: invoice.id }, data: { lastRemindedAt: new Date(), lastRemindedVia: via, remindCount: { increment: 1 } }, select: INVOICE_SELECT });
    await writeAudit(tx, { orgId, seatId, action: "invoice.reminded", entityType: "invoice", entityId: invoice.id, detail: { dealId: deal.id, number: invoice.number, via } });
    return toInvoiceDto(reminded);
  });
}

/**
 * Record one payment on an invoice and its Revenue entry. An invoice can hold several: "Only part arrived"
 * (close false, short of what is left) leaves it open; any other payment closes it. A part counts its
 * share of the fee; the closing payment counts what is left, so an invoice's payments add up to its fee
 * share exactly. The deal is paid once its paid invoices cover the fee; a cancelled deal whose invoice was
 * kept open stays cancelled. A retry with the same key returns the same result.
 */
export async function markInvoicePaid(orgId: OrgId, invoiceId: string, seatId: string, input: InvoicePaidRequest): Promise<InvoicePaidResponse> {
  await requireSeatInOrg(orgId, seatId);
  if (!input.idempotencyKey.trim()) throw new DomainError("idempotency_key_required", 400);
  return prisma.$transaction(async (tx) => {
    const { deal, invoice } = await lockInvoice(tx, orgId, invoiceId);
    const ledgerKey = `${deal.idempotencyKey}:invoice:${invoice.id}:${input.idempotencyKey}`;
    const retry = await tx.invoicePayment.findUnique({
      where: { orgId_idempotencyKey: { orgId, idempotencyKey: ledgerKey } },
      select: { id: true, paidAt: true, receivedMinor: true, tdsMinor: true },
    });
    if (!retry) {
      if (invoice.status === "paid") throw new DomainError("invoice_already_paid", 409);
      if (invoice.status === "void") throw new DomainError("invoice_void", 409);
      if (invoice.status === "draft") throw new DomainError("not_issued", 409);
      // An invoice kept open on a cancelled deal can still be paid; the deal stays cancelled.
      if (!isDealOpen(deal) && deal.stage !== "cancelled") throw new DomainError("deal_not_open", 409);
    }
    const others = invoice.payments.filter((part) => part.id !== retry?.id);
    const plan = planInvoicePayment(
      { totalMinor: minorUnitsToNumber(invoice.totalMinor), subtotalMinor: minorUnitsToNumber(invoice.subtotalMinor), taxMinor: minorUnitsToNumber(invoice.taxMinor) },
      others.map((part) => ({ receivedMinor: minorUnitsToNumber(part.receivedMinor), tdsMinor: part.tdsMinor === null ? null : minorUnitsToNumber(part.tdsMinor), revenueMinor: minorUnitsToNumber(part.revenueMinor) })),
      input,
    );
    const { receivedMinor, tdsMinor } = plan;
    // A retry is measured against the stored payment date, so a defaulted paidAt matches.
    const paidAt = input.paidAt === undefined ? (retry?.paidAt ?? new Date()) : new Date(input.paidAt);

    if (retry) {
      const same = retry.paidAt.getTime() === paidAt.getTime() && retry.receivedMinor === BigInt(receivedMinor) && retry.tdsMinor === (tdsMinor === null ? null : BigInt(tdsMinor));
      if (!same) throw new DomainError("invoice_idempotency_key_conflict", 409);
      return { invoice: toInvoiceDto(invoice), deal: toDealDto(deal), payment: toPaymentDto(invoice.payments.find((part) => part.id === retry.id)!) };
    }

    const { closes, revenueMinor: revenue, grossMinor: paidGross } = plan;
    const priorGross = others.reduce((sum, part) => sum + minorUnitsToNumber(part.receivedMinor) + (part.tdsMinor === null ? 0 : minorUnitsToNumber(part.tdsMinor)), 0);
    const payment: Payment = { paidAt, receivedMinor, tdsMinor, revenueMinor: requireMinorUnits(revenue, "revenueMinor") };

    const ledgerEntryId = await recordRevenue(tx, orgId, seatId, deal, payment, ledgerKey, { id: invoice.id, number: invoice.number });
    const created = await tx.invoicePayment.create({
      data: {
        orgId,
        invoiceId: invoice.id,
        dealId: deal.id,
        paidAt,
        receivedMinor: BigInt(receivedMinor),
        tdsMinor: tdsMinor === null ? null : BigInt(tdsMinor),
        revenueMinor: payment.revenueMinor,
        ledgerEntryId,
        idempotencyKey: ledgerKey,
        createdBySeatId: seatId,
      },
      select: { id: true, paidAt: true, receivedMinor: true, tdsMinor: true, revenueMinor: true, ledgerEntryId: true },
    });
    const allReceived = others.reduce((sum, part) => sum + minorUnitsToNumber(part.receivedMinor), 0) + receivedMinor;
    const anyTds = tdsMinor !== null || others.some((part) => part.tdsMinor !== null);
    const allTds = others.reduce((sum, part) => sum + (part.tdsMinor === null ? 0 : minorUnitsToNumber(part.tdsMinor)), 0) + (tdsMinor ?? 0);
    const paid = await tx.invoice.update({
      where: { id: invoice.id },
      data: closes ? { status: "paid", paidAt, receivedMinor: BigInt(allReceived), tdsMinor: anyTds ? BigInt(allTds) : null } : { updatedAt: new Date() },
      select: INVOICE_SELECT,
    });
    await writeAudit(tx, {
      orgId,
      seatId,
      action: closes ? "invoice.paid" : "invoice.part_paid",
      entityType: "invoice",
      entityId: invoice.id,
      detail: { dealId: deal.id, number: invoice.number, receivedMinor, tdsMinor, revenueMinor: revenue, paidGrossMinor: priorGross + paidGross },
    });

    if (!closes) {
      const touched = await tx.deal.update({ where: { id: deal.id }, data: { updatedAt: new Date() }, select: DEAL_SELECT });
      return { invoice: toInvoiceDto(paid), deal: toDealDto(touched), payment: toPaymentDto(created) };
    }
    const invoiced = invoicePayments(deal.invoices.map((row) => (row.id === paid.id ? paid : row)));
    const direct = directPayments(deal);
    const covered = deal.stage !== "cancelled" && invoiced.subtotalMinor + grossOf(direct) >= minorUnitsToNumber(deal.amountMinor);
    const dealReceived = invoiced.receivedMinor + direct.reduce((sum, part) => sum + part.receivedMinor, 0);
    const dealTds = invoiced.tdsMinor === null && direct.every((part) => part.tdsMinor === null) ? null : (invoiced.tdsMinor ?? 0) + direct.reduce((sum, part) => sum + (part.tdsMinor ?? 0), 0);
    const dueAt = covered ? undefined : dueAfter(deal, invoice);
    const settled = covered
      ? await tx.deal.update({
          where: { id: deal.id },
          data: {
            stage: "paid",
            paidAt,
            receivedMinor: BigInt(dealReceived),
            tdsMinor: dealTds === null ? null : BigInt(dealTds),
          },
          select: DEAL_SELECT,
        })
      : await tx.deal.update({ where: { id: deal.id }, data: { updatedAt: new Date(), ...(dueAt === undefined ? {} : { dueAt }) }, select: DEAL_SELECT });
    if (covered) {
      await writeAudit(tx, {
        orgId,
        seatId,
        action: "deal.paid",
        entityType: "deal",
        entityId: deal.id,
        detail: { receivedMinor: dealReceived, tdsMinor: dealTds, invoiceId: invoice.id },
      });
    }
    return { invoice: toInvoiceDto(paid), deal: toDealDto(settled), payment: toPaymentDto(created) };
  });
}

// ── Brand review (flag brandReview) ───────────────────────────────────────

const DAY_MS = 86_400_000;
const statusRank = (status: DeliverableStatus) => DELIVERABLE_STATUSES.indexOf(status);

/**
 * A private approval link for one deliverable's draft. A new link ends the
 * open one, so the brand only ever answers the latest draft, and the
 * deliverable moves to "Sent for approval". Nothing is sent: the creator puts
 * the link in their own reply. 409 once the deliverable is posted.
 */
export async function createReviewLink(
  orgId: OrgId,
  seatId: string,
  dealId: string,
  deliverableId: string,
  input: { draftUrl: string; note: string | null },
  token: string,
  now = new Date(),
): Promise<{ link: ReviewLinkDto; deal: DealDto }> {
  await requireSeatInOrg(orgId, seatId);
  return prisma.$transaction(async (tx) => {
    const deal = await lockDeal(tx, orgId, dealId);
    const current = normalizeDealTerms(deal.terms);
    const item = current.deliverables.find((entry) => entry.id === deliverableId);
    if (!item) throw new DomainError("deliverable not on deal", 404);
    if (isDelivered(item)) throw new DomainError("deliverable already posted", 409);
    await tx.deliverableReview.updateMany({ where: { orgId, dealId, deliverableId, status: "open" }, data: { status: "revoked" } });
    // The draft's round: one more than the rounds of changes asked so far (a link turned off doesn't count).
    const round = (await tx.deliverableReview.count({ where: { orgId, dealId, deliverableId, status: "changes" } })) + 1;
    const row = await tx.deliverableReview.create({
      data: { orgId, dealId, deliverableId, token, draftUrl: input.draftUrl, note: input.note, round, expiresAt: new Date(now.getTime() + REVIEW_LINK_DAYS * DAY_MS), createdBySeatId: seatId },
      select: REVIEW_SELECT,
    });
    const moved = deliverableStatus(item) === "approval" ? item : withStatus(item, "approval", now);
    const terms = termsOf({ deliverables: current.deliverables.map((entry) => (entry.id === deliverableId ? moved : entry)) }, current);
    const updated = await tx.deal.update({ where: { id: deal.id }, data: { terms: terms as unknown as Prisma.InputJsonValue }, select: DEAL_SELECT });
    await writeAudit(tx, { orgId, seatId, action: "review.link_created", entityType: "deal", entityId: deal.id, detail: { deliverableId, round } });
    return { link: toReviewDto(row), deal: toDealDto(updated) };
  });
}

/** Turn an open approval link off: whoever opens it sees that it's gone. 404 when it isn't this deal's. */
export async function revokeReviewLink(orgId: OrgId, seatId: string, dealId: string, linkId: string): Promise<DealDto> {
  await requireSeatInOrg(orgId, seatId);
  return prisma.$transaction(async (tx) => {
    const deal = await lockDeal(tx, orgId, dealId);
    const link = await tx.deliverableReview.findFirst({ where: { id: linkId, orgId, dealId }, select: { status: true, deliverableId: true } });
    if (!link) throw new DomainError("review link not found", 404);
    if (link.status === "open") {
      await tx.deliverableReview.update({ where: { id: linkId }, data: { status: "revoked" } });
      await writeAudit(tx, { orgId, seatId, action: "review.link_revoked", entityType: "deal", entityId: deal.id, detail: { deliverableId: link.deliverableId } });
    }
    return toDealDto(await tx.deal.findFirstOrThrow({ where: { id: deal.id }, select: DEAL_SELECT }));
  });
}

const PUBLIC_REVIEW_SELECT = {
  ...REVIEW_SELECT,
  orgId: true,
  deal: {
    select: {
      deletedAt: true,
      stage: true,
      terms: true,
      counterpartyHandle: true,
      counterpartyName: true,
      thread: { select: { participantHandle: true, participantName: true } },
      igAccount: { select: { handle: true } },
    },
  },
} satisfies Prisma.DeliverableReviewSelect;
type PublicReviewRow = Prisma.DeliverableReviewGetPayload<{ select: typeof PUBLIC_REVIEW_SELECT }>;

/** What the brand sees: the creator, the deliverable, the draft link and the brief it was made to. No amounts, no contact details. */
function toPublicReview(row: PublicReviewRow): PublicReviewDto | null {
  let terms: DealTerms;
  try {
    terms = normalizeDealTerms(row.deal.terms);
  } catch {
    return null;
  }
  const item = terms.deliverables.find((entry) => entry.id === row.deliverableId);
  if (!item) return null;
  const brief = terms.brief ?? null;
  return {
    creatorHandle: row.deal.igAccount.handle,
    brand: row.deal.thread?.participantName ?? row.deal.counterpartyName ?? row.deal.thread?.participantHandle ?? row.deal.counterpartyHandle,
    deliverable: item.label,
    draftUrl: row.draftUrl,
    note: row.note,
    round: row.round,
    revisionsIncluded: terms.revisionsIncluded,
    revisionsUsed: item.revisionsUsed ?? 0,
    brief: brief ? { mustInclude: brief.mustInclude, hashtags: brief.hashtags, mentions: brief.mentions, promoCode: brief.promoCode } : null,
    status: row.status,
    decisionNote: row.decisionNote,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    expiresAt: row.expiresAt.toISOString(),
  };
}

/**
 * SYSTEM CONTEXT (public, the token is the capability): the review behind a
 * link. Null when it doesn't exist, was turned off, or its deal is gone.
 */
export async function getPublicReview(token: string): Promise<PublicReviewDto | null> {
  const row = await prisma.deliverableReview.findUnique({ where: { token }, select: PUBLIC_REVIEW_SELECT });
  if (!row || row.status === "revoked" || row.deal.deletedAt || row.deal.stage === "cancelled") return null;
  return toPublicReview(row);
}

/**
 * SYSTEM CONTEXT (public): the brand's answer. Approval moves the deliverable
 * to "Ready to post"; a change request takes it back to "To make" and counts a
 * revision. A link answers once, before it expires ("closed" otherwise);
 * null when there's nothing behind it.
 */
/**
 * SYSTEM CONTEXT (public): what the creator's push says after a brand answers
 * a link. Null unless the link was answered.
 */
export async function reviewNotice(token: string): Promise<{ orgId: string; dealId: string; brand: string; deliverable: string; decision: "approved" | "changes" } | null> {
  const row = await prisma.deliverableReview.findUnique({ where: { token }, select: { ...PUBLIC_REVIEW_SELECT, dealId: true } });
  if (!row || (row.status !== "approved" && row.status !== "changes")) return null;
  const review = toPublicReview(row);
  if (!review) return null;
  const handle = row.deal.thread?.participantHandle ?? row.deal.counterpartyHandle;
  const brand = row.deal.thread?.participantName ?? row.deal.counterpartyName ?? (handle ? `@${handle}` : "The brand");
  return { orgId: row.orgId, dealId: row.dealId, brand, deliverable: review.deliverable, decision: row.status };
}

export async function decideReview(token: string, decision: ReviewDecision, now = new Date()): Promise<PublicReviewDto | "closed" | null> {
  const found = await prisma.deliverableReview.findUnique({ where: { token }, select: { id: true, orgId: true, dealId: true } });
  if (!found) return null;
  return prisma.$transaction(async (tx) => {
    let deal: DealRow;
    try {
      deal = await lockDeal(tx, found.orgId as OrgId, found.dealId);
    } catch (error) {
      if (error instanceof DomainError && error.status === 404) return null;
      throw error;
    }
    const link = await tx.deliverableReview.findUniqueOrThrow({ where: { id: found.id }, select: { status: true, expiresAt: true, deliverableId: true, round: true } });
    if (link.status === "revoked" || deal.stage === "cancelled") return null;
    if (!reviewAnswerable({ status: link.status, expiresAt: link.expiresAt.toISOString() }, now.getTime())) return "closed";
    const current = normalizeDealTerms(deal.terms);
    const item = current.deliverables.find((entry) => entry.id === link.deliverableId);
    if (!item) return null;
    const status = deliverableStatus(item);
    let next = item;
    if (decision.decision === "approved") {
      if (statusRank(status) < statusRank("approved")) next = { ...withStatus(item, "approved", now), approvedVia: "link", approvedAt: now.toISOString() };
    } else {
      const { used } = revisionAfterChanges(item.revisionsUsed, current.revisionsIncluded, current.revisionsUnlimited === true);
      next = { ...(statusRank(status) <= statusRank("approval") ? withStatus(item, "drafting", now) : item), revisionsUsed: used };
    }
    const terms = termsOf({ deliverables: current.deliverables.map((entry) => (entry.id === item.id ? next : entry)) }, current);
    await tx.deal.update({ where: { id: deal.id }, data: { terms: terms as unknown as Prisma.InputJsonValue } });
    await tx.deliverableReview.update({
      where: { id: found.id },
      data: { status: decision.decision, decisionNote: decision.note || null, decidedBy: decision.name || null, decidedAt: now },
    });
    await writeAudit(tx, {
      orgId: found.orgId,
      seatId: null,
      action: decision.decision === "approved" ? "review.approved" : "review.changes_requested",
      entityType: "deal",
      entityId: deal.id,
      detail: { deliverableId: item.id, round: link.round },
    });
    const row = await tx.deliverableReview.findUniqueOrThrow({ where: { id: found.id }, select: PUBLIC_REVIEW_SELECT });
    return toPublicReview(row);
  });
}

// ── Post detection (flag postDetection) ──────────────────────────────────

const POST_SUGGESTION_SELECT = {
  id: true, igAccountId: true, dealId: true, deliverableId: true, permalink: true, caption: true, postedAt: true, mediaType: true, reasons: true, checks: true, createdAt: true,
} satisfies Prisma.PostSuggestionSelect;
type PostSuggestionRow = Prisma.PostSuggestionGetPayload<{ select: typeof POST_SUGGESTION_SELECT }>;

const asList = <T extends string>(value: unknown, allowed: readonly T[]): T[] => (Array.isArray(value) ? value.filter((item): item is T => allowed.includes(item as T)) : []);

function toPostSuggestion(row: PostSuggestionRow): PostSuggestionDto {
  const checks = (row.checks ?? {}) as { brief?: unknown; disclosure?: unknown };
  return {
    id: row.id,
    igAccountId: row.igAccountId,
    dealId: row.dealId,
    deliverableId: row.deliverableId,
    permalink: row.permalink,
    caption: row.caption,
    postedAt: row.postedAt?.toISOString() ?? null,
    mediaType: row.mediaType,
    reasons: asList(row.reasons, MATCH_REASONS),
    checks: { brief: asList(checks.brief, BRIEF_ITEM_IDS), disclosure: asList(checks.disclosure, DISCLOSURE_ITEMS.map((item) => item.id)) },
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Claim an account's post read: true at most once every POST_SCAN_MINUTES,
 * so two tabs (or two seats) don't both spend the account's Graph budget.
 */
export async function claimPostScan(orgId: OrgId, igAccountId: string, now = new Date()): Promise<boolean> {
  const since = new Date(now.getTime() - POST_SCAN_MINUTES * 60_000);
  const claimed = await prisma.igAccount.updateMany({
    where: { id: igAccountId, orgId, OR: [{ postsScannedAt: null }, { postsScannedAt: { lt: since } }] },
    data: { postsScannedAt: now },
  });
  return claimed.count === 1;
}

/**
 * An account's recent posts, matched to its running deals' deliverables.
 * Each post is asked about once (by media id), a post already linked to a
 * deliverable never is, and a deliverable has one open question at a time.
 * Returns how many new suggestions there are.
 */
export async function recordRecentPosts(orgId: OrgId, igAccountId: string, posts: readonly RecentPost[]): Promise<number> {
  if (posts.length === 0) return 0;
  const [asked, pending, rows] = await Promise.all([
    prisma.postSuggestion.findMany({ where: { orgId, mediaId: { in: posts.map((post) => post.mediaId) } }, select: { mediaId: true } }),
    prisma.postSuggestion.findMany({ where: { orgId, igAccountId, status: "suggested" }, select: { dealId: true, deliverableId: true } }),
    prisma.deal.findMany({ where: { orgId, igAccountId, deletedAt: null, stage: { not: "cancelled" } }, select: DEAL_SELECT }),
  ]);
  const deals = rows.map(toDealDto);
  const seen = new Set(asked.map((row) => row.mediaId));
  const linked = new Set(deals.flatMap((deal) => deal.terms.deliverables.map((item) => (item.postUrl ? postShortcode(item.postUrl) : null))).filter((code): code is string => code !== null));
  const waiting = new Set(pending.map((row) => `${row.dealId}:${row.deliverableId}`));
  const data: Prisma.PostSuggestionCreateManyInput[] = [];
  for (const post of posts) {
    const code = postShortcode(post.permalink);
    if (seen.has(post.mediaId) || (code && linked.has(code))) continue;
    // Deliverables already waiting on an answer sit this post out.
    const open = deals.map((deal) => ({ ...deal, terms: { ...deal.terms, deliverables: deal.terms.deliverables.filter((item) => !waiting.has(`${deal.id}:${item.id}`)) } }));
    const found = matchPost(post, igAccountId, open);
    if (!found) continue;
    waiting.add(`${found.deal.id}:${found.item.id}`);
    const checks = captionChecks(post.caption, found.deal.terms.brief ?? null, found.deal.counterpartyHandle);
    data.push({
      orgId, igAccountId, mediaId: post.mediaId, permalink: post.permalink,
      caption: post.caption ? post.caption.slice(0, SUGGESTION_CAPTION_CHARS) : null,
      postedAt: post.postedAt ? new Date(post.postedAt) : null,
      mediaType: post.mediaType,
      dealId: found.deal.id, deliverableId: found.item.id,
      reasons: found.reasons as unknown as Prisma.InputJsonValue,
      checks: checks as unknown as Prisma.InputJsonValue,
    });
  }
  if (data.length === 0) return 0;
  return (await prisma.postSuggestion.createMany({ data, skipDuplicates: true })).count;
}

/** Posts waiting for the creator's yes or no, newest first; ones whose deliverable went live another way drop out. */
export async function listPostSuggestions(orgId: OrgId): Promise<PostSuggestionDto[]> {
  const rows = await prisma.postSuggestion.findMany({
    where: { orgId, status: "suggested", deal: { deletedAt: null, stage: { not: "cancelled" } } },
    orderBy: [{ postedAt: "desc" }, { createdAt: "desc" }],
    take: 20,
    select: { ...POST_SUGGESTION_SELECT, deal: { select: { terms: true } } },
  });
  return rows.flatMap((row) => {
    let terms: DealTerms;
    try {
      terms = normalizeDealTerms(row.deal.terms);
    } catch {
      return [];
    }
    const item = terms.deliverables.find((entry) => entry.id === row.deliverableId);
    return item && !isDelivered(item) && !item.postUrl ? [toPostSuggestion(row)] : [];
  });
}

/**
 * The creator's yes: the deliverable goes live with the post's link and date,
 * and what the caption showed is ticked on the brief and disclosure checklist.
 * 409 when it was already answered or the deliverable already has a post.
 */
export async function confirmPostSuggestion(orgId: OrgId, seatId: string, suggestionId: string, now = new Date()): Promise<DealDto> {
  await requireSeatInOrg(orgId, seatId);
  return prisma.$transaction(async (tx) => {
    const row = await tx.postSuggestion.findFirst({ where: { id: suggestionId, orgId }, select: { ...POST_SUGGESTION_SELECT, status: true, mediaId: true } });
    if (!row) throw new DomainError("post suggestion not found", 404);
    if (row.status !== "suggested") throw new DomainError("post suggestion already answered", 409);
    const deal = await lockDeal(tx, orgId, row.dealId);
    const current = normalizeDealTerms(deal.terms);
    const item = current.deliverables.find((entry) => entry.id === row.deliverableId);
    if (!item) throw new DomainError("deliverable not on deal", 404);
    if (item.postUrl) throw new DomainError("deliverable already has a post", 409);
    const postedAt = (row.postedAt ?? now).toISOString();
    const live: DealDeliverable = { ...withStatus(item, "posted", now), postUrl: row.permalink, postedAt };
    const { checks } = toPostSuggestion(row);
    const brief = current.brief ? { ...current.brief, checked: [...new Set([...current.brief.checked, ...checks.brief])] } : current.brief;
    const disclosure = [...new Set([...current.disclosure, ...checks.disclosure])];
    const terms = termsOf({ deliverables: current.deliverables.map((entry) => (entry.id === item.id ? live : entry)), brief, disclosure }, current);
    const updated = await tx.deal.update({ where: { id: deal.id }, data: { terms: terms as unknown as Prisma.InputJsonValue }, select: DEAL_SELECT });
    await tx.postSuggestion.update({ where: { id: row.id }, data: { status: "confirmed", decidedAt: now, decidedBySeatId: seatId } });
    await writeAudit(tx, { orgId, seatId, action: "post.confirmed", entityType: "deal", entityId: deal.id, detail: { deliverableId: item.id, mediaId: row.mediaId, ticked: [...checks.brief, ...checks.disclosure] } });
    return toDealDto(updated);
  });
}

/** The creator's no: the post isn't asked about again. 404 when it isn't this org's. */
export async function dismissPostSuggestion(orgId: OrgId, seatId: string, suggestionId: string, now = new Date()): Promise<void> {
  await requireSeatInOrg(orgId, seatId);
  await prisma.$transaction(async (tx) => {
    const row = await tx.postSuggestion.findFirst({ where: { id: suggestionId, orgId }, select: { status: true, dealId: true, deliverableId: true, mediaId: true } });
    if (!row) throw new DomainError("post suggestion not found", 404);
    if (row.status !== "suggested") return;
    await tx.postSuggestion.update({ where: { id: suggestionId }, data: { status: "dismissed", decidedAt: now, decidedBySeatId: seatId } });
    await writeAudit(tx, { orgId, seatId, action: "post.dismissed", entityType: "deal", entityId: row.dealId, detail: { deliverableId: row.deliverableId, mediaId: row.mediaId } });
  });
}

/** Undo of "Not this": the post is asked about again, if it was dismissed and nothing else has answered it. */
export async function restorePostSuggestion(orgId: OrgId, seatId: string, suggestionId: string): Promise<void> {
  await requireSeatInOrg(orgId, seatId);
  await prisma.$transaction(async (tx) => {
    const row = await tx.postSuggestion.findFirst({ where: { id: suggestionId, orgId }, select: { status: true, dealId: true, deliverableId: true, mediaId: true } });
    if (!row) throw new DomainError("post suggestion not found", 404);
    if (row.status !== "dismissed") return;
    await tx.postSuggestion.update({ where: { id: suggestionId }, data: { status: "suggested", decidedAt: null, decidedBySeatId: null } });
    await writeAudit(tx, { orgId, seatId, action: "post.restored", entityType: "deal", entityId: row.dealId, detail: { deliverableId: row.deliverableId, mediaId: row.mediaId } });
  });
}

// ── Payment detection (flag paymentDetection) ────────────────────────────

/** Words a payment message uses, to narrow the read before the rules run. */
const PAYMENT_WORDS = ["paid", "payment", "credited", "transferred", "transfer", "remitt", "utr", "neft", "imps", "rtgs", "received"];
const PAYMENT_MESSAGES_READ = 200;

/**
 * Messages from the last PAYMENT_HINT_DAYS that read like a payment, each
 * matched to the deal it most likely pays (open, or cancelled with an invoice
 * kept open): one hint per deal, its newest. Messages the creator said aren't payments stay out.
 */
export async function listPaymentHints(orgId: OrgId, now = new Date()): Promise<PaymentHintDto[]> {
  const deals = (await prisma.deal.findMany({ where: { orgId, deletedAt: null, ...MONEY_OPEN }, select: DEAL_SELECT })).map(toDealDto);
  if (deals.length === 0) return [];
  const [messages, org] = await Promise.all([
    prisma.message.findMany({
      where: {
        orgId, direction: "inbound", paymentHintDismissedAt: null,
        sentAt: { gte: new Date(now.getTime() - PAYMENT_HINT_DAYS * DAY_MS) },
        OR: PAYMENT_WORDS.map((word) => ({ text: { contains: word, mode: "insensitive" as const } })),
      },
      orderBy: { sentAt: "desc" },
      take: PAYMENT_MESSAGES_READ,
      select: { id: true, threadId: true, text: true, sentAt: true },
    }),
    prisma.organization.findUniqueOrThrow({ where: { id: orgId }, select: { currencyCode: true } }),
  ]);
  const hinted = new Set<string>();
  const hints: PaymentHintDto[] = [];
  for (const message of messages) {
    const found = matchPayment({ threadId: message.threadId, text: message.text, at: message.sentAt.toISOString() }, deals, org.currencyCode as CurrencyCode);
    if (!found || hinted.has(found.deal.id)) continue;
    hinted.add(found.deal.id);
    hints.push({
      id: message.id, dealId: found.deal.id, invoiceId: found.invoiceId, tdsMinor: found.tdsMinor, threadId: message.threadId, sameThread: message.threadId === found.deal.threadId,
      amountMinor: found.signal.amountMinor, currencyCode: found.signal.currencyCode, excerpt: found.signal.excerpt, at: message.sentAt.toISOString(),
    });
  }
  return hints;
}

/** "Not a payment": the message isn't read for one again. 404 when it isn't this org's. */
export async function dismissPaymentHint(orgId: OrgId, seatId: string, messageId: string, now = new Date()): Promise<void> {
  await requireSeatInOrg(orgId, seatId);
  await prisma.$transaction(async (tx) => {
    const message = await tx.message.findFirst({ where: { id: messageId, orgId }, select: { threadId: true, paymentHintDismissedAt: true } });
    if (!message) throw new DomainError("message not found", 404);
    if (message.paymentHintDismissedAt) return;
    await tx.message.update({ where: { id: messageId }, data: { paymentHintDismissedAt: now } });
    await writeAudit(tx, { orgId, seatId, action: "payment_hint.dismissed", entityType: "message", entityId: messageId, detail: { threadId: message.threadId } });
  });
}

/** Undo of "Not a payment": the message is read for a payment again. 404 when it isn't this org's. */
export async function restorePaymentHint(orgId: OrgId, seatId: string, messageId: string): Promise<void> {
  await requireSeatInOrg(orgId, seatId);
  await prisma.$transaction(async (tx) => {
    const message = await tx.message.findFirst({ where: { id: messageId, orgId }, select: { threadId: true, paymentHintDismissedAt: true } });
    if (!message) throw new DomainError("message not found", 404);
    if (!message.paymentHintDismissedAt) return;
    await tx.message.update({ where: { id: messageId }, data: { paymentHintDismissedAt: null } });
    await writeAudit(tx, { orgId, seatId, action: "payment_hint.restored", entityType: "message", entityId: messageId, detail: { threadId: message.threadId } });
  });
}

/** Instagram accounts worth reading posts for: connected and active, with a deal agreed in the last 180 days. */
export async function listPostScanAccounts(orgId: OrgId, now = new Date()): Promise<string[]> {
  const rows = await prisma.igAccount.findMany({
    where: { orgId, platform: "instagram", status: "active", deals: { some: { deletedAt: null, stage: { not: "cancelled" }, agreedAt: { gte: new Date(now.getTime() - 180 * DAY_MS) } } } },
    orderBy: { id: "asc" },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}
