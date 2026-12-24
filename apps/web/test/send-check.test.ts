import { describe, expect, it } from "vitest";
import type { ReplyWindow } from "@dealdock/core";
import { readyReply, sendBlocker } from "../src/lib/send-check";

const now = Date.parse("2026-12-16T15:00:00Z");
const open: ReplyWindow = { status: "open", standardClosesAt: new Date(now + 3 * 3_600_000).toISOString(), extendedClosesAt: null, humanAgentEnabled: false } as ReplyWindow;
const closed: ReplyWindow = { status: "closed", standardClosesAt: new Date(now - 3_600_000).toISOString(), extendedClosesAt: null, humanAgentEnabled: false } as ReplyWindow;
const email: ReplyWindow = { status: "none", standardClosesAt: null, extendedClosesAt: null, humanAgentEnabled: false } as ReplyWindow;
const reply = { purpose: null, invoiceId: null };
const base = { replyWindow: open, draft: reply, now, reconnect: false, consented: true };

describe("where a draft can be approved outside its conversation", () => {
  it("sends a plain reply from an open window or an email thread", () => {
    expect(sendBlocker(base)).toBeNull();
    expect(sendBlocker({ ...base, replyWindow: email })).toBeNull();
  });

  it("counts a draft as ready only while it can be sent", () => {
    const thread = { routedTo: "inbox", state: "open", unreplied: true, topLabel: "brand_deal", draftReady: true, scamReason: null, replyWindow: open } as Parameters<typeof readyReply>[0];
    expect(readyReply(thread, now)).toBe(true);
    expect(readyReply({ ...thread, replyWindow: email }, now)).toBe(true);
    expect(readyReply({ ...thread, replyWindow: closed }, now)).toBe(false);
    expect(readyReply(thread, now + 4 * 3_600_000)).toBe(false);
    expect(readyReply({ ...thread, draftReady: false }, now)).toBe(false);
    expect(readyReply({ ...thread, unreplied: false }, now)).toBe(false);
  });

  it("copies into Instagram once its window has closed", () => {
    expect(sendBlocker({ ...base, replyWindow: closed })).toEqual({ text: "Instagram's reply window has closed. Follow up in Instagram.", closedWindow: true });
  });

  it("opens the conversation for anything unusual: no draft, another job, a reconnect, writing permission off", () => {
    expect(sendBlocker({ ...base, draft: null })?.closedWindow).toBe(false);
    expect(sendBlocker({ ...base, draft: { purpose: "recap", invoiceId: null } })?.text).toMatch(/job beyond a reply/);
    expect(sendBlocker({ ...base, draft: { purpose: null, invoiceId: "inv-1" } })?.text).toMatch(/job beyond a reply/);
    expect(sendBlocker({ ...base, reconnect: true })?.text).toMatch(/reconnecting/);
    expect(sendBlocker({ ...base, consented: false })?.text).toMatch(/voice is off/);
  });

  it("lets Tonight's Remind send its own payment reminder, and nothing else with a job", () => {
    const reminder = { purpose: "payment_reminder" as const, invoiceId: null };
    expect(sendBlocker({ ...base, draft: reminder, purpose: "payment_reminder" })).toBeNull();
    expect(sendBlocker({ ...base, draft: reminder })?.text).toMatch(/job beyond a reply/);
    expect(sendBlocker({ ...base, draft: reply, purpose: "payment_reminder" })?.text).toMatch(/job beyond a reply/);
  });
});
