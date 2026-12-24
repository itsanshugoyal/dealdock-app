import { describe, expect, it } from "vitest";
import { nextUp } from "@dealdock/core";
import { NOW, TZ, expo, invoice, ist, piece, review } from "./expo-fixture";
import { cancelledRows, nextUpRows, nextUpSummary } from "../src/lib/next-up-rows";

const ON = { invoices: true, brandReview: true };
const ctx = { now: NOW, timeZone: TZ, money: { currency: "INR" as const, locale: "en-IN" }, taxPercent: 18 };
const rows = (deal = expo(), now = NOW) => nextUpRows(deal, nextUp(deal, now, ON), { ...ctx, now });

describe("Next up in words", () => {
  it("Pune Run Expo today: get the approval that blocks Saturday's post, then send Reel 1's results", () => {
    const [first, second] = rows();
    expect(first).toMatchObject({
      kind: "approval_blocks_post", tone: "review", eyebrow: "BLOCKS SATURDAY'S POST", title: "Get Riya's approval on Reel 2, round 2",
      detail: "Shared Tue 15 Dec · waiting 1 day · the link is open until Tue 22 Dec", chip: { words: "before Sat 19", tone: "waiting" }, action: { id: "copy_review_link", label: "Copy review link" },
    });
    expect(second).toMatchObject({ kind: "next_step", title: "Send Reel 1's results to Riya", detail: "7 days after it went live, as agreed · the message is written", chip: { words: "by Fri 18", tone: "neutral" }, action: { id: "copy_results", label: "Copy results" } });
    expect(rows()).toHaveLength(2);
  });

  it("a late payment leads in amber and offers a reminder", () => {
    const [first] = rows(expo(), Date.parse("2026-12-31T04:30:00Z"));
    expect(first).toMatchObject({ kind: "payment_late", tone: "waiting", title: "Payment is 2 days late", chip: { words: "2 days late" }, action: { id: "reminder", label: "Draft a reminder" } });
    expect(first!.detail).toBe("₹66,080 · DM-2026-27-003 was due Tue 29 Dec");
  });

  it("changes asked puts the brand's note first and offers the next version", () => {
    const deal = expo({ reviews: [review({ id: "r1", deliverableId: "reel2", round: 1, status: "changes", decidedBy: "Riya Shah", decidedAt: ist("2026-12-12"), decisionNote: "0:03 · Show the expo venue in the first 3 seconds" })] });
    const [first] = rows(deal);
    expect(first).toMatchObject({ kind: "changes_asked", tone: "review", eyebrow: "RIYA ASKED FOR A CHANGE", title: "0:03 · Show the expo venue in the first 3 seconds", action: { id: "share_next", label: "Share v2" } });
    expect(first!.detail).toBe("Fix it, then share v2 · round 1 of no agreed limit");
  });

  it("an advance still to invoice offers to create it (the amount with GST)", () => {
    const fresh = expo({ stage: "agreed", invoices: [], paidMinor: 0, reviews: [], terms: { ...expo().terms, deliverables: [piece({ id: "r1", label: "Reel 1", format: "reel", status: "todo" })] } });
    const found = rows(fresh).find((row) => row.kind === "invoice_to_create");
    expect(found).toMatchObject({ title: "Invoice the 30% advance", detail: "₹28,320 with GST · terms say before work starts", action: { id: "create_invoice", label: "Create invoice" } });
  });

  it("a cancelled deal with its invoice kept open says what's still due, then asks for a reminder once it's late", () => {
    const kept = expo({ stage: "cancelled" });
    expect(cancelledRows(kept, nextUp(kept, NOW, ON), ctx)).toMatchObject([{ kind: "nothing", eyebrow: "CANCELLED", title: "₹66,080 is still due Tue 29 Dec", detail: "You kept DM-2026-27-003 open. Today reminds you if it's late.", action: null }]);
    const later = Date.parse("2026-12-31T04:30:00Z");
    expect(cancelledRows(kept, nextUp(kept, later, ON), { ...ctx, now: later })).toMatchObject([{ kind: "payment_late", title: "Payment is 2 days late", action: { id: "reminder" } }]);
  });

  it("offers the invoice's link while money is due and nothing else is asked, only with invoiceLinks on", () => {
    const quiet = expo({ reviews: [], terms: { ...expo().terms, deliverables: [piece({ id: "s", label: "Stage session", status: "posted", done: true })] } });
    const [row] = nextUpRows(quiet, nextUp(quiet, NOW, ON), { ...ctx, invoiceLinks: true });
    expect(row).toMatchObject({ kind: "nothing", invoiceId: quiet.invoices![1]!.id, action: { id: "copy_invoice_link", label: "Copy invoice link" } });
    expect(rows(quiet)[0]!.action).toBeNull();
  });

  it("with nothing to do it says what happens next (07 · B8), and what the deal came to once paid (07 · B11)", () => {
    const done = { ...expo().terms, deliverables: [piece({ id: "s", label: "Stage session", status: "posted", done: true })] };
    const quiet = expo({ reviews: [], terms: done });
    expect(rows(quiet)[0]).toMatchObject({ kind: "nothing", eyebrow: "NOTHING TO DO", title: "₹66,080 is due Tue 29 Dec", detail: "Today reminds you if it's late.", action: null });
    const uninvoiced = expo({ reviews: [], invoices: [], terms: done });
    // With invoices off nothing asks for one, so the row only says what's next.
    expect(nextUpRows(uninvoiced, nextUp(uninvoiced, NOW, { invoices: false, brandReview: true }), ctx)[0]).toMatchObject({ kind: "nothing", eyebrow: "NOTHING TO DO", title: "Nothing to do right now", action: null });
    const paid = expo({ stage: "paid", paidAt: ist("2027-01-04"), invoices: [invoice({ id: "a", status: "paid", subtotalMinor: 8_000_000, totalMinor: 9_440_000 })], terms: done });
    expect(rows(paid)[0]).toMatchObject({ kind: "nothing", eyebrow: "ALL DONE", title: "Nothing left on this deal", detail: "Earned ₹80,000 · 1 piece · 39 days from yes to paid", action: { id: "pitch", label: "Pitch again" } });
  });

  it("pieces with no date are something to do: it asks for the dates and names the advance still owed", () => {
    const undated = [piece({ id: "r", label: "1 reel" }), piece({ id: "a", label: "Story 1" }), piece({ id: "b", label: "Story 2" })].map((item) => ({ ...item, status: null, done: false, dueAt: null, draftDueAt: null, goLiveAt: null, postedAt: null }));
    const agreed = expo({ stage: "agreed", reviews: [], invoices: [], receivedMinor: null, paidMinor: 0, amountMinor: 7_500_000, terms: { ...expo().terms, advancePercent: 50, deliverables: undated } });
    const list = nextUpRows(agreed, nextUp(agreed, NOW, { invoices: false, brandReview: true }), ctx);
    expect(list[0]).toMatchObject({ kind: "nothing", eyebrow: "NO DATES YET", title: "Add dates for Reel, Story 1 and Story 2", detail: "Waiting for the ₹37,500 advance", action: { id: "add_dates", label: "Add dates" } });
    // The advance arrived without an invoice: it isn't waited for any more, the rest is.
    const part = { ...agreed, paidMinor: 3_750_000, payments: [{ id: "p", paidAt: new Date(NOW).toISOString(), receivedMinor: 3_750_000, tdsMinor: null }], terms: { ...agreed.terms, deliverables: [] } };
    expect(nextUpRows(part, nextUp(part, NOW, { invoices: false, brandReview: true }), ctx)[0]).toMatchObject({ title: "Nothing to do right now", detail: "Waiting for the last ₹37,500" });
    expect(nextUpSummary(agreed, list, ctx)).toBe("No piece has a date yet, so DealDock can't remind you.");
  });

  it("a cancelled deal has no to-dos; the deal page shows one quiet row with a pitch (07 · B12)", () => {
    expect(rows(expo({ stage: "cancelled" }))).toEqual([]);
    const voided = expo({ stage: "cancelled", invoices: [expo().invoices![0]!, { ...expo().invoices![1]!, status: "void" }] });
    expect(cancelledRows(voided, nextUp(voided, NOW, ON), ctx)).toMatchObject([{ kind: "nothing", eyebrow: "CANCELLED", title: "Nothing to do on this deal", action: { id: "pitch", label: "Pitch again" } }]);
  });
});

describe("with brand approvals off", () => {
  it("never offers a review link: the approval row opens the piece instead", () => {
    const deal = expo();
    const off = nextUpRows(deal, nextUp(deal, NOW, { invoices: true, brandReview: false }), { ...ctx, brandReview: false });
    const approval = off.find((row) => row.kind === "approval_blocks_post")!;
    expect(approval.action).toEqual({ id: "open_piece", label: "Open the piece" });
    expect(approval.detail).toBe("Waiting for their go-ahead · mark it approved when they say yes");
    expect(off.flatMap((row) => (row.action ? [row.action.id] : []))).not.toEqual(expect.arrayContaining(["share", "share_next", "copy_review_link"]));
  });
});
