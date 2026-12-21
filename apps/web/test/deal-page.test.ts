import { describe, expect, it } from "vitest";
import { normalizeDealTerms, type DealDeliverable, type DealDto } from "@dealdock/core";
import { activeDeals, dealPosition, pieceAndTabFromSearch, searchFor } from "../src/lib/deal-page";

const NOW = Date.parse("2026-12-16T04:30:00Z"); // Wed 16 Dec, 10:00 in Kolkata
const ist = (date: string, time = "12:00") => new Date(Date.parse(`${date}T${time}:00+05:30`)).toISOString();
const ON = { invoices: true, brandReview: true };
const piece = (patch: Partial<DealDeliverable> & { id: string; label: string }): DealDeliverable => ({ dueAt: null, done: false, ...patch });
const deal = (patch: Partial<DealDto> = {}): DealDto => ({
  id: "expo", stage: "agreed", amountMinor: 8_000_000, dueAt: null, agreedAt: ist("2026-11-26"), invoices: [], createdAt: ist("2026-11-26"),
  terms: normalizeDealTerms({ deliverables: [
    piece({ id: "session", label: "Stage session", format: "other", status: "posted", done: true }),
    piece({ id: "reel1", label: "Reel 1", format: "reel", status: "posted", done: true, postedAt: ist("2026-12-11") }),
    piece({ id: "reel2", label: "Reel 2", format: "reel", status: "approval", goLiveAt: ist("2026-12-19", "18:00") }),
  ] }),
  reviews: [{ id: "r1", dealId: "expo", deliverableId: "reel2", token: "t".repeat(32), draftUrl: "https://example.com/d", round: 1, status: "open", note: null, decisionNote: null, decidedBy: null, decidedAt: null, createdAt: ist("2026-12-15"), expiresAt: ist("2027-01-10") }],
  ...patch,
}) as unknown as DealDto;
const params = (query: string) => new URLSearchParams(query);

describe("the page's piece and tab", () => {
  it("opens on the piece the lead to-do is about, on its stage's tab", () => {
    expect(pieceAndTabFromSearch(params(""), deal(), NOW, ON)).toEqual({ pieceId: "reel2", tab: "review" });
  });
  it("ignores an unknown piece id", () => {
    expect(pieceAndTabFromSearch(params("piece=nope&tab=results"), deal(), NOW, ON)).toEqual({ pieceId: "reel2", tab: "results" });
    expect(pieceAndTabFromSearch(params("piece=nope"), deal(), NOW, ON)).toEqual({ pieceId: "reel2", tab: "review" });
  });
  it("opens a piece asked for on its own tab, or the tab asked for", () => {
    expect(pieceAndTabFromSearch(params("piece=reel1"), deal(), NOW, ON)).toEqual({ pieceId: "reel1", tab: "results" });
    expect(pieceAndTabFromSearch(params("piece=reel1&tab=post"), deal(), NOW, ON)).toEqual({ pieceId: "reel1", tab: "post" });
    expect(pieceAndTabFromSearch(params("tab=post"), deal(), NOW, ON)).toEqual({ pieceId: "reel2", tab: "post" });
  });
  it("ignores an unknown tab, and Brand review on a session", () => {
    expect(pieceAndTabFromSearch(params("piece=reel1&tab=wat"), deal(), NOW, ON)).toEqual({ pieceId: "reel1", tab: "results" });
    expect(pieceAndTabFromSearch(params("piece=session&tab=review"), deal(), NOW, ON)).toEqual({ pieceId: "session", tab: "post" });
  });
  it("has no piece for a deal with none", () => {
    expect(pieceAndTabFromSearch(params("piece=x"), deal({ terms: normalizeDealTerms({ deliverables: [] }) }), NOW, ON)).toEqual({ pieceId: null, tab: "post" });
  });
  it("writes the query for router.replace", () => {
    expect(searchFor("reel2", "review")).toBe("?piece=reel2&tab=review");
    expect(searchFor(null, "post")).toBe("?tab=post");
  });
});

describe("the active deals", () => {
  const list = [deal({ id: "a", dueAt: ist("2026-12-29") }), deal({ id: "b", dueAt: ist("2026-12-20") }), deal({ id: "c", stage: "paid" }), deal({ id: "d", stage: "cancelled" })];
  it("are the open ones, soonest due first", () => {
    expect(activeDeals(list).map((item) => item.id)).toEqual(["b", "a"]);
  });
  it("say where a deal sits and its neighbours", () => {
    expect(dealPosition(list, "a")).toMatchObject({ index: 2, total: 2, previous: { id: "b" }, next: null });
    expect(dealPosition(list, "b")).toMatchObject({ index: 1, total: 2, previous: null, next: { id: "a" } });
    expect(dealPosition(list, "c")).toBeNull();
  });
});
