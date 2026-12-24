import { describe, expect, it } from "vitest";
import type { DealDto } from "@dealdock/core";
import type { LatePayment } from "../src/lib/today-deals";
import { computeReplyWindow } from "@dealdock/core";
import { dayPart, dockyBrief, justWon, remindedRecently, replyTimer, timeLeftWords, timerText, timerTone, todayLine, todayMood, tonightPlan } from "../src/lib/docky-brief";
import { setupChecklist, setupProgress } from "../src/lib/setup-checklist";
import type { DemoThread } from "../src/lib/types";

const now = Date.parse("2026-11-10T06:00:00Z");
const day = 864e5;
const thread = { id: "t1", handle: "glowco", estValueMinMinor: 8_000_000, estValueMaxMinor: 15_000_000 } as DemoThread;
const deal = (id: string, daysOverdue: number, name = "Kesar & Clay") =>
  ({ id, counterpartyHandle: "kesarandclay", counterpartyName: name, stage: "invoiced", dueAt: new Date(now - daysOverdue * day).toISOString(), amountMinor: 5_000_000 }) as DealDto;
const quiet = { recommendation: null, late: [] as LatePayment[], toCheck: 0, reconnect: [], now };
/** A late payment on a deal agreed with no invoice, `days` days late. */
const late = (target: DealDto, days: number): LatePayment => ({ deal: target, invoice: null, owedMinor: target.amountMinor, dueAt: target.dueAt!, daysLate: days });

describe("Docky's brief on Today", () => {
  it("is calm when nothing waits", () => {
    expect(dockyBrief(quiet)).toEqual([{ id: "calm", title: "Nothing needs you right now", detail: "I'll put anything that could pay right here", cta: "Open inbox", href: "/inbox", tone: "neutral" }]);
  });

  it("puts the reply first, then money owed, then a broken connection, the follow-ups, the next payments and things to check, at most five", () => {
    const items = dockyBrief({
      recommendation: { thread, reason: "closing_soon" },
      late: [late(deal("d2", 9, "Glow Labs"), 9), late(deal("d1", 2), 2)],
      toCheck: 4,
      reconnect: ["diya.moves"],
      followUps: [{ id: "t-p", name: "PeakFuel", drafted: true }, { id: "t-u", name: "Urban Loom", drafted: true }],
      now,
    });
    expect(items.map((item) => item.id)).toEqual(["reply", "overdue", "reconnect", "followup", "overdue"]);
    expect(items[3]).toMatchObject({ title: "Follow up with PeakFuel and Urban Loom", detail: "a nudge is drafted for each", href: "/inbox?view=followups", cta: "Follow up" });
    expect(items[4]).toMatchObject({ title: "Remind Kesar & Clay", daysLate: 2 });
    expect(items[0]).toMatchObject({ href: "/thread/t1", threadId: "t1", tone: "alert", cta: "Reply", estimate: { minMinor: 8_000_000, maxMinor: 15_000_000 } });
    expect(items[0]!.title).toBe("Reply to @glowco");
    // The most overdue deal, by name, with its days.
    expect(items[1]).toMatchObject({ title: "Remind Glow Labs", daysLate: 9, cta: "Remind", amountMinor: 5_000_000 });
    // Nothing on the plan shouts: the broken connection is neutral, never the red lead.
    expect(items[2]).toMatchObject({ title: "Reconnect @diya.moves", detail: "replies paused", tone: "neutral", href: "/settings#instagram", cta: "Reconnect" });
  });

  it("names the biggest reply when nothing is closing, and counts messages to check", () => {
    const items = dockyBrief({ ...quiet, recommendation: { thread: { ...thread, draftReady: true, participant: { name: "Glow Co" } } as DemoThread, reason: "highest_value" }, toCheck: 1 });
    expect(items.map((item) => item.id)).toEqual(["reply", "check"]);
    expect(items[0]).toMatchObject({ title: "Reply to Glow Co", detail: "The biggest one waiting · draft ready", tone: "money", cta: "Review & send" });
    expect(items[1]!.title).toBe("1 message I'm not sure about");
  });

  it("holds three on Tonight when a reply leads it (its draft takes the room of two rows), five otherwise", () => {
    const deals = [late(deal("d2", 9, "Glow Labs"), 9), late(deal("d3", 4, "TeaLeaf"), 4), late(deal("d1", 2), 2)];
    const followUps = [{ id: "t-p", name: "PeakFuel", drafted: false }];
    const led = tonightPlan(dockyBrief({ ...quiet, recommendation: { thread, reason: "highest_value" }, late: deals, reconnect: ["diya.moves"], followUps }));
    expect(led.map((item) => item.id)).toEqual(["reply", "overdue", "reconnect"]);
    const noReply = tonightPlan(dockyBrief({ ...quiet, late: deals, reconnect: ["diya.moves"], followUps, toCheck: 3 }));
    expect(noReply.map((item) => item.id)).toEqual(["overdue", "reconnect", "followup", "overdue", "overdue"]);
    // One quiet conversation opens itself; its nudge isn't drafted yet.
    expect(noReply[2]).toMatchObject({ title: "Follow up with PeakFuel", href: "/thread/t-p", detail: "gone quiet for a few days" });
    const many = dockyBrief({ ...quiet, followUps: [1, 2, 3, 4].map((n) => ({ id: `t${n}`, name: `Brand ${n}`, drafted: true })) });
    expect(many[0]!.title).toBe("Follow up with Brand 1, Brand 2 and 2 more");
  });

  it("leaves messages to check to Docky's finds, unless checking is all there is", () => {
    const items = dockyBrief({ ...quiet, recommendation: { thread, reason: "highest_value" }, toCheck: 2 });
    expect(tonightPlan(items).map((item) => item.id)).toEqual(["reply"]);
    const only = dockyBrief({ ...quiet, toCheck: 2 });
    expect(tonightPlan(only).map((item) => item.id)).toEqual(["check"]);
    expect(tonightPlan(dockyBrief(quiet)).map((item) => item.id)).toEqual(["calm"]);
  });

  it("carries what Tonight needs to do each thing in place: the deal and its conversation, the follow-ups' conversations", () => {
    const withThread = { ...deal("d1", 3), threadId: "t-tea" } as DealDto;
    const elsewhere = { ...deal("d2", 8, "Glow Labs"), threadId: null } as DealDto;
    const items = dockyBrief({ ...quiet, late: [late(elsewhere, 8), late(withThread, 3)], followUps: [{ id: "t-p", name: "PeakFuel", drafted: true }, { id: "t-u", name: "Urban Loom", drafted: true }] });
    expect(items[0]).toMatchObject({ id: "overdue", dealId: "d2" });
    expect(items[0]).not.toHaveProperty("threadId");
    expect(items.find((item) => item.dealId === "d1")).toMatchObject({ threadId: "t-tea" });
    expect(items.find((item) => item.id === "followup")!.threadIds).toEqual(["t-p", "t-u"]);
  });

  it("leaves a late payment off the plan for a few days once the creator has chased it", () => {
    const tea = { ...deal("d1", 6, "TeaLeaf"), threadId: "t-tea" } as DealDto;
    const glow = { ...deal("d2", 4, "Glow Labs"), threadId: "t-glow" } as DealDto;
    const threads = [
      // Their last message is the creator's, sent after the payment fell due: chased.
      { id: "t-tea", previewOutbound: true, lastMessageAt: now - 1 * day },
      // The creator's last message came before the due date: not a reminder.
      { id: "t-glow", previewOutbound: true, lastMessageAt: now - 5 * day },
    ];
    const reminded = remindedRecently([tea, glow], threads, now);
    expect([...reminded]).toEqual(["d1"]);
    // Three days on, it's back.
    expect([...remindedRecently([tea], threads, now + 3 * day)]).toEqual([]);
    // The brand answered since: not chased any more, whatever the dates.
    expect([...remindedRecently([tea], [{ ...threads[0]!, previewOutbound: false }], now)]).toEqual([]);
  });
});

describe("the reply's clock", () => {
  const hour = 3_600_000;
  const window = (hoursLeft: number) => computeReplyWindow(new Date(now - (24 - hoursLeft) * hour), new Date(now), false);

  it("shows only inside the last six hours of an open window", () => {
    expect(replyTimer(window(0.5), now)).toMatchObject({ msLeft: 0.5 * hour });
    expect(replyTimer(window(5.9), now)).not.toBeNull();
    expect(replyTimer(window(8), now)).toBeNull();
    expect(replyTimer(window(-1), now)).toBeNull();
    expect(replyTimer(null, now)).toBeNull();
  });

  it("stays calm until the last ten minutes, then turns red", () => {
    expect(timerTone(34 * 60_000)).toBe("calm");
    expect(timerTone(10 * 60_000)).toBe("calm");
    expect(timerTone(9 * 60_000)).toBe("danger");
  });

  it("reads as minutes, then hours and minutes", () => {
    expect(timerText(34 * 60_000)).toBe("34 min");
    expect(timerText(125 * 60_000)).toBe("2 h 5 min");
    expect(timerText(3 * hour)).toBe("3 h");
    expect(timeLeftWords(34 * 60_000)).toBe("34 minutes");
    expect(timeLeftWords(60_000)).toBe("1 minute");
    expect(timeLeftWords(2.5 * hour)).toBe("2 hours");
  });
});

describe("Docky's sentence on Today", () => {
  const text = (parts: ReturnType<typeof todayLine>) => parts.map((part) => (typeof part === "string" ? part : `**${part.strong}**`)).join("");
  const base = { loading: false, goal: null, earned: null, since: [], plan: { count: 0, closesIn: null }, finds: 0, away: true };

  it("leads with the goal, then tonight's plan and its closing window, then what he found", () => {
    expect(text(todayLine({ ...base, goal: { pct: 75.4, month: "December", daysLeft: 17 }, plan: { count: 3, closesIn: "34 minutes" }, finds: 6 })))
      .toBe("You're at **75% of December's goal** with 17 days to go. I've lined up three things for tonight, one closes in **34 minutes**, and I found **6 things** while you were away.");
  });

  it("says what changed since the last visit, and earned money without a goal", () => {
    expect(text(todayLine({ ...base, earned: { text: "₹3.02L", month: "December" }, since: ["3 new money messages", "₹75K reached you"], plan: { count: 1, closesIn: "2 hours" } })))
      .toBe("You've earned **₹3.02L** in December. Since your last visit: 3 new money messages, ₹75K reached you. I've lined up one thing for tonight that closes in **2 hours**.");
  });

  it("is calm with nothing to do, and honest on a first visit", () => {
    expect(text(todayLine(base))).toBe("Nothing needs you right now.");
    expect(text(todayLine({ ...base, finds: 1, away: false }))).toBe("Nothing needs you tonight, and I found **1 thing** for you.");
    expect(text(todayLine({ ...base, finds: 1, away: false, when: "today" }))).toBe("Nothing needs you today, and I found **1 thing** for you.");
    expect([4, 5, 16, 17].map(dayPart)).toEqual(["tonight", "today", "today", "tonight"]);
    expect(text(todayLine({ ...base, goal: { pct: 104, month: "May", daysLeft: 0 } }))).toBe("You've passed **May's goal**. Nothing needs you right now.");
    expect(todayLine({ ...base, loading: true })).toEqual(["Reading your conversations…"]);
    expect(text(todayLine({ ...base, firstRun: true }))).toMatch(/^Welcome to DealDock\. Connect Instagram/);
  });
});

describe("setup checklist", () => {
  const fresh = { instagram: false, gmailAvailable: true, gmail: false, offers: 0, pushOn: false, sent: false, sold: false };

  it("lists the first steps in order, with Gmail only where this deployment has it", () => {
    expect(setupChecklist(fresh).map((item) => item.id)).toEqual(["instagram", "gmail", "offers", "push", "reply", "sale"]);
    expect(setupChecklist({ ...fresh, gmailAvailable: false }).map((item) => item.id)).not.toContain("gmail");
  });

  it("ticks what is done", () => {
    const items = setupChecklist({ ...fresh, gmail: true, offers: 2, sent: true });
    expect(items.filter((item) => item.done).map((item) => item.id)).toEqual(["gmail", "offers", "reply"]);
  });

  it("leads with the next needed step and never counts the optional one", () => {
    const progress = setupProgress(setupChecklist({ ...fresh, instagram: true, gmail: true, offers: 1, sent: true, sold: true, aboutFilled: 0 }));
    expect(progress).toMatchObject({ done: 5, total: 6 });
    expect(progress.next).toMatchObject({ id: "push", cta: "Turn on" });
    expect(progress.rest).toEqual([]);
    expect(progress.optional.map((step) => step.id)).toEqual(["about"]);
    expect(progress.finished.map((step) => step.short)).toEqual(["Instagram", "Gmail", "Your prices", "First reply", "First sale"]);
  });
});

describe("Docky's mood on Today", () => {
  const reply = { id: "reply", tone: "money", title: "", detail: "", cta: "", href: "" } as const;
  const reconnect = { ...reply, id: "reconnect", tone: "alert" } as const;
  const calm = { ...reply, id: "calm", tone: "neutral" } as const;

  it("is concerned, not cross, only when a broken connection is all there is", () => {
    expect(todayMood([reconnect], { hour: 11 })).toBe("concerned");
  });

  it("follows the day, not its worst row: a broken connection beside work to do keeps him cheerful", () => {
    expect(todayMood([reconnect, reply], { hour: 11, bigOne: true })).toBe("excited");
    expect(todayMood([reconnect, reply], { hour: 11, bigOne: false })).toBe("happy");
  });

  it("winks when nothing waits by day and is sleepy late at night", () => {
    expect(todayMood([calm], { hour: 14 })).toBe("wink");
    expect(todayMood([calm], { hour: 23 })).toBe("sleepy");
    expect(todayMood([calm], { hour: 4 })).toBe("sleepy");
  });

  it("is excited only when a big one is the reply to send, happy otherwise", () => {
    expect(todayMood([reply], { hour: 11, bigOne: true })).toBe("excited");
    expect(todayMood([reply], { hour: 11, bigOne: false })).toBe("happy");
  });

  it("celebrates a deal recorded or paid in the last ten minutes, before anything else", () => {
    expect(todayMood([reconnect], { hour: 11, justWon: true })).toBe("celebrating");
    expect(justWon([{ createdAt: new Date(now - 5 * 60_000).toISOString(), paidAt: null }], now)).toBe(true);
    expect(justWon([{ createdAt: new Date(now - day).toISOString(), paidAt: new Date(now - 60_000).toISOString() }], now)).toBe(true);
    expect(justWon([{ createdAt: new Date(now - 11 * 60_000).toISOString(), paidAt: null }], now)).toBe(false);
  });

  it("thinks while Today loads", () => {
    expect(todayMood([reconnect], { hour: 11, loading: true })).toBe("thinking");
  });
});
