import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RevenueReportDto } from "@dealdock/core";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

// The HTTP layer of Revenue's year and tax view: the repositories are stubbed, auth is a creator seat.
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  getRevenueReport: vi.fn(),
  revenueReportLines: vi.fn(),
}));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => {
    req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: "creator" };
  },
}));

const app = buildServer();
app.log.level = "silent";

const report: RevenueReportDto = {
  from: "2026-04", to: "2027-03", currencyCode: "INR", fiscalYearStartMonth: 4, earnedMinor: 10_000_000, saleCount: 2,
  byMonth: [], byType: { brand: 10_000_000 }, byBrand: [], tax: { invoicedMinor: 0, taxChargedMinor: 0, invoiceCount: 0, tdsMinor: 0, tdsCount: 0 },
};
const on = () => vi.stubEnv("FEATURE_REVENUE_REPORTS_ENABLED", "true");

beforeEach(() => {
  vi.mocked(db.getRevenueReport).mockReset().mockResolvedValue(report);
  vi.mocked(db.revenueReportLines).mockReset().mockResolvedValue([{
    // 01:30 on 1 December in Kolkata: the CSV's date is the workspace's day, like its month.
    closedAt: new Date("2026-11-30T20:00:00.000Z"), date: "2026-12-01", month: "2026-12", handle: "punerunexpo", channel: "instagram", dealType: "brand", amountMinor: 6_608_000,
    currencyCode: "INR", tdsMinor: 560_000, daysToPay: 32, invoiceNumber: "DM-2026-27-003", invoiceTaxMinor: 1_008_000, note: "=SUM(A1)",
  }]);
});
afterEach(() => vi.unstubAllEnvs());

describe("Revenue's year and tax view", () => {
  it("doesn't exist while the flag is off", async () => {
    for (const url of ["/ledger/report?from=2026-04&to=2027-03", "/ledger/report.csv?from=2026-04&to=2027-03"]) {
      const res = await app.inject({ method: "GET", url });
      expect(res.statusCode, url).toBe(404);
      expect(res.json(), url).toEqual({ error: "feature_disabled" });
    }
    expect(db.getRevenueReport).not.toHaveBeenCalled();
  });

  it("reports a range of months, for one creator when asked", async () => {
    on();
    const res = await app.inject({ method: "GET", url: "/ledger/report?from=2026-04&to=2027-03&igAccountId=ig_1" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(report);
    expect(db.getRevenueReport).toHaveBeenCalledWith("org_1", { from: "2026-04", to: "2027-03" }, "ig_1");
  });

  it("refuses ranges out of order, too long or not months", async () => {
    on();
    for (const query of ["from=2026-05&to=2026-04", "from=2025-01&to=2027-03", "from=2026-4&to=2026-06", "to=2026-06", ""]) {
      const res = await app.inject({ method: "GET", url: `/ledger/report?${query}` });
      expect(res.statusCode, query).toBe(400);
    }
    expect(db.getRevenueReport).not.toHaveBeenCalled();
  });

  it("exports one line per sale for the accountant, safe to open in a spreadsheet", async () => {
    on();
    const res = await app.inject({ method: "GET", url: "/ledger/report.csv?from=2026-04&to=2027-03" });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-disposition"]).toBe("attachment; filename=dealdock-revenue-2026-04-to-2027-03.csv");
    const [header, line] = res.body.split("\n");
    expect(header).toBe("date,month,handle,deal_type,amount_minor,currency,tds_minor,invoice_number,invoice_tax_minor,days_to_pay,note");
    expect(line).toBe('"2026-12-01","2026-12","\'@punerunexpo","brand","6608000","INR","560000","DM-2026-27-003","1008000","32","\'=SUM(A1)"');
  });
});
