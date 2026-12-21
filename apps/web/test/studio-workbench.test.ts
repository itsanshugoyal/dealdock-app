import { describe, expect, it } from "vitest";
import { askedFacts, paneFromHash } from "../src/components/studio/workbench";
import { sortBrands } from "../src/components/revenue/year-view";

// Fictional creators and brands only.
describe("Studio's Workbench", () => {
  it("opens a part of what Docky knows from an old address, and nothing for anything else", () => {
    expect(paneFromHash("#learning")).toBe("learning");
    expect(paneFromHash("#speaking")).toBe("speaking");
    expect(paneFromHash("#leave-to-me")).toBe("leave");
    expect(paneFromHash("how")).toBe("how");
    expect(paneFromHash("#try")).toBeNull();
    expect(paneFromHash("")).toBeNull();
    expect(paneFromHash("#nothing")).toBeNull();
  });

  it("lists the open messages where Docky lacked a price or a detail, for this creator, newest first", () => {
    const base = { participant: { name: null }, state: "open", igAccountId: "ig-a" };
    const threads = [
      { ...base, id: "t1", handle: "tiffin.theory", participant: { name: "Tiffin Theory" }, lastMessageAt: 10, nextStep: "set_price" },
      { ...base, id: "t2", handle: "lumen.labs", lastMessageAt: 30, nextStep: "fill_details" },
      { ...base, id: "t3", handle: "peakfuel", lastMessageAt: 50, nextStep: "review_draft" },
      { ...base, id: "t4", handle: "urban.loom", lastMessageAt: 60, nextStep: "set_price", state: "done" },
      { ...base, id: "t5", handle: "other.brand", lastMessageAt: 70, nextStep: "set_price", igAccountId: "ig-b" },
    ];
    expect(askedFacts(threads, "ig-a")).toEqual([
      { threadId: "t2", handle: "lumen.labs", name: "@lumen.labs", price: false, at: 30 },
      { threadId: "t1", handle: "tiffin.theory", name: "Tiffin Theory", price: true, at: 10 },
    ]);
  });
});

describe("Year and tax: brands table sort", () => {
  const row = (handle: string, earnedMinor: number, saleCount: number, avgDaysToPay: number | null, name: string | null = null) =>
    ({ handle, name, channel: null, dealType: "brand" as const, earnedMinor, saleCount, avgDaysToPay });
  const rows = [row("glowtonic", 12_000_00, 2, 4), row("freshbowl", 1_20_000_00, 1, null, "FreshBowl"), row("tealeaf", 70_800_00, 3, 21)];

  it("puts the biggest earner first by default", () => {
    expect(sortBrands(rows, "earned").map((item) => item.handle)).toEqual(["freshbowl", "tealeaf", "glowtonic"]);
  });

  it("sorts by the name a person reads, falling back to the handle", () => {
    expect(sortBrands(rows, "name").map((item) => item.handle)).toEqual(["freshbowl", "glowtonic", "tealeaf"]);
  });

  it("puts brands that never paid after the ones that did when sorting by days to pay", () => {
    expect(sortBrands(rows, "paid").map((item) => item.handle)).toEqual(["glowtonic", "tealeaf", "freshbowl"]);
    expect(sortBrands(rows, "sales").map((item) => item.handle)).toEqual(["tealeaf", "glowtonic", "freshbowl"]);
  });
});
