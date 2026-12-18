import { describe, expect, it } from "vitest";
import { normalizeDealTerms, type DealDto } from "@dealdock/core";
import { postChecks, tickedAfter } from "../src/lib/post-checks";

const deal = (patch: Record<string, unknown> = {}) => ({ terms: normalizeDealTerms({
  brief: { mustInclude: ["Race-day kit talking points"], hashtags: ["#ad", "#PuneRunExpo"], mentions: ["@punerunexpo"], links: [], promoCode: "DIYA15", avoid: ["Other race events"], productShipped: false, productReceived: false, checked: ["hashtags"] },
  disclosure: ["label_upfront"], ...patch,
}) }) as Pick<DealDto, "terms">;

describe("before you post", () => {
  it("lists the brief's asks, then disclosure, and counts what is ticked", () => {
    const { checks, done, total } = postChecks(deal(), { checked: undefined });
    expect(checks.map((check) => check.id)).toEqual(["must_include", "hashtags", "mentions", "promo_code", "avoid", "paid_partnership", "label_upfront", "in_video"]);
    expect(done).toBe(2);
    expect(total).toBe(8);
  });
  it("lets a piece's own ticks replace the deal-wide ones", () => {
    expect(postChecks(deal(), { checked: [] }).done).toBe(1);
    expect(postChecks(deal(), { checked: ["must_include", "avoid"] }).checks.filter((check) => check.on && check.kind === "brief").map((check) => check.id)).toEqual(["must_include", "avoid"]);
  });
  it("keeps the brand tag on one row, ticked together", () => {
    const next = tickedAfter(deal(), { checked: ["hashtags"] }, { kind: "brief", id: "mentions" }, true);
    expect(next).toEqual({ checked: ["hashtags", "mentions"], disclosure: ["label_upfront", "brand_tagged"] });
    expect(tickedAfter(deal(), { checked: undefined }, { kind: "disclosure", id: "in_video" }, true)).toEqual({ checked: ["hashtags"], disclosure: ["label_upfront", "in_video"] });
  });
  it("has nothing but disclosure without a brief", () => {
    const bare = { terms: normalizeDealTerms({}) } as Pick<DealDto, "terms">;
    expect(postChecks(bare, { checked: undefined })).toMatchObject({ done: 0, total: 4 });
  });
});

import { pieceTabLabels } from "../src/lib/piece-tabs";
import { NOW, TZ, expo } from "./expo-fixture";

describe("tab labels", () => {
  const labels = (pieceId: string, brandReview = true) => {
    const base = expo();
    return pieceTabLabels(base, base.terms.deliverables.find((item) => item.id === pieceId)!, { now: NOW, timeZone: TZ }, brandReview).map((tab) => `${tab.label}|${tab.pill?.text}|${tab.pill?.tone}`);
  };
  it("carry each tab's state, amber when something needs you", () => {
    expect(labels("reel2")).toEqual(["Brand review|waiting|waiting", "Before you post|0/4|neutral", "Results|after Sat 19|neutral"]);
  });
  it("say approved and due once a reel is live", () => {
    expect(labels("reel1")).toEqual(["Brand review|approved|neutral", "Before you post|0/4|neutral", "Results|due Fri|neutral"]);
  });
  it("leave Brand review and Results off a session", () => {
    expect(labels("session")).toEqual(["Before you post|0/4|neutral"]);
  });
  it("have no Brand review tab with brandReview off: a piece with the brand keeps a plain Approval tab", () => {
    expect(labels("reel2", false)).toEqual(["Approval|waiting|waiting", "Before you post|0/4|neutral", "Results|after Sat 19|neutral"]);
    expect(labels("reel2", false).some((tab) => tab.startsWith("Brand review"))).toBe(false);
  });
});
