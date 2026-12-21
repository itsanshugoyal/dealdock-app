import { describe, expect, it } from "vitest";
import { normalizeDealTerms, type DealDto, type PaymentHintDto } from "@dealdock/core";
import { dockyBrief, todayLine, tonightPlan } from "../src/lib/docky-brief";
import { nextUpRows } from "../src/lib/next-up-rows";
import { dealTodoForTonight, dealWorkSentence, latePayments, remindedLately } from "../src/lib/today-deals";
import { confidence, orderFinds, readyFinds, revenueDelta, type ReadyFind } from "../src/lib/today-finds";
import { chartLabels, paceMinor, stripFigures } from "../src/lib/today-money";
import { weekRows } from "../src/lib/today-week";
import { expo, invoice, ist, piece, TZ } from "./expo-fixture";

/** Wed 16 Dec 2026, 21:47 in Kolkata: the Today guide's clock. */
const NOW = Date.parse("2026-12-16T16:17:00Z");
const DAY = 864e5;
const money = { currency: "INR" as const, locale: "en-IN" };
const flags = { invoices: true, brandReview: true };

const tealeaf = (patch: Partial<DealDto> = {}): DealDto => ({
  ...expo({ terms: normalizeDealTerms({ deliverables: [], paymentDays: 30 }), reviews: [] }),
  id: "tea", threadId: "t-tea", counterpartyName: "TeaLeaf", counterpartyHandle: "tealeaf.co", title: "Winter blend", amountMinor: 6_000_000, stage: "invoiced", dueAt: ist("2026-12-10"), paidMinor: 0,
  invoices: [invoice({ id: "tinv", dealId: "tea", number: "DM-2026-27-001", dueAt: ist("2026-12-10"), subtotalMinor: 6_000_000, taxMinor: 1_080_000, totalMinor: 7_080_000 })],
  ...patch,
}) as DealDto;
const founders = (): DealDto => ({
  ...expo({ reviews: [] }), id: "founders", counterpartyName: "The Founders Circle", counterpartyHandle: "thefounderscircle.in", threadId: "t-founders", amountMinor: 5_000_000, stage: "agreed", dueAt: null, paidMinor: 0, invoices: [],
  terms: normalizeDealTerms({ deliverables: [
    piece({ id: "session", label: "45-minute session", dueAt: ist("2026-12-19", "10:00"), goLiveAt: ist("2026-12-19", "10:00") }),
    piece({ id: "outline", label: "Send the session outline", dueAt: ist("2026-12-15") }),
  ], advancePercent: 50 }),
}) as DealDto;
const reminded = (days: number) => tealeaf({ invoices: [invoice({ id: "tinv", dealId: "tea", number: "DM-2026-27-001", dueAt: ist("2026-12-10"), subtotalMinor: 6_000_000, taxMinor: 1_080_000, totalMinor: 7_080_000, lastRemindedAt: new Date(NOW - days * DAY).toISOString() })] });

describe("late payments", () => {
  it("are what the deal's pill calls late, oldest first, owing what is left", () => {
    const late = latePayments([expo(), tealeaf()], NOW, { invoices: true, timeZone: TZ });
    expect(late).toHaveLength(1);
    expect(late[0]).toMatchObject({ owedMinor: 7_080_000, daysLate: 6 });
    expect(late[0]!.invoice?.number).toBe("DM-2026-27-001");
    const part = tealeaf({ invoices: [{ ...tealeaf().invoices![0]!, paidGrossMinor: 3_000_000 }] });
    expect(latePayments([part], NOW, { invoices: true, timeZone: TZ })[0]!.owedMinor).toBe(4_080_000);
  });
  it("never come from a gifted deal, and from a cancelled one only when its invoice was kept open", () => {
    expect(latePayments([tealeaf({ amountMinor: 0, invoices: [] }), tealeaf({ stage: "cancelled", invoices: [] })], NOW, { invoices: true, timeZone: TZ })).toEqual([]);
    expect(latePayments([tealeaf({ stage: "cancelled" })], NOW, { invoices: true, timeZone: TZ })).toMatchObject([{ owedMinor: 7_080_000, daysLate: 6 }]);
    // Without invoices there is nothing to keep open.
    expect(latePayments([tealeaf({ stage: "cancelled" })], NOW, { invoices: false, timeZone: TZ })).toEqual([]);
  });
  it("with invoices off use the deal's own due date", () => {
    const deal = tealeaf({ invoices: [] });
    expect(latePayments([deal], NOW, { invoices: false, timeZone: TZ })[0]).toMatchObject({ invoice: null, daysLate: 6 });
    // Invoices are ignored: the same deal with an invoice is late at deal level too.
    expect(latePayments([tealeaf()], NOW, { invoices: false, timeZone: TZ })).toHaveLength(1);
  });
});

describe("a late payment that was just reminded", () => {
  const threads = [{ id: "t-tea", previewOutbound: true, lastMessageAt: NOW - DAY }];
  it("stays off Tonight for three days, by the invoice's lastRemindedAt", () => {
    const at = (days: number) => remindedLately(latePayments([reminded(days)], NOW, { invoices: true, timeZone: TZ })[0]!, [], NOW);
    expect(at(2)).toBe(true);
    expect(at(4)).toBe(false);
    expect(remindedLately(latePayments([tealeaf()], NOW, { invoices: true, timeZone: TZ })[0]!, threads, NOW)).toBe(false);
  });
  it("falls back to the conversation when there is no invoice", () => {
    const late = latePayments([tealeaf({ invoices: [] })], NOW, { invoices: true, timeZone: TZ })[0]!;
    expect(remindedLately(late, threads, NOW)).toBe(true);
    expect(remindedLately(late, [{ ...threads[0]!, previewOutbound: false }], NOW)).toBe(false);
  });
});

describe("the deal to-do for Tonight", () => {
  it("is the approval that blocks Reel 2 on Expo alone", () => {
    const todo = dealTodoForTonight([expo()], NOW, flags);
    expect(todo?.item).toMatchObject({ kind: "approval_blocks_post", pieceId: "reel2", rank: 4 });
  });
  it("takes the earliest of several, here the outline that was due Tue 15", () => {
    const todo = dealTodoForTonight([expo(), founders()], NOW, flags);
    expect(todo?.deal.id).toBe("founders");
    expect(todo?.item).toMatchObject({ kind: "piece_due", pieceId: "outline" });
  });
  it("ignores rank 1 and ranks 5 to 8, and cancelled or gifted deals", () => {
    expect(dealTodoForTonight([tealeaf()], NOW, flags)).toBeNull();
    expect(dealTodoForTonight([expo({ stage: "cancelled" }), { ...founders(), amountMinor: 0 }], NOW, flags)).toBeNull();
  });
});

describe("Docky's line about deal work", () => {
  it("names the approval that blocks a post, and only that", () => {
    const sentence = dealWorkSentence(dealTodoForTonight([expo()], NOW, flags), { timeZone: TZ });
    expect(sentence).toBe("Reel 2 needs Riya's approval before Saturday's post.");
    expect(dealWorkSentence(dealTodoForTonight([founders()], NOW, flags), { timeZone: TZ })).toBeNull();
    expect(dealWorkSentence(null, { timeZone: TZ })).toBeNull();
  });
  it("replaces the plan sentence in the hero's line", () => {
    const base = { loading: false, goal: null, earned: null, since: [], plan: { count: 3, closesIn: null }, finds: 2, away: false };
    expect(todayLine({ ...base, todo: "Reel 2 needs Riya's approval before Saturday's post." })).toEqual(["Reel 2 needs Riya's approval before Saturday's post.", " I found ", { strong: "2 things" }, " for you."]);
    expect(todayLine(base)[0]).toBe("I've lined up three things for tonight");
  });
});

describe("Docky's plan with a deal to-do", () => {
  const todoOf = (deal: DealDto) => {
    const todo = dealTodoForTonight([deal], NOW, flags)!;
    return { deal: todo.deal, row: nextUpRows(todo.deal, [todo.item], { now: NOW, timeZone: TZ, money, taxPercent: 18 })[0]! };
  };
  const base = { recommendation: null, late: [], toCheck: 0, reconnect: [], now: NOW };
  it("goes reply, the most overdue payment, the deal to-do, reconnect, follow-ups", () => {
    const late = latePayments([tealeaf()], NOW, { invoices: true, timeZone: TZ });
    const reply = { thread: { id: "t1", handle: "glow", estValueMinMinor: null, estValueMaxMinor: null, draftReady: true, participant: { name: "Glow" } }, reason: "highest_value" } as never;
    const items = dockyBrief({ ...base, recommendation: reply, late, dealTodo: todoOf(expo()), reconnect: ["ira.wanders"], followUps: [{ id: "a", name: "PeakFuel", drafted: true }, { id: "b", name: "Urban Loom", drafted: true }] });
    expect(items.map((item) => item.id)).toEqual(["reply", "overdue", "deal_todo", "reconnect", "followup"]);
    expect(items[1]).toMatchObject({ invoiceNumber: "DM-2026-27-001", daysLate: 6, amountMinor: 7_080_000 });
    const row = todoOf(expo()).row;
    expect(items[2]!.title).toBe(row.title);
    expect(items[2]!.detail.startsWith("Pune Run Expo · ")).toBe(true);
  });
  it("words the remind row with and without an invoice", () => {
    const withInvoice = dockyBrief({ ...base, late: latePayments([tealeaf()], NOW, { invoices: true, timeZone: TZ }) })[0]!;
    expect(withInvoice).toMatchObject({ title: "Remind TeaLeaf", detail: "invoice DM-2026-27-001", daysLate: 6, invoiceId: "tinv" });
    const without = dockyBrief({ ...base, late: latePayments([tealeaf({ invoices: [] })], NOW, { invoices: false, timeZone: TZ }) })[0]!;
    expect(without).toMatchObject({ title: "Remind TeaLeaf", detail: "payment asked for on the deal", daysLate: 6 });
    expect(without).not.toHaveProperty("invoiceId");
  });
  it("keeps three items when a reply with a draft leads, five when anything else does", () => {
    const late = latePayments([tealeaf()], NOW, { invoices: true, timeZone: TZ });
    const reply = { thread: { id: "t1", handle: "glow", estValueMinMinor: null, estValueMaxMinor: null, draftReady: true, participant: { name: "Glow" } }, reason: "highest_value" } as never;
    const follow = [{ id: "a", name: "PeakFuel", drafted: true }];
    const common = { late, dealTodo: todoOf(expo()), reconnect: ["ira.wanders"], followUps: follow };
    expect(tonightPlan(dockyBrief({ ...base, ...common, recommendation: reply, toCheck: 3 }))).toHaveLength(3);
    expect(tonightPlan(dockyBrief({ ...base, ...common, toCheck: 3 })).map((item) => item.id)).toEqual(["overdue", "deal_todo", "reconnect", "followup"]);
  });
});

describe("Docky's finds", () => {
  const hint = (patch: Partial<PaymentHintDto> = {}): PaymentHintDto => ({ id: "h", dealId: "expo", invoiceId: "bal", tdsMinor: 560_000, threadId: null, sameThread: false, amountMinor: 6_048_000, currencyCode: "INR", excerpt: "", at: ist("2026-12-16"), ...patch });
  const payment = (patch: Partial<PaymentHintDto> = {}): ReadyFind => ({ kind: "payment", key: "p", hint: hint(patch), deal: expo(), invoice: expo().invoices![1]! });
  it("count the fee share of what arrived, with TDS, without TDS and short", () => {
    expect(revenueDelta(payment())).toBe(5_600_000);
    expect(revenueDelta(payment({ amountMinor: 6_608_000, tdsMinor: 0 }))).toBe(5_600_000);
    expect(revenueDelta(payment({ amountMinor: 3_000_000, tdsMinor: null }))).toBe(2_542_372);
  });
  it("come out money first, biggest first, then posts and the rest", () => {
    const usage = { kind: "usage", key: "u", deal: expo() } as ReadyFind;
    const post = { kind: "post", key: "po" } as ReadyFind;
    expect(orderFinds([usage, post, payment()]).map((find) => find.kind)).toEqual(["payment", "post", "usage"]);
    const small = payment({ amountMinor: 1_000_000, tdsMinor: null });
    expect(orderFinds([small, payment()]).map((find) => (find.kind === "payment" ? find.hint.amountMinor : 0))).toEqual([6_048_000, 1_000_000]);
  });
  it("carry Sure or Likely only for guesses", () => {
    const deal = expo();
    for (const kind of ["brand", "invoice", "usage", "results"] as const) expect(confidence({ kind, key: kind, deal } as ReadyFind)).toBeNull();
    expect(confidence(payment())).toMatchObject({ label: "Sure" });
  });
  it("offer the balance invoice once every piece is live, and the advance on a new deal", () => {
    const allLive = expo({ reviews: [], terms: normalizeDealTerms({ deliverables: [piece({ id: "a", label: "Reel 1", status: "posted", done: true, postedAt: ist("2026-12-11") })], advancePercent: 30 }), invoices: [expo().invoices![0]!], stage: "agreed" });
    const base = { now: NOW, closed: [], hints: null, suggestions: null, brandReview: true, readyToInvoice: true };
    expect(readyFinds({ ...base, deals: [allLive] }).find((find) => find.kind === "invoice")).toMatchObject({ invoiceKind: "balance" });
    expect(readyFinds({ ...base, deals: [founders()] }).find((find) => find.kind === "invoice")).toMatchObject({ invoiceKind: "advance" });
    expect(readyFinds({ ...base, readyToInvoice: false, deals: [founders()] }).some((find) => find.kind === "invoice")).toBe(false);
  });
});

describe("the money card", () => {
  it("projects the month's pace and words its markers", () => {
    expect(paceMinor(32_599_900, { days: 31, today: 16 })).toBe(63_162_306);
    const compact = (minor: number) => `₹${(minor / 10_000_000).toFixed(1)}L`;
    expect(chartLabels({ earnedMinor: 32_599_900, paceMinor: 63_162_306, foundMinor: 13_000_000 }, compact)).toEqual({ today: "Today ₹3.3L", pace: "On pace for ₹6.3L", found: "+₹1.3L found" });
    expect(chartLabels({ earnedMinor: 1, paceMinor: 2, foundMinor: 0 }, compact).found).toBeNull();
  });
});

describe("Where the money is", () => {
  const input = (deals: DealDto[]) => ({ threads: [], deals, ledger: [], now: NOW, timeZone: TZ, taxPercent: 18 });
  it("agrees with the Deals home on owed and late", () => {
    const figures = stripFigures(input([tealeaf(), expo()]));
    expect(figures.owed).toMatchObject({ minor: 13_688_000, lateMinor: 7_080_000, lateBrand: "TeaLeaf", nextDue: null });
    expect(figures.inTalks.count).toBe(0);
  });
  it("names the next due payment once nothing is late", () => {
    const figures = stripFigures(input([expo()]));
    expect(figures.owed.lateMinor).toBe(0);
    expect(figures.owed.nextDue).toMatchObject({ brand: "Pune Run Expo" });
    expect(figures.owed.nextDue!.at.slice(0, 10)).toBe("2026-12-29");
  });
});

describe("This week's rows", () => {
  const rows = weekRows({ deals: [expo(), founders(), tealeaf({ stage: "cancelled" })], followUps: [{ id: "a", name: "PeakFuel", drafted: true }, { id: "b", name: "Urban Loom", drafted: true }], now: NOW, timeZone: TZ, locale: "en-IN", money, flags });
  it("is one row per piece, in day order, with today's late to-do and follow-ups first", () => {
    expect(rows.map((row) => row.title)).toEqual(["Send the session outline", "Follow up: PeakFuel, Urban Loom", "Reel 1 results due", "Session", "Reel 2 goes live", "Review link closes"]);
    expect(rows[0]).toMatchObject({ kind: "late_todo", detail: "The Founders Circle · you said Tue 15", chip: { words: "1 day late", tone: "waiting" } });
    expect(rows[1]!.detail).toBe("A nudge is drafted for each");
  });
  it("words a go-live with its approval and a session with its stage", () => {
    expect(rows[2]).toMatchObject({ kind: "results", detail: "Pune Run Expo", chip: { words: "Live" } });
    expect(rows[3]).toMatchObject({ kind: "session", detail: "10 am · The Founders Circle", chip: { words: "To make" } });
    expect(rows[4]).toMatchObject({ kind: "live", detail: "6 pm · Pune Run Expo", chip: { words: "Not approved", tone: "review" } });
  });
  it("shows the review link closing and the money due, with Looks paid when Docky matched a payment", () => {
    const later = weekRows({ deals: [expo()], followUps: [], now: NOW + 4 * DAY, timeZone: TZ, locale: "en-IN", money, flags, looksPaid: new Set(["bal"]) });
    expect(later.find((row) => row.kind === "review_closes")).toMatchObject({ title: "Review link closes", detail: "Reel 2 · Pune Run Expo", chip: { words: "Round 2", tone: "review" } });
    const due = weekRows({ deals: [expo()], followUps: [], now: Date.parse("2026-12-26T10:00:00Z"), timeZone: TZ, locale: "en-IN", money, flags, looksPaid: new Set(["bal"]) }).find((row) => row.kind === "money_due");
    expect(due).toMatchObject({ title: "₹66,080 due", detail: "Balance · Pune Run Expo", chip: { words: "Looks paid", tone: "docky" } });
  });
  it("never shows a gifted or cancelled deal's money", () => {
    const none = weekRows({ deals: [tealeaf({ stage: "cancelled" }), { ...expo(), amountMinor: 0 }], followUps: [], now: Date.parse("2026-12-26T10:00:00Z"), timeZone: TZ, locale: "en-IN", money, flags });
    expect(none.some((row) => row.kind === "money_due")).toBe(false);
  });
});
