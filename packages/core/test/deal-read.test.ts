import { describe, expect, it } from "vitest";
import { buildDealRead, deliverablesText, formatCounts, parseDealReadExtract, priceHoldBack, quoteForRead, readInConversation, readMood, type DealReadExtract, type ExclusivityNote } from "../src";

const offer = (name: string, min: number, max: number | null, dealType = "brand", addOns: Record<string, number | null> | null = null) => ({ name, dealType, priceMinMinor: min, priceMaxMinor: max, addOns: addOns as never });
const extract = (patch: Partial<DealReadExtract> = {}): DealReadExtract => ({
  summary: "Launch campaign", asks: [], missing: [], flags: [], deliverables: [], usage: null, exclusivity: null, budgetMinor: null, giftingOnly: false, dates: [], ...patch,
});
const clash: ExclusivityNote = { dealId: "deal-1", threadId: "t-1", counterpartyHandle: "kesarandclay", counterpartyName: "Kesar & Clay", exclusivity: "No other skincare brands", endsAt: "2027-01-20T18:29:59.000Z" };
const ctx = { messageId: "m1", modelVersion: "heuristic-fallback-1", generatedAt: "2026-12-13T10:00:00.000Z", label: "brand_deal" as const, offers: [], exclusivities: [] };

describe("what they already said", () => {
  const at = (day: number) => new Date(Date.UTC(2026, 11, day));
  const row = (day: number, patch: Partial<DealReadExtract>, label = "brand_deal") => ({ extract: extract(patch), label, sentAt: at(day) });
  const first = row(24, { deliverables: [{ format: "reel", count: 1 }, { format: "story", count: 2 }], budgetMinor: 4_000_000, dates: [{ label: "Go-live", text: "15 January" }], missing: ["Usage rights and length", "Payment terms", "Exclusivity"] });
  const second = row(24, { usage: "Paid ads, 6 months", exclusivity: "No other skincare brand, 3 months", missing: ["Deliverables", "Timeline", "Budget", "Payment terms"] });

  it("isn't asked for again, and stays in the read", () => {
    const read = readInConversation([second, first])!;
    expect(read.missing).toEqual(["Payment terms"]);
    expect(read).toMatchObject({ deliverables: first.extract.deliverables, budgetMinor: 4_000_000, usage: "Paid ads, 6 months", dates: [{ label: "Go-live", text: "15 January" }] });
  });

  it("the newest message wins where both say something", () => {
    expect(readInConversation([row(25, { budgetMinor: 5_000_000 }), first])!.budgetMinor).toBe(5_000_000);
  });

  it("a day that depends on when it was written answers the question but isn't shown under a later message", () => {
    const read = readInConversation([row(25, { missing: ["Timeline"] }), row(20, { dates: [{ label: "Go-live", text: "next week" }] })])!;
    expect(read.missing).toEqual([]);
    expect(read.dates).toEqual([]);
  });

  it("an older ask, another kind of message and a deal already recorded don't count", () => {
    const ask = row(24, { missing: ["Timeline"] });
    expect(readInConversation([ask, row(2, { dates: first.extract.dates })])!.missing).toEqual(["Timeline"]);
    expect(readInConversation([ask, row(23, { dates: first.extract.dates }, "coaching_lead")])!.missing).toEqual(["Timeline"]);
    expect(readInConversation([ask, row(22, { dates: first.extract.dates })], at(23))!.missing).toEqual(["Timeline"]);
    expect(readInConversation([])).toBeNull();
  });
});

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

describe("the creator's rule about quoting first", () => {
  const rule = (key: string, text: string, patch: Partial<{ scope: string; status: string }> = {}) => ({ key, text, scope: "brand_deal", status: "pinned", ...patch });
  const first = { label: "brand_deal" as const, firstReply: true, briefMissing: false };

  it("holds the price back in the first reply, and lets it through once they've replied", () => {
    const rules = [rule("brand.no_price_first", "Never quote prices in the first reply to a brand")];
    expect(priceHoldBack(rules, first)).toBe("Never quote prices in the first reply to a brand");
    expect(priceHoldBack(rules, { ...first, firstReply: false })).toBeNull();
  });

  it("holds it back while the brief is missing when the rule asks for the brief first", () => {
    const rules = [rule("brand.brief_first", "Ask brands for the brief before quoting a rate", { status: "active" })];
    expect(priceHoldBack(rules, { ...first, firstReply: false, briefMissing: true })).toBe("Ask brands for the brief before quoting a rate");
    expect(priceHoldBack(rules, { ...first, firstReply: false, briefMissing: false })).toBeNull();
  });

  it("reads a rule the creator wrote in their own words", () => {
    expect(priceHoldBack([rule("custom.1", "Don't share my rates before they send a budget")], { ...first, firstReply: false, briefMissing: true })).not.toBeNull();
  });

  it("ignores suggestions, muted rules and other kinds of message", () => {
    expect(priceHoldBack([rule("brand.no_price_first", "Never quote prices first", { status: "candidate" })], first)).toBeNull();
    expect(priceHoldBack([rule("brand.no_price_first", "Never quote prices first", { status: "muted" })], first)).toBeNull();
    expect(priceHoldBack([rule("brand.no_price_first", "Never quote prices first", { scope: "coaching_lead" })], first)).toBeNull();
  });

  it("puts the rule on the read's quote, and leaves a read without rules as it was", () => {
    const ask = extract({ deliverables: [{ format: "reel", count: 1 }] });
    const offers = [offer("Reel", 5_000_000, null)];
    const held = buildDealRead(ask, { ...ctx, offers, rules: [rule("brand.no_price_first", "Never quote prices first")], firstReply: true });
    expect(held.quote?.holdBack).toBe("Never quote prices first");
    expect(buildDealRead(ask, { ...ctx, offers }).quote?.holdBack).toBeNull();
  });
});
