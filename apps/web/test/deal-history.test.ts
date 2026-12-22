import { afterEach, describe, expect, it, vi } from "vitest";
import type { DealHistoryEntry, DealHistoryKind } from "@dealdock/core";
import { demoStore } from "../src/lib/demo-store";
import { historyFilters, historyWords, matchesHistoryFilter, type HistoryWordsContext } from "../src/lib/deal-history";
import { previewsOff } from "./previews-off";

const ctx: HistoryWordsContext = { money: { currency: "INR", locale: "en-IN" }, counterparty: "Pune Run Expo", contactName: "Riya" };
const entry = (kind: DealHistoryKind, data: DealHistoryEntry["data"] = {}, who: Partial<DealHistoryEntry> = {}): DealHistoryEntry => ({ id: "e", at: "2026-12-16T06:00:00.000Z", kind, actor: "you", actorName: null, data, ...who });

function stubStorage(previews: Record<string, boolean>) {
  const storage = new Map<string, string>([["dealdock-demo-previews", JSON.stringify(previewsOff(previews))]]);
  vi.stubGlobal("window", { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } });
}
afterEach(() => vi.unstubAllGlobals());

describe("History words", () => {
  const cases: Array<[string, DealHistoryEntry, { title: string; detail: string | null }]> = [
    ["a recorded deal", entry("deal.created", { amountMinor: 56_000_00 }), { title: "You recorded the deal", detail: null }],
    ["a cancelled deal with its private reason", entry("deal.cancelled", { reason: "They went quiet" }), { title: "You cancelled the deal", detail: "They went quiet" }],
    ["a deal paid in full", entry("deal.paid", { receivedMinor: 86_400_00, tdsMinor: 8_000_00 }), { title: "The deal is paid in full", detail: "₹86,400 reached you · ₹8,000 TDS held" }],
    ["an approval marked by hand", entry("piece.status", { label: "Reel 2", status: "approved", approvedVia: "call" }), { title: "You marked Reel 2 approved", detail: "On a call" }],
    ["a piece that moved", entry("piece.status", { label: "Reel 2", status: "approval" }), { title: "Reel 2 is with the brand", detail: null }],
    ["a piece that went live", entry("piece.posted", { label: "Reel 1" }), { title: "Reel 1 went live", detail: null }],
    ["a piece's results sent", entry("piece.results", { label: "Reel 1" }), { title: "You sent Reel 1's results", detail: null }],
    ["an invoice issued", entry("invoice.created", { number: "DM-2026-27-003", kind: "balance", totalMinor: 66_080_00 }), { title: "You issued DM-2026-27-003 · ₹66,080", detail: "Balance" }],
    ["an invoice paid with TDS", entry("invoice.paid", { number: "DM-2026-27-002", receivedMinor: 25_920_00, tdsMinor: 2_400_00 }), { title: "₹28,320 paid · DM-2026-27-002", detail: "₹25,920 reached you · ₹2,400 TDS held" }],
    ["part of an invoice", entry("invoice.part_paid", { number: "DM-2026-27-001", receivedMinor: 30_000_00, tdsMinor: 0 }), { title: "₹30,000 arrived on DM-2026-27-001", detail: "Part payment · ₹30,000 reached you" }],
    ["a voided invoice with its reason", entry("invoice.voided", { number: "DM-2026-27-004", reason: "New PO" }), { title: "You voided DM-2026-27-004", detail: "New PO" }],
    ["a reminder marked", entry("invoice.reminded", { number: "DM-2026-27-001" }), { title: "You marked DM-2026-27-001 reminded", detail: "A reminder you sent yourself" }],
    ["a review link shared", entry("review.link_created", { label: "Reel 2", round: 2, note: "Moved the venue shot to the very start, as asked." }), { title: "You shared Reel 2, round 2", detail: "“Moved the venue shot to the very start, as asked.”" }],
    ["a brand approval", entry("review.approved", { label: "Reel 2", round: 2 }, { actor: "brand", actorName: "Riya" }), { title: "Riya approved Reel 2, round 2", detail: "On the review link" }],
    ["changes asked for", entry("review.changes_requested", { label: "Reel 2", round: 1, note: "0:03 · Show the expo venue in the first 3 seconds" }, { actor: "brand", actorName: null }), { title: "Riya asked for changes on Reel 2, round 1", detail: "“0:03 · Show the expo venue in the first 3 seconds”" }],
    ["a link turned off", entry("review.link_revoked", { label: "Reel 2" }), { title: "You turned off the review link for Reel 2", detail: null }],
    ["a payment Docky saw", entry("docky.payment_seen", { amountMinor: 60_480_00 }, { actor: "docky" }), { title: "Docky saw ₹60,480 credited from Pune Run Expo", detail: "From a message in the conversation · waiting for you" }],
    ["a post Docky found", entry("docky.post_seen", { label: "Reel 1" }, { actor: "docky" }), { title: "Docky found a post that may be Reel 1", detail: "Waiting for you to confirm" }],
    ["a note", entry("note", { body: "Riya said on the phone the balance goes out this week" }, { noteId: "n1" }), { title: "You noted: “Riya said on the phone the balance goes out this week”", detail: "Private to your workspace" }],
    ["a teammate's note", entry("note", { body: "Called them" }, { actor: "teammate", actorName: "Meera", noteId: "n2" }), { title: "Meera noted: “Called them”", detail: "Private to your workspace" }],
  ];
  it.each(cases)("says %s", (_name, input, expected) => {
    expect(historyWords(input, ctx)).toEqual(expected);
  });

  it("covers every kind the API can send", () => {
    const kinds: DealHistoryKind[] = [
      "deal.created", "deal.updated", "deal.cancelled", "deal.paid", "piece.status", "piece.posted", "piece.results",
      "invoice.created", "invoice.paid", "invoice.part_paid", "invoice.voided", "invoice.reminded",
      "review.link_created", "review.approved", "review.changes_requested", "review.link_revoked", "docky.payment_seen", "docky.post_seen", "note",
    ];
    for (const kind of kinds) {
      const words = historyWords(entry(kind), ctx);
      expect(words.title.length, kind).toBeGreaterThan(0);
      expect(words.title, kind).not.toMatch(/undefined|null|NaN/);
    }
  });

  it("keeps notes under All only, and sorts the rest into Brand, Money and Docky", () => {
    expect(matchesHistoryFilter("note", "all")).toBe(true);
    expect(matchesHistoryFilter("note", "brand")).toBe(false);
    expect(matchesHistoryFilter("review.approved", "brand")).toBe(true);
    expect(matchesHistoryFilter("invoice.part_paid", "money")).toBe(true);
    expect(matchesHistoryFilter("deal.paid", "money")).toBe(true);
    expect(matchesHistoryFilter("docky.post_seen", "docky")).toBe(true);
    expect(matchesHistoryFilter("piece.posted", "money")).toBe(false);
  });

  it("offers only the filters whose features are on", () => {
    const labels = (flags: Parameters<typeof historyFilters>[0]) => historyFilters(flags).map((item) => item.label);
    expect(labels({ brandReview: true, invoices: true, paymentDetection: true, postDetection: false })).toEqual(["All", "Brand", "Money", "Docky"]);
    expect(labels({ brandReview: false, invoices: true, paymentDetection: false, postDetection: false })).toEqual(["All", "Money"]);
    expect(labels({ brandReview: false, invoices: false, paymentDetection: false, postDetection: false })).toEqual(["All"]);
  });
});

describe("the demo store's History and notes", () => {
  it("answers 404 while the deals workspace preview is off", async () => {
    stubStorage({});
    await demoStore.init();
    await demoStore.loadDealHistory("deal-expo");
    expect(demoStore.getSnapshot().dealHistory["deal-expo"]).toMatchObject({ status: "error", errorStatus: 404 });
    await expect(demoStore.addDealNote("deal-expo", "A note")).rejects.toMatchObject({ status: 404, code: "feature_disabled" });
  });

  it("derives the deal's history, and keeps notes you add, edit and delete", async () => {
    stubStorage({ dealsWorkspace: true, invoices: true, brandReview: true });
    await demoStore.init();
    await demoStore.loadDealHistory("deal-expo");
    const first = demoStore.getSnapshot().dealHistory["deal-expo"]?.data ?? [];
    expect(first.some((item) => item.kind === "deal.created")).toBe(true);
    expect(first.some((item) => item.kind === "invoice.created")).toBe(true);
    expect(first.some((item) => item.kind === "invoice.paid")).toBe(true);

    await expect(demoStore.addDealNote("deal-expo", "   ")).rejects.toMatchObject({ status: 400 });
    await expect(demoStore.addDealNote("deal-expo", "x".repeat(2001))).rejects.toMatchObject({ status: 400 });
    await demoStore.addDealNote("deal-expo", "Riya said on the phone the balance goes out this week");
    const added = (demoStore.getSnapshot().dealHistory["deal-expo"]?.data ?? []).find((item) => item.kind === "note")!;
    expect(added).toMatchObject({ actor: "you", data: { body: "Riya said on the phone the balance goes out this week" }, noteId: expect.any(String) });

    await demoStore.updateDealNote("deal-expo", added.noteId!, "Riya confirmed on the phone");
    expect((demoStore.getSnapshot().dealHistory["deal-expo"]?.data ?? []).find((item) => item.noteId === added.noteId)?.data.body).toBe("Riya confirmed on the phone");
    await expect(demoStore.updateDealNote("deal-expo", "nope", "x")).rejects.toMatchObject({ status: 404 });

    await demoStore.deleteDealNote("deal-expo", added.noteId!);
    expect((demoStore.getSnapshot().dealHistory["deal-expo"]?.data ?? []).some((item) => item.kind === "note")).toBe(false);
  });
});
