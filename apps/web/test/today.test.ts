import { describe, expect, it } from "vitest";
import type { DealDto, InvoiceDto, PaymentHintDto, PostSuggestionDto } from "@dealdock/core";
import {
  changeTiles, confidence, deltaChip, digestCounts, findAsk, findsTotal, findTitle, foundMinor, readyFinds, revenueDelta, type FindText,
} from "../src/lib/today-finds";
import { chartMax, daysLeft, goalOutlook, monthDelta, monthSeries, moneyPipeline, previousMonthKey } from "../src/lib/today-money";
import { weekDays } from "../src/lib/today-week";
import type { DemoThread } from "../src/lib/types";

const DAY = 86_400_000;
const now = Date.parse("2026-12-14T14:00:00Z");
const iso = (at: number) => new Date(at).toISOString();

const deal = (patch: Partial<DealDto> & { id: string }): DealDto => ({
  stage: "agreed", amountMinor: 5_000_000, paidMinor: 0, receivedMinor: null, tdsMinor: null, dueAt: null, agreedAt: iso(now - 20 * DAY), createdAt: iso(now - 20 * DAY), paidAt: null,
  counterpartyHandle: patch.id, counterpartyName: null, threadId: null, igAccountId: "ig-1", invoices: [], reviews: [], usageHandledAt: null, title: "Reel",
  terms: { deliverables: [] }, ...patch,
}) as unknown as DealDto;
const invoice = (patch: Partial<InvoiceDto>): InvoiceDto => ({ id: "inv-1", number: "INV-0011", status: "issued", subtotalMinor: 5_600_000, taxMinor: 1_008_000, totalMinor: 6_608_000, dueAt: iso(now + 5 * DAY), ...patch }) as InvoiceDto;
const agreed = (id: string, phrase: string, amountMinor: number | null) => ({
  id, handle: id, igAccountId: "ig-1", participant: { name: null }, preview: phrase, previewOutbound: false, rationale: null, lastInboundAt: now - 3_600_000, lastMessageAt: now - 3_600_000, channel: "instagram",
  dealSignal: { messageId: "m1", phrase, suggestedAmountMinor: amountMinor, suggestedDealType: "brand" },
}) as unknown as DemoThread;
const hint = (patch: Partial<PaymentHintDto>): PaymentHintDto => ({ id: "h1", dealId: "expo", invoiceId: "inv-1", tdsMinor: null, threadId: null, sameThread: false, amountMinor: 6_608_000, currencyCode: "INR", excerpt: "INR 66,080.00 credited", at: iso(now - 4 * 3_600_000), ...patch });
const suggestion = (patch: Partial<PostSuggestionDto>): PostSuggestionDto => ({
  id: "post-1", igAccountId: "ig-1", dealId: "expo", deliverableId: "reels", permalink: "https://www.instagram.com/reel/X/", caption: "#ad Race day", postedAt: iso(now - 2 * 3_600_000),
  mediaType: "VIDEO", reasons: ["brand_tagged", "promo_code"], checks: { brief: [], disclosure: [] }, createdAt: iso(now), ...patch,
});
const expo = deal({
  id: "expo", counterpartyName: "Pune Run Expo", amountMinor: 11_200_000, paidMinor: 5_600_000,
  invoices: [invoice({ id: "inv-0", number: "INV-0010", status: "paid" }), invoice({})],
  terms: { deliverables: [{ id: "session", label: "Expo stage session", done: true, status: "posted" }, { id: "reels", label: "Reel 2", done: false, status: "approval" }] } as unknown as DealDto["terms"],
});
const toInvoice = deal({ id: "founders", terms: { deliverables: [{ id: "s", label: "45-minute session", done: true, status: "posted" }] } as unknown as DealDto["terms"] });
const usage = deal({ id: "tealeaf", stage: "paid", terms: { deliverables: [], usageEndsAt: iso(now + 5 * DAY) } as unknown as DealDto["terms"] });
const results = deal({ id: "glow", stage: "paid", terms: { deliverables: [{ id: "r", label: "1 reel", done: true, status: "posted", postedAt: iso(now - 8 * DAY) }] } as unknown as DealDto["terms"] });

const text: FindText = {
  money: (minor) => `₹${(minor / 10_000_000).toFixed(2)}L`,
  exact: (minor) => `₹${(minor / 100).toLocaleString("en-IN")}`,
  date: (at) => new Date(at).toISOString().slice(0, 10),
  month: "December", monthShort: "Dec",
  earnedMinor: 30_200_000,
  owedMinor: 19_000_000,
  agreedMinor: 5_000_000,
};

describe("Docky's finds", () => {
  const all = (flags: Partial<Parameters<typeof readyFinds>[0]> = {}) => readyFinds({
    now,
    closed: [agreed("tiffin", "Sounds good, let's do it", null), agreed("brightleaf", "Payment's done from our side", 7_500_000)],
    deals: [expo, toInvoice, usage, results],
    hints: [hint({})],
    suggestions: [suggestion({})],
    brandReview: true,
    readyToInvoice: true,
    ...flags,
  });

  it("lists money first, biggest first: payments, agreed deals and invoices, then posts, usage rights and results", () => {
    expect(all().map((find) => find.key)).toEqual(["agreed-brightleaf", "payment-h1", "invoice-founders", "agreed-tiffin", "post-post-1", "usage-tealeaf", "results-glow"]);
  });

  it("keeps each kind behind its flag", () => {
    const kinds = all({ hints: null, suggestions: null, readyToInvoice: false }).map((find) => find.kind);
    expect(kinds).not.toContain("payment");
    expect(kinds).not.toContain("post");
    expect(kinds).not.toContain("invoice");
  });

  it("has no brand finds with brandReview off, and none that are about money when payments and invoices are off", () => {
    const withBrand = all({ brandReview: true, deals: [{ ...expo, reviews: [{ id: "r1", status: "approved", deliverableId: "reels", decidedAt: iso(now - 1000), decidedBy: "Riya", decisionNote: null, expiresAt: iso(now + DAY) }] } as unknown as DealDto] }).map((find) => find.kind);
    const without = all({ brandReview: false, deals: [{ ...expo, reviews: [{ id: "r1", status: "approved", deliverableId: "reels", decidedAt: iso(now - 1000), decidedBy: "Riya", decisionNote: null, expiresAt: iso(now + DAY) }] } as unknown as DealDto] }).map((find) => find.kind);
    expect(without).not.toContain("brand");
    expect(withBrand.length).toBeGreaterThanOrEqual(without.length);
    const quiet = all({ hints: null, suggestions: null, readyToInvoice: false, brandReview: false }).map((find) => find.kind);
    expect(quiet.every((kind) => ["agreed", "usage", "results"].includes(kind))).toBe(true);
  });

  it("counts only money that confirming adds to this month: an invoice's fee before tax, a payment someone says they made", () => {
    const finds = all();
    const byKey = (key: string) => finds.find((find) => find.key === key)!;
    expect(revenueDelta(byKey("agreed-brightleaf"))).toBe(7_500_000);
    expect(revenueDelta(byKey("agreed-tiffin"))).toBe(0);
    expect(revenueDelta(byKey("payment-h1"))).toBe(5_600_000);
    expect(revenueDelta(byKey("post-post-1"))).toBe(0);
    expect(foundMinor(finds)).toBe(13_100_000);
  });

  it("says what applying changes, before and after", () => {
    const payment = all().find((find) => find.kind === "payment")!;
    expect(findTitle(payment, text)).toBe("₹66,080 from Pune Run Expo looks paid");
    expect(changeTiles(payment, text, now)).toEqual([
      { label: "Marks paid", after: "Invoice INV-0011", sub: `due ${text.date(now + 5 * DAY)}` },
      { label: "December revenue", before: text.exact(text.earnedMinor), after: text.exact(text.earnedMinor + 5_600_000), money: true, sub: `the ${text.exact(5_600_000)} fee` },
    ]);
    expect(findAsk(payment)).toBe("mark it paid");
    expect(deltaChip(payment, text)).toEqual({ text: `+${text.money(5_600_000)} Dec`, money: true });
    expect(confidence(payment)).toEqual({ bars: 3, label: "Sure" });
  });

  it("keeps a post's change neutral: no money moves", () => {
    const post = all().find((find) => find.kind === "post")!;
    expect(findTitle(post, text)).toBe("Is this Reel 2 for Pune Run Expo?");
    const [piece, results] = changeTiles(post, text, now);
    expect(piece).toEqual({ label: "Reel 2", before: "With the brand", after: "Live", sub: "link saved for the invoice" });
    expect(results).toEqual({ label: "Results", after: `Due ${text.date(now - 2 * 3_600_000 + 7 * DAY)}`, sub: "7 days after it went live" });
    expect(piece.money ?? results.money).toBeUndefined();
    expect(deltaChip(post, text)).toEqual({ text: "2 of 2 delivered", money: false });
    expect(confidence(post)).toEqual({ bars: 2, label: "Likely" });
  });

  it("words a conversation that looks paid apart from one that only agreed", () => {
    const paid = all().find((find) => find.key === "agreed-brightleaf")!;
    const yes = all().find((find) => find.key === "agreed-tiffin")!;
    expect(findTitle(paid, text)).toBe("@brightleaf paid you ₹75,000");
    expect(findTitle(yes, text)).toBe("@tiffin said yes");
    expect(changeTiles(yes, text, now).map((tile) => [tile.label, tile.after])).toEqual([["Records", "A deal · @tiffin"], ["Amount", "You type it"]]);
    expect(changeTiles(paid, text, now)[1]).toMatchObject({ label: "December revenue", after: text.exact(text.earnedMinor + 7_500_000), money: true });
    expect(confidence(yes)).toEqual({ bars: 2, label: "Likely" });
  });
});

describe("the finds digest", () => {
  it("counts only the groups that exist", () => {
    expect(digestCounts({ ready: 3, drafted: 5, teach: 5 })).toBe("3 ready · 5 drafted · 5 to teach me");
    expect(digestCounts({ ready: 0, drafted: 1, teach: 0 })).toBe("1 drafted");
  });
});

describe("Today's money", () => {
  it("adds up the month day by day in the org's zone, leaving other months out", () => {
    const entries = [
      { amountMinor: 100, closedAt: Date.parse("2026-11-30T20:00:00Z") }, // 1 Dec, 01:30 in Kolkata
      { amountMinor: 200, closedAt: Date.parse("2026-12-03T06:00:00Z") },
      { amountMinor: 999, closedAt: Date.parse("2026-11-20T06:00:00Z") },
    ];
    const series = monthSeries(entries, now, "Asia/Kolkata");
    expect(series).toMatchObject({ days: 31, today: 14, earnedMinor: 300 });
    expect(series.cumulative).toHaveLength(14);
    expect(series.cumulative.slice(0, 4)).toEqual([100, 100, 300, 300]);
    expect(monthSeries(entries, now, "UTC").earnedMinor).toBe(200);
    expect(daysLeft(series)).toBe(17);
  });

  it("compares with last month without a red alarm early in the month", () => {
    expect(monthDelta(13_800, 10_000)).toEqual({ kind: "up", pct: 38 });
    expect(monthDelta(5_000, 10_000)).toEqual({ kind: "behind", lastMinor: 10_000 });
    expect(monthDelta(5_000, 0)).toBeNull();
    expect(previousMonthKey("2026-01")).toBe("2025-12");
    expect(previousMonthKey("2026-12")).toBe("2026-11");
  });

  it("says when confirming today's finds passes the goal, else what's left", () => {
    expect(goalOutlook({ earnedMinor: 302, goalMinor: 400, foundMinor: 141 })).toEqual({ kind: "pass", totalMinor: 443 });
    expect(goalOutlook({ earnedMinor: 302, goalMinor: 400, foundMinor: 50 })).toEqual({ kind: "toGo", toGoMinor: 98 });
    expect(goalOutlook({ earnedMinor: 402, goalMinor: 400, foundMinor: 0 })).toEqual({ kind: "reached" });
    expect(goalOutlook({ earnedMinor: 302, goalMinor: null, foundMinor: 0 })).toBeNull();
  });

  it("splits open money into agreed work and money waiting on payment, naming the most late payer", () => {
    const late = deal({ id: "tealeaf", counterpartyName: "TeaLeaf", amountMinor: 7_080_000, dueAt: iso(now - 6 * DAY) });
    const small = deal({ id: "small", amountMinor: 1_000_000, dueAt: iso(now - 9 * DAY) });
    const making = deal({ id: "kesar", amountMinor: 12_000_000 });
    const paid = deal({ id: "done", stage: "paid" });
    const pipeline = moneyPipeline([late, small, making, paid, expo], now, (item) => item.counterpartyName ?? item.counterpartyHandle);
    expect(pipeline.agreed).toEqual({ minor: 12_000_000, count: 1, ids: ["kesar"] });
    expect(pipeline.waiting).toEqual({ minor: 7_080_000 + 1_000_000 + 6_608_000, count: 3, late: { days: 6, who: "TeaLeaf", minor: 7_080_000 } });
  });

  it("leaves the chart room above its highest mark", () => {
    expect(chartMax([300, 400, null, 443])).toBe(479);
    expect(chartMax([0, null])).toBe(1);
  });
});

describe("This week", () => {
  it("is the next seven days, today first, in the org's zone", () => {
    const days = weekDays(Date.parse("2026-12-14T20:00:00Z"), "en-IN", "Asia/Kolkata");
    expect(days.map((day) => day.key)).toEqual(["2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21"]);
    expect(days[0]).toMatchObject({ day: 15, today: true, weekday: "Tue" });
    expect(days.filter((day) => day.today)).toHaveLength(1);
  });
});

describe("Docky's count", () => {
  it("is one number for the finds heading, Today's sentence and his badge in the rail: ready, drafted and to teach him", () => {
    expect(findsTotal({ ready: 1, leads: 4, renewals: 1, review: 5 })).toBe(11);
    expect(findsTotal({ ready: 0, leads: 0, renewals: 0, review: 0 })).toBe(0);
  });
});
