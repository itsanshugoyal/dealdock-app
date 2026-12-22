import { afterEach, describe, expect, it, vi } from "vitest";
import { computeReplyWindow, featureFlags, type DealReadDto } from "@dealdock/core";
import { dealBrief } from "../src/lib/deal-brief";
import { demoFeatures, demoPreviews, setDemoPreview } from "../src/lib/demo-previews";
import { SEED_READS } from "../src/lib/demo-reads";
import { demoStore as store } from "../src/lib/demo-store";
import { visibleSettingsSections } from "../src/lib/settings-sections";
import type { DemoThread } from "../src/lib/types";

const now = Date.parse("2026-12-13T06:00:00Z");
const read: DealReadDto = {
  messageId: "m1", summary: "Launch campaign", asks: [{ text: "2 reels + 3 stories", state: "ok" }], missing: [{ text: "Payment terms", state: "miss" }],
  flags: [], deliverables: [{ format: "reel", count: 2 }], usage: null, exclusivity: null, budgetMinor: null, giftingOnly: false, dates: [],
  quote: null, clashes: [], mood: "curious", modelVersion: "heuristic-fallback-1", generatedAt: "2026-12-13T05:00:00.000Z",
};
const thread = (patch: Partial<DemoThread> = {}) => ({
  id: "t1", igAccountId: "creator-a", state: "open", routedTo: "inbox", topLabel: "brand_deal", unreplied: true, channel: "instagram",
  estValueMinMinor: 8_000_000, estValueMaxMinor: 15_000_000, scamReason: null, deals: [], dealRead: read,
  draft: { context: { missingFacts: ["your price for a brand deal"] } },
  replyWindow: computeReplyWindow(new Date(now - 4 * 3_600_000), new Date(now), false), ...patch,
}) as DemoThread;

function stubStorage() {
  const storage = new Map<string, string>();
  vi.stubGlobal("window", { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } });
  return storage;
}
afterEach(() => vi.unstubAllGlobals());

describe("Docky's read in the deal brief", () => {
  it("carries the read only when the flag is on, and then leaves missing facts to the composer", () => {
    expect(dealBrief(thread(), now)).toMatchObject({ read: null, missing: ["your price for a brand deal"] });
    expect(dealBrief(thread(), now, true)).toMatchObject({ read, missing: [] });
  });

  it("drops the read once a deal is recorded, and shows a brief for a read alone", () => {
    expect(dealBrief(thread({ deals: [{ id: "d1" }] as DemoThread["deals"] }), now, true)?.read ?? null).toBeNull();
    expect(dealBrief(thread({ estValueMinMinor: null, estValueMaxMinor: null, draft: null }), now, true)?.read).toEqual(read);
  });
});

describe("demo previews", () => {
  it("use the registry defaults unless switched in this browser, and only for known previews", () => {
    expect(demoFeatures()).toEqual(featureFlags({}));
    const storage = stubStorage();
    storage.set("dealdock-demo-previews", JSON.stringify({ dealRead: true, invoices: false, nonsense: true }));
    expect(demoPreviews()).toEqual({ dealRead: true });
    setDemoPreview("dealRead", false);
    setDemoPreview("creatorKnowledge", true);
    expect(demoFeatures()).toMatchObject({ dealRead: false, creatorKnowledge: true, invoices: featureFlags({}).invoices });
  });

  it("list a Previews section in Settings in demo mode only", () => {
    const ids = (demo: boolean) => visibleSettingsSections(featureFlags({}), {}, demo).map((section) => section.id);
    expect(ids(false)).not.toContain("previews");
    expect(ids(true)).toContain("previews");
  });

  it("serve a read for each demo money conversation with the preview on, with the creator's own price", async () => {
    const storage = stubStorage();
    storage.set("dealdock-demo-previews", JSON.stringify({ dealRead: false }));
    await store.init();
    await store.loadThread("t-kesar");
    expect(store.getSnapshot().details["t-kesar"]?.data).not.toHaveProperty("dealRead");
    storage.set("dealdock-demo-previews", JSON.stringify({ dealRead: true }));
    await store.refresh();
    const kesar = store.getSnapshot().details["t-kesar"]!.data!.dealRead!;
    expect(kesar.summary).toBe(SEED_READS["t-kesar"]!.summary);
    expect(kesar.quote).toMatchObject({ offerName: "Reel + 2 stories", exact: false });
    expect(kesar.mood).toBe("curious");
  });
});
