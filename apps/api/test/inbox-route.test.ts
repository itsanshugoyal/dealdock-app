import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { featuresOff } from "./features-off";
import type { DealReadExtract, OfferDto } from "@dealdock/core";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

// The HTTP layer only: the repositories are stubbed, auth is a creator seat.
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  markActiveUseStarted: vi.fn(async () => undefined),
  listInboxPage: vi.fn(),
  listOffers: vi.fn(),
  listVoiceRulesByAccount: vi.fn(),
}));
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => {
    req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: "creator" };
  },
}));

const app = buildServer();
app.log.level = "silent";

const extract = (patch: Partial<DealReadExtract> = {}): DealReadExtract => ({
  summary: "Launch campaign", asks: ["2 reels + 3 stories"], missing: [], flags: [], deliverables: [{ format: "reel", count: 2 }, { format: "story", count: 3 }],
  usage: null, exclusivity: null, budgetMinor: null, giftingOnly: false, dates: [], ...patch,
});
const offer: OfferDto = {
  id: "o_1", igAccountId: null, name: "2 reels + 3 stories", dealType: "brand", priceMinMinor: 12_000_000, priceMaxMinor: 15_000_000, currencyCode: "INR",
  link: null, details: null, availability: null, addOns: null, active: true, sortOrder: 0, updatedAt: "2026-12-01T00:00:00.000Z",
};
const inboundAt = new Date(Date.now() - 2 * 3_600_000);
/** An unanswered brand DM, two hours into Instagram's window. */
const row = (patch: Partial<db.InboxRow> = {}): db.InboxRow => ({
  threadId: "t_1", igAccountId: "ig_1", participantHandle: "kesarandclay",
  participant: { handle: "kesarandclay", name: "Kesar & Clay", avatarUrl: null, followerCount: null, verified: true, followsYou: null, closedTotalMinor: 0, closedDeals: 0, fetchedAt: null },
  state: "open", lastMessageAt: inboundAt, lastInboundAt: inboundAt, topLabel: "brand_deal", estValueMinMinor: 8_000_000, estValueMaxMinor: 15_000_000, estCurrencyCode: "INR",
  preview: "What are your rates?", previewOutbound: false, messageCount: 1, unreplied: true, waitingSince: null, nudgeDue: false, draftReady: true, hasAudio: false,
  dealSignal: false, source: "dm", channel: "instagram", subject: null, scamReason: null, leadStage: null,
  lastOutboundAt: null, dealRead: { extract: extract({ missing: ["Budget"] }), label: "brand_deal" }, draftMissingFacts: [],
  ...patch,
} as db.InboxRow);
const rows = async () => (await app.inject({ method: "GET", url: "/inbox" })).json().rows as Array<{ threadId: string; nextStep?: string | null }>;

beforeEach(() => {
  vi.mocked(db.listInboxPage).mockReset().mockResolvedValue({ rows: [row()], nextCursor: null });
  vi.mocked(db.listOffers).mockReset().mockResolvedValue([offer]);
  vi.mocked(db.listVoiceRulesByAccount).mockReset().mockResolvedValue(new Map([["ig_1", []]]));
});
beforeEach(featuresOff);
afterEach(() => vi.unstubAllEnvs());

describe("GET /inbox nextStep while dealRead is off", () => {
  it("doesn't load Docky's read, and steps come from the row and the draft only", async () => {
    vi.mocked(db.listInboxPage).mockResolvedValue({
      rows: [
        row(),
        row({ threadId: "t_fee", draftMissingFacts: ["your fee for a 90-minute team workshop"] }),
        row({ threadId: "t_scam", scamReason: "They're asking you to pay to take part." }),
        row({ threadId: "t_signal", dealSignal: true }),
        row({ threadId: "t_late", lastInboundAt: new Date(Date.now() - 30 * 3_600_000), lastMessageAt: new Date(Date.now() - 30 * 3_600_000) }),
        row({ threadId: "t_waiting", state: "waiting", unreplied: false, draftReady: false, nudgeDue: true }),
        row({ threadId: "t_closed", state: "closed" }),
      ],
      nextCursor: null,
    });
    const body = await rows();
    expect(vi.mocked(db.listInboxPage).mock.calls[0]![1]).toMatchObject({ withDealRead: false });
    expect(Object.fromEntries(body.map((item) => [item.threadId, item.nextStep]))).toEqual({
      // The stored read would ask for the brief, but the flag is off: the ready draft is next.
      t_1: "review_draft",
      t_fee: "set_price",
      t_scam: "check_scam",
      t_signal: "record_deal",
      t_late: "reply_in_instagram",
      t_waiting: "follow_up",
      t_closed: null,
    });
    expect(db.listOffers).not.toHaveBeenCalled();
    expect(db.listVoiceRulesByAccount).not.toHaveBeenCalled();
  });
});

describe("GET /inbox nextStep while dealRead is on", () => {
  beforeEach(() => vi.stubEnv("FEATURE_DEAL_READ_ENABLED", "true"));

  it("asks for the brief while the read says it's incomplete, loading the read in the page's one query", async () => {
    expect((await rows())[0]!.nextStep).toBe("ask_brief");
    expect(vi.mocked(db.listInboxPage).mock.calls[0]![1]).toMatchObject({ withDealRead: true });
  });

  it("sends the rate when the brief is complete and a quote isn't held back, priced once for the whole page", async () => {
    vi.mocked(db.listInboxPage).mockResolvedValue({
      rows: [
        row({ dealRead: { extract: extract(), label: "brand_deal" } }),
        row({ threadId: "t_2", igAccountId: "ig_2", dealRead: { extract: extract(), label: "brand_deal" } }),
        row({ threadId: "t_3", dealRead: { extract: extract(), label: "brand_deal" } }),
      ],
      nextCursor: null,
    });
    vi.mocked(db.listVoiceRulesByAccount).mockResolvedValue(new Map([["ig_1", []], ["ig_2", []]]));
    expect((await rows()).map((item) => item.nextStep)).toEqual(["send_rate", "send_rate", "send_rate"]);
    expect(db.listOffers).toHaveBeenCalledTimes(1);
    expect(db.listVoiceRulesByAccount).toHaveBeenCalledTimes(1);
    expect(db.listVoiceRulesByAccount).toHaveBeenCalledWith("org_1", ["ig_1", "ig_2"], { statuses: ["active", "pinned"] });
  });

  it("holds the rate back while the creator's rule says not to quote in a first reply", async () => {
    vi.mocked(db.listInboxPage).mockResolvedValue({ rows: [row({ dealRead: { extract: extract(), label: "brand_deal" } })], nextCursor: null });
    const rule = { id: "r_1", key: "brand.no_price_first", text: "Never quote prices in the first reply to a brand", scope: "brand_deal", status: "pinned" };
    vi.mocked(db.listVoiceRulesByAccount).mockResolvedValue(new Map([["ig_1", [rule]]]) as never);
    expect((await rows())[0]!.nextStep).toBe("review_draft");
    // Once the creator has replied before, the rule no longer holds for their next reply.
    vi.mocked(db.listInboxPage).mockResolvedValue({ rows: [row({ dealRead: { extract: extract(), label: "brand_deal" }, lastOutboundAt: new Date(inboundAt.getTime() - 60_000) })], nextCursor: null });
    expect((await rows())[0]!.nextStep).toBe("send_rate");
  });

  it("only quotes from this creator's active offers", async () => {
    vi.mocked(db.listInboxPage).mockResolvedValue({ rows: [row({ dealRead: { extract: extract(), label: "brand_deal" }, draftReady: false })], nextCursor: null });
    vi.mocked(db.listOffers).mockResolvedValue([{ ...offer, igAccountId: "ig_other" }, { ...offer, id: "o_off", active: false }]);
    expect((await rows())[0]!.nextStep).toBe("write_reply");
  });

  it("never reads a likely scam or anything that isn't money", async () => {
    vi.mocked(db.listInboxPage).mockResolvedValue({
      rows: [row({ scamReason: "They want a password." }), row({ threadId: "t_fan", topLabel: "fan" }), row({ threadId: "t_none", dealRead: null })],
      nextCursor: null,
    });
    expect((await rows()).map((item) => item.nextStep)).toEqual(["check_scam", "review_draft", "review_draft"]);
    expect(db.listOffers).not.toHaveBeenCalled();
  });

  it("puts the draft's missing price after the brief", async () => {
    vi.mocked(db.listInboxPage).mockResolvedValue({
      rows: [row({ draftMissingFacts: ["your price for a brand deal"] }), row({ threadId: "t_2", dealRead: { extract: extract(), label: "brand_deal" }, draftMissingFacts: ["your price for a brand deal"] })],
      nextCursor: null,
    });
    expect((await rows()).map((item) => item.nextStep)).toEqual(["ask_brief", "set_price"]);
  });
});
