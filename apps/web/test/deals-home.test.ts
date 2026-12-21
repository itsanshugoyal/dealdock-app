import { describe, expect, it } from "vitest";
import { normalizeDealTerms, dealMoneyFact } from "@dealdock/core";
import { comingUp, dealEvents, homeFigures, needsYou } from "../src/lib/deals-home";
import { dealRowWords, filterDeals, groupDeals, sortDeals } from "../src/lib/deals-list";
import { NOW, TZ, ctx, expo, ist, piece } from "./expo-fixture";

const money = (minor: number) => `₹${(minor / 100).toLocaleString("en-IN")}`;
const flags = { invoices: true, brandReview: true };
const LATER = Date.parse("2026-12-31T04:30:00Z");
const eventsAt = (now: number, deals = [expo()]) => dealEvents(deals, { now, timeZone: TZ, money, flags });
const paidDeal = () => expo({ id: "paid", stage: "paid", counterpartyName: "GlowTonic", counterpartyHandle: "@glowtonic", agreedAt: ist("2026-11-02"), terms: normalizeDealTerms({ deliverables: [piece({ id: "g1", label: "Reel", status: "results", done: true, postedAt: ist("2026-11-10") })] }), invoices: [], reviews: [], paidMinor: 8_850_000, amountMinor: 8_850_000 });

describe("the four figures", () => {
  it("owed is what is invoiced and unpaid, late is what is past its due date, and the brand named is the latest payer", () => {
    const now = homeFigures([expo()], [], 4, NOW, TZ, 18);
    expect(now).toMatchObject({ owedMinor: 6_608_000, lateMinor: 0, lateBrand: null, inTalks: 4 });
    const late = homeFigures([expo()], [], 0, LATER, TZ, 18);
    expect(late).toMatchObject({ owedMinor: 6_608_000, lateMinor: 6_608_000, lateBrand: "Pune Run Expo" });
  });

  it("earned this month is the ledger's fees for the month, not the money that reached the bank", () => {
    const figures = homeFigures([expo()], [{ amountMinor: 2_400_000, closedAt: Date.parse(ist("2026-12-01")) }, { amountMinor: 8_850_000, closedAt: Date.parse(ist("2026-12-03")) }, { amountMinor: 5_000_000, closedAt: Date.parse(ist("2026-11-20")) }], 0, NOW, TZ, 18);
    expect(figures.earnedThisMonthMinor).toBe(11_250_000);
    expect(figures.earnedPayments).toBe(2);
    expect(figures.monthLabel).toBe("December");
  });

  it("the next post is the earliest piece still to go live, and says whether it is approved", () => {
    expect(homeFigures([expo()], [], 0, NOW, TZ, 18).nextPost).toEqual({ dealId: "expo", pieceId: "reel2", at: ist("2026-12-19", "18:00"), approved: false });
  });

  it("a cancelled deal owes nothing, unless its unpaid invoice was kept open", () => {
    const voided = expo({ stage: "cancelled", invoices: expo().invoices!.map((item) => (item.status === "issued" ? { ...item, status: "void" as const } : item)) });
    expect(homeFigures([voided], [], 0, NOW, TZ, 18).owedMinor).toBe(0);
    expect(homeFigures([expo({ stage: "cancelled" })], [], 0, NOW, TZ, 18).owedMinor).toBe(6_608_000);
  });
});

describe("Needs you", () => {
  it("lists what waits on the person: the approval that blocks Saturday's post, then Reel 1's results", () => {
    const rows = needsYou([expo()], NOW, flags);
    expect(rows.map(({ item }) => item.kind)).toEqual(["approval_blocks_post", "next_step"]);
    expect(rows.every(({ item }) => item.kind !== "nothing")).toBe(true);
  });

  it("puts a late payment before everything else, and leaves out a paid deal", () => {
    const rows = needsYou([paidDeal(), expo()], LATER, flags);
    expect(rows[0]!.item.kind).toBe("payment_late");
    expect(rows.every(({ deal }) => deal.id === "expo")).toBe(true);
  });
});

describe("Coming up", () => {
  it("groups the next fortnight's dates by day and leaves out what is behind us", () => {
    const days = comingUp(eventsAt(NOW), NOW, TZ, 14);
    const labels = days.flatMap((day) => day.entries.map((event) => event.label));
    expect(days.map((day) => day.day)).toEqual(expect.arrayContaining(["2026-12-18", "2026-12-19", "2026-12-21"]));
    expect(labels).toContain("Reel 1 results due");
    expect(labels).toContain("Reel 2 goes live");
    expect(labels).toContain("Reel 2 deadline");
    expect(labels.some((label) => /went live|shared|approved/.test(label))).toBe(false);
    expect(days.map((day) => day.day)).toEqual([...days.map((day) => day.day)].sort());
  });

  it("marks a piece that goes live without its approval, and an invoice Docky thinks was paid", () => {
    const events = dealEvents([expo()], { now: NOW, timeZone: TZ, money, looksPaid: new Set(["bal"]), flags });
    expect(events.find((event) => event.label === "Reel 2 goes live")!.approved).toBe(false);
    expect(events.find((event) => event.kind === "money_due")).toMatchObject({ looksPaid: true, tone: "docky", label: "₹66,080 looks paid?" });
  });
});

describe("the list's words", () => {
  const next = (deal = expo(), now = NOW) => eventsAt(now, [deal]).find((event) => !event.past && ["results", "live", "deadline", "money_due", "session"].includes(event.kind)) ?? null;
  const words = (deal = expo(), now = NOW) => dealRowWords(deal, dealMoneyFact(deal, now, 18), next(deal, now), { ...ctx, now });

  it("an open deal reads its next date, its pieces and what is paid of the total", () => {
    expect(words()).toMatchObject({ date: "Fri 18 Dec", dateTone: "normal", dateNote: "Reel 1 results due", pieces: "2 of 3 done", moneyMain: "₹28,320", moneyRest: "of ₹94,400" });
  });

  it("a late payment says how late, in amber", () => {
    expect(words(expo(), LATER)).toMatchObject({ date: "2 days late", dateTone: "late" });
  });

  it("a paid deal says when it was paid and that results are sent", () => {
    expect(words(paidDeal())).toMatchObject({ pieces: "Results sent" });
  });
});

describe("sorting, filtering and grouping the list", () => {
  const a = expo({ id: "a", amountMinor: 1_000_000, agreedAt: ist("2026-11-01") });
  const b = expo({ id: "b", amountMinor: 9_000_000, agreedAt: ist("2026-12-05") });
  const c = paidDeal();
  const at = (deal: { id: string }) => ({ a: Date.parse(ist("2026-12-20")), b: Date.parse(ist("2026-12-18")), paid: null }[deal.id] ?? null);

  it("sorts by next date soonest first with undated last, newest, or biggest fee", () => {
    expect(sortDeals([a, b, c], "next", at).map((deal) => deal.id)).toEqual(["b", "a", "paid"]);
    expect(sortDeals([a, b, c], "newest", at).map((deal) => deal.id)).toEqual(["b", "a", "paid"].sort((x, y) => Date.parse({ a: a.agreedAt, b: b.agreedAt, paid: c.agreedAt }[y]!) - Date.parse({ a: a.agreedAt, b: b.agreedAt, paid: c.agreedAt }[x]!)));
    expect(sortDeals([a, b, c], "amount", at).map((deal) => deal.id)).toEqual(["b", "paid", "a"]);
  });

  it("filters by the pill and by type, and groups active, paid and cancelled", () => {
    expect(filterDeals([a, b, c], { stage: "paid", type: "" }, NOW).map((deal) => deal.id)).toEqual(["paid"]);
    expect(filterDeals([a, b, c], { stage: "", type: "coaching" }, NOW)).toEqual([]);
    const groups = groupDeals([a, b, c, expo({ id: "x", stage: "cancelled" })], NOW);
    expect(groups.active.map((deal) => deal.id)).toEqual(["a", "b"]);
    expect(groups.paid.map((deal) => deal.id)).toEqual(["paid"]);
    expect(groups.cancelled.map((deal) => deal.id)).toEqual(["x"]);
  });
});
