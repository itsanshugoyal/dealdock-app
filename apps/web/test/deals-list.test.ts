import { describe, expect, it } from "vitest";
import type { DealDto } from "@dealdock/core";
import { matchesDealSearch, stageTotal, talkingThreads, talkingMatch } from "../src/lib/deals-list";
import type { DemoThread } from "../src/lib/types";

const deal = (patch: Partial<DealDto>) => ({ id: "d", threadId: null, counterpartyHandle: "punerunexpo", counterpartyName: "Pune Run Expo", amountMinor: 8_000_000, paidMinor: 0, invoices: [], terms: { deliverables: [{ id: "a", label: "2 reels" }, { id: "b", label: "Stage session" }] }, ...patch }) as unknown as DealDto;
const thread = (patch: Partial<DemoThread>) => ({ id: "t", routedTo: "inbox", topLabel: "brand_deal", state: "open", scamReason: null, messageCount: 3, lastMessageAt: 1, ...patch }) as DemoThread;

describe("Deals search", () => {
  it("matches the brand, handle, deliverables and invoice numbers, every word, any case and accents", () => {
    const expo = deal({ invoices: [{ number: "DM-2026-27-003" }] as never });
    for (const query of ["pune", "@punerunexpo", "Expo reels", "stage SESSION", "dm-2026-27-003", "  "]) expect(matchesDealSearch(expo, query)).toBe(true);
    for (const query of ["lumen", "pune lumen"]) expect(matchesDealSearch(expo, query)).toBe(false);
    expect(matchesDealSearch(deal({ counterpartyName: "Café Mocha" }), "cafe")).toBe(true);
  });
});

describe("Talking", () => {
  it("lists money conversations with a back and forth and no deal, newest first", () => {
    const rows = talkingThreads([
      thread({ id: "a", lastMessageAt: 1 }),
      thread({ id: "b", lastMessageAt: 3 }),
      thread({ id: "with-deal" }),
      thread({ id: "fan", topLabel: "fan" }),
      thread({ id: "closed", state: "closed" }),
      thread({ id: "paid-lead", leadStage: "paid" }),
      thread({ id: "scam", scamReason: "They're asking you to pay to take part." }),
      thread({ id: "first-message", messageCount: 1 }),
      thread({ id: "check", routedTo: "review_queue" }),
    ], [deal({ threadId: "with-deal" })]);
    expect(rows.map((row) => row.id)).toEqual(["b", "a"]);
  });
});

describe("a stage group's total", () => {
  it("adds fees while the work is on, and what's owed once it's done", () => {
    const deals = [deal({}), deal({ amountMinor: 2_000_000, paidMinor: 500_000 })];
    expect(stageTotal("to_make", deals)).toEqual({ minor: 10_000_000, kind: "fees" });
    expect(stageTotal("awaiting_payment", deals)).toEqual({ minor: 9_500_000, kind: "owed" });
    expect(stageTotal("to_invoice", deals)).toEqual({ minor: 9_500_000, kind: "to_invoice" });
    expect(stageTotal("done", deals)).toBeNull();
  });
});

describe("Deals: a search that finds no deal", () => {
  const talking = [
    { id: "t-brightleaf", handle: "brightleaf.ayur", name: "Brightleaf Ayurveda" },
    { id: "t-peak", handle: "peakfuel", name: "@peakfuel" },
  ];

  it("names the conversation still in talks when its name or handle has every word typed", () => {
    expect(talkingMatch("brightleaf", talking)?.id).toBe("t-brightleaf");
    expect(talkingMatch("Ayurveda bright", talking)?.id).toBe("t-brightleaf");
    expect(talkingMatch("@peakfuel", talking)?.id).toBe("t-peak");
    expect(talkingMatch("glowtonic", talking)).toBeNull();
    expect(talkingMatch("  ", talking)).toBeNull();
  });
});
