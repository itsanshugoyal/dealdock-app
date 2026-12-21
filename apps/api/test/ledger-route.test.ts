import { describe, expect, it, vi } from "vitest";
import Fastify from "fastify";
const { getLedger, updateLedgerEntry } = vi.hoisted(() => ({ getLedger: vi.fn(), updateLedgerEntry: vi.fn() }));
vi.mock("@dealdock/db", () => ({ getLedger, getDashboard: vi.fn(), updateLedgerEntry, deleteLedgerEntry: vi.fn() }));
vi.mock("../src/guards", () => ({ requireWritable: async () => undefined, requirePermission: () => async () => undefined }));
vi.mock("../src/auth", () => ({ requireAuth: async (req: { auth: unknown }) => { req.auth = { orgId: "org-a", seatId: "seat-a", role: "creator" }; } }));
import { ledgerRoutes } from "../src/routes/ledger";

// Loading the API route module compiles the whole Fastify app on a cold run, which can pass 5s under load.
describe("ledger route scope", { timeout: 30_000 }, () => {
  it("exports only the requested account and month, preserving CSV escaping", async () => {
    getLedger.mockReset();
    getLedger.mockResolvedValue({
      months: [{ month: "2026-01" }, { month: "2026-02" }],
      timezone: "Asia/Kolkata",
      currencyCode: "USD",
      // 20:00 UTC on 14 Jan is 15 Jan in Kolkata: the CSV's date is the workspace's day.
      entries: [{ closedAt: new Date("2026-01-14T20:00:00Z"), handle: "buyer", counterpartyName: null, creatorHandle: "riya", dealType: "brand", dealTitle: null, invoiceNumber: "DM-2025-26-009", amountMinor: 12345, tdsMinor: 7, currencyCode: "USD", note: "=unsafe" }],
    });
    const app = Fastify();
    await app.register(ledgerRoutes);
    const response = await app.inject({ method: "GET", url: "/ledger/export.csv?month=2026-01&igAccountId=ig-a" });
    expect(response.statusCode).toBe(200);
    expect(getLedger).toHaveBeenCalledTimes(1);
    expect(getLedger).toHaveBeenCalledWith("org-a", "2026-01", "ig-a");
    expect(response.headers["content-disposition"]).toBe("attachment; filename=dealdock-revenue-2026-01.csv");
    const [header, line] = response.body.split("\n");
    // The money columns name the workspace's own currency.
    expect(header).toBe("date,brand_or_client,creator,type,for,invoice,fee_usd,tds_usd");
    // Names fall back to the handle; amounts have 2 decimals, from minor units by integer maths.
    expect(line).toBe('"2026-01-15","buyer","riya","brand","\'=unsafe","DM-2025-26-009","123.45","0.07"');
    expect((await app.inject({ method: "GET", url: "/ledger?month=2026-99" })).statusCode).toBe(400);
    await app.close();
  });

  it("Edit sale takes the day the money arrived, and refuses a date that isn't one", async () => {
    updateLedgerEntry.mockReset().mockResolvedValue({ id: "le_1", amountMinor: 4_500_000, closedAt: new Date("2026-12-17T06:30:00Z") });
    const app = Fastify();
    await app.register(ledgerRoutes);
    const ok = await app.inject({ method: "PATCH", url: "/ledger/le_1", payload: { amountMinor: 4_500_000, closedOn: "2026-12-17" } });
    expect(ok.statusCode).toBe(200);
    expect(updateLedgerEntry).toHaveBeenCalledWith("org-a", { entryId: "le_1", seatId: "seat-a", amountMinor: 4_500_000, closedOn: "2026-12-17" });
    for (const closedOn of ["2026-13-01", "17-12-2026", "2026-12-32"]) {
      expect((await app.inject({ method: "PATCH", url: "/ledger/le_1", payload: { closedOn } })).statusCode, closedOn).toBe(400);
    }
    await app.close();
  });
});
