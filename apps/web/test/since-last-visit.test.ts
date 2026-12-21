import { afterEach, describe, expect, it, vi } from "vitest";
import type { DealDto } from "@dealdock/core";
import { lastVisit, nothingNew, sinceLastVisit } from "../src/lib/since-last-visit";
import type { DemoThread } from "../src/lib/types";

const SINCE = Date.parse("2026-12-13T09:00:00.000Z");
const later = "2026-12-13T12:00:00.000Z";
const earlier = "2026-12-12T12:00:00.000Z";

const thread = (patch: Partial<DemoThread>) => ({ id: "t", routedTo: "inbox", topLabel: "brand_deal", lastInboundAt: Date.parse(later), ...patch }) as DemoThread;
const deal = (patch: Partial<DealDto>) => ({ id: "d", stage: "agreed", amountMinor: 8_000_000, receivedMinor: null, paidAt: null, invoices: [], reviews: [], terms: { deliverables: [] }, ...patch }) as unknown as DealDto;

describe("what changed since the last visit", () => {
  it("counts new money messages only", () => {
    const change = sinceLastVisit([
      thread({}),
      thread({ id: "fan", topLabel: "fan" }),
      thread({ id: "old", lastInboundAt: Date.parse(earlier) }),
      thread({ id: "check", routedTo: "review_queue" }),
    ], [], SINCE);
    expect(change.messages).toBe(1);
  });

  it("adds what arrived on invoices, or on a deal paid without one, never both", () => {
    const change = sinceLastVisit([], [
      deal({ invoices: [
        { id: "i1", status: "paid", paidAt: later, receivedMinor: 2_548_800, totalMinor: 2_832_000 },
        { id: "i2", status: "paid", paidAt: earlier, receivedMinor: 100, totalMinor: 100 },
        { id: "i3", status: "issued", paidAt: null, receivedMinor: null, totalMinor: 6_608_000 },
      ] as never, stage: "paid", paidAt: later }),
      deal({ id: "d2", stage: "paid", paidAt: later, receivedMinor: 7_500_000 }),
      deal({ id: "d3", stage: "paid", paidAt: earlier, receivedMinor: 1 }),
    ], SINCE);
    expect(change).toMatchObject({ paidMinor: 2_548_800 + 7_500_000, payments: 2 });
  });

  it("counts drafts the brand approved and posts that went live", () => {
    const change = sinceLastVisit([], [deal({
      reviews: [{ status: "approved", decidedAt: later }, { status: "changes", decidedAt: later }, { status: "approved", decidedAt: earlier }] as never,
      terms: { deliverables: [{ id: "a", postedAt: later }, { id: "b", postedAt: earlier }, { id: "c" }] } as never,
    })], SINCE);
    expect(change).toMatchObject({ approved: 1, live: 1 });
    expect(nothingNew(change)).toBe(false);
    expect(nothingNew(sinceLastVisit([], [], SINCE))).toBe(true);
  });
});

describe("the last visit", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is read once per workspace and page load, then moved to now", () => {
    const storage = new Map<string, string>([["dealdock.todayVisitedAt", JSON.stringify({ "org-a": SINCE })]]);
    vi.stubGlobal("window", { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } });
    expect(lastVisit("org-a", SINCE + 1000)).toBe(SINCE);
    expect(lastVisit("org-a", SINCE + 5000)).toBe(SINCE);
    expect(JSON.parse(storage.get("dealdock.todayVisitedAt")!)).toEqual({ "org-a": SINCE + 1000 });
    expect(lastVisit("org-b", SINCE + 1000)).toBeNull();
  });
});
