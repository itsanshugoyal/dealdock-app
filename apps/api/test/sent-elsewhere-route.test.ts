import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@dealdock/core";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

// "I sent it in Instagram": the HTTP layer only, repositories stubbed. It records, and sends nothing.
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  markActiveUseStarted: vi.fn(async () => undefined),
  markThreadSentElsewhere: vi.fn(),
}));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => {
    req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: "creator" };
  },
}));

const app = buildServer();
app.log.level = "silent";
const waitingSince = new Date("2026-12-16T16:30:00Z");

beforeEach(() => {
  vi.mocked(db.markThreadSentElsewhere).mockReset().mockResolvedValue({ state: "waiting", waitingSince } as never);
});

describe("POST /threads/:id/sent-elsewhere", () => {
  it("moves the conversation to waiting for this workspace and answers with the new clock", async () => {
    const res = await app.inject({ method: "POST", url: "/threads/t_1/sent-elsewhere" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ state: "waiting", waitingSince: waitingSince.toISOString() });
    expect(db.markThreadSentElsewhere).toHaveBeenCalledWith("org_1", { threadId: "t_1", seatId: "seat_1" });
  });

  it("is a plain 404 for another workspace's conversation", async () => {
    vi.mocked(db.markThreadSentElsewhere).mockRejectedValue(new DomainError("thread not in org", 404));
    const res = await app.inject({ method: "POST", url: "/threads/t_other/sent-elsewhere" });
    expect(res.statusCode).toBe(404);
  });
});
