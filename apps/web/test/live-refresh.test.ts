import { describe, expect, it } from "vitest";
import { LIVE_REFRESH_MS, holdNewItems, shouldRefresh } from "../src/lib/live-refresh";
import type { BriefItem } from "../src/lib/docky-brief";

const base = { visible: true, online: true, inFlight: false, lastAt: 1_000, now: 1_000 + 5_000, focused: false };
const item = (id: BriefItem["id"], threadId?: string): BriefItem => ({ id, title: id, detail: "", cta: "", href: "", tone: "neutral", threadId });

describe("shouldRefresh", () => {
  it("waits for 60 s unless the window just gained focus", () => {
    expect(shouldRefresh(base)).toBe(false);
    expect(shouldRefresh({ ...base, now: base.lastAt + LIVE_REFRESH_MS })).toBe(true);
    expect(shouldRefresh({ ...base, focused: true })).toBe(true);
  });
  it("never runs hidden, offline or while one is in flight", () => {
    const due = { ...base, now: base.lastAt + LIVE_REFRESH_MS, focused: true };
    expect(shouldRefresh({ ...due, visible: false })).toBe(false);
    expect(shouldRefresh({ ...due, online: false })).toBe(false);
    expect(shouldRefresh({ ...due, inFlight: true })).toBe(false);
  });
});

describe("holdNewItems", () => {
  const a = item("reply", "t1");
  const b = item("followup", "t2");
  const fresh = item("reply", "t9");
  it("lets new items in, in their place, when nobody is typing", () => {
    expect(holdNewItems(["reply:t1"], [fresh, a, b], false)).toEqual({ shown: [fresh, a, b], waiting: 0 });
  });
  it("holds new items and counts them while a draft is edited, keeping the shown ones in place", () => {
    const held = holdNewItems(["followup:t2", "reply:t1"], [fresh, a, b], true);
    expect(held.shown.map((i) => i.threadId)).toEqual(["t2", "t1"]);
    expect(held.waiting).toBe(1);
  });
  it("drops a shown item only when it is really gone", () => {
    expect(holdNewItems(["reply:t1", "followup:t2"], [a], true).shown).toEqual([a]);
  });
});
