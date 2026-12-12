import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@dealdock/core";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

// The HTTP layer only: the reset, its row lock and the "running" answer are covered by the db integration test.
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  resolveVoiceAccount: vi.fn(),
  rebuildVoiceProfile: vi.fn(),
}));
const seat = vi.hoisted(() => ({ role: "creator" }));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => {
    req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: seat.role };
  },
}));

const app = buildServer();
app.log.level = "silent";

const startedAt = new Date("2026-12-12T10:00:00.000Z");
const rebuild = (payload: Record<string, unknown> = { igAccountId: "ig_2" }) => app.inject({ method: "POST", url: "/voice/rebuild", payload });

beforeEach(() => {
  seat.role = "creator";
  vi.mocked(db.resolveVoiceAccount).mockReset().mockImplementation(async (_org, id) => ({ id: id ?? "ig_1", handle: "diya.moves" }));
  vi.mocked(db.rebuildVoiceProfile).mockReset().mockResolvedValue({ status: "started", startedAt });
});

describe("POST /voice/rebuild", () => {
  it("rebuilds the named creator account of the caller's org, or its first one", async () => {
    const response = await rebuild();
    expect([response.statusCode, response.json()]).toEqual([202, { status: "started", startedAt: startedAt.toISOString() }]);
    expect(db.resolveVoiceAccount).toHaveBeenCalledWith("org_1", "ig_2");
    expect(db.rebuildVoiceProfile).toHaveBeenCalledWith("org_1", "seat_1", "ig_2");

    expect((await rebuild({})).statusCode).toBe(202);
    expect(db.rebuildVoiceProfile).toHaveBeenLastCalledWith("org_1", "seat_1", "ig_1");
  });

  it("answers a second click with the rebuild already running", async () => {
    vi.mocked(db.rebuildVoiceProfile).mockResolvedValueOnce({ status: "started", startedAt }).mockResolvedValueOnce({ status: "running", startedAt });
    expect((await rebuild()).statusCode).toBe(202);
    const again = await rebuild();
    expect([again.statusCode, again.json()]).toEqual([200, { status: "running", startedAt: startedAt.toISOString() }]);
  });

  it("needs the same permission as the other voice settings", async () => {
    for (const role of ["assistant", "manager"]) {
      seat.role = role;
      const response = await rebuild();
      expect([response.statusCode, response.json()]).toEqual([403, { error: "forbidden", action: "manage_settings" }]);
    }
    expect(db.rebuildVoiceProfile).not.toHaveBeenCalled();
  });

  it("never reaches another org's account", async () => {
    vi.mocked(db.resolveVoiceAccount).mockRejectedValueOnce(new DomainError("ig_account_not_in_org", 404));
    const response = await rebuild({ igAccountId: "ig_foreign" });
    expect([response.statusCode, response.json()]).toEqual([404, { error: "not_found" }]);
    expect(db.rebuildVoiceProfile).not.toHaveBeenCalled();
  });

  it("refuses without consent, and a malformed account", async () => {
    vi.mocked(db.rebuildVoiceProfile).mockRejectedValueOnce(new DomainError("voice_consent_required", 409));
    const response = await rebuild();
    expect([response.statusCode, response.json()]).toEqual([409, { error: "voice_consent_required" }]);
    expect((await rebuild({ igAccountId: "" })).statusCode).toBe(400);
  });
});
