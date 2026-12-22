import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { featuresOff } from "./features-off";
import { normalizeDealTerms, type DealDto } from "@dealdock/core";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

// The HTTP layer only: the repositories are stubbed, auth is a creator seat.
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  getDeal: vi.fn(),
  updateDeal: vi.fn(),
  updateDeliverable: vi.fn(),
}));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => {
    req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: "creator" };
  },
}));

const app = buildServer();
app.log.level = "silent";

const deal = { id: "deal_1", stage: "agreed", terms: normalizeDealTerms({ deliverables: [{ id: "d1", label: "1 reel", dueAt: null, done: false }] }), invoices: [] } as unknown as DealDto;
const brief = { mustInclude: ["Show the texture"], hashtags: ["#ad"], mentions: ["@lumen"], links: [], promoCode: "DIYA10", avoid: [], productShipped: true, productReceived: false, checked: [] };
const patchItem = (payload: unknown) => app.inject({ method: "PATCH", url: "/deals/deal_1/deliverables/d1", payload: payload as never });
const putBrief = (payload: unknown) => app.inject({ method: "PUT", url: "/deals/deal_1/brief", payload: payload as never });

beforeEach(() => {
  vi.mocked(db.getDeal).mockReset().mockResolvedValue(deal);
  vi.mocked(db.updateDeliverable).mockReset().mockResolvedValue(deal);
  vi.mocked(db.updateDeal).mockReset().mockResolvedValue(deal);
});
beforeEach(featuresOff);
afterEach(() => vi.unstubAllEnvs());

describe("deals workspace routes", () => {
  it("answer feature_disabled while the flag is off, and touch nothing", async () => {
    for (const response of [await patchItem({ status: "approval" }), await putBrief(brief)]) {
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ error: "feature_disabled" });
    }
    expect(db.updateDeliverable).not.toHaveBeenCalled();
    expect(db.updateDeal).not.toHaveBeenCalled();
  });

  it("move a deliverable along, marking it done and dated once it's posted", async () => {
    vi.stubEnv("FEATURE_DEALS_WORKSPACE_ENABLED", "true");
    expect((await patchItem({ status: "approval", goLiveAt: "2026-12-20T12:00:00.000Z" })).statusCode).toBe(200);
    expect(db.updateDeliverable).toHaveBeenLastCalledWith("org_1", "deal_1", "seat_1", "d1", { status: "approval", done: false, goLiveAt: "2026-12-20T12:00:00.000Z", approvedVia: null, approvedAt: null });
    await patchItem({ status: "posted" });
    expect(db.updateDeliverable).toHaveBeenLastCalledWith("org_1", "deal_1", "seat_1", "d1", expect.objectContaining({ status: "posted", done: true, postedAt: expect.any(String) }));
  });

  it("refuse unknown statuses, extra fields, empty bodies and deliverables that aren't on the deal", async () => {
    vi.stubEnv("FEATURE_DEALS_WORKSPACE_ENABLED", "true");
    expect((await patchItem({ status: "shipped" })).statusCode).toBe(400);
    expect((await patchItem({ status: "posted", done: false })).statusCode).toBe(400);
    expect((await patchItem({})).statusCode).toBe(400);
    expect((await app.inject({ method: "PATCH", url: "/deals/deal_1/deliverables/nope", payload: { status: "posted" } })).statusCode).toBe(404);
  });

  it("save the brief through the deal's terms, and refuse a bad one", async () => {
    vi.stubEnv("FEATURE_DEALS_WORKSPACE_ENABLED", "true");
    expect((await putBrief(brief)).statusCode).toBe(200);
    expect(db.updateDeal).toHaveBeenCalledWith("org_1", "deal_1", "seat_1", { terms: { brief } });
    expect((await putBrief({ ...brief, links: ["http://insecure.example"] })).statusCode).toBe(400);
  });
});
