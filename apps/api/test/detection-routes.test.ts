import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { featuresOff } from "./features-off";
import type { PaymentHintDto, PostSuggestionDto } from "@dealdock/core";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

// The HTTP layer and the scan: the repositories are stubbed, auth is a creator seat, the account is the mock adapter.
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  listPostScanAccounts: vi.fn(),
  getConnectedAccount: vi.fn(),
  claimPostScan: vi.fn(),
  recordRecentPosts: vi.fn(),
  listPostSuggestions: vi.fn(),
  confirmPostSuggestion: vi.fn(async () => ({ id: "deal_1" })),
  dismissPostSuggestion: vi.fn(async () => undefined),
  listPaymentHints: vi.fn(),
  dismissPaymentHint: vi.fn(async () => undefined),
  restorePostSuggestion: vi.fn(async () => undefined),
  restorePaymentHint: vi.fn(async () => undefined),
}));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => {
    req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: "creator" };
  },
}));

const app = buildServer();
app.log.level = "silent";

const suggestion: PostSuggestionDto = {
  id: "ps_1", igAccountId: "ig_1", dealId: "deal_1", deliverableId: "d1", permalink: "https://www.instagram.com/reel/MOCKREEL01/", caption: "#ad Race day", postedAt: null, mediaType: "VIDEO",
  reasons: ["brand_tagged"], checks: { brief: [], disclosure: ["label_upfront"] }, createdAt: "2026-12-14T10:00:00.000Z",
};
const hint: PaymentHintDto = { id: "msg_1", dealId: "deal_1", invoiceId: null, tdsMinor: null, threadId: "t_1", sameThread: true, amountMinor: null, currencyCode: null, excerpt: "Payment done.", at: "2026-12-14T10:00:00.000Z" };
const posts = () => vi.stubEnv("FEATURE_POST_DETECTION_ENABLED", "true");
const payments = () => vi.stubEnv("FEATURE_PAYMENT_DETECTION_ENABLED", "true");

beforeEach(() => {
  vi.mocked(db.listPostScanAccounts).mockReset().mockResolvedValue(["ig_1"]);
  vi.mocked(db.getConnectedAccount).mockReset().mockResolvedValue({ accountId: "ig_1", platformUserId: "1784", handle: "diya.moves", accessToken: "t", refreshToken: null, provider: "mock", status: "active" } as never);
  vi.mocked(db.claimPostScan).mockReset().mockResolvedValue(true);
  vi.mocked(db.recordRecentPosts).mockReset().mockResolvedValue(1);
  vi.mocked(db.listPostSuggestions).mockReset().mockResolvedValue([suggestion]);
  vi.mocked(db.listPaymentHints).mockReset().mockResolvedValue([hint]);
});
beforeEach(featuresOff);
afterEach(() => vi.unstubAllEnvs());

describe("with the flags off", () => {
  it("has no post or payment routes, and reads nothing", async () => {
    for (const [method, url] of [["GET", "/posts/suggestions"], ["POST", "/posts/scan"], ["POST", "/posts/suggestions/ps_1/confirm"], ["POST", "/posts/suggestions/ps_1/dismiss"], ["POST", "/posts/suggestions/ps_1/restore"], ["GET", "/deals/payment-hints"], ["POST", "/deals/payment-hints/msg_1/dismiss"], ["POST", "/deals/payment-hints/msg_1/restore"]] as const) {
      const res = await app.inject({ method, url });
      expect(res.statusCode, url).toBe(404);
      expect(res.json(), url).toEqual({ error: "feature_disabled" });
    }
    expect(db.listPostScanAccounts).not.toHaveBeenCalled();
    expect(db.listPostSuggestions).not.toHaveBeenCalled();
    expect(db.listPaymentHints).not.toHaveBeenCalled();
  });
});

describe("posts read from Instagram", () => {
  it("reads each account's recent posts once it's claimed, then lists what's waiting", async () => {
    posts();
    const res = await app.inject({ method: "POST", url: "/posts/scan" });
    expect(res.json()).toEqual({ suggestions: [suggestion] });
    expect(db.claimPostScan).toHaveBeenCalledWith("org_1", "ig_1", expect.any(Date));
    const [org, account, read] = vi.mocked(db.recordRecentPosts).mock.calls[0]!;
    expect([org, account]).toEqual(["org_1", "ig_1"]);
    expect(read.map((post) => post.permalink)).toEqual(["https://www.instagram.com/reel/MOCKREEL01/", "https://www.instagram.com/p/MOCKPOST02/"]);
  });

  it("doesn't read an account read in the last 30 minutes, or one that needs reconnecting", async () => {
    posts();
    vi.mocked(db.claimPostScan).mockResolvedValue(false);
    await app.inject({ method: "POST", url: "/posts/scan" });
    vi.mocked(db.claimPostScan).mockResolvedValue(true);
    vi.mocked(db.getConnectedAccount).mockResolvedValue({ accountId: "ig_1", provider: "mock", status: "token_expired" } as never);
    await app.inject({ method: "POST", url: "/posts/scan" });
    expect(db.recordRecentPosts).not.toHaveBeenCalled();
  });

  it("lists, confirms and dismisses for the seat's own workspace", async () => {
    posts();
    expect((await app.inject({ method: "GET", url: "/posts/suggestions" })).json()).toEqual({ suggestions: [suggestion] });
    expect(db.recordRecentPosts).not.toHaveBeenCalled();
    expect((await app.inject({ method: "POST", url: "/posts/suggestions/ps_1/confirm" })).json()).toEqual({ id: "deal_1" });
    expect(db.confirmPostSuggestion).toHaveBeenCalledWith("org_1", "seat_1", "ps_1");
    expect((await app.inject({ method: "POST", url: "/posts/suggestions/ps_1/dismiss" })).json()).toEqual({ ok: true });
    expect(db.dismissPostSuggestion).toHaveBeenCalledWith("org_1", "seat_1", "ps_1");
    expect((await app.inject({ method: "POST", url: "/posts/suggestions/ps_1/restore" })).json()).toEqual({ ok: true });
    expect(db.restorePostSuggestion).toHaveBeenCalledWith("org_1", "seat_1", "ps_1");
  });
});

describe("payments read from messages", () => {
  it("lists hints and dismisses one", async () => {
    payments();
    expect((await app.inject({ method: "GET", url: "/deals/payment-hints" })).json()).toEqual({ hints: [hint] });
    expect((await app.inject({ method: "POST", url: "/deals/payment-hints/msg_1/dismiss" })).statusCode).toBe(200);
    expect(db.dismissPaymentHint).toHaveBeenCalledWith("org_1", "seat_1", "msg_1");
    expect((await app.inject({ method: "POST", url: "/deals/payment-hints/msg_1/restore" })).statusCode).toBe(200);
    expect(db.restorePaymentHint).toHaveBeenCalledWith("org_1", "seat_1", "msg_1");
  });
});
