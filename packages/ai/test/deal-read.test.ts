import { describe, expect, it } from "vitest";
import { HeuristicPipeline } from "../src/heuristic-pipeline";
import { classifyRead, mergeDealRead, readDealHeuristically } from "../src/deal-read";
import { CLASSIFY_READ_TOOL, CLASSIFY_TOOL, buildClassifySystem } from "../src/prompts";
import { strictSchema } from "../src/groq-client";
import type { CreatorContext } from "../src/types";

const creator: CreatorContext = {
  businessSummary: "Fitness creator", currencyCode: "INR", typicalBrandDealMinor: { min: 5_000_000, max: 15_000_000 },
  typicalCoachingMinor: null, typicalCourseMinor: null, styleCard: null, correctionExamples: [],
};
const read = (text: string, label: Parameters<typeof readDealHeuristically>[0]["label"] = "brand_deal", subject: string | null = null) =>
  readDealHeuristically({ text, subject, label, currencyCode: "INR" });

describe("Docky's read, heuristic", () => {
  it("reads an ambassador offer: the program, what a quote needs, and what to ask", () => {
    const r = read("Hey Diya, Monsoon Athletica here. We're putting together a 3-month ambassador program for our winter running line — monthly retainer plus a performance bonus. Could we set up a quick call this week?")!;
    expect(r.summary).toBe("We're putting together a 3-month ambassador program for our winter running line — monthly retainer plus a performance bonus.");
    expect(r.asks).toEqual(["3-month ambassador program", "Monthly retainer", "Performance bonus", "A call this week"]);
    expect(r.missing).toEqual(["Deliverables per month", "Timeline and go-live dates", "Usage rights and how long", "Budget", "Payment terms", "Exclusivity: which category, how long"]);
    expect(r.flags.map((flag) => flag.severe)).toEqual([false, false]);
    expect(r.dates).toEqual([{ label: "Call", text: "this week" }]);
    expect(r.budgetMinor).toBeNull();
  });

  it("reads deliverables, dates, usage and a budget from an email brief and its subject", () => {
    const r = read(
      "Hi Diya,\n\nWe're launching our winter barrier serum in December and would love you on board. The brief is attached: 2 reels + 3 stories between 1 and 15 December, organic usage for 3 months.\n\nOur budget is ₹1,50,000. Could you confirm your availability?",
      "brand_deal",
      "Winter glow campaign: brief and ₹1,50,000 budget",
    )!;
    expect(r.deliverables).toEqual([{ format: "reel", count: 2 }, { format: "story", count: 3 }]);
    expect(r.usage).toBe("Organic only, 3 months");
    expect(r.budgetMinor).toBe(15_000_000);
    expect(r.asks).toEqual(expect.arrayContaining(["2 reels + 3 stories", "Usage: Organic only, 3 months", "Your availability"]));
    expect(r.missing).toEqual(["Payment terms"]);
    expect(r.dates).toEqual(expect.arrayContaining([{ label: "Their launch", text: "December" }]));
  });

  it("never takes a budget from two different amounts", () => {
    expect(read("Budget is ₹50,000 for a reel, or ₹80,000 with 2 stories.")!.budgetMinor).toBeNull();
  });

  it("flags product-only, forever usage and commission-only asks as red flags", () => {
    const gifted = read("Hi! We'd love to send you our new hamper in exchange for 1 reel. Free products every month!")!;
    expect(gifted.giftingOnly).toBe(true);
    expect(gifted.missing).toEqual(["Whether there's a fee"]);
    expect(gifted.flags).toContainEqual({ text: "Product only: no fee mentioned", severe: true });
    expect(read("Paid collab: 1 reel, ₹40,000, with usage rights in perpetuity.")!.flags).toContainEqual({ text: "They want usage forever: price it, or limit it to a set time", severe: true });
    expect(read("We work commission-only: 15% of every sale through your code, 2 stories a month.")!.flags).toContainEqual({ text: "Commission only: no fixed fee", severe: true });
    expect(read("Paid campaign, 1 reel, payment net 90.")!.flags).toContainEqual({ text: "Payment in 90 days is a long wait", severe: true });
  });

  it("reads coaching and workshop asks with their own questions", () => {
    const rhea = read("Hiii! Saw your story about the 12-week program 😍 Abhi open hai? Fees kya hai? I'm serious this time, office ke baad 6am slot chahiye.", "coaching_lead")!;
    expect(rhea.asks).toEqual(["12-week program", "A 6am slot", "Your price"]);
    expect(rhea.missing).toEqual(["What they want to work on"]);
    const tiffin = read("Hi! We're a 60-person team in Bengaluru. Could you run a 90-minute desk-fitness workshop for us before our team offsite next month? Paid, of course — what would it cost?", "other_commerce")!;
    expect(tiffin.asks).toEqual(["90-minute session", "Your price"]);
    expect(tiffin.missing).toEqual([]);
    expect(tiffin.dates).toEqual([{ label: "Event", text: "next month" }]);
  });

  it("gives nothing for messages that aren't money", () => {
    expect(read("Love your reels!", "fan")).toBeNull();
    expect(read("", "brand_deal")).toBeNull();
  });
});

describe("a model's read", () => {
  const input = { text: "Paid collab for our launch: 1 reel + 2 stories, budget ₹60,000.", subject: null, label: "brand_deal" as const, currencyCode: "INR" };
  const fallback = readDealHeuristically(input)!;

  it("keeps valid fields and falls back field by field", () => {
    const merged = mergeDealRead({ summary: "Launch collab", asks: ["1 reel + 2 stories"], missing: "nope", flags: [{ text: "x".repeat(200), severe: true }], deliverables: [{ format: "reel", count: 1 }], usage: null, exclusivity: null, budget_major: 60000, gifting_only: false, dates: [] }, fallback, input)!;
    expect(merged.summary).toBe("Launch collab");
    expect(merged.missing).toEqual(fallback.missing);
    expect(merged.flags).toEqual(fallback.flags);
    expect(merged.deliverables).toEqual([{ format: "reel", count: 1 }]);
    expect(merged.budgetMinor).toBe(6_000_000);
  });

  it("keeps a red flag the model missed or played down, once", () => {
    const text = "We'd love to send you our kurta set in exchange for a reel and 3 stories! No budget right now but great exposure";
    const gifted = readDealHeuristically({ text, subject: null, label: "brand_deal", currencyCode: "INR" })!;
    expect(gifted.giftingOnly).toBe(true);
    const ask = { text, subject: null, label: "brand_deal", currencyCode: "INR" } as const;
    expect(mergeDealRead({ flags: [], gifting_only: false }, gifted, ask)).toMatchObject({ giftingOnly: true, flags: [{ text: "Product only: no fee mentioned", severe: true }, { text: "Paid in “exposure”", severe: true }] });
    expect(mergeDealRead({ flags: [{ text: "Product-only offer", severe: false }, { text: "Payment in exposure", severe: false }] }, gifted, ask)!.flags).toEqual([{ text: "Product-only offer", severe: true }, { text: "Payment in exposure", severe: true }]);
  });

  it("refuses a budget the message never named", () => {
    expect(mergeDealRead({ budget_major: 90000 }, fallback, input)!.budgetMinor).toBe(fallback.budgetMinor);
    expect(mergeDealRead({ budget_major: null }, fallback, input)!.budgetMinor).toBeNull();
  });

  it("drops a read for labels that aren't money, and uses the heuristic when the model sent none", () => {
    expect(classifyRead({ summary: "x" }, "fan", { messageText: input.text, senderHandle: "brand", creator })).toBeNull();
    expect(classifyRead(undefined, "brand_deal", { messageText: input.text, senderHandle: "brand", creator })).toEqual(fallback);
  });
});

describe("classification with a read", () => {
  it("adds a read only when asked, in the same call", async () => {
    const pipeline = new HeuristicPipeline();
    const message = { messageText: "Hi! Paid collab: 2 reels + 3 stories for our launch next month, budget ₹1,20,000. Rates?", senderHandle: "brand", creator };
    const plain = await pipeline.classify(message);
    expect(plain.read).toBeUndefined();
    const withRead = await pipeline.classify({ ...message, withRead: true });
    expect(withRead.label).toBe("brand_deal");
    expect(withRead.read?.deliverables).toEqual([{ format: "reel", count: 2 }, { format: "story", count: 3 }]);
    expect(withRead.read?.budgetMinor).toBe(12_000_000);
  });

  it("asks the model for deal_read only with the flag, and keeps the schema strict-compatible", () => {
    expect("deal_read" in CLASSIFY_TOOL.input_schema.properties).toBe(false);
    expect(CLASSIFY_READ_TOOL.input_schema.required).not.toContain("deal_read");
    expect(buildClassifySystem(creator)).not.toContain("DEAL READ");
    expect(buildClassifySystem(creator, true)).toContain("Never estimate a price");
    const strict = strictSchema(CLASSIFY_READ_TOOL.input_schema as never) as { properties: Record<string, { anyOf?: unknown[] }> };
    expect(strict.properties.deal_read?.anyOf).toHaveLength(2);
  });
});
