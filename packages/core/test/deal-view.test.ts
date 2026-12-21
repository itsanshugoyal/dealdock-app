import { describe, expect, it } from "vitest";
import { DEAL_PILL_TEXT, DEAL_PILL_TONE, dealPill, nextUp, openPiece, pieceStage, pieceTab, type DealDto } from "../src/index";
import { DAY, NOW, ON, expoDeal, invoice, ist, piece, review } from "./expo-fixture";

const expo = expoDeal();
const withPieces = (deliverables: DealDto["terms"]["deliverables"], patch: Partial<DealDto> = {}) => expoDeal({ terms: { ...expo.terms, deliverables }, reviews: [], ...patch });

describe("deal pill", () => {
  it("Pune Run Expo today is with the brand", () => expect(dealPill(expo, NOW)).toBe("with_brand"));

  it("has words and a tone for every pill", () => {
    expect(DEAL_PILL_TEXT).toEqual({
      to_make: "To make", with_brand: "With the brand", ready_to_post: "Ready to post", live: "Live", waiting_payment: "Waiting for payment",
      payment_late: "Payment late", paid: "Paid", cancelled: "Cancelled", done: "Done",
    });
    expect(DEAL_PILL_TONE.payment_late).toBe("waiting");
    expect(DEAL_PILL_TONE.paid).toBe("money");
    expect(DEAL_PILL_TONE.with_brand).toBe("review");
    expect(DEAL_PILL_TONE.ready_to_post).toBe("info");
    expect(DEAL_PILL_TONE.live).toBe("ink");
  });

  it("a late invoice beats everything but cancelled", () => {
    const later = NOW + 17 * DAY; // Sat 2 Jan 2027
    expect(dealPill(expo, later)).toBe("payment_late");
    expect(nextUp(expo, later, ON)[0]).toMatchObject({ kind: "payment_late", invoiceId: "inv-bal" });
    expect(dealPill({ ...expo, stage: "cancelled" }, later)).toBe("cancelled");
  });

  it("a part-paid invoice that is past due is still late; a fully paid one is not", () => {
    const part = expoDeal({ invoices: [invoice({ id: "i", status: "issued", dueAt: ist("2026-12-01"), totalMinor: 6_608_000, subtotalMinor: 5_600_000, paidGrossMinor: 3_000_000 } as never)] });
    expect(dealPill(part, NOW)).toBe("payment_late");
    const done = withPieces([piece({ id: "a", label: "Reel 1", format: "reel", status: "results", done: true })], { invoices: [invoice({ id: "i", status: "paid", dueAt: ist("2026-12-01"), totalMinor: 100, subtotalMinor: 100, receivedMinor: 100 })] });
    expect(dealPill(done, NOW)).toBe("waiting_payment");
  });

  it("an invoiced deal with no invoices is late once its due date has passed", () => {
    const noInvoices = withPieces([], { invoices: [], dueAt: ist("2026-12-10") });
    expect(dealPill(noInvoices, NOW)).toBe("payment_late");
    expect(nextUp(noInvoices, NOW, ON)[0]).toMatchObject({ kind: "payment_late", invoiceId: null });
  });

  it("cancelled shows Cancelled and no to-dos", () => {
    const cancelled = { ...expo, stage: "cancelled" as const };
    expect(dealPill(cancelled, NOW)).toBe("cancelled");
    expect(nextUp(cancelled, NOW, ON)).toEqual([]);
    // Its invoice was kept open: the only thing left to do is chase it, once it's late.
    expect(nextUp(cancelled, NOW + 17 * 86_400_000, ON).map((item) => item.kind)).toEqual(["payment_late"]);
    expect(nextUp({ ...cancelled, invoices: [] }, NOW + 17 * 86_400_000, ON)).toEqual([]);
  });

  it("paid in full shows Paid", () => expect(dealPill({ ...expo, stage: "paid" }, NOW)).toBe("paid"));

  it("all pieces done and money invoiced but not due shows Waiting for payment", () => {
    const allDone = withPieces(expo.terms.deliverables.map((item) => ({ ...item, status: "results" as const, done: true })));
    expect(dealPill(allDone, NOW)).toBe("waiting_payment");
  });

  it("a gifted deal with every piece done shows Done, never Waiting for payment", () => {
    const gifted = withPieces([piece({ id: "a", label: "1 reel", format: "reel", status: "results", done: true })], { amountMinor: 0, stage: "agreed", invoices: [], paidMinor: 0 });
    expect(dealPill(gifted, NOW)).toBe("done");
    expect(nextUp(gifted, NOW, ON)).toMatchObject([{ kind: "nothing" }]);
    // Live and waiting for its results, it still reads Live: no money to wait on either.
    expect(dealPill(withPieces([piece({ id: "a", label: "1 reel", format: "reel", status: "posted", done: true })], { amountMinor: 0, stage: "agreed", invoices: [] }), NOW)).toBe("live");
  });

  it("changes asked shows With the brand and leads with changes_asked", () => {
    const asked = withPieces([piece({ id: "a", label: "Reel 1", format: "reel", status: "drafting" })], {
      reviews: [review({ id: "r", deliverableId: "a", round: 1, status: "changes", decidedAt: ist("2026-12-15") })],
      stage: "agreed",
      invoices: [],
    });
    expect(dealPill(asked, NOW)).toBe("with_brand");
    expect(nextUp(asked, NOW, { invoices: false, brandReview: true })[0]).toMatchObject({ kind: "changes_asked", pieceId: "a", step: "share", at: ist("2026-12-15") });
  });

  it("shows the most urgent piece's stage while pieces are in progress", () => {
    const stages = (...statuses: Array<NonNullable<DealDto["terms"]["deliverables"][number]["status"]>>) =>
      dealPill(withPieces(statuses.map((status, index) => piece({ id: `p${index}`, label: `Reel ${index}`, format: "reel", status, done: status === "posted" })), { stage: "agreed" }), NOW);
    expect(stages("todo", "approved")).toBe("ready_to_post");
    expect(stages("todo", "posted")).toBe("to_make");
    expect(stages("posted", "approval", "todo")).toBe("with_brand");
    expect(stages("posted")).toBe("live");
  });
});

describe("a piece's stage", () => {
  it("keeps a session to to make and done", () => {
    const session = piece({ id: "s", label: "Stage session", format: "other" });
    expect(pieceStage(expo, session)).toBe("to_make");
    expect(pieceStage(expo, { ...session, done: true })).toBe("done");
    expect(pieceStage(expo, { ...session, status: "posted" })).toBe("done");
  });

  it("maps content statuses to the five stages", () => {
    const stage = (status: NonNullable<DealDto["terms"]["deliverables"][number]["status"]>) => pieceStage({ reviews: [] }, piece({ id: "r", label: "Reel", format: "reel", status }));
    expect(["todo", "drafting", "approval", "approved", "posted", "results"].map((status) => stage(status as never))).toEqual(["to_make", "to_make", "with_brand", "ready_to_post", "live", "done"]);
  });
});

describe("Next up", () => {
  it("is Reel 2's approval, then Reel 1's results", () => {
    const rows = nextUp(expo, NOW, ON);
    expect(rows.map((item) => [item.kind, item.pieceId])).toEqual([["approval_blocks_post", "reel2"], ["next_step", "reel1"]]);
    expect(rows[1]!.at).toBe(new Date(Date.parse(ist("2026-12-11")) + 7 * DAY).toISOString());
    expect(rows[1]!.at).toMatch(/^2026-12-18T/);
    expect(rows[0]).toMatchObject({ rank: 4, step: "approve", at: ist("2026-12-19", "18:00") });
  });

  it("counts \"in 3 days\" in the workspace's own days, so it doesn't change at midnight UTC", () => {
    // 2 am in India on Wed 16 Dec is still Tue 15 Dec in UTC: Saturday's 6 pm post is three days away here, four there.
    const early = Date.parse(ist("2026-12-16", "02:00"));
    expect(nextUp(expo, early, { ...ON, timeZone: "Asia/Kolkata" })[0]).toMatchObject({ kind: "approval_blocks_post", pieceId: "reel2" });
    expect(nextUp(expo, early, ON)[0]?.kind).not.toBe("approval_blocks_post");
  });

  it("an advance the terms ask for is a to-do only with invoices on", () => {
    const fresh = withPieces([piece({ id: "a", label: "Reel 1", format: "reel", status: "todo" })], { stage: "agreed", invoices: [] });
    expect(nextUp(fresh, NOW, ON).find((item) => item.kind === "invoice_to_create")).toMatchObject({ invoiceKind: "advance", at: fresh.agreedAt, rank: 6 });
    expect(nextUp(fresh, NOW, { ...ON, invoices: false }).some((item) => item.kind === "invoice_to_create")).toBe(false);
  });

  it("asks for the balance, or the whole fee, once every piece is live", () => {
    const allLive = [piece({ id: "a", label: "Reel 1", format: "reel", status: "posted", done: true, postedAt: ist("2026-12-14") })];
    const noAdvance = { ...expo.terms, advancePercent: null, deliverables: allLive };
    expect(nextUp(expoDeal({ stage: "agreed", invoices: [], terms: noAdvance, reviews: [] }), NOW, ON).find((item) => item.kind === "invoice_to_create")).toMatchObject({ invoiceKind: "full", at: ist("2026-12-14") });
    const onlyAdvance = [invoice({ id: "adv", kind: "advance", status: "paid", subtotalMinor: 2_400_000, totalMinor: 2_832_000, receivedMinor: 2_832_000 })];
    expect(nextUp(expoDeal({ stage: "agreed", invoices: onlyAdvance, terms: { ...expo.terms, deliverables: allLive }, reviews: [] }), NOW, ON).find((item) => item.kind === "invoice_to_create")).toMatchObject({ invoiceKind: "balance" });
    // Fully invoiced: nothing left to create.
    const full = [...onlyAdvance, invoice({ id: "bal", kind: "balance", subtotalMinor: 5_600_000, totalMinor: 6_608_000 })];
    expect(nextUp(expoDeal({ stage: "invoiced", invoices: full, terms: { ...expo.terms, deliverables: allLive }, reviews: [] }), NOW, ON).some((item) => item.kind === "invoice_to_create")).toBe(false);
  });

  it("does not ask to invoice a cancelled or paid deal", () => {
    const fresh = withPieces([piece({ id: "a", label: "Reel 1", format: "reel", status: "todo" })], { stage: "paid", invoices: [] });
    expect(nextUp(fresh, NOW, ON).some((item) => item.kind === "invoice_to_create")).toBe(false);
  });

  it("nothing to do returns one 'nothing' item", () => {
    const quiet = withPieces([piece({ id: "a", label: "Reel 1", format: "reel", status: "results", done: true })], { stage: "paid" });
    expect(nextUp(quiet, NOW, ON)).toEqual([{ kind: "nothing", rank: 8, at: null, pieceId: null, invoiceId: null, invoiceKind: null, step: null }]);
  });

  it("puts a piece due today ahead of an approval that blocks a post", () => {
    const rows = nextUp(withPieces([
      piece({ id: "a", label: "Reel 1", format: "reel", status: "todo", draftDueAt: ist("2026-12-16", "09:00") }),
      piece({ id: "b", label: "Reel 2", format: "reel", status: "approval", goLiveAt: ist("2026-12-17") }),
    ], { stage: "agreed", invoices: [] }), NOW, { ...ON, invoices: false });
    expect(rows.map((item) => [item.kind, item.pieceId, item.step])).toEqual([["piece_due", "a", "draft"], ["approval_blocks_post", "b", "approve"]]);
  });

  it("uses the contract date for a session, and counts overdue as due", () => {
    const rows = nextUp(withPieces([piece({ id: "s", label: "Stage session", format: "other", dueAt: ist("2026-12-10") })], { stage: "agreed", invoices: [] }), NOW, { ...ON, invoices: false });
    expect(rows[0]).toMatchObject({ kind: "piece_due", step: "do", at: ist("2026-12-10") });
  });

  it("an approved piece going live within a week is post_soon", () => {
    const rows = nextUp(withPieces([piece({ id: "a", label: "Reel 1", format: "reel", status: "approved", goLiveAt: ist("2026-12-22") })], { stage: "agreed", invoices: [] }), NOW, { ...ON, invoices: false });
    expect(rows[0]).toMatchObject({ kind: "post_soon", step: "post", rank: 5 });
    const far = nextUp(withPieces([piece({ id: "a", label: "Reel 1", format: "reel", status: "approved", goLiveAt: ist("2027-01-05") })], { stage: "agreed", invoices: [] }), NOW, { ...ON, invoices: false });
    expect(far[0]).toMatchObject({ kind: "next_step", step: "post" });
  });

  it("keeps at most 3 rows, ties by earlier date", () => {
    const pieces = ["a", "b", "c", "d"].map((id, index) => piece({ id, label: `Reel ${id}`, format: "reel", status: "approved", goLiveAt: ist(`2026-12-${20 - index}`) }));
    const rows = nextUp(withPieces(pieces, { stage: "agreed", invoices: [] }), NOW, { ...ON, invoices: false });
    expect(rows).toHaveLength(3);
    expect(rows.map((item) => item.pieceId)).toEqual(["d", "c", "b"]);
  });

  it("lists each invoice and each piece once", () => {
    const rows = nextUp(expoDeal({ invoices: [
      invoice({ id: "i1", kind: "advance", dueAt: ist("2026-12-01"), subtotalMinor: 2_400_000, totalMinor: 2_832_000 }),
      invoice({ id: "i2", kind: "balance", dueAt: ist("2026-12-05"), subtotalMinor: 5_600_000, totalMinor: 6_608_000 }),
    ] }), NOW, ON);
    expect(rows.filter((item) => item.kind === "payment_late").map((item) => item.invoiceId)).toEqual(["i1", "i2"]);
    expect(rows).toHaveLength(3);
    expect(new Set(rows.filter((item) => item.pieceId).map((item) => item.pieceId)).size).toBe(rows.filter((item) => item.pieceId).length);
  });

  it("a story's results are due 1 day after it went live", () => {
    const story = piece({ id: "st", label: "2 stories", format: "story", status: "posted", done: true, postedAt: ist("2026-12-16", "09:00") });
    const rows = nextUp(withPieces([story], { stage: "agreed", invoices: [] }), NOW, { ...ON, invoices: false });
    expect(rows[0]).toMatchObject({ kind: "next_step", step: "results", at: new Date(Date.parse(ist("2026-12-16", "09:00")) + DAY).toISOString() });
    // Due today (it went live yesterday morning): it leads as a piece due today.
    const yesterday = withPieces([{ ...story, postedAt: ist("2026-12-15", "05:00") }], { stage: "agreed", invoices: [] });
    expect(nextUp(yesterday, NOW, { ...ON, invoices: false })[0]).toMatchObject({ kind: "piece_due", step: "results" });
  });

  it("uses the deal's results days when it sets them", () => {
    const post = piece({ id: "a", label: "Reel 1", format: "reel", status: "posted", done: true, postedAt: ist("2026-12-14") });
    const base = withPieces([post], { stage: "agreed", invoices: [] });
    const three = { ...base, terms: { ...base.terms, resultsDueDays: 3 } };
    expect(nextUp(three, NOW, { ...ON, invoices: false })[0]!.at).toBe(new Date(Date.parse(ist("2026-12-14")) + 3 * DAY).toISOString());
    expect(nextUp(base, NOW, { ...ON, invoices: false })[0]!.at).toBe(new Date(Date.parse(ist("2026-12-14")) + 7 * DAY).toISOString());
  });

  it("ignores review links while brandReview is off", () => {
    const off = { invoices: true, brandReview: false };
    const asked = withPieces([piece({ id: "a", label: "Reel 1", format: "reel", status: "drafting" })], {
      reviews: [review({ id: "r", deliverableId: "a", round: 1, status: "changes", decidedAt: ist("2026-12-15") })],
      stage: "agreed",
      invoices: [],
    });
    expect(dealPill(asked, NOW)).toBe("with_brand");
    expect(nextUp(asked, NOW, off).some((item) => item.kind === "changes_asked")).toBe(false);
  });
});

describe("which piece and tab open first", () => {
  it("opens Reel 2 on Brand review", () => expect(openPiece(expo, NOW, ON)).toEqual({ pieceId: "reel2", tab: "review" }));

  it("brandReview off still opens Brand review, where approval is marked by hand", () => expect(openPiece(expo, NOW, { ...ON, brandReview: false })).toEqual({ pieceId: "reel2", tab: "review" }));

  it("opens on results once a piece is live, and falls back to the last piece", () => {
    const live = withPieces([piece({ id: "a", label: "Reel 1", format: "reel", status: "posted", done: true })], { stage: "paid", invoices: [] });
    expect(openPiece(live, NOW, ON)).toEqual({ pieceId: "a", tab: "results" });
    const done = withPieces([piece({ id: "a", label: "Reel 1", format: "reel", status: "results", done: true }), piece({ id: "b", label: "Stage session", format: "other", done: true })], { stage: "paid", invoices: [] });
    expect(openPiece(done, NOW, ON)).toEqual({ pieceId: "b", tab: "post" });
  });

  it("opens the first piece in progress when no to-do names one", () => {
    const quiet = withPieces([piece({ id: "a", label: "Reel 1", format: "reel", status: "approved" }), piece({ id: "b", label: "Reel 2", format: "reel", status: "todo" })], { stage: "paid", invoices: [] });
    expect(openPiece(quiet, NOW, ON)).toEqual({ pieceId: "a", tab: "post" });
  });

  it("with no pieces opens nothing on Before you post", () => expect(openPiece(withPieces([], { invoices: [] }), NOW, ON)).toEqual({ pieceId: null, tab: "post" }));

  it("picks the tab from the stage", () => {
    const tab = (status: string, brandReview: boolean, label = "Reel 1", format: "reel" | "other" = "reel") => pieceTab({ reviews: [] }, piece({ id: "a", label, format, status: status as never, done: status === "posted" }), brandReview);
    expect(tab("todo", true)).toBe("review");
    expect(tab("todo", false)).toBe("post");
    expect(tab("todo", true, "Stage session", "other")).toBe("post");
    expect(tab("approval", true)).toBe("review");
    // Without the review link the tab stays: approval is marked by hand there.
    expect(tab("approval", false)).toBe("review");
    expect(tab("approved", true)).toBe("post");
    expect(tab("posted", true)).toBe("results");
    expect(tab("posted", true, "Stage session", "other")).toBe("post");
  });
});
