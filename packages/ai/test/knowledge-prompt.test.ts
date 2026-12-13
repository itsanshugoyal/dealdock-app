import { describe, expect, it } from "vitest";
import { EMPTY_KNOWLEDGE } from "@dealdock/core";
import { buildDraftPrompt } from "../src/prompts";
import type { CreatorContext, DraftInput } from "../src/types";

const creator: CreatorContext = {
  businessSummary: "Fitness creator", currencyCode: "INR", locale: "en-IN", typicalBrandDealMinor: null, typicalCoachingMinor: null, typicalCourseMinor: null, styleCard: null, correctionExamples: [],
};
const knowledge = {
  ...EMPTY_KNOWLEDGE,
  you: { ...EMPTY_KNOWLEDGE.you, niche: "Fitness for desk workers" },
  defaults: { ...EMPTY_KNOWLEDGE.defaults, minimumFeeMinor: 25_000_00, barter: false },
  faqs: [
    { question: "Can you share your media kit?", answer: "Sure, here it is: https://diya.example/kit" },
    { question: "Do you travel for shoots?", answer: "Within Maharashtra, yes." },
  ],
};
const input = (over: Partial<CreatorContext> = {}, text = "Hi! Could you share your media kit? Paid collab for our launch."): DraftInput => ({
  kind: "reply", classificationLabel: "brand_deal", threadHistory: [{ direction: "inbound", text }], creator: { ...creator, ...over },
});

describe("About you in drafts", () => {
  it("changes nothing while the context has no knowledge (flag off)", () => {
    const prompt = buildDraftPrompt(input());
    expect(prompt.system.join("\n")).not.toContain("<about_you>");
    expect(prompt.user).not.toContain("<creator_answers>");
    expect(prompt.context).not.toHaveProperty("knowledge");
  });

  it("gives the creator's facts and the FAQ answers this message asks about", () => {
    const prompt = buildDraftPrompt(input({ knowledge, pastBrands: ["GlowTonic"] }));
    const system = prompt.system.join("\n");
    expect(system).toContain("- Niche: Fitness for desk workers");
    expect(system).toContain("- Minimum fee for any paid collaboration: ₹25,000");
    expect(system).toContain("- Does not do barter or product-only collaborations");
    expect(system).toContain("- Past brand partners: GlowTonic");
    expect(prompt.user).toContain("Q: Can you share your media kit?\nA: Sure, here it is: https://diya.example/kit");
    expect(prompt.user).not.toContain("Do you travel");
    expect(prompt.context.knowledge).toEqual(["Can you share your media kit?"]);
  });

  it("flags a brand in a category the creator declines", () => {
    const prompt = buildDraftPrompt(input({ knowledge: { ...knowledge, wontDo: ["alcohol"] } }, "Hi! We are a premium alcohol brand, paid collab?"));
    expect(prompt.context.missingFacts).toContain("check this isn't alcohol, which you said you don't promote");
  });
});
