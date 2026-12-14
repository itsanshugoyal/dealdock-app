import { describe, expect, it } from "vitest";
import { creatorPricesFor, offersForCreator } from "../src/offer-scope";

const offer = (id: string, igAccountId: string | null, name: string, dealType = "brand") => ({ id, igAccountId, name, dealType });

describe("a creator's offers on a shared workspace", () => {
  const offers = [
    offer("shared-reel", null, "Reel + 2 stories"),
    offer("shared-coaching", null, "Coaching package", "coaching"),
    offer("rohan-reel", "acc-rohan", " reel +  2 Stories "),
    offer("diya-session", "acc-diya", "Stage session"),
    offer("rohan-other-type", "acc-rohan", "Coaching package", "course"),
  ];

  it("uses the creator's own price in place of the shared offer with the same name and type", () => {
    expect(offersForCreator(offers, "acc-rohan").map((item) => item.id)).toEqual(["shared-coaching", "rohan-reel", "rohan-other-type"]);
    expect(offersForCreator(offers, "acc-diya").map((item) => item.id)).toEqual(["shared-reel", "shared-coaching", "diya-session"]);
    expect(offersForCreator(offers, "acc-ira").map((item) => item.id)).toEqual(["shared-reel", "shared-coaching"]);
  });

  it("lists who has their own price for a shared offer", () => {
    expect(creatorPricesFor(offers[0]!, offers).map((item) => item.id)).toEqual(["rohan-reel"]);
    expect(creatorPricesFor(offers[1]!, offers)).toEqual([]);
    expect(creatorPricesFor(offers[2]!, offers)).toEqual([]);
  });
});
