import { describe, expect, it } from "vitest";
import { draftMarks, holdsPriceBack, type DraftMarkFacts } from "../src/index";

const facts = (patch: Partial<DraftMarkFacts> = {}): DraftMarkFacts => ({ rules: [], offers: [], faqs: [], greetings: [], signoffs: [], rateCardUrl: null, missingFacts: [], ...patch });
const words = (body: string, given: DraftMarkFacts) => draftMarks(body, given).map((mark) => [mark.kind, body.slice(mark.start, mark.end), ...(mark.held ? ["held"] : [])]);
const reel = { id: "o1", name: "Reel + 2 stories", priceMinMinor: 6_000_000, priceMaxMinor: 9_000_000 };
const noPrice = { id: "r1", text: "Never quote prices in the first reply to a brand" };

describe("draftMarks", () => {
  it("numbers the opening, the rule that held the price, the offer it held and the sign-off, in reading order", () => {
    const body = "Heyy Riya! This sounds lovely. Could you share the brief? Then I'll send my rate card. – D";
    expect(words(body, facts({ rules: [noPrice, { id: "r2", text: "Sign off with “– D”" }], offers: [reel], greetings: ["Heyy"], signoffs: ["– D"] }))).toEqual([
      ["greeting", "Heyy Riya!"], ["rule", "Then I'll send my rate card."], ["offer", "Then I'll send my rate card.", "held"], ["rule", "– D"],
    ]);
  });

  it("puts an offer's number on its own price or range, else on its name, and nowhere when neither is there", () => {
    expect(words("It's ₹60,000–₹90,000 for that.", facts({ offers: [reel] }))).toEqual([["offer", "₹60,000–₹90,000"]]);
    expect(words("I charge 60k for a reel.", facts({ offers: [reel] }))).toEqual([["offer", "60k"]]);
    expect(words("My reel + 2 stories pack fits.", facts({ offers: [reel] }))).toEqual([["offer", "reel + 2 stories"]]);
    // A different amount, or a number that isn't money, is not this offer.
    expect(words("It's ₹75,000 for 60000 views.", facts({ offers: [reel] }))).toEqual([]);
  });

  it("a rule that holds prices isn't shown working once the draft states a price", () => {
    expect(words("It's ₹60,000. I'll send my rate card too.", facts({ rules: [noPrice], offers: [reel] }))).toEqual([["offer", "₹60,000"]]);
  });

  it("marks what a rule asks for, never what it says to avoid or replace", () => {
    expect(words("Heyy! Thank you 🙏", facts({ rules: [{ id: "a", text: "Open with “Heyy” instead of “Hi”" }, { id: "b", text: "End replies with 🙏" }], greetings: ["Heyy"] }))).toEqual([["rule", "Heyy"], ["rule", "🙏"]]);
    expect(words("Hi! No stress.", facts({ rules: [{ id: "a", text: "Open with “Heyy” instead of “Hi”" }, { id: "b", text: "Never say “no stress”" }] }))).toEqual([]);
    expect(words("Great. Can you send the brief with dates?", facts({ rules: [{ id: "a", text: "Ask brands for the brief before quoting a rate" }] }))).toEqual([["rule", "Can you send the brief with dates?"]]);
    // A length rule shapes the whole reply: there are no words to point at.
    expect(words("Heyy! 12 weeks.", facts({ rules: [{ id: "a", text: "Keep coaching replies under 50 words" }] }))).toEqual([]);
  });

  it("marks an answer only on a sentence that uses its words, the rate card link, and a gap where the draft puts it off", () => {
    const faq = { question: "Do you do weekend shoots?", answer: "Yes, weekend shoots work with two weeks' notice." };
    expect(words("Hello. Weekend shoots are fine with some notice. Bye.", facts({ faqs: [faq] }))).toEqual([["knowledge", "Weekend shoots are fine with some notice."]]);
    expect(words("Hello. Sounds good.", facts({ faqs: [faq] }))).toEqual([]);
    expect(words("Here: https://dealdock.app/rates/abc – D", facts({ rateCardUrl: "https://dealdock.app/rates/abc" }))).toEqual([["rate_card", "https://dealdock.app/rates/abc"]]);
    expect(words("Thanks! I'll send my fee right after.", facts({ missingFacts: ["your price for a workshop"] }))).toEqual([["missing", "I'll send my fee right after."]]);
  });

  it("never reaches outside the draft, whatever it's given", () => {
    for (const body of ["", "Heyy", "– D", "🙏🙏", "a.b.c https://x.y/z?q=1. ok"]) {
      for (const mark of draftMarks(body, facts({ rules: [noPrice, { id: "x", text: "End with “(.*)+$”" }], offers: [reel], greetings: ["Heyy", ""], signoffs: ["– D", ""], rateCardUrl: "", missingFacts: ["", "your fee"], faqs: [{ question: "", answer: "" }] }))) {
        expect(mark.start).toBeGreaterThanOrEqual(0);
        expect(mark.end).toBeLessThanOrEqual(body.length);
        expect(mark.start).toBeLessThan(mark.end);
      }
    }
    expect(holdsPriceBack(noPrice.text)).toBe(true);
  });
});
