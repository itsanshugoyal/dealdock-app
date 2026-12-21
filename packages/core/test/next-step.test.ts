import { describe, expect, it } from "vitest";
import { isNextStep, NEXT_STEPS, nextStep, READ_NEXT_STEPS, type NextStepInput } from "../src";

/** An open Instagram conversation with nothing to do yet. */
const quiet: NextStepInput = {
  state: "open", scamReason: null, dealSignal: false, inReview: false, channel: "instagram",
  windowClosed: false, unreplied: false, draftReady: false, nudgeDue: false, read: null, missingFacts: null,
};
const step = (patch: Partial<NextStepInput>) => nextStep({ ...quiet, ...patch });
/** Every rule's condition at once: each rule below is shown to beat the ones after it. */
const everything: Partial<NextStepInput> = {
  accountActive: false, scamReason: "They're asking you to pay to take part.", dealSignal: true, inReview: true, windowClosed: true, unreplied: true,
  read: { missing: ["Budget"], quote: { holdBack: null } }, missingFacts: ["your fee for a 90-minute workshop"], draftReady: true, nudgeDue: true,
};

describe("the next step on an inbox row", () => {
  it("has no step when there's nothing to do, and none for a closed conversation", () => {
    expect(step({})).toBeNull();
    expect(step({ ...everything, state: "closed" })).toBeNull();
  });

  it("1. a disconnected account comes first: Reconnect first", () => {
    expect(step({ accountActive: false })).toBe("reconnect");
    expect(step(everything)).toBe("reconnect");
    // Unknown counts as connected: the API leaves it to the web.
    expect(step({ accountActive: undefined, unreplied: true })).toBe("write_reply");
  });

  it("2. a likely scam: Check before replying", () => {
    expect(step({ scamReason: "They want a password." })).toBe("check_scam");
    expect(step({ ...everything, accountActive: true })).toBe("check_scam");
  });

  it("3. a deal signal: Record the deal", () => {
    expect(step({ dealSignal: true })).toBe("record_deal");
    expect(step({ ...everything, accountActive: true, scamReason: null })).toBe("record_deal");
  });

  it("4. waiting in the review queue: Check the label", () => {
    expect(step({ inReview: true })).toBe("check_label");
    expect(step({ ...everything, accountActive: true, scamReason: null, dealSignal: false })).toBe("check_label");
  });

  it("5. Instagram's window closed on an unanswered message: Reply from Instagram", () => {
    const rest = { ...everything, accountActive: true, scamReason: null, dealSignal: false, inReview: false };
    expect(step({ unreplied: true, windowClosed: true })).toBe("reply_in_instagram");
    expect(step(rest)).toBe("reply_in_instagram");
    // Only Instagram has a window, and only an unanswered message needs it.
    expect(step({ unreplied: true, windowClosed: true, channel: "email" })).toBe("write_reply");
    expect(step({ unreplied: false, windowClosed: true, draftReady: true })).toBe("review_draft");
  });

  const unanswered = { ...everything, accountActive: true, scamReason: null, dealSignal: false, inReview: false, windowClosed: false };

  it("5b. a topic the creator keeps (Leave to me): Answer this yourself", () => {
    expect(step({ ...unanswered, leftToYou: true })).toBe("answer_yourself");
    // A window that closed still has to be answered from Instagram, and an answered message needs nothing more.
    expect(step({ ...unanswered, leftToYou: true, windowClosed: true })).toBe("reply_in_instagram");
    expect(step({ unreplied: false, leftToYou: true, draftReady: true })).toBe("review_draft");
  });

  it("6. an incomplete brief on an unanswered message: Ask for the brief", () => {
    expect(step({ unreplied: true, read: { missing: [{ text: "Budget", state: "miss" }], quote: null } })).toBe("ask_brief");
    expect(step(unanswered)).toBe("ask_brief");
    // Payment terms alone leave the work clear: review the draft, which asks for them.
    for (const terms of ["Payment terms", { text: "Payment terms", state: "miss" }]) {
      expect(step({ unreplied: true, draftReady: true, read: { missing: [terms], quote: null } })).toBe("review_draft");
      expect(step({ unreplied: true, draftReady: true, read: { missing: [terms, "Budget"], quote: null } })).toBe("ask_brief");
    }
    // Without Docky's read (flag off, or a scam) the brief can't be judged.
    expect(step({ ...unanswered, read: null })).toBe("set_price");
  });

  it("7. the draft lacks a price: Set your price; another fact: Fill in the details", () => {
    const complete = { ...unanswered, read: { missing: [], quote: { holdBack: null } } };
    expect(step(complete)).toBe("set_price");
    expect(step({ unreplied: true, missingFacts: ["your coaching price"] })).toBe("set_price");
    expect(step({ unreplied: true, missingFacts: ["your usage-rights price per month"] })).toBe("set_price");
    expect(step({ unreplied: true, missingFacts: ["your rates for a reel"] })).toBe("set_price");
    expect(step({ ...complete, missingFacts: ["when your next batch starts"] })).toBe("fill_details");
    // A price anywhere in the list wins over the other facts.
    expect(step({ unreplied: true, missingFacts: ["your next free date", "your fee for a talk"] })).toBe("set_price");
    // "check …" is something to confirm, not a missing fact; blanks don't count either.
    expect(step({ unreplied: true, draftReady: true, missingFacts: ["check this brand doesn't compete with your exclusivity", " "] })).toBe("review_draft");
  });

  it("8. a rate-card quote no rule holds back: Send your rate", () => {
    const ready = { ...unanswered, read: { missing: [], quote: { holdBack: null } }, missingFacts: [] };
    expect(step(ready)).toBe("send_rate");
    expect(step({ unreplied: true, read: { missing: [], quote: {} } })).toBe("send_rate");
    // Held back by "never quote in a first reply", or no quote at all: the draft is next.
    expect(step({ ...ready, read: { missing: [], quote: { holdBack: "Never quote prices in the first reply to a brand." } } })).toBe("review_draft");
    expect(step({ ...ready, read: { missing: [], quote: null } })).toBe("review_draft");
  });

  it("6–8 only apply to an unanswered message", () => {
    const answered = { ...unanswered, unreplied: false };
    expect(step(answered)).toBe("review_draft");
    expect(step({ ...answered, draftReady: false })).toBe("follow_up");
    expect(step({ ...answered, draftReady: false, nudgeDue: false })).toBeNull();
  });

  it("9. a ready draft: Review draft", () => {
    expect(step({ draftReady: true })).toBe("review_draft");
    expect(step({ draftReady: true, nudgeDue: true, unreplied: true })).toBe("review_draft");
  });

  it("10. a follow-up due: Send a follow-up", () => {
    expect(step({ nudgeDue: true })).toBe("follow_up");
    expect(step({ nudgeDue: true, unreplied: true })).toBe("follow_up");
  });

  it("11. unanswered, nothing else: Write a reply", () => {
    expect(step({ unreplied: true })).toBe("write_reply");
    expect(step({ unreplied: true, missingFacts: [], read: { missing: [], quote: null } })).toBe("write_reply");
  });

  it("is a closed list of codes, in rule order", () => {
    expect(NEXT_STEPS).toEqual(["reconnect", "check_scam", "record_deal", "check_label", "reply_in_instagram", "answer_yourself", "ask_brief", "set_price", "fill_details", "send_rate", "review_draft", "follow_up", "write_reply"]);
    expect(READ_NEXT_STEPS).toEqual(["answer_yourself", "ask_brief", "set_price", "fill_details", "send_rate"]);
    expect(isNextStep("ask_brief")).toBe(true);
    expect(isNextStep("Ask for the brief")).toBe(false);
    expect(isNextStep(null)).toBe(false);
  });
});
