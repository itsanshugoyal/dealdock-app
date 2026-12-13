import { describe, expect, it } from "vitest";
import { CreatorKnowledgeSchema, EMPTY_KNOWLEDGE, knowledgeFacts, knowledgeSections, parseKnowledge, relevantFaqs, wontDoHits, type CreatorKnowledge } from "../src/index";

const knowledge: CreatorKnowledge = {
  ...EMPTY_KNOWLEDGE,
  you: { niche: "Fitness for desk workers", city: "Pune", languages: ["English", "Hindi"], bio: null, links: ["https://diya.example/kit"] },
  audience: { ...EMPTY_KNOWLEDGE.audience, followers: 184_000, topCities: ["Pune", "Mumbai"] },
  defaults: { ...EMPTY_KNOWLEDGE.defaults, minimumFeeMinor: 25_000_00, usageIncluded: "30 days organic", barter: false },
  wontDo: ["alcohol", "betting apps"],
  faqs: [
    { question: "Do you share your media kit?", answer: "Yes, here it is: https://diya.example/kit" },
    { question: "What's your turnaround?", answer: "A draft within 5 days of the brief." },
    { question: "Do you do UGC without posting?", answer: "Yes, UGC videos start at ₹15,000." },
  ],
};

describe("About you", () => {
  it("reads stored JSON that no longer validates as empty", () => {
    expect(parseKnowledge(knowledge)).toEqual(knowledge);
    expect(parseKnowledge({ you: "nope" })).toEqual(EMPTY_KNOWLEDGE);
    expect(parseKnowledge(null)).toEqual(EMPTY_KNOWLEDGE);
    expect(CreatorKnowledgeSchema.safeParse({ ...knowledge, you: { ...knowledge.you, links: ["http://x.example"] } }).success).toBe(false);
  });

  it("counts the filled sections", () => {
    expect(knowledgeSections(EMPTY_KNOWLEDGE)).toEqual({ filled: 0, total: 6 });
    expect(knowledgeSections(knowledge)).toEqual({ filled: 5, total: 6 });
    expect(knowledgeSections({ ...EMPTY_KNOWLEDGE, busy: [{ from: "2026-12-20", to: "2026-12-24", note: null }] })).toEqual({ filled: 1, total: 6 });
  });

  it("turns what's filled into facts for drafts, money formatted exactly", () => {
    const facts = knowledgeFacts(knowledge, { currency: "INR", locale: "en-IN" }, ["Kesar & Clay", "GlowTonic"]);
    expect(facts).toEqual([
      "Niche: Fitness for desk workers",
      "Based in: Pune",
      "Creates in: English, Hindi",
      "Media kit and links: https://diya.example/kit",
      "Followers: 1,84,000",
      "Top audience cities: Pune, Mumbai",
      "Minimum fee for any paid collaboration: ₹25,000",
      "Usage rights included by default: 30 days organic",
      "Does not do barter or product-only collaborations",
      "Declines: alcohol, betting apps",
      "Past brand partners: Kesar & Clay, GlowTonic",
    ]);
    expect(knowledgeFacts(EMPTY_KNOWLEDGE, { currency: "INR" })).toEqual([]);
  });

  it("finds the FAQs a message asks about, best first, and none for small talk", () => {
    expect(relevantFaqs(knowledge, "Hi! Could you share your media kit and turnaround time?").map((faq) => faq.question)).toEqual(["Do you share your media kit?", "What's your turnaround?"]);
    expect(relevantFaqs(knowledge, "Love your reels!")).toEqual([]);
  });

  it("spots what the creator declines in a pitch", () => {
    expect(wontDoHits(knowledge, "We're a craft beer and alcohol brand launching in Pune")).toEqual(["alcohol"]);
    expect(wontDoHits(knowledge, "Our fantasy cricket and Betting apps are huge")).toEqual(["betting apps"]);
    expect(wontDoHits(knowledge, "Protein bars for runners")).toEqual([]);
  });
});
