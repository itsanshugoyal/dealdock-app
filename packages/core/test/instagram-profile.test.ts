import { describe, expect, it } from "vitest";
import {
  EMPTY_KNOWLEDGE,
  FEATURE_FLAGS,
  instagramFills,
  isFeatureEnabled,
  knowledgeSuggestions,
  parseInstagramProfile,
  summarizeInstagramProfile,
  withInstagramProfile,
  type CreatorKnowledge,
  type RawInstagramProfile,
  type SuggestionDeal,
} from "../src";

const NOW = new Date("2026-12-14T10:00:00.000Z");
const DAY = 86_400_000;
const raw = (patch: Partial<RawInstagramProfile> = {}): RawInstagramProfile => ({
  username: "diya.moves",
  name: "Diya Mehra",
  biography: "Running coach · Pune · DMs for collabs",
  website: "diyamoves.in",
  followersCount: 100_000,
  mediaCount: 412,
  profilePictureUrl: "https://cdn.example/pic.jpg",
  media: [
    { timestamp: new Date(NOW.getTime() - 1 * DAY).toISOString(), likeCount: 3_000, commentsCount: 120 },
    { timestamp: new Date(NOW.getTime() - 8 * DAY).toISOString(), likeCount: 4_000, commentsCount: 80 },
    { timestamp: new Date(NOW.getTime() - 15 * DAY).toISOString(), likeCount: 2_000, commentsCount: 100 },
  ],
  ...patch,
});

describe("the Instagram profile snapshot", () => {
  it("averages likes and comments over recent posts into an engagement rate", () => {
    const profile = summarizeInstagramProfile(raw(), NOW);
    expect(profile).toMatchObject({ username: "diya.moves", followers: 100_000, mediaCount: 412, sampleSize: 3, avgLikes: 3_000, avgComments: 100, engagementPercent: 3.1, postsPerWeek: 1 });
    expect(profile.website).toBe("https://diyamoves.in/");
    expect(profile.fetchedAt).toBe(NOW.toISOString());
  });

  it("leaves out posts whose likes are hidden, and has no rate without followers or posts", () => {
    expect(summarizeInstagramProfile(raw({ media: [{ timestamp: null, likeCount: null, commentsCount: 4 }, ...raw().media.slice(0, 1)] }), NOW)).toMatchObject({ sampleSize: 1, avgLikes: 3_000 });
    expect(summarizeInstagramProfile(raw({ followersCount: null }), NOW).engagementPercent).toBeNull();
    expect(summarizeInstagramProfile(raw({ media: [] }), NOW)).toMatchObject({ sampleSize: 0, avgLikes: null, engagementPercent: null, postsPerWeek: null, lastPostAt: null });
  });

  it("keeps only safe links and pictures", () => {
    expect(summarizeInstagramProfile(raw({ website: "javascript:alert(1)" }), NOW).website).toBeNull();
    expect(summarizeInstagramProfile(raw({ website: "http://diyamoves.in/kit" }), NOW).website).toBe("https://diyamoves.in/kit");
    expect(summarizeInstagramProfile(raw({ profilePictureUrl: "http://cdn.example/pic.jpg" }), NOW).pictureUrl).toBeNull();
  });

  it("reads stored JSON back, and reads anything broken as none", () => {
    const profile = summarizeInstagramProfile(raw(), NOW);
    expect(parseInstagramProfile(JSON.parse(JSON.stringify(profile)))).toEqual(profile);
    expect(parseInstagramProfile({ username: "" })).toBeNull();
    expect(parseInstagramProfile(null)).toBeNull();
  });
});

describe("About you with Instagram's numbers", () => {
  const profile = summarizeInstagramProfile(raw(), NOW);

  it("fills only what the creator left empty", () => {
    expect(instagramFills(EMPTY_KNOWLEDGE, profile)).toEqual(["bio", "links", "followers", "engagementPercent"]);
    const merged = withInstagramProfile(EMPTY_KNOWLEDGE, profile);
    expect(merged.you).toMatchObject({ bio: "Running coach · Pune · DMs for collabs", links: ["https://diyamoves.in/"] });
    expect(merged.audience).toMatchObject({ followers: 100_000, engagementPercent: 3.1 });
  });

  it("never overrides what the creator typed", () => {
    const typed: CreatorKnowledge = { ...EMPTY_KNOWLEDGE, you: { ...EMPTY_KNOWLEDGE.you, bio: "My own words" }, audience: { ...EMPTY_KNOWLEDGE.audience, followers: 95_000 } };
    expect(instagramFills(typed, profile)).toEqual(["links", "engagementPercent"]);
    expect(withInstagramProfile(typed, profile).you.bio).toBe("My own words");
    expect(withInstagramProfile(typed, profile).audience.followers).toBe(95_000);
    expect(withInstagramProfile(typed, null)).toBe(typed);
  });
});

describe("suggestions from the creator's deals", () => {
  const deal = (patch: Partial<SuggestionDeal["terms"]> = {}, stage = "paid", name = "Kesar & Clay"): SuggestionDeal => ({
    stage, counterpartyName: name, counterpartyHandle: "brand",
    terms: { advancePercent: 50, paymentDays: 15, revisionsIncluded: 2, deliverables: [], ...patch },
  });

  it("suggests the terms most deals agreed, never from one deal", () => {
    expect(knowledgeSuggestions(EMPTY_KNOWLEDGE, [deal(), deal(), deal({ advancePercent: 30 })], NOW.getTime())).toEqual([
      { field: "advancePercent", value: 50, basis: 2 },
      { field: "paymentDays", value: 15, basis: 3 },
      { field: "revisionsIncluded", value: 2, basis: 3 },
    ]);
    expect(knowledgeSuggestions(EMPTY_KNOWLEDGE, [deal()], NOW.getTime())).toEqual([]);
    expect(knowledgeSuggestions(EMPTY_KNOWLEDGE, [deal({ paymentDays: 15 }), deal({ paymentDays: 30 })], NOW.getTime()).some((item) => item.field === "paymentDays")).toBe(false);
  });

  it("skips fields already answered and cancelled deals", () => {
    const answered = { ...EMPTY_KNOWLEDGE, defaults: { ...EMPTY_KNOWLEDGE.defaults, advancePercent: 40 } };
    expect(knowledgeSuggestions(answered, [deal(), deal()], NOW.getTime()).map((item) => item.field)).toEqual(["paymentDays", "revisionsIncluded"]);
    expect(knowledgeSuggestions(EMPTY_KNOWLEDGE, [deal({}, "cancelled"), deal({}, "cancelled")], NOW.getTime())).toEqual([]);
  });

  it("offers upcoming go-live days as busy dates, in the creator's time zone", () => {
    const live = new Date(NOW.getTime() + 3 * DAY + 20 * 3_600_000).toISOString(); // 18 Dec 06:00 UTC = 18 Dec IST
    const open = deal({ advancePercent: null, paymentDays: null, revisionsIncluded: null, deliverables: [{ label: "2 reels", goLiveAt: live }, { label: "Story", goLiveAt: new Date(NOW.getTime() + 90 * DAY).toISOString() }] }, "agreed", "Pune Run Expo");
    expect(knowledgeSuggestions(EMPTY_KNOWLEDGE, [open], NOW.getTime(), "Asia/Kolkata")).toEqual([
      { field: "busy", value: { from: "2026-12-18", to: "2026-12-18", note: "Goes live: 2 reels, Pune Run Expo" }, basis: 1 },
    ]);
    const busy = { ...EMPTY_KNOWLEDGE, busy: [{ from: "2026-12-18", to: "2026-12-18", note: null }] };
    expect(knowledgeSuggestions(busy, [open], NOW.getTime(), "Asia/Kolkata")).toEqual([]);
  });
});

it("turns Instagram profile sync on by default, with its own off switch", () => {
  expect(FEATURE_FLAGS.instagramProfileSync.env).toBe("FEATURE_INSTAGRAM_PROFILE_SYNC_ENABLED");
  expect(isFeatureEnabled("instagramProfileSync", {})).toBe(true);
  expect(isFeatureEnabled("instagramProfileSync", { FEATURE_INSTAGRAM_PROFILE_SYNC_ENABLED: "false" })).toBe(false);
});
