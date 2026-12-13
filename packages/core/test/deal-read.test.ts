import { describe, expect, it } from "vitest";
import { buildDealRead, deliverablesText, formatCounts, parseDealReadExtract, quoteForRead, readMood, type DealReadExtract, type ExclusivityNote } from "../src";

const offer = (name: string, min: number, max: number | null, dealType = "brand", addOns: Record<string, number | null> | null = null) => ({ name, dealType, priceMinMinor: min, priceMaxMinor: max, addOns: addOns as never });
const extract = (patch: Partial<DealReadExtract> = {}): DealReadExtract => ({
  summary: "Launch campaign", asks: [], missing: [], flags: [], deliverables: [], usage: null, exclusivity: null, budgetMinor: null, giftingOnly: false, dates: [], ...patch,
});
const clash: ExclusivityNote = { dealId: "deal-1", threadId: "t-1", counterpartyHandle: "kesarandclay", counterpartyName: "Kesar & Clay", exclusivity: "No other skincare brands", endsAt: "2027-01-20T18:29:59.000Z" };
const ctx = { messageId: "m1", modelVersion: "heuristic-fallback-1", generatedAt: "2026-12-13T10:00:00.000Z", label: "brand_deal" as const, offers: [], exclusivities: [] };

describe("formats on a rate card", () => {
  it("counts each format, once when no count is written", () => {
    expect([...formatCounts("Reel + 2 stories")]).toEqual([["reel", 1], ["story", 2]]);
    expect([...formatCounts("3 static posts and a carousel")]).toEqual([["post", 3], ["carousel", 1]]);
    expect(formatCounts("12-week coaching").size).toBe(0);
  });

  it("names deliverables the way the read shows them", () => {
    expect(deliverablesText([{ format: "reel", count: 2 }, { format: "story", count: 1 }, { format: "ugc", count: 3 }])).toBe("2 reels + 1 story + 3 UGC videos");
  });
});

describe("your price for the ask", () => {
  const offers = [offer("Reel + 2 stories", 6_000_000, 9_000_000, "brand", { usagePerMonthMinor: 1_800_000, exclusivityPerMonthMinor: null, partnershipAdsPerMonthMinor: 2_500_000 }), offer("2 reels + 3 stories", 12_000_000, 15_000_000), offer("12-week coaching", 2_400_000, 3_000_000, "coaching")];

  it("prefers the offer whose counts match exactly", () => {
    const quote = quoteForRead(extract({ deliverables: [{ format: "reel", count: 2 }, { format: "story", count: 3 }] }), "brand_deal", offers);
    expect(quote).toMatchObject({ offerName: "2 reels + 3 stories", minMinor: 12_000_000, maxMinor: 15_000_000, exact: true });
  });

  it("falls back to the closest package, and says it isn't exact", () => {
    const quote = quoteForRead(extract({ deliverables: [{ format: "reel", count: 1 }, { format: "story", count: 4 }] }), "brand_deal", offers.slice(0, 1));
    expect(quote).toMatchObject({ offerName: "Reel + 2 stories", exact: false });
  });

  it("adds only the add-ons they asked for and that have a price", () => {
    const quote = quoteForRead(extract({ deliverables: [{ format: "reel", count: 1 }, { format: "story", count: 2 }], usage: "Paid ads, 3 months", exclusivity: "No other skincare brands, 30 days" }), "brand_deal", offers);
    expect(quote?.addOns).toEqual([
      { label: "Usage rights", minor: 1_800_000, unit: "per month" },
      { label: "Partnership ads", minor: 2_500_000, unit: "per month" },
    ]);
    const organic = quoteForRead(extract({ deliverables: [{ format: "reel", count: 1 }], usage: "Organic only" }), "brand_deal", offers);
    expect(organic?.addOns).toEqual([]);
  });

  it("never invents a rate: no deliverables, no matching format, or no priced offer gives none", () => {
    expect(quoteForRead(extract(), "brand_deal", offers)).toBeNull();
    expect(quoteForRead(extract({ deliverables: [{ format: "live", count: 1 }] }), "brand_deal", offers)).toBeNull();
    expect(quoteForRead(extract({ deliverables: [{ format: "reel", count: 1 }] }), "brand_deal", [{ ...offer("Reel + story", 0, null), priceMinMinor: null }])).toBeNull();
  });

  it("quotes coaching and courses from the first offer of their kind", () => {
    expect(quoteForRead(extract(), "coaching_lead", offers)).toMatchObject({ offerName: "12-week coaching", minMinor: 2_400_000, exact: false });
    expect(quoteForRead(extract(), "course_inquiry", offers)).toBeNull();
  });
});

describe("the read a conversation shows", () => {
  it("turns the extract into checks, and the mood follows them", () => {
    const read = buildDealRead(extract({ asks: ["3-month ambassador program"], missing: ["Budget"], flags: [{ text: "Ask how the bonus is measured", severe: false }] }), ctx);
    expect(read.asks).toEqual([{ text: "3-month ambassador program", state: "ok" }]);
    expect(read.missing).toEqual([{ text: "Budget", state: "miss" }]);
    expect(read.flags).toEqual([{ text: "Ask how the bonus is measured", state: "note" }]);
    expect(read.mood).toBe("curious");
    expect(buildDealRead(extract({ flags: [{ text: "Usage forever", severe: true }] }), ctx).mood).toBe("concerned");
    expect(buildDealRead(extract(), ctx).mood).toBe("excited");
  });

  it("lists running exclusivities only for brands, and worries when they ask for exclusivity too", () => {
    expect(buildDealRead(extract(), { ...ctx, exclusivities: [clash] }).clashes).toEqual([clash]);
    expect(buildDealRead(extract(), { ...ctx, label: "coaching_lead", exclusivities: [clash] }).clashes).toEqual([]);
    expect(readMood({ flags: [], missing: [], clashes: [clash], exclusivity: "Exclusivity, 3 months" })).toBe("concerned");
    expect(readMood({ flags: [], missing: [], clashes: [clash], exclusivity: null })).toBe("excited");
  });

  it("quotes nothing for a product-only ask", () => {
    const offers = [offer("Reel", 5_000_000, null)];
    expect(buildDealRead(extract({ deliverables: [{ format: "reel", count: 1 }] }), { ...ctx, offers }).quote).not.toBeNull();
    expect(buildDealRead(extract({ deliverables: [{ format: "reel", count: 1 }], giftingOnly: true }), { ...ctx, offers }).quote).toBeNull();
  });

  it("refuses a stored read that doesn't fit the shape", () => {
    expect(parseDealReadExtract(extract())).toEqual(extract());
    expect(parseDealReadExtract({ ...extract(), budgetMinor: -1 })).toBeNull();
    expect(parseDealReadExtract({ ...extract(), deliverables: [{ format: "tweet", count: 1 }] })).toBeNull();
    expect(parseDealReadExtract("nonsense")).toBeNull();
  });
});
