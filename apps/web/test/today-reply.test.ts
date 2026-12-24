import { describe, expect, it } from "vitest";
import { replyNextRows } from "../src/lib/today-reply";
import { statusMark } from "../src/components/inbox-row";
import type { DemoThread } from "../src/lib/use-demo";

const NOW = Date.parse("2026-12-16T16:17:00Z");
function thread(id: string, over: Partial<DemoThread> = {}): DemoThread {
  return { id, state: "open", draftReady: false, unreplied: true, routedTo: "inbox", topLabel: "brand_deal", scamReason: null, hasDealSignal: false, nudgeDue: false, replyWindow: { status: "open", lastInboundAt: null, standardClosesAt: new Date(NOW + 20 * 3_600_000).toISOString(), extendedClosesAt: null, humanAgentEnabled: false }, ...over } as unknown as DemoThread;
}
const many = (n: number, prefix = "w") => Array.from({ length: n }, (_, i) => thread(`${prefix}${i}`));

describe("Reply next's rows", () => {
  it("shows seven rows, then says how many more wait in the inbox", () => {
    const view = replyNextRows({ waiting: many(18), followUps: many(2, "f"), filter: "biggest", now: NOW });
    expect(view.rows).toHaveLength(7);
    expect(view.more).toBe(13);
    expect(view.counts).toEqual({ biggest: 18, draft: 0, closing: 0, followups: 2 });
  });
  it("lets follow-ups fill the room when few are waiting, and never repeats a conversation", () => {
    const waiting = many(3);
    const view = replyNextRows({ waiting, followUps: [waiting[0]!, thread("f1")], filter: "biggest", now: NOW });
    expect(view.rows.map((row) => row.id)).toEqual(["w0", "w1", "w2", "f1"]);
    expect(view.more).toBe(0);
  });
  it("counts each chip and says why an empty filter is empty", () => {
    const waiting = [thread("a", { draftReady: true }), thread("b")];
    expect(replyNextRows({ waiting, followUps: [], filter: "draft", now: NOW }).rows.map((row) => row.id)).toEqual(["a"]);
    const none = replyNextRows({ waiting, followUps: [], filter: "followups", now: NOW });
    expect(none.rows).toEqual([]);
    expect(none.empty).toBe("No follow-ups are due.");
  });
  it("leaves out a draft that can't go out: its reply window closed", () => {
    const closed = thread("late", { draftReady: true, replyWindow: { status: "closed", lastInboundAt: null, standardClosesAt: null, extendedClosesAt: null, humanAgentEnabled: false } });
    const view = replyNextRows({ waiting: [closed, thread("a", { draftReady: true })], followUps: [], filter: "draft", now: NOW });
    expect(view.rows.map((row) => row.id)).toEqual(["a"]);
    expect(view.counts.draft).toBe(1);
  });
  it("shows no mark that the next-step chip already says", () => {
    expect(statusMark(thread("x", { hasDealSignal: true }), NOW)).toBeNull();
    expect(statusMark(thread("y", { draftReady: true, unreplied: false }), NOW)).toBeNull();
  });
});
