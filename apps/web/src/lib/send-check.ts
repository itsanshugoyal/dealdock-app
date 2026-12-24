import type { DraftDto, DraftPurpose, ReplyWindow } from "@dealdock/core";
import { needsYou, replyWindowInfo } from "./format";
import type { DemoThread } from "./types";

/**
 * A reply Docky wrote that a person can approve and send now: what every "ready drafts" count and the queue
 * itself go by. A draft whose reply window closed stays in its conversation, but it isn't ready to send.
 */
export function readyReply(thread: Pick<DemoThread, "routedTo" | "state" | "unreplied" | "topLabel" | "draftReady" | "scamReason" | "replyWindow">, now: number): boolean {
  return needsYou(thread) && thread.draftReady && !thread.scamReason && replyWindowInfo(thread.replyWindow, now, "row").canSend;
}

/**
 * Why a draft can't go out from where it's shown (the ready-drafts queue, Today's Tonight card),
 * or null when a person's approval can send it from there. Anything unusual sends them to the
 * conversation instead; an Instagram window that closed means copying it into Instagram.
 * The API checks all of this again when the send arrives.
 */
export function sendBlocker(input: {
  replyWindow: ReplyWindow;
  draft: Pick<DraftDto, "purpose" | "invoiceId"> | null;
  now: number;
  /** The conversation's account has to be reconnected before it can send. */
  reconnect: boolean;
  /** The creator's writing permission; undefined while it loads. */
  consented: boolean | undefined;
  /** The one job a draft may carry here: Tonight's Remind sends a payment reminder. A reply carries none. */
  purpose?: DraftPurpose | null;
}): { text: string; closedWindow: boolean } | null {
  const { draft } = input;
  if (!draft) return { text: "Docky hasn't finished this draft. Open the conversation to write one.", closedWindow: false };
  if ((draft.purpose ?? null) !== (input.purpose ?? null) || draft.invoiceId) return { text: "This draft has a job beyond a reply. Check it in the conversation.", closedWindow: false };
  const window = replyWindowInfo(input.replyWindow, input.now, "header");
  if (!window.canSend) return window.closed
    ? { text: "Instagram's reply window has closed. Follow up in Instagram.", closedWindow: true }
    : { text: "Open the conversation to send this one.", closedWindow: false };
  if (input.reconnect) return { text: "This account needs reconnecting before it can send.", closedWindow: false };
  if (input.consented === false) return { text: "Writing in this creator's voice is off. Open the conversation to reply.", closedWindow: false };
  return null;
}
