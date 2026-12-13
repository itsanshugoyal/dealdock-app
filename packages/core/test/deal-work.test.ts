import { describe, expect, it } from "vitest";
import {
  DELIVERABLE_STAGES, DELIVERABLE_STATUSES, DELIVERABLE_STATUS_TEXT, STAGE_STATUS,
  dealProgress, dealWorkStage, deliverableDate, deliverableStage, deliverableStageText, deliverableStatus, dueWithin, isContentDeliverable, nextStatusFor, isInProduction, nextStatus, normalizeDealTerms, normalizeBrief, withStatus,
  type DealDeliverable, type DealDto,
} from "../src/index";

const now = Date.parse("2026-12-13T06:00:00Z");
const day = 86_400_000;
const iso = (offsetDays: number) => new Date(now + offsetDays * day).toISOString();
const item = (patch: Partial<DealDeliverable> = {}): DealDeliverable => ({ id: "d1", label: "1 reel", dueAt: null, done: false, ...patch });
const deal = (deliverables: DealDeliverable[], patch: Partial<DealDto> = {}) =>
  ({ id: "deal", stage: "agreed", invoices: [], terms: normalizeDealTerms({ deliverables }), ...patch }) as DealDto;

describe("deliverable status", () => {
  it("reads older deliverables from what they record", () => {
    expect(deliverableStatus(item())).toBe("todo");
    expect(deliverableStatus(item({ done: true }))).toBe("posted");
    expect(deliverableStatus(item({ done: true, postUrl: "https://instagram.com/p/x" }))).toBe("posted");
    expect(deliverableStatus(item({ done: true, metrics: { views: 10, reach: null, likes: null, comments: null, shares: null, saves: null } }))).toBe("results");
    // Marked posted from the posts sheet: that wins over an earlier status; a later status stands.
    expect(deliverableStatus(item({ done: true, status: "approval" }))).toBe("posted");
    expect(deliverableStatus(item({ status: "approved" }))).toBe("approved");
    expect(deliverableStatus(item({ done: true, status: "results" }))).toBe("results");
  });

  it("keeps done in step and stamps the posting date once", () => {
    expect(withStatus(item(), "approval", now)).toMatchObject({ status: "approval", done: false });
    expect(withStatus(item(), "posted", now)).toMatchObject({ status: "posted", done: true, postedAt: iso(0) });
    expect(withStatus(item({ postedAt: iso(-2) }), "results", now).postedAt).toBe(iso(-2));
    expect(withStatus(item({ status: "posted", done: true }), "approved", now)).toMatchObject({ done: false });
    expect(nextStatus("approval")).toBe("approved");
    expect(nextStatus("results")).toBeNull();
  });

  it("shows four stages: making it is still to make, and results sent is still live", () => {
    expect(DELIVERABLE_STATUSES.map((status) => deliverableStage(item({ status })))).toEqual(["make", "make", "brand", "ready", "live", "live"]);
    expect(DELIVERABLE_STATUSES.map((status) => DELIVERABLE_STATUS_TEXT[status])).toEqual(["To make", "To make", "With the brand", "Ready to post", "Live", "Live"]);
    // The one-tap step skips "making it" and stops at live.
    expect(DELIVERABLE_STATUSES.map(nextStatus)).toEqual(["approval", "approval", "approved", "posted", null, null]);
    expect(DELIVERABLE_STAGES.map((stage) => STAGE_STATUS[stage])).toEqual(["todo", "approval", "approved", "posted"]);
  });

  it("keeps a service to two steps: to do, then done", () => {
    const session = item({ label: "45-minute session" });
    expect(isContentDeliverable(session)).toBe(false);
    expect(isContentDeliverable(item({ label: "Stage session", format: "live" }))).toBe(false);
    expect(isContentDeliverable(item({ label: "2 reels" }))).toBe(true);
    expect(isContentDeliverable(item({ label: "Launch content", format: "carousel" }))).toBe(true);
    expect(deliverableStageText(session)).toBe("To do");
    expect(nextStatusFor(session)).toBe("posted");
    expect(deliverableStageText({ ...session, status: "posted", done: true })).toBe("Done");
    expect(nextStatusFor({ ...session, status: "posted", done: true })).toBeNull();
    expect(deliverableStageText(item({ label: "2 reels", status: "approved" }))).toBe("Ready to post");
    expect(nextStatusFor(item({ label: "2 reels" }))).toBe("approval");
  });

  it("dates the next step: the draft while making it, then go-live, then due", () => {
    const dated = item({ draftDueAt: iso(1), goLiveAt: iso(4), dueAt: iso(5) });
    expect(deliverableDate(dated)).toEqual({ at: iso(1), kind: "draft" });
    expect(deliverableDate({ ...dated, status: "approval" })).toEqual({ at: iso(4), kind: "live" });
    expect(deliverableDate(item({ dueAt: iso(5) }))).toEqual({ at: iso(5), kind: "due" });
    expect(deliverableDate({ ...dated, status: "posted" })).toBeNull();
  });
});

describe("what a deal waits on", () => {
  it("goes making → approval → posting → invoice → payment → done", () => {
    expect(dealWorkStage(deal([item({ status: "drafting" }), item({ id: "d2", status: "approval" })]))).toBe("to_make");
    expect(dealWorkStage(deal([item({ status: "approval" }), item({ id: "d2", status: "posted" })]))).toBe("approval");
    expect(dealWorkStage(deal([item({ status: "approved" })]))).toBe("to_post");
    expect(dealWorkStage(deal([item({ status: "posted" })]))).toBe("to_invoice");
    expect(dealWorkStage(deal([]))).toBe("to_invoice");
    expect(dealWorkStage(deal([item({ done: true })], { stage: "invoiced" }))).toBe("awaiting_payment");
    expect(dealWorkStage(deal([item()], { stage: "paid" }))).toBe("done");
    expect(dealWorkStage(deal([item()], { stage: "cancelled" }))).toBeNull();
  });

  it("is in production while deliverables are still to go live", () => {
    expect(isInProduction(deal([item()]))).toBe(true);
    expect(isInProduction(deal([item({ done: true })]))).toBe(false);
    expect(dealProgress(deal([item({ done: true }), item({ id: "d2" }), item({ id: "d3", status: "results" })]))).toEqual({ delivered: 2, total: 3 });
  });
});

describe("due this week", () => {
  it("lists open deliverables dated within the week, overdue first, never paid or cancelled deals", () => {
    const due = dueWithin([
      deal([item({ id: "late", dueAt: iso(-1) }), item({ id: "soon", draftDueAt: iso(2) }), item({ id: "later", dueAt: iso(9) }), item({ id: "live", done: true, dueAt: iso(1) })]),
      deal([item({ id: "paid", dueAt: iso(1) })], { stage: "paid" }),
      deal([item({ id: "gone", dueAt: iso(1) })], { stage: "cancelled" }),
    ], now);
    expect(due.map((entry) => [entry.item.id, entry.kind, entry.overdue])).toEqual([["late", "due", true], ["soon", "draft", false]]);
  });
});

describe("the brief", () => {
  it("tidies tags and mentions, drops repeats and unknown ticks", () => {
    expect(normalizeBrief({
      mustInclude: ["Show the texture", "show the texture"], hashtags: ["glow", "#Glow", "#winter skin"], mentions: ["lumen.skin", "@@lumen.skin"],
      links: [], promoCode: "  ", avoid: [], productShipped: true, productReceived: false, checked: ["hashtags", "nonsense", "hashtags"],
    })).toEqual({
      mustInclude: ["show the texture"], hashtags: ["#Glow", "#winterskin"], mentions: ["@lumen.skin"],
      links: [], promoCode: null, avoid: [], productShipped: true, productReceived: false, checked: ["hashtags"],
    });
  });

  it("keeps older deals without a brief exactly as stored, and rejects a non-https link", () => {
    expect(normalizeDealTerms({ deliverables: [] })).not.toHaveProperty("brief");
    expect(normalizeDealTerms({ brief: null })).toMatchObject({ brief: null });
    expect(() => normalizeDealTerms({ brief: { mustInclude: [], hashtags: [], mentions: [], links: ["http://x.example"], promoCode: null, avoid: [], productShipped: false, productReceived: false, checked: [] } })).toThrow();
  });
});
