import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as db from "@dealdock/db";
import { RateBudgetExceededError, TokenExpiredError } from "@dealdock/messaging";
import { syncUnsentMessages } from "../src/unsent-sync";

const { adapter } = vi.hoisted(() => ({ adapter: { listedMessages: vi.fn(), isMessageGone: vi.fn() } }));
vi.mock("../src/graph", () => ({ getGraphAdapter: () => adapter }));
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  getConnectedAccount: vi.fn(),
  listRecentInboundIds: vi.fn(),
  markMessageUnsent: vi.fn(async () => true),
}));

const NOW = Date.parse("2026-12-25T10:00:00Z");
const MINUTE = 60_000;
const account = { orgId: "org_1", igAccountId: "ig_1" };
const connected = { accountId: "ig_1", platformUserId: "178", handle: "diya.moves", accessToken: "t", provider: "instagram_graph", status: "active", tokenRefreshedAt: new Date(NOW - 24 * 60 * MINUTE) };
const at = (minutesAgo: number) => new Date(NOW - minutesAgo * MINUTE);
const stored = (igMessageId: string, minutesAgo: number, participantIgId = "u1") => ({ igMessageId, sentAt: at(minutesAgo), participantIgId, conversationId: `conv-${participantIgId}` });
const listed = (messages: Array<[string, number]>, complete = true) => ({ messages: messages.map(([id, minutesAgo]) => ({ id, sentAt: at(minutesAgo) })), complete });
const run = () => syncUnsentMessages(account, NOW);

beforeEach(() => {
  vi.mocked(db.getConnectedAccount).mockResolvedValue(connected as never);
  adapter.isMessageGone.mockResolvedValue(true);
});
afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); adapter.listedMessages.mockReset(); });

describe("noticing unsent messages with the two-minute sync", () => {
  it("erases a message its conversation no longer lists and Instagram no longer has", async () => {
    vi.mocked(db.listRecentInboundIds).mockResolvedValue([stored("kept", 5), stored("gone", 10)]);
    adapter.listedMessages.mockResolvedValue(listed([["kept", 5]]));
    expect(await run()).toBe(1);
    expect(adapter.listedMessages).toHaveBeenCalledWith(connected, "u1", "conv-u1");
    expect(vi.mocked(db.markMessageUnsent).mock.calls).toEqual([["org_1", { igAccountId: "ig_1", igMessageId: "gone", dedupeKey: "instagram:ingestion:ig_1:gone" }]]);
  });

  it("erases nothing while Instagram still has the message, and doesn't ask about it again", async () => {
    vi.mocked(db.listRecentInboundIds).mockResolvedValue([stored("other-id", 10)]);
    adapter.listedMessages.mockResolvedValue(listed([["reply", 5]]));
    adapter.isMessageGone.mockResolvedValue(false);
    expect(await run()).toBe(0);
    expect(await run()).toBe(0);
    expect(adapter.isMessageGone).toHaveBeenCalledOnce();
    expect(db.markMessageUnsent).not.toHaveBeenCalled();
  });

  it("asks about no message it can't tell is missing: an empty list, one older than the list, one just sent", async () => {
    vi.mocked(db.listRecentInboundIds).mockResolvedValue([stored("just-sent", 0.5, "u2"), stored("older", 30, "u2"), stored("only", 10, "u3")]);
    adapter.listedMessages.mockImplementation(async (_account: unknown, participant: string) => (participant === "u2" ? listed([["reply", 5]], false) : listed([])));
    expect(await run()).toBe(0);
    expect(adapter.isMessageGone).not.toHaveBeenCalled();
  });

  it("looks back two hours, never past the account's newest token", async () => {
    vi.mocked(db.listRecentInboundIds).mockResolvedValue([]);
    await run();
    vi.mocked(db.getConnectedAccount).mockResolvedValue({ ...connected, tokenRefreshedAt: at(3) } as never);
    await run();
    expect(vi.mocked(db.listRecentInboundIds).mock.calls.map((call) => call[2])).toEqual([at(120), at(3)]);
    expect(adapter.listedMessages).not.toHaveBeenCalled();
  });

  it("reads two conversations and two missing messages a run, to leave Graph calls for sending", async () => {
    vi.mocked(db.listRecentInboundIds).mockResolvedValue([stored("a1", 5), stored("a2", 6), stored("a3", 7), stored("b1", 8, "u2"), stored("c1", 9, "u3")]);
    adapter.listedMessages.mockResolvedValue(listed([["reply", 4]]));
    expect(await run()).toBe(2);
    expect(adapter.isMessageGone).toHaveBeenCalledTimes(2);
    vi.mocked(db.listRecentInboundIds).mockResolvedValue([stored("reply", 4), stored("reply", 4, "u2"), stored("reply", 4, "u3")]);
    adapter.listedMessages.mockClear();
    await run();
    expect(adapter.listedMessages).toHaveBeenCalledTimes(2);
  });

  it("a refused read waits for the next run; an expired token is passed on", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.mocked(db.listRecentInboundIds).mockResolvedValue([stored("x", 10)]);
    adapter.listedMessages.mockRejectedValueOnce(new RateBudgetExceededError("ig_1", 1));
    expect(await run()).toBe(0);
    adapter.listedMessages.mockResolvedValue(listed([["reply", 5]]));
    adapter.isMessageGone.mockRejectedValueOnce(new Error("Graph API error 10: no permission"));
    expect(await run()).toBe(0);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(db.markMessageUnsent).not.toHaveBeenCalled();
    adapter.listedMessages.mockRejectedValueOnce(new TokenExpiredError("ig_1"));
    await expect(run()).rejects.toBeInstanceOf(TokenExpiredError);
  });

  it("asks nothing of a disconnected or a sample account", async () => {
    for (const change of [{ status: "disconnected" }, { provider: "mock" }]) {
      vi.mocked(db.getConnectedAccount).mockResolvedValue({ ...connected, ...change } as never);
      expect(await run()).toBe(0);
    }
    expect(db.listRecentInboundIds).not.toHaveBeenCalled();
  });
});
