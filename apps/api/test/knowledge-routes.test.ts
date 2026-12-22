import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { featuresOff } from "./features-off";
import { EMPTY_KNOWLEDGE, type KnowledgeResponse } from "@dealdock/core";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

// The HTTP layer only: the repositories are stubbed, auth is a creator seat.
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  getKnowledge: vi.fn(),
  saveKnowledge: vi.fn(),
  resolveInboxOwner: vi.fn(async () => ({ id: "ig_1", handle: "diya" })),
}));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => {
    req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: "creator" };
  },
}));

const app = buildServer();
app.log.level = "silent";

const answer: KnowledgeResponse = { igAccountId: "ig_1", knowledge: EMPTY_KNOWLEDGE, pastBrands: ["GlowTonic"], updatedAt: null };
const knowledge = { ...EMPTY_KNOWLEDGE, wontDo: ["alcohol"], faqs: [{ question: "Media kit?", answer: "Here: https://diya.example/kit" }] };

beforeEach(() => {
  vi.mocked(db.getKnowledge).mockReset().mockResolvedValue(answer);
  vi.mocked(db.saveKnowledge).mockReset().mockResolvedValue({ ...answer, knowledge });
});
beforeEach(featuresOff);
afterEach(() => vi.unstubAllEnvs());

describe("About you routes", () => {
  it("answer feature_disabled while the flag is off", async () => {
    const read = await app.inject({ method: "GET", url: "/knowledge" });
    const write = await app.inject({ method: "PUT", url: "/knowledge", payload: { igAccountId: "ig_1", knowledge } });
    for (const response of [read, write]) expect([response.statusCode, response.json()]).toEqual([404, { error: "feature_disabled" }]);
    expect(db.getKnowledge).not.toHaveBeenCalled();
    expect(db.saveKnowledge).not.toHaveBeenCalled();
  });

  it("read the solo creator's About you, or the one asked for", async () => {
    vi.stubEnv("FEATURE_CREATOR_KNOWLEDGE_ENABLED", "true");
    expect((await app.inject({ method: "GET", url: "/knowledge" })).json()).toEqual(answer);
    expect(db.getKnowledge).toHaveBeenLastCalledWith("org_1", "ig_1");
    await app.inject({ method: "GET", url: "/knowledge?igAccountId=ig_2" });
    expect(db.getKnowledge).toHaveBeenLastCalledWith("org_1", "ig_2");
  });

  it("save a valid About you and refuse a bad one", async () => {
    vi.stubEnv("FEATURE_CREATOR_KNOWLEDGE_ENABLED", "true");
    expect((await app.inject({ method: "PUT", url: "/knowledge", payload: { igAccountId: "ig_1", knowledge } })).statusCode).toBe(200);
    expect(db.saveKnowledge).toHaveBeenCalledWith("org_1", "ig_1", "seat_1", knowledge);
    const insecure = { ...knowledge, you: { ...knowledge.you, links: ["http://diya.example"] } };
    expect((await app.inject({ method: "PUT", url: "/knowledge", payload: { igAccountId: "ig_1", knowledge: insecure } })).statusCode).toBe(400);
    expect((await app.inject({ method: "PUT", url: "/knowledge", payload: { knowledge } })).statusCode).toBe(400);
  });
});
