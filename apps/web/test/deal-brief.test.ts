import { describe, expect, it } from "vitest";
import { computeReplyWindow } from "@dealdock/core";
import { dealBrief } from "../src/lib/deal-brief";
import type { DemoThread } from "../src/lib/types";

const now = Date.parse("2026-11-01T06:00:00Z");
const hour = 3_600_000;
function thread(patch: Partial<DemoThread> = {}, hoursLeft = 20): DemoThread {
  return {
    id: "t1", igAccountId: "creator-a", state: "open", routedTo: "inbox", topLabel: "brand_deal", unreplied: true, channel: "instagram",
    estValueMinMinor: 8_000_000, estValueMaxMinor: 15_000_000, scamReason: null, deals: [], draft: null,
    replyWindow: computeReplyWindow(new Date(now - (24 - hoursLeft) * hour), new Date(now), false),
    ...patch,
  } as DemoThread;
}

describe("Docky's deal brief", () => {
  it("says what a brand deal could be worth and that the reply window is closing", () => {
    const brief = dealBrief(thread({}, 2), now);
    expect(brief).toMatchObject({ label: "brand_deal", estimate: { minMinor: 8_000_000, maxMinor: 15_000_000 }, windowUrgent: true });
    expect(brief?.windowText).toContain("2h");
  });

  it("carries where the estimate came from, and nothing for a gifted-only ask", () => {
    expect(dealBrief(thread({ estValueSource: "market" }), now)?.estimate).toMatchObject({ source: "market" });
    expect(dealBrief(thread({ estValueMinMinor: null, estValueMaxMinor: null, estValueSource: "gifting" }, 2), now)?.estimate).toBeNull();
  });

  it("keeps a window with plenty of time calm", () => {
    expect(dealBrief(thread({}, 20), now)).toMatchObject({ windowUrgent: false });
  });

  it("says nothing about fans, spam or closed conversations", () => {
    expect(dealBrief(thread({ topLabel: "fan" }), now)).toBeNull();
    expect(dealBrief(thread({ topLabel: "spam" }), now)).toBeNull();
    expect(dealBrief(thread({ state: "closed" }), now)).toBeNull();
  });

  it("leaves a possible scam to the scam warning: no money, no brief", () => {
    expect(dealBrief(thread({ scamReason: "Asks you to pay a registration fee" }), now)).toBeNull();
  });

  it("has no reply window for email", () => {
    const brief = dealBrief(thread({ channel: "email", replyWindow: { ...computeReplyWindow(null, new Date(now), false), status: "none" } }), now);
    expect(brief).toMatchObject({ windowText: null, windowUrgent: false });
  });

  it("lists what the reply still needs, from the draft, and what an agreed deal asks for", () => {
    const brief = dealBrief(thread({
      draft: { context: { rules: [], exemplars: [], offers: [], lessons: [], missingFacts: ["your price for a brand deal"] } } as unknown as DemoThread["draft"],
      deals: [{ stage: "agreed", agreedAt: "2026-10-30T00:00:00Z", terms: { deliverables: [{ id: "d1", label: "1 reel", dueAt: null, done: false }, { id: "d2", label: "2 stories", dueAt: null, done: true }], usage: "3 months organic", usageEndsAt: null } }] as unknown as DemoThread["deals"],
    }), now);
    expect(brief?.missing).toEqual(["your price for a brand deal"]);
    expect(brief?.asks).toEqual(["1 reel", "Usage: 3 months organic"]);
  });

  it("stays quiet when there is nothing to say", () => {
    expect(dealBrief(thread({ estValueMinMinor: null, estValueMaxMinor: null }, 20), now)).toBeNull();
  });
});
