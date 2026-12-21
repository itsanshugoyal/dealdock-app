import { describe, expect, it } from "vitest";
import { normalizeDealTerms } from "@dealdock/core";
import { boardColumns, boardDealColumns, doneGroups, moveTarget } from "../src/lib/deals-board";
import { NOW, expo, piece, ist } from "./expo-fixture";

const ids = (column: { cards: Array<{ item: { id: string } }> }) => column.cards.map((card) => card.item.id);

describe("the board's columns", () => {
  it("puts each piece of Pune Run Expo in the column for where it is", () => {
    const { columns } = boardColumns([expo()], { hidePaid: true, now: NOW });
    expect(columns.map((column) => column.label)).toEqual(["To make", "With the brand", "Ready to post", "Live", "Done"]);
    expect(columns.map((column) => column.cards.length)).toEqual([0, 1, 0, 1, 1]);
    expect(ids(columns[1]!)).toEqual(["reel2"]);
    expect(ids(columns[3]!)).toEqual(["reel1"]);
    expect(ids(columns[4]!)).toEqual(["session"]);
  });

  it("hides paid deals by default and says which, and shows them when asked", () => {
    const paid = expo({ id: "deal-paid", stage: "paid" });
    const hidden = boardColumns([expo(), paid], { hidePaid: true, now: NOW });
    expect(hidden.hiddenPaid.map((deal) => deal.id)).toEqual(["deal-paid"]);
    expect(hidden.columns.flatMap((column) => column.cards).every((card) => card.deal.id !== "deal-paid")).toBe(true);
    const shown = boardColumns([expo(), paid], { hidePaid: false, now: NOW });
    expect(shown.hiddenPaid).toEqual([]);
    expect(shown.columns.flatMap((column) => column.cards).some((card) => card.deal.id === "deal-paid")).toBe(true);
  });

  it("never shows a cancelled deal and orders a column by date, undated last", () => {
    const early = piece({ id: "a", label: "Reel A", format: "reel", status: "drafting", goLiveAt: ist("2026-12-22") });
    const late = piece({ id: "b", label: "Reel B", format: "reel", status: "drafting", goLiveAt: ist("2026-12-20") });
    const none = piece({ id: "c", label: "Reel C", format: "reel", status: "drafting" });
    const deal = expo({ terms: normalizeDealTerms({ deliverables: [none, early, late] }), reviews: [] });
    const { columns } = boardColumns([deal, expo({ id: "gone", stage: "cancelled" })], { hidePaid: true, now: NOW });
    expect(ids(columns[0]!)).toEqual(["b", "a", "c"]);
  });

  it("groups the done column under each deal with how many of its pieces are there", () => {
    const { columns } = boardColumns([expo()], { hidePaid: true, now: NOW });
    const [group] = doneGroups(columns[4]!.cards);
    expect(group!.deal.id).toBe("expo");
    expect(group!.cards).toHaveLength(1);
    expect(group!.of).toBe(3);
  });

  it("Cards are Deals: one card per deal, money states in Done", () => {
    const { columns } = boardDealColumns([expo()], { hidePaid: true, now: NOW });
    expect(columns.map((column) => column.deals.length)).toEqual([0, 1, 0, 0, 0]);
  });
});

describe("moving a card", () => {
  const card = (status: string, extra = {}) => ({ item: piece({ id: "r", label: "Reel 2", format: "reel", status: status as never, ...extra }), stage: "with_brand" as const });
  const on = { brandReview: true };

  it("changes nothing when the card stays", () => expect(moveTarget(card("approval"), "with_brand", on)).toEqual({ kind: "none" }));
  it("back to make sets drafting", () => expect(moveTarget(card("approval"), "to_make", on)).toMatchObject({ kind: "status", status: "drafting" }));
  it("to With the brand asks for the share sheet, or sets the status when review links are off", () => {
    expect(moveTarget({ ...card("drafting"), stage: "to_make" }, "with_brand", on)).toEqual({ kind: "share" });
    expect(moveTarget({ ...card("drafting"), stage: "to_make" }, "with_brand", { brandReview: false })).toMatchObject({ kind: "status", status: "approval" });
  });
  it("to Ready to post asks where the brand said so; to Live asks for the link", () => {
    expect(moveTarget(card("approval"), "ready_to_post", on)).toEqual({ kind: "approved" });
    expect(moveTarget(card("approval"), "live", on)).toEqual({ kind: "live" });
  });
  it("only a live piece moves to Done, and a done piece does not move at all", () => {
    expect(moveTarget({ ...card("posted"), stage: "live" }, "done", on)).toMatchObject({ kind: "status", status: "results" });
    expect(moveTarget(card("approval"), "done", on)).toMatchObject({ kind: "blocked" });
    expect(moveTarget({ ...card("results"), stage: "done" }, "live", on)).toMatchObject({ kind: "blocked", reason: expect.stringContaining("stays finished") });
  });
  it("a session goes straight from To make to Done", () => {
    const session = { item: piece({ id: "s", label: "Stage session", format: "other", status: "todo" }), stage: "to_make" as const };
    expect(moveTarget(session, "done", on)).toMatchObject({ kind: "status" });
    expect(moveTarget(session, "live", on)).toMatchObject({ kind: "blocked" });
  });
});
