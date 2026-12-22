import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_KNOWLEDGE, type KnowledgeSuggestion } from "@dealdock/core";
import { withSuggestions } from "../src/components/instagram-profile";
import { DEMO_ACCOUNT_ID, DEMO_ACCOUNTS } from "../src/lib/demo-data";
import { demoStore } from "../src/lib/demo-store";
import { previewsOff } from "./previews-off";

function stubStorage(previews: Record<string, boolean>) {
  const storage = new Map<string, string>([["dealdock-demo-previews", JSON.stringify(previewsOff(previews))]]);
  vi.stubGlobal("window", { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } });
}
afterEach(() => vi.unstubAllGlobals());

describe("the demo's Instagram profile", () => {
  it("leaves About you as it was, and refuses a refresh, while the preview is off", async () => {
    stubStorage({ creatorKnowledge: true });
    await demoStore.init();
    const loaded = await demoStore.loadKnowledge();
    expect(loaded).not.toHaveProperty("instagram");
    expect(loaded).not.toHaveProperty("suggestions");
    await expect(demoStore.refreshInstagramProfile()).rejects.toMatchObject({ status: 404 });
    await expect(demoStore.setRateCardStats(DEMO_ACCOUNT_ID, true)).rejects.toMatchObject({ status: 404 });
  });

  it("shows Diya's profile, reads another creator's on request, and suggests answers from deals", async () => {
    stubStorage({ creatorKnowledge: true, instagramProfileSync: true });
    await demoStore.init();
    const loaded = await demoStore.loadKnowledge();
    expect(loaded?.instagram).toMatchObject({ username: "diya.moves", followers: 142_800, sampleSize: 12 });
    expect(loaded?.instagram?.engagementPercent).toBeGreaterThan(3);
    expect(Array.isArray(loaded?.suggestions)).toBe(true);

    const other = DEMO_ACCOUNTS[1]!.id;
    expect((await demoStore.loadKnowledge(other))?.instagram).toBeNull();
    const read = await demoStore.refreshInstagramProfile(other);
    expect(read.instagram).toMatchObject({ username: DEMO_ACCOUNTS[1]!.handle, followers: 38_600 });
  });

  it("puts the numbers on the public rate card only once the creator turns them on", async () => {
    stubStorage({ creatorKnowledge: true, instagramProfileSync: true });
    await demoStore.init();
    const token = await demoStore.setRateCardLink(DEMO_ACCOUNT_ID, true);
    expect((await demoStore.loadPublicRateCard(token!))?.stats).toBeNull();
    await demoStore.setRateCardStats(DEMO_ACCOUNT_ID, true);
    expect((await demoStore.loadPublicRateCard(token!))?.stats).toMatchObject({ followers: 142_800 });
    await demoStore.setRateCardStats(DEMO_ACCOUNT_ID, false);
    expect((await demoStore.loadPublicRateCard(token!))?.stats).toBeNull();
  });
});

describe("keeping a suggestion", () => {
  const advance: KnowledgeSuggestion = { field: "advancePercent", value: 50, basis: 3 };
  const busy: KnowledgeSuggestion = { field: "busy", value: { from: "2026-12-18", to: "2026-12-18", note: "Goes live: 2 reels, Pune Run Expo" }, basis: 1 };

  it("fills an empty answer and blocks the day, once", () => {
    const next = withSuggestions(EMPTY_KNOWLEDGE, [advance, busy, busy]);
    expect(next.defaults.advancePercent).toBe(50);
    expect(next.busy).toEqual([busy.value]);
  });

  it("never replaces what the creator typed", () => {
    const typed = { ...EMPTY_KNOWLEDGE, defaults: { ...EMPTY_KNOWLEDGE.defaults, advancePercent: 30 } };
    expect(withSuggestions(typed, [advance]).defaults.advancePercent).toBe(30);
  });
});
