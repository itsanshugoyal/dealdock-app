import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { featuresOff } from "./features-off";
import { DEFAULT_LEAVE_TO_ME, type LeaveToMeResponse } from "@dealdock/core";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

const seat = vi.hoisted(() => ({ role: "creator" }));
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  getLeaveToMe: vi.fn(),
  saveLeaveToMe: vi.fn(),
  resolveInboxOwner: vi.fn(async () => ({ id: "ig_1", handle: "diya" })),
}));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => { req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: seat.role }; },
}));

const app = buildServer();
app.log.level = "silent";
const answer: LeaveToMeResponse = { igAccountId: "ig_1", settings: DEFAULT_LEAVE_TO_ME, saved: false };
const settings = { ...DEFAULT_LEAVE_TO_ME, topics: { ...DEFAULT_LEAVE_TO_ME.topics, discount: true }, holdingLine: "Give me a day on this one." };
const put = (payload: unknown) => app.inject({ method: "PUT", url: "/leave-to-me", payload: payload as object });

beforeEach(() => {
  seat.role = "creator";
  vi.mocked(db.getLeaveToMe).mockReset().mockResolvedValue(answer);
  vi.mocked(db.saveLeaveToMe).mockReset().mockResolvedValue({ ...answer, settings, saved: true });
});
beforeEach(featuresOff);
afterEach(() => vi.unstubAllEnvs());

describe("Leave to me routes", () => {
  it("answer feature_disabled while the flag is off", async () => {
    for (const response of [await app.inject({ method: "GET", url: "/leave-to-me" }), await put({ igAccountId: "ig_1", settings })]) {
      expect([response.statusCode, response.json()]).toEqual([404, { error: "feature_disabled" }]);
    }
    expect(db.getLeaveToMe).not.toHaveBeenCalled();
    expect(db.saveLeaveToMe).not.toHaveBeenCalled();
  });

  it("read the solo creator's settings, or the one asked for", async () => {
    vi.stubEnv("FEATURE_LEAVE_TO_ME_ENABLED", "true");
    expect((await app.inject({ method: "GET", url: "/leave-to-me" })).json()).toEqual(answer);
    await app.inject({ method: "GET", url: "/leave-to-me?igAccountId=ig_2" });
    expect(db.getLeaveToMe).toHaveBeenLastCalledWith("org_1", "ig_2");
  });

  it("save valid settings and refuse broken ones", async () => {
    vi.stubEnv("FEATURE_LEAVE_TO_ME_ENABLED", "true");
    expect((await put({ igAccountId: "ig_1", settings })).statusCode).toBe(200);
    expect(db.saveLeaveToMe).toHaveBeenCalledWith("org_1", "ig_1", "seat_1", settings);
    expect((await put({ igAccountId: "ig_1", settings: { ...settings, holdingLine: " " } })).statusCode).toBe(400);
    expect((await put({ igAccountId: "ig_1", settings: { ...settings, topics: {} } })).statusCode).toBe(400);
    expect((await put({ settings })).statusCode).toBe(400);
  });

  it("let only those who manage settings change it", async () => {
    vi.stubEnv("FEATURE_LEAVE_TO_ME_ENABLED", "true");
    for (const role of ["assistant", "manager"]) {
      seat.role = role;
      expect((await put({ igAccountId: "ig_1", settings })).statusCode).toBe(403);
      expect((await app.inject({ method: "GET", url: "/leave-to-me" })).statusCode).toBe(200);
    }
    expect(db.saveLeaveToMe).not.toHaveBeenCalled();
  });
});
