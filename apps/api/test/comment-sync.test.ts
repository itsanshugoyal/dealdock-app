import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as db from "@dealdock/db";
import { MockInstagramAdapter, RateBudgetExceededError, TokenExpiredError, type InboundComment } from "@dealdock/messaging";
import { commentsSince, syncKeywordComments } from "../src/comment-sync";

vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  getConnectedAccount: vi.fn(),
  enqueueIngestionOutbox: vi.fn(async () => ({ id: "o1", dedupeKey: "k" })),
}));

const NOW = Date.parse("2026-12-25T10:00:00Z");
const HOUR = 3_600_000;
const account = { orgId: "org_1", igAccountId: "ig_1", igUserId: "178", handle: "diya.moves", commentKeywords: ["PRICE"], lastBackfillAt: new Date(NOW - 120_000) };
const comment = (commentId: string, overrides: Partial<InboundComment> = {}): InboundComment => ({
  accountPlatformUserId: "178", commentId, mediaId: "m1", mediaProductType: "REELS", commenterId: "u1", commenterHandle: "fan.one",
  text: "price?", commentedAt: new Date(NOW - HOUR), ...overrides,
});
const read = vi.spyOn(MockInstagramAdapter.prototype, "listRecentComments");

beforeEach(() => {
  vi.stubEnv("META_COMMENTS_ENABLED", "true");
  vi.mocked(db.getConnectedAccount).mockResolvedValue({ accountId: "ig_1", platformUserId: "178", handle: "diya.moves", accessToken: "t", provider: "mock", status: "active" } as never);
  read.mockResolvedValue([]);
});
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

describe("reading keyword comments with the two-minute sync", () => {
  it("queues a keyword comment under the webhook's key, and leaves the rest unstored", async () => {
    read.mockResolvedValue([
      comment("c1"),
      comment("c2", { text: "so pretty" }),
      comment("c3", { commenterHandle: "Diya.Moves" }),
      comment("c4", { commentedAt: new Date(NOW - 30 * HOUR) }),
    ]);
    expect(await syncKeywordComments(account, NOW)).toBe(1);
    expect(vi.mocked(db.enqueueIngestionOutbox).mock.calls).toEqual([["org_1", {
      kind: "comment_lead",
      dedupeKey: "instagram:comment:ig_1:c1",
      payload: { igAccountId: "ig_1", commentId: "c1", mediaId: "m1", commenterIgId: "u1", commenterHandle: "fan.one", text: "price?", keyword: "PRICE", commentedAt: new Date(NOW - HOUR).toISOString() },
    }]]);
  });

  it("asks Instagram for nothing while comment leads are off or the creator has no keywords", async () => {
    expect(await syncKeywordComments({ ...account, commentKeywords: [] }, NOW)).toBe(0);
    vi.stubEnv("META_COMMENTS_ENABLED", "false");
    expect(await syncKeywordComments(account, NOW)).toBe(0);
    expect(db.getConnectedAccount).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });

  it("a refused read or a spent budget waits for the next run; an expired token is passed on", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    read.mockRejectedValueOnce(new Error("Graph API error 10: no permission"));
    expect(await syncKeywordComments(account, NOW)).toBe(0);
    read.mockRejectedValueOnce(new RateBudgetExceededError("ig_1", 1));
    expect(await syncKeywordComments(account, NOW)).toBe(0);
    expect(warn).toHaveBeenCalledTimes(2);
    read.mockRejectedValueOnce(new TokenExpiredError("ig_1"));
    await expect(syncKeywordComments(account, NOW)).rejects.toBeInstanceOf(TokenExpiredError);
    warn.mockRestore();
  });

  it("looks back a day, further after an outage, never past the 7 days a reply is allowed", () => {
    expect(commentsSince(new Date(NOW - 120_000), NOW)).toEqual(new Date(NOW - 24 * HOUR));
    expect(commentsSince(null, NOW)).toEqual(new Date(NOW - 24 * HOUR));
    expect(commentsSince(new Date(NOW - 72 * HOUR), NOW)).toEqual(new Date(NOW - 72 * HOUR));
    expect(commentsSince(new Date(NOW - 30 * 24 * HOUR), NOW)).toEqual(new Date(NOW - 7 * 24 * HOUR));
  });
});
