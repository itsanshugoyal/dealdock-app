import { describe, expect, it } from "vitest";
import { computeReplyWindow, type DealDto, type PaymentHintDto } from "@dealdock/core";
import { replyWindowInfo } from "../src/lib/format";
import { bannerFor, emptyInboxWords, formatWorthSum, holdNewRows, inboxGroups, nextConversation, replySpeedWords, systemLines, type BannerInput } from "../src/lib/inbox-rules";
import { replyTimeLeft } from "../src/lib/comment-leads";
import type { DemoThread } from "../src/lib/types";
import { expo, NOW } from "./expo-fixture";

const L = 100_000 * 100; // ₹1 lakh in paise
const K = 1_000 * 100;
const th = (id: string, low: number | null, high: number | null, patch: Partial<DemoThread> = {}): DemoThread =>
  ({ id, routedTo: "inbox", state: "open", unreplied: true, topLabel: "brand_deal", estValueMinMinor: low, estValueMaxMinor: high, lastMessageAt: 1, ...patch }) as DemoThread;

describe("an inbox with no conversations yet", () => {
  it("says it's reading only while the scan runs", () => {
    expect(emptyInboxWords("running").title).toBe("Reading your last 30 days");
  });
  it("says new messages will appear once the scan is over, stopped or never ran", () => {
    for (const status of ["done", "idle", "error"] as const) {
      const words = emptyInboxWords(status);
      expect(words.title).toBe("No messages to show yet");
      expect(words.description).toContain("within about two minutes");
      expect(words.description).not.toContain("30 days");
    }
  });
});

describe("worth sums", () => {
  const big = [1.2 * L, 1 * L, 80 * K, 1.2 * L, 70 * K, 60 * K, 45 * K, 40 * K].map(Math.round);
  it("adds each low end and rounds down to one decimal, with a plus", () => {
    expect(formatWorthSum(big, "INR")).toBe("₹6.3L+");
    expect(formatWorthSum([...big, 50 * K, 55 * K], "INR")).toBe("₹7.4L+");
    expect(formatWorthSum([1 * L], "INR")).toBe("₹1L+");
    expect(formatWorthSum([40 * K], "INR")).toBe("₹40K+");
  });
  it("lets a missing estimate add nothing, and gives null when none is known", () => {
    expect(formatWorthSum([null, 80 * K, null], "INR")).toBe("₹80K+");
    expect(formatWorthSum([null, null], "INR")).toBeNull();
    expect(formatWorthSum([], "INR")).toBeNull();
  });
  it("groups Needs you into Big ones then Everything else, biggest first, dropping an empty group", () => {
    const list = [th("a", 40 * K, 60 * K), th("b", 1.2 * L, 2.5 * L), th("c", null, null), th("d", 80 * K, 1.5 * L), th("w", 1, 2, { state: "waiting" }), th("e", 5 * K, 10 * K, { unreplied: false })];
    const groups = inboxGroups(list, (thread) => (thread.estValueMaxMinor ?? 0) >= 60 * K, "INR");
    expect(groups.map((group) => [group.id, group.threads.map((thread) => thread.id), group.worthText])).toEqual([
      ["big", ["b", "d", "a"], "₹2.4L+"],
      ["rest", ["c"], null],
    ]);
    expect(inboxGroups([th("a", 1, 2)], () => false, "INR").map((group) => group.id)).toEqual(["rest"]);
  });
});

describe("which banner shows", () => {
  const hint = { id: "m9", dealId: "d1", threadId: "t1", sameThread: true, amountMinor: 6_480_000 } as PaymentHintDto;
  const deal = { id: "d1", threadId: "t1" } as DealDto;
  const base = (patch: Partial<BannerInput> = {}, thread: Partial<DemoThread> = {}): BannerInput => ({
    thread: { id: "t1", dealSignal: null, hasDealSignal: false, nudgeDue: false, leadPayments: [], state: "open", scamReason: null, channel: "instagram", replyWindow: computeReplyWindow(new Date(NOW - 3_600_000), new Date(NOW), false), ...thread } as BannerInput["thread"],
    deals: [], paymentHints: [], approval: null, flags: { paymentDetection: true, brandReview: true }, sending: false, now: NOW, ...patch,
  });
  const signal = { phrase: "payment done", amountMinor: 1, currencyCode: "INR", excerpt: "x", messageId: "m", kind: "agreed" } as never;
  const approval = { dealId: "d1", pieceId: "p", messageId: "m", phrase: "looks great" };

  it("shows each kind on its own", () => {
    expect(bannerFor(base({ deals: [deal], paymentHints: [hint] }))).toEqual({ kind: "looks_paid", dealId: "d1", hintId: "m9" });
    expect(bannerFor(base({}, { leadPayments: [{ id: "e1" } as never] }))?.kind).toBe("paid_link");
    expect(bannerFor(base({}, { dealSignal: signal, hasDealSignal: true }))?.kind).toBe("sounds_yes");
    expect(bannerFor(base({ deals: [deal], approval }))).toEqual({ kind: "approval", dealId: "d1" });
    expect(bannerFor(base({}, { state: "waiting", nudgeDue: true }))?.kind).toBe("quiet");
    expect(bannerFor(base())).toBeNull();
  });

  it("shows Looks paid only when a deal signal is there too, and falls through when paymentDetection is off", () => {
    const both = base({ deals: [], paymentHints: [hint] }, { dealSignal: signal, hasDealSignal: true });
    expect(bannerFor(both)?.kind).toBe("looks_paid");
    expect(bannerFor({ ...both, flags: { paymentDetection: false, brandReview: true } })?.kind).toBe("sounds_yes");
  });

  it("drops the approval banner while brandReview is off", () => {
    expect(bannerFor(base({ deals: [deal], approval, flags: { paymentDetection: true, brandReview: false } }))).toBeNull();
  });

  it("shows no follow-up on a closed window, and none at all while sending, for a scam or when closed", () => {
    const quiet = base({}, { state: "waiting", nudgeDue: true });
    expect(bannerFor({ ...quiet, windowClosed: true })).toBeNull();
    expect(bannerFor({ ...quiet, sending: true })).toBeNull();
    expect(bannerFor(base({}, { state: "waiting", nudgeDue: true, scamReason: "asks for a fee" }))).toBeNull();
    expect(bannerFor(base({ paymentHints: [hint], deals: [deal] }, { state: "closed" }))).toBeNull();
  });

  it("treats a deal signal on a conversation with a recorded deal as recorded", () => {
    expect(bannerFor(base({ deals: [deal] }, { dealSignal: signal, hasDealSignal: true }))).toBeNull();
  });
});

describe("Next after a send", () => {
  const order = ["a", "b", "c", "d"];
  const all = new Set(order);
  it("opens the row after the one sent, skipping it, wrapping to the top", () => {
    expect(nextConversation(order, "b", all)).toBe("c");
    expect(nextConversation(order, "d", all)).toBe("a");
    expect(nextConversation(order, "b", new Set(["a", "b", "d"]))).toBe("d");
  });
  it("names the conversation that was next when the send started, even if the list changed after", () => {
    expect(nextConversation(order, "b", new Set(["a", "c", "d", "z"]))).toBe("c");
  });
  it("is null when nothing else is left", () => {
    expect(nextConversation(["a"], "a", new Set(["a"]))).toBeNull();
    expect(nextConversation(order, "b", new Set(["b"]))).toBeNull();
  });
});

describe("rows that arrive while the list is open", () => {
  it("keeps shown rows in place and holds new ones", () => {
    const next = [th("n", 1, 2), th("b", 1, 2), th("a", 1, 2)];
    const held = holdNewRows(["a", "b", "x"], next);
    expect(held.shown.map((thread) => thread.id)).toEqual(["a", "b"]);
    expect(held.waiting.map((thread) => thread.id)).toEqual(["n"]);
  });
});

describe("the clock at its edges", () => {
  const H = 3_600_000;
  const at = (left: number, humanAgent = false) => {
    const lastInbound = new Date(NOW - (humanAgent ? 7 * 24 * H : 24 * H) + left);
    return computeReplyWindow(lastInbound, new Date(NOW - 1), humanAgent);
  };
  const row = (left: number) => replyWindowInfo(at(left), NOW, "row");
  const head = (left: number) => replyWindowInfo(at(left), NOW, "header");
  it("is warm at 6 h 0 m, and shows nothing on the row at 6 h 1 m while the header stays grey", () => {
    expect(row(6 * H)).toMatchObject({ visible: true, tone: "strong", text: "6h left" });
    expect(row(6 * H + 60_000).visible).toBe(false);
    expect(head(6 * H + 60_000)).toMatchObject({ visible: true, tone: "muted" });
  });
  it("is warm at 1 h and red at 59 m, rounding down", () => {
    expect(row(H)).toMatchObject({ tone: "strong", text: "1h left" });
    expect(row(59 * 60_000)).toMatchObject({ tone: "danger", text: "59m left" });
    expect(row(5 * H + 59 * 60_000).text).toBe("5h left");
  });
  it("greys the 7-day window until its last 6 h", () => {
    expect(replyWindowInfo(at(3 * 24 * H, true), NOW, "header").tone).toBe("muted");
    expect(replyWindowInfo(at(3 * 24 * H, true), NOW, "row").visible).toBe(false);
    expect(replyWindowInfo(at(5 * H, true), NOW, "row")).toMatchObject({ tone: "strong" });
    expect(replyWindowInfo(at(30 * 60_000, true), NOW, "header").tone).toBe("danger");
  });
  it("has no clock on email, and reads closed once it has", () => {
    expect(replyWindowInfo({ status: "none" } as never, NOW, "header")).toMatchObject({ visible: false, canSend: true });
    expect(head(-H)).toMatchObject({ closed: true, text: "Reply window closed", tone: "muted" });
  });
  it("gives a comment the same three tones from replyBy", () => {
    const by = (left: number) => replyTimeLeft({ replyBy: new Date(NOW + left).toISOString() }, NOW).tone;
    expect([by(3 * 24 * H), by(6 * H), by(H), by(59 * 60_000)]).toEqual(["muted", "strong", "strong", "danger"]);
  });
});

describe("system lines", () => {
  it("writes grey lines for what happened, and green only for money that arrived", () => {
    const paid = expo({ stage: "paid", paidAt: "2026-12-16T03:00:00.000Z", receivedMinor: 6_480_000, tdsMinor: 600_000, createdAt: "2026-12-10T00:00:00.000Z", title: "Winter blend" });
    const lines = systemLines({ state: "waiting", waitingSince: Date.parse("2026-12-12T00:00:00Z"), lastMessageAt: 1 }, [paid]);
    expect(lines.map((line) => [line.text, line.tone])).toEqual([
      ["Deal recorded · Winter blend · ₹80,000", "neutral"],
      ["You moved this to Waiting", "neutral"],
      ["Marked paid · ₹70,800 · ₹6,000 TDS held", "money"],
    ]);
  });
});

describe("reply speed", () => {
  const speed = (now: number | null, before: number | null) => replySpeedWords({ medianFirstReplyMinutes: now, prevMedianFirstReplyMinutes: before });
  it("says this week's usual first reply and how it moved", () => {
    expect(speed(130, 220)).toBe("This week you usually reply in 2h 10m, 1h 30m faster than last week.");
    expect(speed(60, 45)).toBe("This week you usually reply in 1h, 15m slower than last week.");
    expect(speed(45, 45.3)).toBe("This week you usually reply in 45m, the same as last week.");
  });
  it("compares nothing it doesn't have", () => {
    expect(speed(30, null)).toBe("This week you usually reply in 30m.");
    expect(speed(null, 45)).toBeNull();
    expect(replySpeedWords(undefined)).toBeNull();
  });
});
