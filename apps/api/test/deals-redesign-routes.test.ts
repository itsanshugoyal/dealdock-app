import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { featuresOff } from "./features-off";
import { DomainError, normalizeDealTerms, type DealDto, type InvoiceDto } from "@dealdock/core";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

// The HTTP layer only: the repositories are stubbed, auth is a creator seat.
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  getDeal: vi.fn(),
  updateDeal: vi.fn(),
  updateDeliverable: vi.fn(),
  markInvoicePaid: vi.fn(),
  markInvoiceReminded: vi.fn(),
  voidInvoice: vi.fn(),
  getDealHistory: vi.fn(),
  addDealNote: vi.fn(),
  updateDealNote: vi.fn(),
  deleteDealNote: vi.fn(),
}));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => {
    req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: "creator" };
  },
}));

const app = buildServer();
app.log.level = "silent";

const deal = { id: "deal_1", stage: "agreed", terms: normalizeDealTerms({ deliverables: [{ id: "d1", label: "1 reel", dueAt: null, done: false }] }), invoices: [] } as unknown as DealDto;
const invoice = { id: "inv_1", status: "issued", payments: [{ id: "p1" }], paidGrossMinor: 3_000_000 } as unknown as InvoiceDto;
const KEY = "pay-0123456789abcdef";
const post = (url: string, payload?: unknown) => app.inject({ method: "POST", url, payload: payload as never });

beforeEach(() => {
  for (const fn of [db.getDeal, db.updateDeal, db.updateDeliverable, db.markInvoicePaid, db.markInvoiceReminded, db.voidInvoice, db.getDealHistory, db.addDealNote, db.updateDealNote, db.deleteDealNote]) vi.mocked(fn as never).mockReset();
  vi.mocked(db.getDeal).mockResolvedValue(deal);
  vi.mocked(db.updateDeal).mockResolvedValue(deal);
  vi.mocked(db.updateDeliverable).mockResolvedValue(deal);
  vi.mocked(db.markInvoicePaid).mockResolvedValue({ invoice, deal, payment: { id: "p1", ledgerEntryId: "l1" } } as never);
  vi.mocked(db.markInvoiceReminded).mockResolvedValue(invoice);
  vi.mocked(db.voidInvoice).mockResolvedValue(invoice);
  vi.mocked(db.getDealHistory).mockResolvedValue([]);
});
beforeEach(featuresOff);
afterEach(() => vi.unstubAllEnvs());

describe("part payments", () => {
  it("passes Only part arrived through, and returns the payment for Undo", async () => {
    const response = await post("/invoices/inv_1/paid", { receivedMinor: 3_000_000, close: false, idempotencyKey: KEY });
    expect(response.statusCode).toBe(200);
    expect(db.markInvoicePaid).toHaveBeenCalledWith("org_1", "inv_1", "seat_1", { receivedMinor: 3_000_000, close: false, idempotencyKey: KEY });
    expect(response.json()).toMatchObject({ invoice: { status: "issued", payments: [{ id: "p1" }] }, payment: { ledgerEntryId: "l1" } });
  });

  it("refuses a close flag that isn't a boolean", async () => {
    expect((await post("/invoices/inv_1/paid", { close: "no", idempotencyKey: KEY })).statusCode).toBe(400);
    expect(db.markInvoicePaid).not.toHaveBeenCalled();
  });

  it("answers feature_disabled while invoices are off", async () => {
    vi.stubEnv("FEATURE_INVOICES_ENABLED", "false");
    for (const response of [await post("/invoices/inv_1/paid", { idempotencyKey: KEY }), await post("/invoices/inv_1/void", {}), await post("/invoices/inv_1/reminded", {})]) {
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ error: "feature_disabled" });
    }
    expect(db.markInvoicePaid).not.toHaveBeenCalled();
    expect(db.voidInvoice).not.toHaveBeenCalled();
    expect(db.markInvoiceReminded).not.toHaveBeenCalled();
  });
});

describe("private reasons", () => {
  it("stores a void reason, trimmed, and accepts a void with none", async () => {
    expect((await post("/invoices/inv_1/void", { reason: "  Brand changed the plan  " })).statusCode).toBe(200);
    expect(db.voidInvoice).toHaveBeenLastCalledWith("org_1", "inv_1", "seat_1", { reason: "Brand changed the plan" });
    expect((await post("/invoices/inv_1/void")).statusCode).toBe(200);
    expect(db.voidInvoice).toHaveBeenLastCalledWith("org_1", "inv_1", "seat_1", {});
  });

  it("refuses a void reason over 300 characters", async () => {
    expect((await post("/invoices/inv_1/void", { reason: "x".repeat(300) })).statusCode).toBe(200);
    expect((await post("/invoices/inv_1/void", { reason: "x".repeat(301) })).statusCode).toBe(400);
  });

  it("takes a cancel reason only with stage cancelled", async () => {
    vi.stubEnv("FEATURE_DEALS_WORKSPACE_ENABLED", "true");
    const patch = (payload: unknown) => app.inject({ method: "PATCH", url: "/deals/deal_1", payload: payload as never });
    expect((await patch({ stage: "cancelled", cancelReason: " Brand paused the campaign " })).statusCode).toBe(200);
    expect(db.updateDeal).toHaveBeenLastCalledWith("org_1", "deal_1", "seat_1", { stage: "cancelled", cancelReason: "Brand paused the campaign" });
    expect((await patch({ stage: "agreed", cancelReason: "no" })).statusCode).toBe(400);
    // "Keep it open": only when cancelling.
    expect((await patch({ stage: "cancelled", keepInvoices: true })).statusCode).toBe(200);
    expect(db.updateDeal).toHaveBeenLastCalledWith("org_1", "deal_1", "seat_1", { stage: "cancelled", keepInvoices: true });
    expect((await patch({ stage: "agreed", keepInvoices: true })).statusCode).toBe(400);
    expect((await patch({ keepInvoices: true })).statusCode).toBe(400);
    expect((await patch({ cancelReason: "no" })).statusCode).toBe(400);
    expect((await patch({ stage: "cancelled", cancelReason: "x".repeat(301) })).statusCode).toBe(400);
    // Un-cancelling sends no reason: the repository clears both fields.
    expect((await patch({ stage: "agreed" })).statusCode).toBe(200);
  });
});

describe("Mark reminded", () => {
  it("records it and returns the invoice", async () => {
    const response = await post("/invoices/inv_1/reminded", {});
    expect(response.statusCode).toBe(200);
    expect(db.markInvoiceReminded).toHaveBeenCalledWith("org_1", "inv_1", "seat_1", "sent");
  });

  it("is a 409 once the invoice is paid or void", async () => {
    vi.mocked(db.markInvoiceReminded).mockRejectedValue(new DomainError("invoice_not_open", 409));
    const response = await post("/invoices/inv_1/reminded", {});
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ error: "invoice_not_open" });
  });

  it("takes no body fields", async () => {
    expect((await post("/invoices/inv_1/reminded", { sent: true })).statusCode).toBe(400);
  });
});

describe("how an approval arrived", () => {
  const patchItem = (payload: unknown) => app.inject({ method: "PATCH", url: "/deals/deal_1/deliverables/d1", payload: payload as never });
  beforeEach(() => vi.stubEnv("FEATURE_DEALS_WORKSPACE_ENABLED", "true"));

  it("refuses approved without saying how it arrived, and approvedVia on its own", async () => {
    expect((await patchItem({ status: "approved" })).statusCode).toBe(400);
    expect((await patchItem({ status: "approved", approvedVia: "link" })).statusCode).toBe(400);
    expect((await patchItem({ status: "approval", approvedVia: "chat" })).statusCode).toBe(400);
    expect((await patchItem({ approvedVia: "chat" })).statusCode).toBe(400);
    expect(db.updateDeliverable).not.toHaveBeenCalled();
  });

  it("records chat, call or email with the time", async () => {
    for (const via of ["chat", "call", "email"]) {
      expect((await patchItem({ status: "approved", approvedVia: via })).statusCode).toBe(200);
      expect(db.updateDeliverable).toHaveBeenLastCalledWith("org_1", "deal_1", "seat_1", "d1", expect.objectContaining({ status: "approved", approvedVia: via, approvedAt: expect.any(String), done: false }));
    }
  });

  it("clears it when the piece goes back before approved", async () => {
    await patchItem({ status: "drafting" });
    expect(db.updateDeliverable).toHaveBeenLastCalledWith("org_1", "deal_1", "seat_1", "d1", expect.objectContaining({ status: "drafting", approvedVia: null, approvedAt: null }));
    await patchItem({ status: "posted" });
    expect(db.updateDeliverable).toHaveBeenLastCalledWith("org_1", "deal_1", "seat_1", "d1", expect.not.objectContaining({ approvedVia: null }));
  });

  it("saves the ticks for one piece, and only known brief items", async () => {
    expect((await patchItem({ checked: ["hashtags", "promo_code"] })).statusCode).toBe(200);
    expect(db.updateDeliverable).toHaveBeenLastCalledWith("org_1", "deal_1", "seat_1", "d1", { checked: ["hashtags", "promo_code"] });
    expect((await patchItem({ checked: ["made_up"] })).statusCode).toBe(400);
  });
});

describe("deal history and notes", () => {
  const NOTE = "note-0123456789abcdef";

  it("answers feature_disabled while the flag is off, and touches nothing", async () => {
    const responses = [
      await app.inject({ method: "GET", url: "/deals/deal_1/history" }),
      await post("/deals/deal_1/notes", { body: "x", idempotencyKey: NOTE }),
      await app.inject({ method: "PATCH", url: "/deals/deal_1/notes/n1", payload: { body: "x" } }),
      await app.inject({ method: "DELETE", url: "/deals/deal_1/notes/n1" }),
    ];
    for (const response of responses) {
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ error: "feature_disabled" });
    }
    expect(db.getDealHistory).not.toHaveBeenCalled();
    expect(db.addDealNote).not.toHaveBeenCalled();
  });

  it("reads History with the flags it needs", async () => {
    vi.stubEnv("FEATURE_DEALS_WORKSPACE_ENABLED", "true");
    vi.stubEnv("FEATURE_INVOICES_ENABLED", "false");
    vi.stubEnv("FEATURE_BRAND_REVIEW_ENABLED", "false");
    const response = await app.inject({ method: "GET", url: "/deals/deal_1/history" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ entries: [] });
    expect(db.getDealHistory).toHaveBeenCalledWith("org_1", "deal_1", "seat_1", { brandReview: false, invoices: false, paymentDetection: false, postDetection: false });
  });

  it("answers 404 for another workspace's deal", async () => {
    vi.stubEnv("FEATURE_DEALS_WORKSPACE_ENABLED", "true");
    vi.mocked(db.getDealHistory).mockRejectedValue(new DomainError("deal not in org", 404));
    expect((await app.inject({ method: "GET", url: "/deals/other_org_deal/history" })).statusCode).toBe(404);
    vi.mocked(db.addDealNote).mockRejectedValue(new DomainError("deal not in org", 404));
    expect((await post("/deals/other_org_deal/notes", { body: "hello", idempotencyKey: NOTE })).statusCode).toBe(404);
  });

  it("adds, edits and deletes a note, and refuses a bad one", async () => {
    vi.stubEnv("FEATURE_DEALS_WORKSPACE_ENABLED", "true");
    vi.mocked(db.addDealNote).mockResolvedValue({ id: "note:n1", kind: "note", noteId: "n1" } as never);
    vi.mocked(db.updateDealNote).mockResolvedValue({ id: "note:n1", kind: "note", noteId: "n1" } as never);
    const created = await post("/deals/deal_1/notes", { body: "  Riya said the contract comes Monday  ", idempotencyKey: NOTE });
    expect(created.statusCode).toBe(201);
    expect(db.addDealNote).toHaveBeenCalledWith("org_1", "deal_1", "seat_1", { body: "Riya said the contract comes Monday", idempotencyKey: NOTE });
    expect((await app.inject({ method: "PATCH", url: "/deals/deal_1/notes/n1", payload: { body: "Contract came Tuesday" } })).statusCode).toBe(200);
    expect(db.updateDealNote).toHaveBeenCalledWith("org_1", "deal_1", "n1", "seat_1", { body: "Contract came Tuesday" });
    expect((await app.inject({ method: "DELETE", url: "/deals/deal_1/notes/n1" })).json()).toEqual({ deleted: true });
    expect(db.deleteDealNote).toHaveBeenCalledWith("org_1", "deal_1", "n1", "seat_1");

    expect((await post("/deals/deal_1/notes", { body: "x".repeat(2001), idempotencyKey: NOTE })).statusCode).toBe(400);
    expect((await post("/deals/deal_1/notes", { body: "   ", idempotencyKey: NOTE })).statusCode).toBe(400);
    expect((await post("/deals/deal_1/notes", { body: "fine", idempotencyKey: "short" })).statusCode).toBe(400);
    expect((await app.inject({ method: "PATCH", url: "/deals/deal_1/notes/n1", payload: { body: "x".repeat(2001) } })).statusCode).toBe(400);
  });
});
