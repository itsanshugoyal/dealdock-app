import { nextStep as stepFor, READ_NEXT_STEPS, type NextStep } from "@dealdock/core";
import { replyWindowInfo } from "./format";
import type { DemoThread } from "./types";

/**
 * The words for an inbox row's next step (core `nextStep` picks the code; the
 * web owns the copy, so the API never sends display text). Inbox redesign,
 * docs/redesign/2026-12-16-inbox-audit.md §7.
 */
export const NEXT_STEP_TEXT: Record<NextStep, string> = {
  reconnect: "Reconnect first",
  check_scam: "Check before replying",
  record_deal: "Record the deal",
  check_label: "Check the label",
  reply_in_instagram: "Reply from Instagram",
  answer_yourself: "Answer this yourself",
  ask_brief: "Ask for the brief",
  set_price: "Set your price",
  fill_details: "Fill in the details",
  send_rate: "Send your rate",
  review_draft: "Review draft",
  follow_up: "Send a follow-up",
  write_reply: "Write a reply",
};

/** A likely scam is danger, a closing deal is money, the label check is violet (Check, like brand approvals); every other step is neutral (brand-tinted on the selected row). */
export function nextStepTone(step: NextStep): "danger" | "money" | "review" | "neutral" {
  return step === "check_scam" ? "danger" : step === "record_deal" ? "money" : step === "check_label" ? "review" : "neutral";
}

/** Steps that are about something other than a reply: no draft is shown for them (Inbox guide 03 · C, rules 1 to 5). */
const NO_DRAFT: readonly NextStep[] = ["reconnect", "check_scam", "record_deal", "check_label", "reply_in_instagram"];

/** The chip's icon: a pencil where Docky has written it and it waits for you (03 · C), else an arrow. */
export function nextStepIcon(step: NextStep, draftReady: boolean): "pencil" | "arrow" {
  return step === "review_draft" || (draftReady && !NO_DRAFT.includes(step)) ? "pencil" : "arrow";
}

/** The steps only the server can see (rules 1 to 5 come from the row itself). */
const ROW_FIRST: readonly NextStep[] = ["reconnect", "check_scam", "record_deal", "check_label", "reply_in_instagram"];

/**
 * A row's next step, on the live clock. The row's own rules (a disconnected
 * account, a scam, a deal signal, the review queue, a reply window that closed
 * while the list was open) are worked out here and come first; Docky's read and
 * the draft's missing facts (rules 6 to 8) only the server reads, so its answer
 * is kept while the message is still unanswered. An older API that sends no
 * step gets rules 1 to 5 and 9 to 12.
 */
export function rowNextStep(thread: DemoThread, { accountActive = true, now }: { accountActive?: boolean; now: number }): NextStep | null {
  const live = stepFor({
    accountActive,
    state: thread.state,
    scamReason: thread.scamReason,
    dealSignal: thread.hasDealSignal,
    inReview: thread.routedTo === "review_queue",
    channel: thread.channel ?? "instagram",
    windowClosed: replyWindowInfo(thread.replyWindow, now || Date.now(), "row").closed,
    unreplied: thread.unreplied,
    draftReady: thread.draftReady,
    nudgeDue: thread.nudgeDue,
  });
  const served = thread.nextStep;
  if (served && READ_NEXT_STEPS.includes(served) && thread.unreplied && !(live && ROW_FIRST.includes(live))) return served;
  return live;
}

/**
 * The composer's header: "Docky suggests: ask for the brief". Null when the
 * step adds nothing to a draft that is already in front of the creator
 * (review it, write a reply), so the header names the draft instead. A topic
 * left to the creator has its own strip in the composer.
 */
export function suggestionText(step: NextStep | null): string | null {
  if (!step || step === "review_draft" || step === "write_reply" || step === "answer_yourself") return null;
  const words = NEXT_STEP_TEXT[step];
  return `Docky suggests: ${words.charAt(0).toLowerCase()}${words.slice(1)}`;
}

/**
 * Whether the conversation's own account can send: an Instagram thread needs its
 * account connected, an email thread its Gmail inbox (whatever Instagram says).
 * Unknown (still loading) counts as connected.
 */
export function accountActiveFor(
  thread: Pick<DemoThread, "channel" | "igAccountId">,
  accounts: ReadonlyArray<{ id: string; status: string }> | undefined,
  inboxes: ReadonlyArray<{ id: string; ownerAccountId?: string | null; status: string }> | undefined,
): boolean {
  if (thread.channel === "email") {
    const inbox = inboxes?.find((item) => (item.ownerAccountId ?? item.id) === thread.igAccountId);
    return inbox ? inbox.status !== "token_expired" : true;
  }
  const account = accounts?.find((item) => item.id === thread.igAccountId);
  return account ? account.status === "active" : true;
}
