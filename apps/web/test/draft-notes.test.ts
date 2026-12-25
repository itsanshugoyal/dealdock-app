import { describe, expect, it } from "vitest";
import type { DraftContextSummary } from "@dealdock/core";
import { draftAnswersUnsent, draftIsBehind, draftNotes } from "../src/lib/draft-notes";

const empty: DraftContextSummary = { rules: [], exemplars: [], offers: [], lessons: [], missingFacts: [] };

describe("draftNotes", () => {
  it("returns nothing without a draft context", () => {
    expect(draftNotes(null, "Hi")).toEqual([]);
    expect(draftNotes(empty, "Hi")).toEqual([]);
  });

  it("lists gaps first, a missing price pointing at Offers in the creator's scope", () => {
    const notes = draftNotes({ ...empty, rules: [{ id: "r1", text: "Sign off with – D" }], missingFacts: ["your price for brand deal"] }, "Hi", { igAccountId: "ig 1" });
    expect(notes[0]).toEqual({ tone: "missing", text: "No price for brand deal yet", fix: { label: "Add price", href: "/offers?account=ig%201" } });
    expect(notes[1]).toEqual({ tone: "used", text: "1 rule from Your voice" });
  });

  it("says several missing prices once, with one way to set them", () => {
    const facts = ["your usage-rights price per month", "your partnership-ads price per month", "your exclusivity price per month", "your base brand-deal rate"];
    expect(draftNotes({ ...empty, missingFacts: [...facts, "your usual turnaround"] }, "Hi")).toEqual([
      { tone: "missing", text: "No prices yet: usage rights, partnership ads, exclusivity +1 more", fix: { label: "Add prices", href: "/offers" } },
      { tone: "missing", text: "No usual turnaround yet", fix: { label: "Add", href: "/voice" } },
    ]);
  });

  it("keeps 'check …' facts as things to confirm, with no fix link", () => {
    const [note] = draftNotes({ ...empty, missingFacts: ["check this brand doesn't compete with your exclusivity with @nykaa (until 3 Jan)."] }, "Hi");
    expect(note).toEqual({ tone: "check", text: "Check this brand doesn't compete with your exclusivity with @nykaa (until 3 Jan)" });
  });

  it("sends a non-price gap to Your voice", () => {
    const [note] = draftNotes({ ...empty, missingFacts: ["your usual turnaround"] }, "Hi");
    expect(note!.fix).toEqual({ label: "Add", href: "/voice" });
  });

  it("names the offer and the rate card link, and caps what it used at three", () => {
    const context = {
      ...empty,
      offers: [{ id: "o1", name: "Reel + 3 Stories" }],
      rules: [{ id: "r1", text: "a" }, { id: "r2", text: "b" }],
      exemplars: [{ messageId: "m1", text: "x", inboundText: null }],
    };
    const notes = draftNotes(context, "My reel rates: https://app.example/rates/abc123", { rateCardUrl: "https://app.example/rates/abc123" });
    expect(notes.map((note) => note.text)).toEqual(["Your offer: Reel + 3 Stories", "Your rate card link", "2 rules from Your voice"]);
  });

  it("doesn't name an offer the reply doesn't draw on", () => {
    const context = { ...empty, offers: [{ id: "o1", name: "Reel + stories" }] };
    expect(draftNotes(context, "1:1 coaching ka charge aur start date check karke batate hain.")).toEqual([]);
    expect(draftNotes(context, "Happy to do a story on Friday.").map((note) => note.text)).toEqual(["Your offer: Reel + stories"]);
    expect(draftNotes(context, "It's ₹45,000 for that.").map((note) => note.text)).toEqual(["Your offer: Reel + stories"]);
  });

  it("doesn't count again the rule the composer's header names; the others count as more", () => {
    const rules = [{ id: "r1", text: "Never quote prices in the first reply to a brand." }, { id: "r2", text: "Sign off with – D" }];
    const kept = "never quote prices in the first reply to a brand";
    expect(draftNotes({ ...empty, rules }, "Hi", { keptRule: kept }).map((note) => note.text)).toEqual(["1 more rule from Your voice"]);
    expect(draftNotes({ ...empty, rules: [rules[0]!] }, "Hi", { keptRule: kept })).toEqual([]);
    // A kept rule that isn't among the draft's own: every one of them is "more".
    expect(draftNotes({ ...empty, rules: [rules[1]!] }, "Hi", { keptRule: kept }).map((note) => note.text)).toEqual(["1 more rule from Your voice"]);
  });
});

describe("draftAnswersUnsent", () => {
  const messages = [{ id: "m1", shared: { label: "Unsent a message", url: null, unsent: true as const } }, { id: "m2" }];
  it("is true only when the answered message itself was unsent, and is said first", () => {
    expect(draftAnswersUnsent({ replyToMessageId: "m1" }, messages)).toBe(true);
    expect(draftAnswersUnsent({ replyToMessageId: "m2" }, messages)).toBe(false);
    expect(draftAnswersUnsent({ replyToMessageId: null }, messages)).toBe(false);
    expect(draftAnswersUnsent(null, messages)).toBe(false);
    expect(draftNotes(empty, "Hi", { unsent: true })).toEqual([{ tone: "check", text: "They unsent the message this answers. Check you still want to reply" }]);
  });
});

describe("draftIsBehind", () => {
  const messages = [
    { id: "m1", direction: "inbound" as const },
    { id: "m2", direction: "outbound" as const },
    { id: "m3", direction: "inbound" as const },
  ];

  it("is true once they've written after the message the draft answers", () => {
    expect(draftIsBehind({ replyToMessageId: "m1" }, messages)).toBe(true);
    expect(draftIsBehind({ replyToMessageId: "m3" }, messages)).toBe(false);
  });

  it("doesn't count the creator's own messages", () => {
    expect(draftIsBehind({ replyToMessageId: "m1" }, messages.slice(0, 2))).toBe(false);
  });

  it("says nothing when it can't tell: a nudge, an older API, or a message that's gone", () => {
    expect(draftIsBehind({ replyToMessageId: null }, messages)).toBe(false);
    expect(draftIsBehind({}, messages)).toBe(false);
    expect(draftIsBehind({ replyToMessageId: "deleted" }, messages)).toBe(false);
    expect(draftIsBehind(null, messages)).toBe(false);
  });

  it("is the first note, with or without a draft context", () => {
    const behind = { tone: "check", text: "They wrote again after this draft. Check it still fits" };
    expect(draftNotes(null, "Hi", { behind: true })).toEqual([behind]);
    expect(draftNotes({ ...empty, missingFacts: ["your usual turnaround"] }, "Hi", { behind: true })[0]).toEqual(behind);
  });
});
