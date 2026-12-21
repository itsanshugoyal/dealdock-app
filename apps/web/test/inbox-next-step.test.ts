import { describe, expect, it } from "vitest";
import { computeReplyWindow, NEXT_STEPS } from "@dealdock/core";
import { listTime } from "../src/lib/format";
import { isUnread } from "../src/lib/inbox-seen";
import { accountActiveFor, NEXT_STEP_TEXT, nextStepIcon, nextStepTone, rowNextStep, suggestionText } from "../src/lib/next-step";
import type { DemoThread } from "../src/lib/types";

// The Inbox redesign's row (docs/redesign/2026-12-16-inbox-audit.md §7): the next-step chip, its words, the time and the new-message dot.
const now = Date.parse("2026-11-04T06:00:00Z");
const hour = 3_600_000;
function thread(patch: Partial<DemoThread> = {}, hoursLeft = 20): DemoThread {
  return {
    id: "t1", igAccountId: "creator-a", state: "open", routedTo: "inbox", topLabel: "brand_deal", unreplied: true, channel: "instagram",
    scamReason: null, hasDealSignal: false, draftReady: false, nudgeDue: false, lastInboundAt: now - hour,
    replyWindow: computeReplyWindow(new Date(now - (24 - hoursLeft) * hour), new Date(now), false),
    ...patch,
  } as DemoThread;
}

describe("the row's next step", () => {
  it("has words for every step the API can send", () => {
    for (const step of NEXT_STEPS) expect(NEXT_STEP_TEXT[step]).toMatch(/^[A-Z]/);
    expect(nextStepTone("check_scam")).toBe("danger");
    expect(nextStepTone("record_deal")).toBe("money");
    expect(nextStepTone("ask_brief")).toBe("neutral");
    expect(nextStepTone("check_label")).toBe("review");
    expect(nextStepIcon("review_draft", true)).toBe("pencil");
    expect(nextStepIcon("follow_up", true)).toBe("pencil");
    expect(nextStepIcon("follow_up", false)).toBe("arrow");
    expect(nextStepIcon("ask_brief", true)).toBe("pencil");
    expect(nextStepIcon("ask_brief", false)).toBe("arrow");
    for (const step of ["reconnect", "record_deal", "check_label", "reply_in_instagram"] as const) expect(nextStepIcon(step, true)).toBe("arrow");
  });

  it("keeps the server's read-based step while the message is unanswered", () => {
    expect(rowNextStep(thread({ nextStep: "ask_brief", draftReady: true }), { now })).toBe("ask_brief");
    expect(rowNextStep(thread({ nextStep: "set_price" }), { now })).toBe("set_price");
    expect(rowNextStep(thread({ nextStep: "send_rate" }), { now })).toBe("send_rate");
  });

  it("lets the row's own rules come first: a reconnect, a scam, a closing deal, the review queue, a window that closed", () => {
    const served = { nextStep: "ask_brief" as const };
    expect(rowNextStep(thread(served), { now, accountActive: false })).toBe("reconnect");
    expect(rowNextStep(thread({ ...served, scamReason: "Asks for a fee" }), { now })).toBe("check_scam");
    expect(rowNextStep(thread({ ...served, hasDealSignal: true }), { now })).toBe("record_deal");
    expect(rowNextStep(thread({ ...served, routedTo: "review_queue" }), { now })).toBe("check_label");
    // The window closed on the live clock after the list loaded.
    expect(rowNextStep(thread(served, 2), { now: now + 3 * hour })).toBe("reply_in_instagram");
  });

  it("drops a read-based step once the creator replied", () => {
    expect(rowNextStep(thread({ nextStep: "ask_brief", unreplied: false, state: "waiting", nudgeDue: true }), { now })).toBe("follow_up");
  });

  it("falls back to rules 1 to 5 and 9 to 12 for an older API", () => {
    expect(rowNextStep(thread({ draftReady: true }), { now })).toBe("review_draft");
    expect(rowNextStep(thread(), { now })).toBe("write_reply");
    expect(rowNextStep(thread({ unreplied: false, state: "waiting", nudgeDue: true }), { now })).toBe("follow_up");
    expect(rowNextStep(thread({ unreplied: false, state: "waiting" }), { now })).toBeNull();
    expect(rowNextStep(thread({ state: "closed" }), { now })).toBeNull();
    // Email has no reply window to close.
    expect(rowNextStep(thread({ channel: "email", replyWindow: { ...computeReplyWindow(null, new Date(now), false), status: "none" } }), { now })).toBe("write_reply");
  });

  it("says the step in the composer, or nothing when the draft speaks for itself", () => {
    expect(suggestionText("ask_brief")).toBe("Docky suggests: ask for the brief");
    expect(suggestionText("send_rate")).toBe("Docky suggests: send your rate");
    expect(suggestionText("review_draft")).toBeNull();
    expect(suggestionText("write_reply")).toBeNull();
    expect(suggestionText(null)).toBeNull();
  });

  it("checks the account a conversation sends from: Instagram's for a DM, the Gmail inbox for email", () => {
    const accounts = [{ id: "creator-a", status: "token_expired" }, { id: "creator-b", status: "active" }];
    expect(accountActiveFor({ channel: "instagram", igAccountId: "creator-a" }, accounts, [])).toBe(false);
    expect(accountActiveFor({ channel: "instagram", igAccountId: "creator-b" }, accounts, [])).toBe(true);
    expect(accountActiveFor({ channel: "email", igAccountId: "creator-a" }, accounts, [{ id: "inbox-1", ownerAccountId: "creator-a", status: "active" }])).toBe(true);
    expect(accountActiveFor({ channel: "email", igAccountId: "creator-b" }, accounts, [{ id: "inbox-2", ownerAccountId: "creator-b", status: "token_expired" }])).toBe(false);
    // Still loading: assume connected rather than tell everyone to reconnect.
    expect(accountActiveFor({ channel: "instagram", igAccountId: "creator-c" }, undefined, undefined)).toBe(true);
  });
});

describe("the row's time and new-message dot", () => {
  const tz = "Asia/Kolkata";
  it("reads like a mail list: a time today, Yesterday, a weekday, then a date", () => {
    expect(listTime(now - hour, now, "en-IN", tz)).toMatch(/\d{1,2}:\d{2}/);
    expect(listTime(now - 24 * hour, now, "en-IN", tz)).toBe("Yesterday");
    expect(listTime(now - 3 * 24 * hour, now, "en-IN", tz)).toMatch(/^[A-Z][a-z]{2}$/);
    expect(listTime(now - 20 * 24 * hour, now, "en-IN", tz)).toMatch(/^\d{1,2} [A-Z][a-z]{2}$/);
  });

  it("marks only messages that came in after this browser last opened the conversation", () => {
    const seen = { since: now - 2 * hour, at: { t2: now } };
    expect(isUnread(thread(), seen)).toBe(true);
    expect(isUnread(thread({ id: "t2" }), seen)).toBe(false);
    // Older than the day this browser started counting: calm, no dot.
    expect(isUnread(thread({ lastInboundAt: now - 3 * hour }), seen)).toBe(false);
    // Answered, waiting or closed conversations never carry the dot.
    expect(isUnread(thread({ unreplied: false }), seen)).toBe(false);
    expect(isUnread(thread({ state: "waiting" }), seen)).toBe(false);
    expect(isUnread(thread(), null)).toBe(false);
  });
});
