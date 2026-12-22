import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { featuresOff } from "./features-off";
import { EMPTY_KNOWLEDGE, type KnowledgeResponse } from "@dealdock/core";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

// The HTTP layer and the sync helper: the repositories are stubbed, the account is a mock one, auth is a creator seat.
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  getKnowledge: vi.fn(),
  resolveInboxOwner: vi.fn(async () => ({ id: "ig_1", handle: "diya" })),
  creatorAccountIdOf: vi.fn(async (_org: string, id: string) => (id === "inbox_1" ? "ig_1" : id)),
  instagramProfileFetchedAt: vi.fn(),
  saveInstagramProfile: vi.fn(async () => undefined),
  getConnectedAccount: vi.fn(),
  setRateCardStats: vi.fn(async () => undefined),
  getPublicRateCard: vi.fn(async () => ({ handle: "diya", currencyCode: "INR", locale: "en-IN", offers: [] })),
}));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => {
    req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: "creator" };
  },
}));

const app = buildServer();
app.log.level = "silent";

const answer: KnowledgeResponse = { igAccountId: "ig_1", knowledge: EMPTY_KNOWLEDGE, pastBrands: [], updatedAt: null, instagram: null, suggestions: [] };
const connected = { id: "ig_1", orgId: "org_1", provider: "mock", status: "active", platformUserId: "1784", handle: "diya.moves", accessToken: "mock" };
const TOKEN = "a".repeat(32);

beforeEach(() => {
  vi.mocked(db.getKnowledge).mockReset().mockResolvedValue(answer);
  vi.mocked(db.instagramProfileFetchedAt).mockReset().mockResolvedValue(null);
  vi.mocked(db.saveInstagramProfile).mockClear();
  vi.mocked(db.getConnectedAccount).mockReset().mockResolvedValue(connected as never);
  vi.mocked(db.setRateCardStats).mockClear();
  vi.mocked(db.getPublicRateCard).mockClear();
});
beforeEach(featuresOff);
afterEach(() => vi.unstubAllEnvs());

describe("Instagram profile sync", () => {
  it("answers feature_disabled while the flag is off, and never reads Instagram", async () => {
    const refresh = await app.inject({ method: "POST", url: "/knowledge/instagram/refresh", payload: {} });
    const stats = await app.inject({ method: "PUT", url: "/offers/rate-card/ig_1/stats", payload: { show: true } });
    for (const response of [refresh, stats]) expect([response.statusCode, response.json()]).toEqual([404, { error: "feature_disabled" }]);
    expect(db.getConnectedAccount).not.toHaveBeenCalled();
    expect(db.setRateCardStats).not.toHaveBeenCalled();
  });

  it("reads the creator's profile, stores the summary and answers with About you", async () => {
    vi.stubEnv("FEATURE_INSTAGRAM_PROFILE_SYNC_ENABLED", "true");
    const response = await app.inject({ method: "POST", url: "/knowledge/instagram/refresh", payload: {} });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(answer);
    const [org, account, profile] = vi.mocked(db.saveInstagramProfile).mock.calls[0]!;
    expect([org, account]).toEqual(["org_1", "ig_1"]);
    expect(profile).toMatchObject({ username: "diya.moves", followers: 48_200, sampleSize: 3, website: "https://example.com/kit" });
  });

  it("refreshes an email inbox's creator account, and at most once per ten minutes", async () => {
    vi.stubEnv("FEATURE_INSTAGRAM_PROFILE_SYNC_ENABLED", "true");
    await app.inject({ method: "POST", url: "/knowledge/instagram/refresh", payload: { igAccountId: "inbox_1" } });
    expect(db.getConnectedAccount).toHaveBeenLastCalledWith("org_1", "ig_1");
    vi.mocked(db.instagramProfileFetchedAt).mockResolvedValue(new Date(Date.now() - 60_000));
    vi.mocked(db.saveInstagramProfile).mockClear();
    expect((await app.inject({ method: "POST", url: "/knowledge/instagram/refresh", payload: {} })).statusCode).toBe(200);
    expect(db.saveInstagramProfile).not.toHaveBeenCalled();
  });

  it("says when the account needs reconnecting or can't be read", async () => {
    vi.stubEnv("FEATURE_INSTAGRAM_PROFILE_SYNC_ENABLED", "true");
    vi.mocked(db.getConnectedAccount).mockResolvedValue({ ...connected, status: "token_expired" } as never);
    expect((await app.inject({ method: "POST", url: "/knowledge/instagram/refresh", payload: {} })).json()).toEqual({ error: "instagram_reconnect_required" });
    vi.mocked(db.getConnectedAccount).mockResolvedValue({ ...connected, provider: "gmail" } as never);
    const gmail = await app.inject({ method: "POST", url: "/knowledge/instagram/refresh", payload: {} });
    expect([gmail.statusCode, gmail.json()]).toEqual([409, { error: "profile_unavailable" }]);
    expect(db.saveInstagramProfile).not.toHaveBeenCalled();
  });

  it("refuses a body it doesn't know", async () => {
    vi.stubEnv("FEATURE_INSTAGRAM_PROFILE_SYNC_ENABLED", "true");
    expect((await app.inject({ method: "POST", url: "/knowledge/instagram/refresh", payload: { igAccountId: "ig_1", token: "x" } })).statusCode).toBe(400);
  });
});

describe("the rate card as a media kit", () => {
  it("turns the creator's numbers on and off", async () => {
    vi.stubEnv("FEATURE_INSTAGRAM_PROFILE_SYNC_ENABLED", "true");
    const response = await app.inject({ method: "PUT", url: "/offers/rate-card/ig_1/stats", payload: { show: true } });
    expect(response.json()).toEqual({ igAccountId: "ig_1", show: true });
    expect(db.setRateCardStats).toHaveBeenCalledWith("org_1", "seat_1", "ig_1", true);
    expect((await app.inject({ method: "PUT", url: "/offers/rate-card/ig_1/stats", payload: { show: "yes" } })).statusCode).toBe(400);
  });

  it("asks for the numbers on the public card only while the flag is on", async () => {
    await app.inject({ method: "GET", url: `/public/rate-cards/${TOKEN}` });
    expect(db.getPublicRateCard).toHaveBeenLastCalledWith(TOKEN, expect.objectContaining({ stats: false }));
    vi.stubEnv("FEATURE_INSTAGRAM_PROFILE_SYNC_ENABLED", "true");
    await app.inject({ method: "GET", url: `/public/rate-cards/${TOKEN}` });
    expect(db.getPublicRateCard).toHaveBeenLastCalledWith(TOKEN, expect.objectContaining({ stats: true }));
  });
});
