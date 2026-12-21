import { describe, expect, it } from "vitest";
import { dealMoneyPreview, splitPieces } from "../src/lib/record-deal";

describe("splitPieces", () => {
  it("2 reels + 1 story is three rows: Reel 1, Reel 2 and Story", () => {
    expect(splitPieces("2 reels + 1 story")).toEqual([{ label: "Reel 1", format: "reel" }, { label: "Reel 2", format: "reel" }, { label: "Story", format: "story" }]);
  });
  it("numbers every one of several stories and keeps a lone reel unnumbered", () => {
    expect(splitPieces("1 reel + 3 stories").map((row) => row.label)).toEqual(["Reel", "Story 1", "Story 2", "Story 3"]);
  });
  it("keeps a piece's own words and numbers a name that comes up twice", () => {
    expect(splitPieces("Expo stage session + 2 reels").map((row) => row.label)).toEqual(["Expo stage session", "Reel 1", "Reel 2"]);
    expect(splitPieces("1 reel + 1 reel").map((row) => row.label)).toEqual(["Reel 1", "Reel 2"]);
    expect(splitPieces("Winter blend reel + 2 stories").map((row) => row.label)).toEqual(["Winter blend reel", "Story 1", "Story 2"]);
  });
  it("reads number words, & and commas, and gives nothing for blank text", () => {
    expect(splitPieces("two reels, a story & one carousel").map((row) => row.label)).toEqual(["Reel 1", "Reel 2", "Story", "Carousel"]);
    expect(splitPieces("")).toEqual([]);
    expect(splitPieces("  +  ")).toEqual([]);
  });
  it("stops at twenty rows", () => {
    expect(splitPieces("50 reels")).toHaveLength(20);
  });
});

describe("dealMoneyPreview", () => {
  it("₹80,000 with 18% GST, a 30% advance and TDS: the guide's sums in paise", () => {
    expect(dealMoneyPreview({ feeMinor: 8_000_000, taxPercent: 18, advancePercent: 30, tds: true })).toEqual({
      feeMinor: 8_000_000, gstMinor: 1_440_000, totalMinor: 9_440_000, advanceMinor: 2_832_000, balanceMinor: 6_608_000, tdsMinor: 800_000, reachesMinor: 8_640_000,
    });
  });
  it("with no GST, no advance and no TDS, everything is the fee", () => {
    expect(dealMoneyPreview({ feeMinor: 5_000_000, taxPercent: 0, advancePercent: null, tds: false })).toEqual({
      feeMinor: 5_000_000, gstMinor: 0, totalMinor: 5_000_000, advanceMinor: 0, balanceMinor: 5_000_000, tdsMinor: 0, reachesMinor: 5_000_000,
    });
  });
  it("stays in whole paise and never goes negative", () => {
    const sums = dealMoneyPreview({ feeMinor: 3_333_333, taxPercent: 18, advancePercent: 33, tds: true });
    for (const value of Object.values(sums)) expect(Number.isInteger(value) && value >= 0).toBe(true);
    expect(sums.advanceMinor + sums.balanceMinor).toBe(sums.totalMinor);
    expect(dealMoneyPreview({ feeMinor: 0, taxPercent: 18, advancePercent: 100, tds: true }).totalMinor).toBe(0);
  });
});
