import { describe, expect, it } from "vitest";
import type { DealDto } from "@dealdock/core";
import { dockyBrief, justWon, todayMood } from "../src/lib/docky-brief";
import { setupChecklist } from "../src/lib/setup-checklist";
import type { DemoThread } from "../src/lib/types";

const now = Date.parse("2026-11-10T06:00:00Z");
const day = 864e5;
const thread = { id: "t1", handle: "glowco", estValueMinMinor: 8_000_000, estValueMaxMinor: 15_000_000 } as DemoThread;
const deal = (id: string, daysOverdue: number, name = "Kesar & Clay") =>
  ({ id, counterpartyHandle: "kesarandclay", counterpartyName: name, stage: "invoiced", dueAt: new Date(now - daysOverdue * day).toISOString(), amountMinor: 5_000_000 }) as DealDto;
const quiet = { recommendation: null, deals: [], toCheck: 0, reconnect: [], now };

describe("Docky's brief on Today", () => {
  it("is calm when nothing waits", () => {
    expect(dockyBrief(quiet)).toEqual([{ id: "calm", title: "Nothing needs you right now", detail: "I'll put anything that could pay right here", cta: "Open inbox", href: "/inbox", tone: "neutral" }]);
  });

  it("puts a broken connection first, then the reply, then money owed, then things to check, at most three", () => {
    const items = dockyBrief({
      recommendation: { thread, reason: "closing_soon" },
      deals: [deal("d1", 2), deal("d2", 9, "Glow Labs")],
      toCheck: 4,
      reconnect: ["diya.moves"],
      now,
    });
    expect(items.map((item) => item.id)).toEqual(["reconnect", "reply", "overdue"]);
    expect(items[0]).toMatchObject({ tone: "alert", href: "/settings#instagram" });
    expect(items[0]!.title).toBe("Replies are paused for @diya.moves");
    expect(items[0]!.cta).toBe("Reconnect");
    expect(items[1]).toMatchObject({ href: "/thread/t1", tone: "alert", cta: "Reply", estimate: { minMinor: 8_000_000, maxMinor: 15_000_000 } });
    expect(items[1]!.title).toBe("Reply to @glowco before the window closes");
    // The most overdue deal, by name, with its days.
    expect(items[2]).toMatchObject({ title: "Glow Labs's payment is 9 days late", cta: "Remind", amountMinor: 5_000_000 });
  });

  it("names the biggest reply when nothing is closing, and counts messages to check", () => {
    const items = dockyBrief({ ...quiet, recommendation: { thread, reason: "highest_value" }, toCheck: 1 });
    expect(items.map((item) => item.id)).toEqual(["reply", "check"]);
    expect(items[0]).toMatchObject({ title: "Reply to @glowco first", detail: "The biggest one waiting", tone: "money" });
    expect(items[1]!.title).toBe("1 message I'm not sure about");
  });

  it("ignores deals that aren't due yet or are paid", () => {
    const paid = { ...deal("d3", 5), stage: "paid" } as DealDto;
    const later = deal("d4", -3);
    expect(dockyBrief({ ...quiet, deals: [paid, later] }).map((item) => item.id)).toEqual(["calm"]);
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
