import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { featuresOff } from "./features-off";
import type { DealReadExtract, ExclusivityNote, OfferDto } from "@dealdock/core";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

// The HTTP layer only: the repositories are stubbed, auth is a creator seat.
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  getThreadDetail: vi.fn(),
  listOffers: vi.fn(),
  listActiveExclusivities: vi.fn(),
  listVoiceRules: vi.fn(),
  isSpeakingVoiceReady: vi.fn(async () => false),
  resolveDraftContext: vi.fn(async () => null),
}));
vi.mock("../src/profile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/profile")>()),
  isProfileStale: () => false,
}));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => {
    req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: "creator" };
  },
}));

const app = buildServer();
app.log.level = "silent";

const extract: DealReadExtract = {
  summary: "Launch campaign for our winter serum", asks: ["2 reels + 3 stories"], missing: ["Payment terms"], flags: [],
  deliverables: [{ format: "reel", count: 2 }, { format: "story", count: 3 }], usage: "Organic only, 3 months", exclusivity: null,
  budgetMinor: 15_000_000, giftingOnly: false, dates: [{ label: "Their launch", text: "December" }],
};
const clash: ExclusivityNote = { dealId: "deal_2", threadId: "t_2", counterpartyHandle: "kesarandclay", counterpartyName: "Kesar & Clay", exclusivity: "No other skincare brands", endsAt: "2027-01-20T18:29:59.000Z" };
const offer = (patch: Partial<OfferDto>): OfferDto => ({
  id: "o", igAccountId: null, name: "2 reels + 3 stories", dealType: "brand", priceMinMinor: 12_000_000, priceMaxMinor: 15_000_000, currencyCode: "INR",
  link: null, details: null, availability: null, addOns: null, active: true, sortOrder: 0, updatedAt: "2026-12-01T00:00:00.000Z", ...patch,
});
const detail = (patch: Record<string, unknown> = {}) => ({
  id: "t_1", igAccountId: "ig_1", participantHandle: "lumen", state: "open", waitingSince: null, nudgeDue: false, topLabel: "brand_deal",
  estValueMinMinor: 12_000_000, estValueMaxMinor: 15_000_000, estCurrencyCode: "INR", rationale: "Brief with a budget", lastInboundAt: new Date("2026-12-13T09:00:00Z"),
  source: "dm", channel: "instagram", messages: [], sendInFlight: false, currentDraft: null, closedDeals: [], dealSignal: null, subject: null, scamReason: null,
  deals: [], leadStage: null, leadPayments: [],
  participant: { handle: "lumen", name: "Lumen", avatarUrl: null, followerCount: null, verified: null, followsYou: null, closedTotalMinor: 0, closedDeals: 0, fetchedAt: new Date() },
  dealRead: { messageId: "m_1", extract, label: "brand_deal", modelVersion: "heuristic-fallback-1", generatedAt: "2026-12-13T09:00:01.000Z" },
  ...patch,
});
const get = () => app.inject({ method: "GET", url: "/threads/t_1" });

beforeEach(() => {
  vi.mocked(db.getThreadDetail).mockReset().mockResolvedValue(detail() as never);
  vi.mocked(db.listOffers).mockReset().mockResolvedValue([
    offer({ id: "o_other", igAccountId: "ig_other", name: "2 reels + 3 stories", priceMinMinor: 1 }),
    offer({ id: "o_off", active: false, priceMinMinor: 2 }),
    offer({ id: "o_mine" }),
  ]);
  vi.mocked(db.listActiveExclusivities).mockReset().mockResolvedValue([clash]);
  vi.mocked(db.listVoiceRules).mockReset().mockResolvedValue([]);
});
beforeEach(featuresOff);
afterEach(() => vi.unstubAllEnvs());

describe("GET /threads/:id dealRead", () => {
  it("is absent while the flag is off, and the offers aren't even read", async () => {
    const body = (await get()).json();
    expect(body).not.toHaveProperty("dealRead");
    expect(db.listOffers).not.toHaveBeenCalled();
  });

  it("serves the read with the creator's own price and running exclusivities when on", async () => {
    vi.stubEnv("FEATURE_DEAL_READ_ENABLED", "true");
    const read = (await get()).json().dealRead;
    expect(read).toMatchObject({
      messageId: "m_1", summary: "Launch campaign for our winter serum", budgetMinor: 15_000_000,
      asks: [{ text: "2 reels + 3 stories", state: "ok" }], missing: [{ text: "Payment terms", state: "miss" }],
      quote: { offerName: "2 reels + 3 stories", minMinor: 12_000_000, maxMinor: 15_000_000, exact: true, addOns: [] },
      clashes: [clash], mood: "curious",
    });
    expect(read.quote.holdBack).toBeNull();
    expect(db.listVoiceRules).toHaveBeenCalledWith("org_1", "ig_1", { statuses: ["active", "pinned"] });
  });

  it("holds the price back when the creator's rule says not to quote in a first reply", async () => {
    vi.stubEnv("FEATURE_DEAL_READ_ENABLED", "true");
    const rule = { id: "r_1", key: "brand.no_price_first", text: "Never quote prices in the first reply to a brand", scope: "brand_deal", status: "pinned" };
    vi.mocked(db.listVoiceRules).mockResolvedValue([rule] as never);
    vi.mocked(db.getThreadDetail).mockResolvedValue(detail({ lastOutboundAt: null }) as never);
    expect((await get()).json().dealRead.quote.holdBack).toBe("Never quote prices in the first reply to a brand");
    // Once the creator has replied, the rule no longer applies.
    vi.mocked(db.getThreadDetail).mockResolvedValue(detail({ lastOutboundAt: new Date("2026-12-13T10:00:00Z") }) as never);
    expect((await get()).json().dealRead.quote.holdBack).toBeNull();
  });

  it("never reads a likely scam or anything that isn't money", async () => {
    vi.stubEnv("FEATURE_DEAL_READ_ENABLED", "true");
    vi.mocked(db.getThreadDetail).mockResolvedValue(detail({ scamReason: "They're asking you to pay to take part." }) as never);
    expect((await get()).json().dealRead).toBeNull();
    vi.mocked(db.getThreadDetail).mockResolvedValue(detail({ topLabel: "fan" }) as never);
    expect((await get()).json().dealRead).toBeNull();
    vi.mocked(db.getThreadDetail).mockResolvedValue(detail({ dealRead: null }) as never);
    expect((await get()).json().dealRead).toBeNull();
  });
});

describe("GET /threads/:id currentDraft", () => {
  it("says which message the draft answers, so the web can tell when they've written since", async () => {
    vi.mocked(db.resolveDraftContext).mockResolvedValue(null);
    vi.mocked(db.getThreadDetail).mockResolvedValue(detail({
      currentDraft: { id: "d1", body: "Hi", kind: "reply", status: "ready", version: 1, label: null, instruction: null, chips: [], alternatives: [], chosenAlternative: null, generationContext: null, replyToMessageId: "m_1" },
    }) as never);
    expect((await get()).json().currentDraft).toMatchObject({ id: "d1", replyToMessageId: "m_1" });
  });
});
