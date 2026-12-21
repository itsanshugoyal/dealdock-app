import { describe, expect, it } from "vitest";
import {
  approvalSignal, brandAnswers, extraRevisionNote, ReviewDecisionSchema, ReviewLinkRequestSchema, reviewAnswerable, reviewMessage, reviewState, revisionAfterChanges,
  type DealDeliverable, type DealDto, type ReviewLinkDto,
} from "../src";

const NOW = Date.parse("2026-12-14T10:00:00.000Z");

describe("a brand review link", () => {
  it("takes an https draft link only", () => {
    expect(ReviewLinkRequestSchema.safeParse({ draftUrl: "https://drive.example/reel-v1" }).success).toBe(true);
    expect(ReviewLinkRequestSchema.safeParse({ draftUrl: "http://drive.example/reel-v1" }).success).toBe(false);
    expect(ReviewLinkRequestSchema.safeParse({ draftUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(ReviewLinkRequestSchema.safeParse({ draftUrl: "https://drive.example/x", extra: true }).success).toBe(false);
  });

  it("asks a change request to say what to change", () => {
    expect(ReviewDecisionSchema.safeParse({ decision: "approved" }).success).toBe(true);
    expect(ReviewDecisionSchema.safeParse({ decision: "changes" }).success).toBe(false);
    expect(ReviewDecisionSchema.safeParse({ decision: "changes", note: "Show the label in the first 3 seconds" }).success).toBe(true);
    expect(ReviewDecisionSchema.safeParse({ decision: "maybe" }).success).toBe(false);
  });

  it("can be answered while open and before it expires", () => {
    const open = { status: "open" as const, expiresAt: new Date(NOW + 1000).toISOString() };
    expect(reviewAnswerable(open, NOW)).toBe(true);
    expect(reviewAnswerable({ ...open, expiresAt: new Date(NOW - 1).toISOString() }, NOW)).toBe(false);
    expect(reviewState({ ...open, expiresAt: new Date(NOW - 1).toISOString() }, NOW)).toBe("expired");
    expect(reviewAnswerable({ ...open, status: "approved" }, NOW)).toBe(false);
    expect(reviewAnswerable({ ...open, status: "revoked" }, NOW)).toBe(false);
  });

  it("counts a change request against the revisions the deal includes", () => {
    expect(revisionAfterChanges(0, 2)).toEqual({ used: 1, extra: false });
    expect(revisionAfterChanges(2, 2)).toEqual({ used: 3, extra: true });
    expect(revisionAfterChanges(null, null)).toEqual({ used: 1, extra: false });
    // No limit: never an extra round, however many are used.
    expect(revisionAfterChanges(5, null, true)).toEqual({ used: 6, extra: false });
    expect(revisionAfterChanges(5, 2, true)).toEqual({ used: 6, extra: false });
  });

  it("words the message the creator sends with it", () => {
    expect(reviewMessage("2 reels", "https://app.example/approve/abc", 1)).toBe("Here's the draft for the 2 reels. You can approve it or ask for changes here: https://app.example/approve/abc");
    expect(reviewMessage("2 reels", "https://app.example/approve/abc", 2)).toMatch(/^Here's the updated 2 reels\./);
  });
});

describe("approval read from a brand's message", () => {
  it.each([
    ["Looks great, approved! Go ahead and post on Thursday", "approved"],
    ["All good from our side 👍 you can post", "approved"],
    ["LGTM", "approved"],
    ["Can you change the hook and add the code on screen?", "changes"],
    ["Not approved yet, the label needs to be bigger", "changes"],
    ["Thanks! We'll review it tomorrow", null],
    ["Approved, but can you tweak the caption?", null],
    ["", null],
  ])("%s → %s", (text, expected) => {
    expect(approvalSignal(text)).toBe(expected);
  });
});

describe("what the brand answered", () => {
  const link = (patch: Partial<ReviewLinkDto>): ReviewLinkDto => ({
    id: "r1", dealId: "deal", deliverableId: "d1", token: "t".repeat(32), draftUrl: "https://drive.example/v1", round: 1, status: "open",
    note: null, decisionNote: null, decidedBy: null, decidedAt: null, createdAt: new Date(NOW - 3 * 86_400_000).toISOString(), expiresAt: new Date(NOW + 86_400_000).toISOString(), ...patch,
  });
  const deal = (status: DealDeliverable["status"], reviews: ReviewLinkDto[], stage: DealDto["stage"] = "agreed") =>
    ({ stage, terms: { deliverables: [{ id: "d1", label: "2 reels", dueAt: null, done: false, status }] }, reviews }) as unknown as DealDto;
  const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

  it("lists approvals not yet posted and change requests with no new draft, newest first", () => {
    const approved = deal("approved", [link({ status: "approved", decidedAt: ago(2) })]);
    const changes = deal("drafting", [link({ status: "changes", decidedAt: ago(1), decisionNote: "Earlier logo" })]);
    expect(brandAnswers([approved, changes], NOW).map((answer) => answer.link.status)).toEqual(["changes", "approved"]);
  });

  it("drops answers that are acted on, old, or on cancelled deals", () => {
    expect(brandAnswers([deal("posted", [link({ status: "approved", decidedAt: ago(1) })])], NOW)).toEqual([]);
    expect(brandAnswers([deal("approval", [link({ status: "changes", decidedAt: ago(2) }), link({ id: "r2", round: 2 })])], NOW)).toEqual([]);
    expect(brandAnswers([deal("approved", [link({ status: "approved", decidedAt: ago(8) })])], NOW)).toEqual([]);
    expect(brandAnswers([deal("approved", [link({ status: "approved", decidedAt: ago(1) })], "cancelled")], NOW)).toEqual([]);
  });

  it("asks, politely, about a revision past what the deal includes", () => {
    expect(extraRevisionNote("2 reels", 2, 1)).toBe("Happy to make these changes to the 2 reels. Just a heads-up: our deal includes 1 revision and this would be revision 2, so extra rounds are charged separately. Shall I share the fee for this one, or would you like to go with the current version?");
    expect(extraRevisionNote("story", 4, 3)).toContain("includes 3 revisions and this would be revision 4");
  });
});
