import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { featuresOff } from "./features-off";
import type { PublicReviewDto } from "@dealdock/core";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

// The HTTP layer only: the repositories are stubbed, auth is a creator seat.
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  createReviewLink: vi.fn(),
  revokeReviewLink: vi.fn(async () => ({ id: "deal_1" })),
  getPublicReview: vi.fn(),
  decideReview: vi.fn(),
  reviewNotice: vi.fn(),
}));
const queued = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("../src/queues", () => ({ getNotificationsQueue: () => ({ add: queued }) }));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => {
    req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: "creator" };
  },
}));

const app = buildServer();
app.log.level = "silent";

const TOKEN = "b".repeat(32);
const review: PublicReviewDto = {
  creatorHandle: "diya.moves", brand: "Kesar & Clay", deliverable: "2 reels", draftUrl: "https://drive.example/reel-v1", note: null, round: 1,
  revisionsIncluded: 2, revisionsUsed: 0, brief: null, status: "open", decisionNote: null, decidedAt: null, expiresAt: "2027-01-13T10:00:00.000Z",
};
const on = () => vi.stubEnv("FEATURE_BRAND_REVIEW_ENABLED", "true");
const make = (body: unknown) => app.inject({ method: "POST", url: "/deals/deal_1/deliverables/d_1/review-links", payload: body as object });
// The decision route allows 10 answers a minute per address: tests that answer a lot use their own.
const decide = (body: unknown, token = TOKEN, remoteAddress = "127.0.0.1") => app.inject({ method: "POST", url: `/public/reviews/${token}/decision`, payload: body as object, remoteAddress });

beforeEach(() => {
  vi.mocked(db.createReviewLink).mockReset().mockImplementation(async (_org, _seat, dealId, deliverableId, input, token) => ({ link: { id: "r_1", dealId, deliverableId, token, draftUrl: input.draftUrl } as never, deal: { id: dealId } as never }));
  vi.mocked(db.getPublicReview).mockReset().mockResolvedValue(review);
  vi.mocked(db.decideReview).mockReset().mockResolvedValue({ ...review, status: "approved" });
  vi.mocked(db.reviewNotice).mockReset().mockResolvedValue({ orgId: "org_1", dealId: "deal_1", brand: "Kesar & Clay", deliverable: "2 reels", decision: "approved" });
  queued.mockClear();
});
beforeEach(featuresOff);
afterEach(() => vi.unstubAllEnvs());

describe("brand review while the flag is off", () => {
  it("has no routes, and reads nothing", async () => {
    expect((await make({ draftUrl: "https://drive.example/reel-v1" })).statusCode).toBe(404);
    expect((await app.inject({ method: "GET", url: `/public/reviews/${TOKEN}` })).json()).toEqual({ error: "feature_disabled" });
    expect((await decide({ decision: "approved" })).statusCode).toBe(404);
    expect((await app.inject({ method: "DELETE", url: "/deals/deal_1/review-links/r_1" })).statusCode).toBe(404);
    expect(db.createReviewLink).not.toHaveBeenCalled();
    expect(db.getPublicReview).not.toHaveBeenCalled();
    expect(db.decideReview).not.toHaveBeenCalled();
  });
});

describe("brand review links", () => {
  it("makes a link with a fresh unguessable token for an https draft", async () => {
    on();
    const made = await make({ draftUrl: "https://drive.example/reel-v1", note: "Cut 1, music not final" });
    expect(made.statusCode).toBe(201);
    const [org, seat, dealId, deliverableId, input, token] = vi.mocked(db.createReviewLink).mock.calls[0]!;
    expect([org, seat, dealId, deliverableId]).toEqual(["org_1", "seat_1", "deal_1", "d_1"]);
    expect(input).toEqual({ draftUrl: "https://drive.example/reel-v1", note: "Cut 1, music not final" });
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    await make({ draftUrl: "https://drive.example/reel-v1" });
    expect(vi.mocked(db.createReviewLink).mock.calls[1]![5]).not.toBe(token);
  });

  it("refuses a draft that isn't https, and unknown fields", async () => {
    on();
    expect((await make({ draftUrl: "http://drive.example/reel-v1" })).statusCode).toBe(400);
    expect((await make({ draftUrl: "https://drive.example/reel-v1", status: "approved" })).statusCode).toBe(400);
    expect(db.createReviewLink).not.toHaveBeenCalled();
  });

  it("turns a link off", async () => {
    on();
    expect((await app.inject({ method: "DELETE", url: "/deals/deal_1/review-links/r_1" })).statusCode).toBe(200);
    expect(db.revokeReviewLink).toHaveBeenCalledWith("org_1", "seat_1", "deal_1", "r_1");
  });
});

describe("the brand's page", () => {
  it("serves the review without caching or indexing, and 404s for a malformed or unknown token", async () => {
    on();
    const page = await app.inject({ method: "GET", url: `/public/reviews/${TOKEN}` });
    expect(page.json()).toEqual(review);
    expect(page.headers["cache-control"]).toBe("no-store");
    expect(page.headers["x-robots-tag"]).toContain("noindex");
    expect((await app.inject({ method: "GET", url: "/public/reviews/short" })).statusCode).toBe(404);
    expect(db.getPublicReview).toHaveBeenCalledTimes(1);
    vi.mocked(db.getPublicReview).mockResolvedValue(null);
    expect((await app.inject({ method: "GET", url: `/public/reviews/${TOKEN}` })).statusCode).toBe(404);
  });

  it("takes an approval, and asks a change request to say what to change", async () => {
    on();
    expect((await decide({ decision: "approved", name: "Meera" })).json().status).toBe("approved");
    expect(db.decideReview).toHaveBeenCalledWith(TOKEN, { decision: "approved", name: "Meera" });
    expect((await decide({ decision: "changes" })).statusCode).toBe(400);
    expect((await decide({ decision: "approved", seatId: "seat_9" })).statusCode).toBe(400);
    expect((await decide({ decision: "approved" }, "x".repeat(8))).statusCode).toBe(404);
  });

  it("pushes the creator once the brand has answered, and not for a refused answer", async () => {
    on();
    const ip = "10.0.0.2";
    await decide({ decision: "approved" }, TOKEN, ip);
    await vi.waitFor(() => expect(queued).toHaveBeenCalledTimes(1));
    expect(queued).toHaveBeenCalledWith("review-answered", { kind: "review_answered", orgId: "org_1", dealId: "deal_1", brand: "Kesar & Clay", deliverable: "2 reels", decision: "approved" });
    vi.mocked(db.decideReview).mockResolvedValue("closed");
    await decide({ decision: "approved" }, TOKEN, ip);
    await decide({ decision: "changes" }, TOKEN, ip);
    expect(queued).toHaveBeenCalledTimes(1);
    // A queue that's down doesn't fail the brand's answer.
    vi.mocked(db.decideReview).mockResolvedValue({ ...review, status: "approved" });
    queued.mockRejectedValueOnce(new Error("redis down") as never);
    expect((await decide({ decision: "approved" }, TOKEN, ip)).statusCode).toBe(200);
  });

  it("answers 409 once the link is answered or expired, and 404 once it's turned off", async () => {
    on();
    vi.mocked(db.decideReview).mockResolvedValue("closed");
    expect((await decide({ decision: "approved" })).json()).toEqual({ error: "review_closed" });
    vi.mocked(db.decideReview).mockResolvedValue(null);
    expect((await decide({ decision: "approved" })).statusCode).toBe(404);
  });
});
