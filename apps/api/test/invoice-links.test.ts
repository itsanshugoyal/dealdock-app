import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as db from "@dealdock/db";
import type { InvoiceDto } from "@dealdock/core";
import { buildServer } from "../src/index";

// Copy invoice link (flag invoiceLinks): the HTTP layer only; the repositories are stubbed, auth is a creator seat.
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  setInvoiceLink: vi.fn(),
  getInvoiceByLink: vi.fn(async () => null),
  getInvoiceDealTerms: vi.fn(async () => null),
}));
const role = vi.hoisted(() => ({ value: "creator" }));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => {
    req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: role.value };
  },
}));

const app = buildServer();
app.log.level = "silent";
const TOKEN = "a".repeat(32);
const party = { name: "Riya Foods", addressLines: [], city: "Pune", state: "27", country: "IN", taxNumber: null };
const invoice = (patch: Partial<InvoiceDto> = {}): InvoiceDto => ({
  id: "inv_1", dealId: "deal_1", kind: "full", number: "DM-2026-27-009", status: "issued", title: "Invoice", issuedAt: "2026-12-01T00:00:00.000Z", dueAt: "2026-12-31T00:00:00.000Z", currencyCode: "INR",
  supplier: { legalName: "Diya Rao", addressLines: [], city: null, state: null, country: "IN", email: null, phone: null, tax: { kind: "none", number: null, ratePercent: 0 }, pan: null, udyamNumber: null, sacCode: null, payment: { upiId: "diya@okaxis", bankName: null, accountName: null, accountNumber: null, ifsc: null, swift: null, iban: null, paymentLink: null }, timezone: "Asia/Kolkata", locale: "en-IN" } as never,
  billTo: party as never, lines: [{ description: "One reel", sacCode: null, quantity: 1, amountMinor: 10_000_00 }], subtotalMinor: 10_000_00, taxes: [], taxMinor: 0, totalMinor: 10_000_00, supplyType: "untaxed", placeOfSupply: null,
  declaration: null, notes: null, paidAt: null, receivedMinor: null, tdsMinor: null, voidedAt: null, voidReason: "kept private", lastRemindedAt: null, sentAt: null, linkToken: TOKEN, remindCount: 2, lastRemindedVia: "copied", payments: [], paidGrossMinor: 0,
  createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z", ...patch,
});

beforeEach(() => { role.value = "creator"; vi.clearAllMocks(); vi.stubEnv("FEATURE_INVOICE_LINKS_ENABLED", "true"); });
afterEach(() => vi.unstubAllEnvs());

describe("invoice links", () => {
  it("answers feature_disabled everywhere while off (the default), or while invoices are off", async () => {
    const requests = [["POST", "/invoices/inv_1/link"], ["DELETE", "/invoices/inv_1/link"], ["GET", `/public/invoices/${TOKEN}`], ["GET", `/public/invoices/${TOKEN}/pdf`]] as const;
    const refused = async () => { for (const [method, url] of requests) { const response = await app.inject({ method, url }); expect([response.statusCode, response.json()], url).toEqual([404, { error: "feature_disabled" }]); } };
    vi.unstubAllEnvs();
    await refused();
    vi.stubEnv("FEATURE_INVOICE_LINKS_ENABLED", "true");
    vi.stubEnv("FEATURE_INVOICES_ENABLED", "false");
    await refused();
    expect(db.setInvoiceLink).not.toHaveBeenCalled();
    expect(db.getInvoiceByLink).not.toHaveBeenCalled();
  });

  it("makes a 192-bit link and turns it off", async () => {
    vi.mocked(db.setInvoiceLink).mockResolvedValue(invoice());
    expect((await app.inject({ method: "POST", url: "/invoices/inv_1/link" })).statusCode).toBe(200);
    expect(db.setInvoiceLink).toHaveBeenLastCalledWith("org_1", "inv_1", "seat_1", expect.stringMatching(/^[A-Za-z0-9_-]{32}$/));
    expect((await app.inject({ method: "DELETE", url: "/invoices/inv_1/link" })).statusCode).toBe(200);
    expect(db.setInvoiceLink).toHaveBeenLastCalledWith("org_1", "inv_1", "seat_1", null);
  });

  it("shows a brand only what it needs, uncached and unindexed, without signing in", async () => {
    vi.mocked(db.getInvoiceByLink).mockResolvedValue(invoice());
    const response = await app.inject({ method: "GET", url: `/public/invoices/${TOKEN}` });
    expect(response.statusCode).toBe(200);
    expect(response.headers).toMatchObject({ "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" });
    expect(response.json()).toMatchObject({ number: "DM-2026-27-009", dueMinor: 10_000_00 });
    expect(response.body).not.toMatch(/kept private|inv_1|deal_1|remindCount|linkToken|aaaaaaaa/);
  });

  it("is a plain 404 for a wrong shape (no database read), an unknown token, and a void invoice's PDF", async () => {
    for (const url of ["/public/invoices/short", `/public/invoices/${"a".repeat(33)}`]) expect((await app.inject({ method: "GET", url })).statusCode).toBe(404);
    expect(db.getInvoiceByLink).not.toHaveBeenCalled();
    vi.mocked(db.getInvoiceByLink).mockResolvedValue(null);
    expect((await app.inject({ method: "GET", url: `/public/invoices/${TOKEN}` })).json()).toEqual({ error: "not_found" });
    vi.mocked(db.getInvoiceByLink).mockResolvedValue(invoice({ status: "void" }));
    expect((await app.inject({ method: "GET", url: `/public/invoices/${TOKEN}` })).json()).toMatchObject({ status: "void", dueMinor: 0 });
    expect((await app.inject({ method: "GET", url: `/public/invoices/${TOKEN}/pdf` })).statusCode).toBe(404);
  });

  it("serves the PDF behind the link", async () => {
    vi.mocked(db.getInvoiceByLink).mockResolvedValue(invoice());
    const response = await app.inject({ method: "GET", url: `/public/invoices/${TOKEN}/pdf` });
    expect([response.statusCode, response.headers["content-type"], response.headers["cache-control"]]).toEqual([200, "application/pdf", "private, no-store"]);
  });
});
