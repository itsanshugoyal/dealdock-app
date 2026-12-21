import { afterEach, describe, expect, it, vi } from "vitest";
import { isMoneyLate, lateInvoices, dealMoneyFact } from "@dealdock/core";

/** The guide's clock: Wed 16 Dec 2026, 21:47 in Kolkata. */
const GUIDE_NOW = Date.parse("2026-12-16T16:17:00Z");
afterEach(() => { vi.useRealTimers(); vi.resetModules(); });

async function demoAt(at = GUIDE_NOW) {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at);
  const { demoStore } = await import("../src/lib/demo-store");
  await demoStore.init();
  const snap = demoStore.getSnapshot();
  await demoStore.loadDeals({ status: "all" });
  return { snap: demoStore.getSnapshot(), demoStore };
}

describe("the demo world at the Today guide's clock", () => {
  it("has TeaLeaf's invoice 6 days late, with a conversation and no reminder yet", async () => {
    const { snap } = await demoAt();
    const deal = snap.deals.data!.find((entry) => entry.id === "deal-tealeaf")!;
    const invoice = deal.invoices![0]!;
    expect(invoice).toMatchObject({ number: "DM-2026-27-001", totalMinor: 7_080_000, lastRemindedAt: null });
    expect(deal.threadId).toBeTruthy();
    expect(isMoneyLate(deal, GUIDE_NOW)).toBe(true);
    expect(lateInvoices(deal, GUIDE_NOW)).toHaveLength(1);
    expect(Math.floor((GUIDE_NOW - Date.parse(invoice.dueAt)) / 864e5)).toBe(6);
    expect(dealMoneyFact(deal, GUIDE_NOW, 18).lateMinor).toBe(7_080_000);
  });

  it("has Pune Run Expo's balance with a TDS payment hint", async () => {
    const { snap, demoStore } = await demoAt();
    const deal = snap.deals.data!.find((entry) => entry.id === "deal-expo")!;
    const balance = deal.invoices!.find((invoice) => invoice.kind === "balance")!;
    expect(balance).toMatchObject({ number: "DM-2026-27-003", totalMinor: 6_608_000 });
    expect(new Date(balance.dueAt).toISOString().slice(0, 10)).toBe("2026-12-29");
    vi.stubGlobal("window", { localStorage: { getItem: () => JSON.stringify({ paymentDetection: true }), setItem: () => undefined } });
    await demoStore.loadPaymentHints();
    const hint = demoStore.getSnapshot().paymentHints.data?.find((entry) => entry.dealId === "deal-expo");
    expect(hint).toMatchObject({ amountMinor: 6_048_000, tdsMinor: 560_000 });
  });

  it("has The Founders Circle agreed at ₹50,000 with an outline due Tue 15 and a session on Sat 19", async () => {
    const { snap } = await demoAt();
    const deal = snap.deals.data!.find((entry) => entry.id === "deal-founders")!;
    expect(deal.amountMinor).toBe(5_000_000);
    const outline = deal.terms.deliverables.find((item) => item.label === "Send the session outline")!;
    expect(outline.dueAt?.slice(0, 10)).toBe("2026-12-15");
    expect(outline.done).toBe(false);
    const session = deal.terms.deliverables.find((item) => item.label === "45-minute session")!;
    const at = new Date(session.goLiveAt!);
    expect(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short", hour12: false }).format(at)).toBe("19/12/2026, 10:00");
  });

  it("has follow-ups for PeakFuel and Urban Loom, a broken @ira.wanders, a ₹4L goal and ₹3,25,999 earned in December", async () => {
    const { snap, demoStore } = await demoAt();
    const due = snap.threads.filter((thread) => thread.nudgeDue).map((thread) => thread.handle).sort();
    expect(due).toEqual(["peakfuel.co", "urbanloom.studio"]);
    await demoStore.loadSettings();
    const settings = demoStore.getSnapshot().settings.data!;
    expect(settings.accounts.find((account) => account.handle === "ira.wanders")?.status).toBe("token_expired");
    expect(snap.dashboard?.mtdRecoveredMinor).toBe(32_599_900);
    await demoStore.loadInsights(6);
    expect(demoStore.getSnapshot().insights.data?.goal.monthlyGoalMinor).toBe(40_000_000);
  });

  it("keeps the session at Sat 10:00 whatever time the demo opens, never at 1:14 am on a Monday", async () => {
    for (const opened of ["2026-12-16T16:17:00Z", "2026-12-18T07:30:00Z", "2026-12-19T03:00:00Z"]) {
      const { snap } = await demoAt(Date.parse(opened));
      const deal = snap.deals.data!.find((entry) => entry.id === "deal-founders")!;
      const session = deal.terms.deliverables.find((item) => item.label === "45-minute session")!;
      const text = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(session.goLiveAt!));
      expect(text).toBe("Sat 10:00");
      expect(Date.parse(session.goLiveAt!)).toBeGreaterThan(Date.parse(opened));
    }
  });
});
