import { describe, expect, it } from "vitest";
import { replyNextRows } from "../src/lib/today-reply";
import { statusMark } from "../src/components/inbox-row";
import type { DemoThread } from "../src/lib/use-demo";

const NOW = Date.parse("2026-12-16T16:17:00Z");
function thread(id: string, over: Partial<DemoThread> = {}): DemoThread {
  return { id, state: "open", draftReady: false, unreplied: true, routedTo: "inbox", hasDealSignal: false, nudgeDue: false, replyWindow: { standardClosesAt: null, humanAgentClosesAt: null, open: true }, ...over } as unknown as DemoThread;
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
  it("drops a mark that repeats the next step beside it", () => {
    const looksAgreed = thread("x", { hasDealSignal: true });
    expect(statusMark(looksAgreed, NOW, null, false, "record_deal")).toBeNull();
    expect(statusMark(looksAgreed, NOW, null, false, null)).not.toBeNull();
  });
});
