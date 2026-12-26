import { describe, expect, it } from "vitest";
import { estimateDeal, estimateSourceText, type EstimateInput } from "../src/deal-estimate";
import { deliverablesWeight, marketGuide } from "../src/market-guide";

const inr = (rupees: number) => rupees * 100;
const NO_AUDIENCE = { followers: null, avgViews: null, engagementPercent: null, niche: null };
const read = (over: Partial<NonNullable<EstimateInput["read"]>> = {}): NonNullable<EstimateInput["read"]> =>
  ({ deliverables: [], usage: null, exclusivity: null, budgetMinor: null, giftingOnly: false, ...over });
const offer = (name: string, min: number, max: number | null = null, dealType = "brand") => ({ name, dealType, priceMinMinor: inr(min), priceMaxMinor: max === null ? null : inr(max) });
const deal = (rupees: number, formats: string[], dealType = "brand") => ({ dealType, amountMinor: inr(rupees), deliverables: formats.map((format) => ({ format: format as "reel", label: format })) });
const base: EstimateInput = { label: "brand_deal", read: read(), offers: [], deals: [], usual: null, audience: NO_AUDIENCE, minimumFeeMinor: null, currency: "INR" };
const REEL = [{ format: "reel" as const, count: 1 }];

describe("estimateDeal: the best thing DealDock knows, in order", () => {
  const everything: EstimateInput = {
    ...base,
    read: read({ deliverables: REEL, budgetMinor: inr(60_000) }),
    offers: [offer("Reel", 40_000, 50_000)],
    deals: [deal(30_000, ["reel"]), deal(36_000, ["reel"])],
    usual: { min: inr(50_000), max: inr(150_000) },
    audience: { followers: 30_000, avgViews: null, engagementPercent: null, niche: null },
  };

  it("takes the budget they named over everything else", () => {
    expect(estimateDeal(everything)).toEqual({ minMinor: inr(60_000), maxMinor: inr(60_000), source: "budget" });
  });

  it("then the creator's own price, then past deals, then the usual range, then the market guide", () => {
    const noBudget = { ...everything, read: read({ deliverables: REEL }) };
    expect(estimateDeal(noBudget)).toEqual({ minMinor: inr(40_000), maxMinor: inr(50_000), source: "offers" });
    expect(estimateDeal({ ...noBudget, offers: [] })).toEqual({ minMinor: inr(30_000), maxMinor: inr(36_000), source: "past_deals" });
    expect(estimateDeal({ ...noBudget, offers: [], deals: [] })).toEqual({ minMinor: inr(50_000), maxMinor: inr(150_000), source: "usual" });
    expect(estimateDeal({ ...noBudget, offers: [], deals: [], usual: null })?.source).toBe("market");
    expect(estimateDeal({ ...noBudget, offers: [], deals: [], usual: null, audience: NO_AUDIENCE })).toBeNull();
  });

  it("has no number for a gifted-only ask, whatever the prices are", () => {
    expect(estimateDeal({ ...everything, read: read({ deliverables: REEL, giftingOnly: true }) })).toEqual({ minMinor: null, maxMinor: null, source: "gifting" });
  });

  it("scales a close offer to what they asked for, and leaves an exact one alone", () => {
    const offers = [offer("Reel + 2 stories", 60_000, 90_000)];
    expect(estimateDeal({ ...base, offers, read: read({ deliverables: [{ format: "reel", count: 1 }, { format: "story", count: 2 }] }) })).toEqual({ minMinor: inr(60_000), maxMinor: inr(90_000), source: "offers" });
    const two = estimateDeal({ ...base, offers, read: read({ deliverables: [{ format: "reel", count: 2 }] }) })!;
    expect(two.source).toBe("offers");
    expect(two.minMinor).toBeGreaterThan(inr(60_000));
    expect(two.maxMinor).toBeLessThan(inr(180_000));
  });

  it("adds the creator's own monthly prices for usage and exclusivity, for the months they asked", () => {
    const priced = { ...offer("Reel", 40_000), addOns: { usagePerMonthMinor: inr(5_000), partnershipAdsPerMonthMinor: null, exclusivityPerMonthMinor: inr(10_000) } } as EstimateInput["offers"][number];
    expect(estimateDeal({ ...base, offers: [priced], read: read({ deliverables: REEL, usage: "3 months on their website", exclusivity: "skincare, 1 month" }) })).toEqual({ minMinor: inr(65_000), maxMinor: inr(65_000), source: "offers" });
  });

  it("spans the creator's brand offers when the message names no deliverables", () => {
    expect(estimateDeal({ ...base, offers: [offer("Reel", 40_000), offer("Launch pack", 90_000, 120_000), offer("Coaching", 5_000, null, "coaching")] })).toEqual({ minMinor: inr(40_000), maxMinor: inr(120_000), source: "offers" });
  });

  it("never reads a range from a single past deal, and compares like with like", () => {
    const ask = { ...base, read: read({ deliverables: [{ format: "reel" as const, count: 2 }] }) };
    expect(estimateDeal({ ...ask, deals: [deal(30_000, ["reel"])] })).toBeNull();
    expect(estimateDeal({ ...ask, deals: [deal(30_000, ["reel"]), deal(40_000, ["reel"])] })).toEqual({ minMinor: inr(54_000), maxMinor: inr(72_000), source: "past_deals" }); // twice the reel, less the bundle discount
    expect(estimateDeal({ ...ask, deals: [deal(30_000, [], "coaching"), deal(40_000, [], "coaching")] })).toBeNull();
  });

  it("drops the odd ones out once there are enough past deals", () => {
    const amounts = [1_000, 30_000, 32_000, 34_000, 36_000, 38_000, 40_000, 900_000];
    const found = estimateDeal({ ...base, deals: amounts.map((amount) => deal(amount, [])) })!;
    expect(found.minMinor).toBeGreaterThanOrEqual(inr(30_000));
    expect(found.maxMinor).toBeLessThanOrEqual(inr(40_000));
  });

  it("uses the market guide for brand deals only", () => {
    const audience = { followers: 30_000, avgViews: null, engagementPercent: null, niche: null };
    expect(estimateDeal({ ...base, audience })?.source).toBe("market");
    expect(estimateDeal({ ...base, label: "coaching_lead", audience })).toBeNull();
    expect(estimateDeal({ ...base, label: "course_inquiry", audience, offers: [offer("Cohort", 7_999, null, "course")] })).toEqual({ minMinor: inr(7_999), maxMinor: inr(7_999), source: "offers" });
  });

  it("never guides below the creator's own minimum fee", () => {
    const found = estimateDeal({ ...base, audience: { ...NO_AUDIENCE, followers: 5_000 }, minimumFeeMinor: inr(25_000) })!;
    expect(found).toEqual({ minMinor: inr(25_000), maxMinor: inr(25_000), source: "market" });
  });

  it("answers in whole minor units", () => {
    const found = estimateDeal({ ...base, offers: [offer("Reel + 2 stories", 33_333, 44_447)], read: read({ deliverables: [{ format: "story", count: 3 }] }) })!;
    expect(Number.isSafeInteger(found.minMinor)).toBe(true);
    expect(Number.isSafeInteger(found.maxMinor)).toBe(true);
  });

  it("says where the number came from", () => {
    expect(estimateSourceText("budget")).toBe("their budget");
    expect(estimateSourceText("market")).toBe("rough market guide");
    expect(estimateSourceText("gifting")).toBeNull();
    expect(estimateSourceText(null)).toBeNull();
  });
});

describe("marketGuide", () => {
  const guide = (followers: number | null, over: Partial<Parameters<typeof marketGuide>[0]> = {}) =>
    marketGuide({ currency: "INR", followers, avgViews: null, engagementPercent: null, niche: null, deliverables: REEL, usage: null, exclusivity: null, ...over });

  it("rises with followers, and each range is a real range", () => {
    let last = 0;
    for (const followers of [1_000, 3_000, 10_000, 30_000, 75_000, 220_000, 700_000, 3_000_000, 10_000_000]) {
      const found = guide(followers)!;
      expect(found.minMinor).toBeGreaterThan(last);
      expect(found.maxMinor).toBeGreaterThan(found.minMinor);
      expect(found.maxMinor / found.minMinor).toBeLessThan(3.5);
      last = found.minMinor;
    }
  });

  it("sits between the open marketplaces and the agency rate cards in India", () => {
    // 30K followers: marketplace medians are ₹3,000–5,000 a reel, agency medians ₹22,000–25,000.
    const found = guide(30_000)!;
    expect(found.minMinor).toBeGreaterThanOrEqual(inr(5_000));
    expect(found.maxMinor).toBeLessThanOrEqual(inr(20_000));
  });

  it("says nothing for an account too small to have a market price, or with no numbers", () => {
    expect(guide(6)).toBeNull();
    expect(guide(null)).toBeNull();
  });

  it("works from views when followers aren't known", () => {
    expect(guide(null, { avgViews: 10_000 })).not.toBeNull();
  });

  it("moves with views, and with engagement only when views aren't known", () => {
    const plain = guide(30_000)!;
    expect(guide(30_000, { avgViews: 40_000 })!.minMinor).toBeGreaterThan(plain.minMinor);
    expect(guide(30_000, { avgViews: 2_000 })!.maxMinor).toBeLessThan(plain.maxMinor);
    expect(guide(30_000, { engagementPercent: 9 })!.minMinor).toBeGreaterThan(plain.minMinor);
    expect(guide(30_000, { avgViews: 40_000, engagementPercent: 0.1 })).toEqual(guide(30_000, { avgViews: 40_000 }));
    // One viral reel can't multiply the price without limit.
    expect(guide(30_000, { avgViews: 50_000_000 })!.maxMinor).toBeLessThan(plain.maxMinor * 2.1);
  });

  it("moves with niche, usage and exclusivity", () => {
    const plain = guide(30_000)!;
    expect(guide(30_000, { niche: "Personal finance for women" })!.minMinor).toBeGreaterThan(plain.minMinor);
    expect(guide(30_000, { niche: "Street food" })!.maxMinor).toBeLessThan(plain.maxMinor);
    expect(guide(30_000, { niche: "Pottery" })).toEqual(plain);
    expect(guide(30_000, { usage: "Organic only" })).toEqual(plain);
    const reposts = guide(30_000, { usage: "On their website" })!;
    const ads = guide(30_000, { usage: "3 months of paid ads" })!;
    const forever = guide(30_000, { usage: "Perpetual, all media" })!;
    expect(reposts.maxMinor).toBeGreaterThan(plain.maxMinor);
    expect(ads.maxMinor).toBeGreaterThan(reposts.maxMinor);
    expect(forever.maxMinor).toBeGreaterThan(ads.maxMinor);
    expect(guide(30_000, { exclusivity: "3 months, skincare" })!.maxMinor).toBeGreaterThan(guide(30_000, { exclusivity: "30 days" })!.maxMinor);
    expect(guide(30_000, { exclusivity: "None" })).toEqual(plain);
  });

  it("prices one reel when nothing was named, and other markets in their own currency", () => {
    expect(guide(30_000, { deliverables: [] })).toEqual(guide(30_000));
    const us = guide(30_000, { currency: "USD" })!;
    expect(us.minMinor).toBeGreaterThanOrEqual(300_00);
    expect(us.maxMinor).toBeLessThanOrEqual(900_00);
    expect(guide(30_000, { currency: "GBP" })!.maxMinor).toBeLessThan(us.maxMinor);
  });

  it("weighs a bundle for less than its parts, and a run of stories as one set", () => {
    const one = deliverablesWeight(REEL);
    expect(one).toBe(1);
    expect(deliverablesWeight([{ format: "reel", count: 3 }])).toBeLessThan(3);
    expect(deliverablesWeight([{ format: "reel", count: 3 }])).toBeGreaterThan(2);
    const story = deliverablesWeight([{ format: "story", count: 1 }]);
    expect(deliverablesWeight([{ format: "story", count: 3 }])).toBeLessThan(story * 2);
    expect(deliverablesWeight([])).toBe(0);
  });
});
