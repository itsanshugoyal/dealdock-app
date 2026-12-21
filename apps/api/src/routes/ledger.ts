import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { DEAL_TYPES, featureFlags, fiscalYearStartMonth, isValidRange, minorToDecimal, monthCsvHeader, monthCsvName, rangeCsvHeader, rangeCsvName } from "@dealdock/core";
import { deleteLedgerEntry, getDashboard, getLedger, getRevenueReport, revenueReportLines, updateLedgerEntry } from "@dealdock/db";
import { requireAuth } from "../auth";
import { FEATURE_DISABLED, isFeatureEnabled } from "../feature-flags";
import { requirePermission, requireWritable } from "../guards";

const PatchBody = z.object({
  amountMinor: z.number().int().positive().safe().optional(),
  dealType: z.enum(DEAL_TYPES).optional(),
  note: z.string().max(500).optional(),
  /** The day the money arrived, in the workspace's calendar. */
  closedOn: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/).optional(),
});
const LedgerQuery = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  igAccountId: z.string().trim().min(1).max(200).optional(),
});
/** A run of org-local months, both ends included, at most two financial years (core REPORT_MAX_MONTHS). */
const ReportQuery = z.object({
  from: z.string(),
  to: z.string(),
  igAccountId: z.string().trim().min(1).max(200).optional(),
}).refine((query) => isValidRange(query), { message: "invalid_range" });

const csvCell = (value: unknown) => {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
};

export async function ledgerRoutes(app: FastifyInstance) {
  app.get("/ledger", { preHandler: requireAuth }, async (req, reply) => {
    const query = LedgerQuery.safeParse(req.query);
    if (!query.success) return reply.code(400).send({ error: "invalid_query" });
    return getLedger(req.auth!.orgId, query.data.month, query.data.igAccountId);
  });

  app.patch("/ledger/:id", { preHandler: [requireAuth, requireWritable, requirePermission("close")] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = PatchBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body" });
    const updated = await updateLedgerEntry(req.auth!.orgId, {
      entryId: id,
      seatId: req.auth!.seatId,
      ...parsed.data,
    });
    return { id: updated.id, amountMinor: updated.amountMinor, closedAt: updated.closedAt };
  });

  app.delete("/ledger/:id", { preHandler: [requireAuth, requireWritable, requirePermission("close")] }, async (req) => {
    const { id } = req.params as { id: string };
    await deleteLedgerEntry(req.auth!.orgId, id, req.auth!.seatId);
    return { deleted: true };
  });

  /** CSV export — always available, incl. post-cancellation (PRD §5.7). */
  app.get("/ledger/export.csv", { preHandler: requireAuth }, async (req, reply) => {
    const query = LedgerQuery.safeParse(req.query);
    if (!query.success) return reply.code(400).send({ error: "invalid_query" });
    const { month, igAccountId } = query.data;
    const ledger = await getLedger(req.auth!.orgId, month, igAccountId);
    const all = month ? [ledger] : await Promise.all(
      ledger.months.map((m) => getLedger(req.auth!.orgId, m.month, igAccountId))
    );
    const rows = all.flatMap((l) => l.entries);
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: ledger.timezone, year: "numeric", month: "2-digit", day: "2-digit" });
    // Fees in the workspace's currency with 2 decimals, converted from minor units at the end with integer maths.
    const lines = rows.map((e) =>
      [
        day.format(e.closedAt),
        e.counterpartyName ?? e.handle,
        e.creatorHandle,
        e.dealType,
        e.dealTitle ?? e.note ?? "",
        e.invoiceNumber ?? "",
        minorToDecimal(e.amountMinor),
        e.tdsMinor === null ? "" : minorToDecimal(e.tdsMinor),
      ].map(csvCell).join(",")
    );
    reply.header("content-type", "text/csv");
    reply.header("content-disposition", `attachment; filename=${monthCsvName(month)}`);
    return [monthCsvHeader(ledger.currencyCode), ...lines].join("\n");
  });

  // Revenue for a financial year, a quarter or any months, with the tax figures (flag revenueReports).
  app.get("/ledger/report", { preHandler: requireAuth }, async (req, reply) => {
    if (!isFeatureEnabled("revenueReports")) return reply.code(404).send(FEATURE_DISABLED);
    const query = ReportQuery.safeParse(req.query);
    if (!query.success) return reply.code(400).send({ error: "invalid_query" });
    const { from, to, igAccountId } = query.data;
    return getRevenueReport(req.auth!.orgId, { from, to }, igAccountId);
  });

  /** The range's sales for a chartered accountant: one line each, with TDS and the invoice it settled. */
  app.get("/ledger/report.csv", { preHandler: requireAuth }, async (req, reply) => {
    if (!isFeatureEnabled("revenueReports")) return reply.code(404).send(FEATURE_DISABLED);
    const query = ReportQuery.safeParse(req.query);
    if (!query.success) return reply.code(400).send({ error: "invalid_query" });
    const { from, to, igAccountId } = query.data;
    const lines = await revenueReportLines(req.auth!.orgId, { from, to }, igAccountId);
    const money = (value: number | null) => (value === null ? "" : minorToDecimal(value));
    const rows = lines.map((line) => [
      line.date,
      line.name ?? line.handle,
      line.creatorHandle,
      line.dealType,
      line.dealTitle ?? line.note ?? "",
      line.invoiceNumber ?? "",
      minorToDecimal(line.amountMinor),
      money(line.invoiceTaxMinor),
      money(line.invoiceTotalMinor),
      money(line.tdsMinor),
    ].map(csvCell).join(","));
    const currency = lines[0]?.currencyCode ?? "INR";
    const startMonth = fiscalYearStartMonth(currency);
    reply.header("content-type", "text/csv");
    reply.header("content-disposition", `attachment; filename=${rangeCsvName({ from, to }, startMonth)}`);
    return [rangeCsvHeader(currency), ...rows].join("\n");
  });

  // `features`: the feature-flag snapshot the web reads on every core refresh (the server decides, see AGENTS.md).
  app.get("/dashboard", { preHandler: requireAuth }, async (req) => {
    return { ...(await getDashboard(req.auth!.orgId)), features: featureFlags() };
  });
}
