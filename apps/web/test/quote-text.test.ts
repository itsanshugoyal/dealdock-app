import { describe, expect, it } from "vitest";
import { addOnsFull, addOnsShort, quoteInstruction, STEER_MAX } from "../src/lib/quote-text";

const INR = { currency: "INR", locale: "en-IN" } as const;
const usage = { label: "Usage rights", minor: 900_000, unit: "per month" };
const exclusivity = { label: "Exclusivity", minor: 1_000_000, unit: "per month" };

describe("the creator's price on Docky's read", () => {
  it("says an add-on is a monthly price, and adds up more than one", () => {
    expect(addOnsShort([], INR)).toBeNull();
    expect(addOnsShort([usage], INR)).toBe("usage rights +₹9K/mo");
    expect(addOnsShort([usage, exclusivity], INR)).toBe("add-ons +₹19K/mo");
    expect(addOnsFull([usage, exclusivity], INR)).toBe("usage rights ₹9,000 per month, exclusivity ₹10,000 per month");
  });

  it("asks for the rate and every add-on they asked about", () => {
    expect(quoteInstruction({ offerName: "Reel + stories", addOns: [usage, exclusivity] }, "₹45K–₹60K", INR)).toBe(
      "Say my rate for Reel + stories is ₹45K–₹60K. My usage rights price is ₹9,000 per month. My exclusivity price is ₹10,000 per month.",
    );
  });

  it("never asks for more than the API takes", () => {
    for (const length of [10, 120, 160, 400]) {
      const text = quoteInstruction({ offerName: "x".repeat(length), addOns: [usage, exclusivity, usage] }, "₹45K–₹60K", INR);
      expect(text.length).toBeLessThanOrEqual(STEER_MAX);
      expect(text).toContain("is ₹45K–₹60K.");
    }
  });
});
