import { describe, expect, it } from "vitest";
import { dealMoneyFact, type DealDto } from "@dealdock/core";
import { NOW, TZ, ctx, expo, invoice, ist, piece } from "./expo-fixture";
import { agreedWords, askAboutTerms, contactNameOf, dateChipWords, inDaysWords, moneyHeadline, moneyLineWords, nextPostWords, openTerms, partArrivedWords, pieceFacts, pieceFactsWords, weekdayDateTime } from "../src/lib/deal-words";

describe("date chips", () => {
  it("say before, by, on and how late", () => {
    expect(dateChipWords(ist("2026-12-19", "18:00"), NOW, TZ, "before")).toBe("before Sat 19");
    expect(dateChipWords(ist("2026-12-18"), NOW, TZ, "by")).toBe("by Fri 18");
    expect(dateChipWords(ist("2026-12-21"), NOW, TZ, "on")).toBe("on Mon 21");
    expect(dateChipWords(ist("2026-12-12"), NOW, TZ, "late")).toBe("4 days late");
    expect(dateChipWords(ist("2026-12-15"), NOW, TZ, "late")).toBe("1 day late");
    expect(dateChipWords(ist("2026-12-16", "08:00"), NOW, TZ, "late")).toBe("late today");
    expect(inDaysWords(ist("2026-12-19", "18:00"), NOW, TZ)).toBe("in 3 days");
    expect(weekdayDateTime(ist("2026-12-19", "18:00"), "en-IN", TZ)).toBe("Sat 19 Dec, 6 pm");
    // A day picked without a time is kept as noon: no time is shown that nobody chose.
    expect(weekdayDateTime(ist("2026-12-19", "12:00"), "en-IN", TZ)).toBe("Sat 19 Dec");
    expect(weekdayDateTime(ist("2026-12-19", "00:00"), "en-IN", TZ)).toBe("Sat 19 Dec, 12 am");
  });
});

describe("a piece's facts line", () => {
  it("lists the contract deadline, the revisions with none agreed in amber, and the collab", () => {
    const deal = expo();
    const reel2 = deal.terms.deliverables.find((item) => item.id === "reel2")!;
    expect(pieceFactsWords(reel2, deal, TZ, NOW)).toEqual(["Contract deadline Mon 21 Dec", "1 revision used · none agreed", "Collab post with @punerunexpo"]);
    expect(pieceFacts(reel2, deal, TZ, NOW).map((fact) => fact.tone)).toEqual(["neutral", "waiting", "neutral"]);
  });
  it("counts rounds against what was agreed", () => {
    const base = expo();
    const reel2 = base.terms.deliverables.find((item) => item.id === "reel2")!;
    const agreed = (n: number, used: number) => ({ ...base, terms: { ...base.terms, revisionsIncluded: n } }) as DealDto;
    expect(pieceFactsWords({ ...reel2, revisionsUsed: 1 }, agreed(2, 1), TZ, NOW)).toContain("1 of 2 revisions used");
    expect(pieceFactsWords({ ...reel2, revisionsUsed: 2 }, agreed(2, 2), TZ, NOW)).toContain("Round 3 of 2 agreed");
    expect(pieceFacts({ ...reel2, revisionsUsed: 2 }, agreed(2, 2), TZ, NOW).find((fact) => fact.text.startsWith("Round 3"))?.tone).toBe("waiting");
    const unlimited = { ...base, terms: { ...base.terms, revisionsUnlimited: true, revisionsIncluded: null } } as DealDto;
    expect(pieceFactsWords({ ...reel2, revisionsUsed: 5 }, unlimited, TZ, NOW)).toContain("5 revisions used · no limit");
  });
  it("calls out a draft that is late, and says nothing about revisions on a story", () => {
    const deal = expo();
    const story = piece({ id: "s1", label: "Story 1", draftDueAt: ist("2026-12-15"), revisionsUsed: 1 });
    expect(pieceFactsWords(story, deal, TZ, NOW)).toEqual(["Collab post with @punerunexpo", "Draft 1 day late"]);
  });
});

describe("the money line", () => {
  const line = (deal: DealDto, now = NOW) => moneyLineWords(dealMoneyFact(deal, now, 18), deal, { ...ctx, now });
  const head = (deal: DealDto, now = NOW) => moneyHeadline(dealMoneyFact(deal, now, 18), { ...ctx, now });

  it("says an advance paid, the balance owed and its due day (A3, A4)", () => {
    const deal = expo();
    expect(head(deal)).toEqual({ amountMinor: 2_832_000, text: "₹28,320", of: "paid of ₹94,400" });
    expect(line(deal)).toBe("₹66,080 owed · due Tue 29 Dec");
    const noBalance = expo({ invoices: [expo().invoices![0]!] });
    expect(line(noBalance)).toBe("Balance ₹66,080 after the reels");
  });
  it("turns amber words on when late (A6), and says what is still owed after a part (A7)", () => {
    const late = Date.parse("2026-12-31T04:30:00Z");
    expect(line(expo(), late)).toBe("₹66,080 · 2 days late");
    const part = expo({ invoices: [expo().invoices![0]!, invoice({ ...expo().invoices![1]!, paidGrossMinor: 3_000_000, payments: [{ id: "p2", paidAt: ist("2026-12-15"), receivedMinor: 3_000_000, tdsMinor: 0, revenueMinor: 2_542_372, ledgerEntryId: "l2" }] })] });
    expect(head(part).text).toBe("₹58,320");
    expect(line(part)).toBe("₹36,080 still owed · was due Tue 29 Dec");
    expect(partArrivedWords(part.invoices![1]!, ctx)).toBe("₹30,000 of the balance arrived.");
  });
  it("says what reached you with TDS held once paid (A8)", () => {
    const paid = expo({
      stage: "paid", paidAt: ist("2026-12-20"), receivedMinor: 8_640_000, tdsMinor: 800_000,
      invoices: [expo().invoices![0]!, invoice({ ...expo().invoices![1]!, status: "paid", paidAt: ist("2026-12-20"), receivedMinor: 6_048_000, tdsMinor: 560_000 })],
    });
    expect(head(paid)).toMatchObject({ text: "₹94,400", of: "paid in full" });
    expect(line(paid)).toBe("₹86,400 reached you · ₹8,000 TDS held");
  });
  it("says nothing invoiced yet (A1), a no-fee deal (A10) and a cancelled one (A9)", () => {
    const fresh = expo({ stage: "agreed", invoices: [], paidMinor: 0 });
    expect(line(fresh)).toBe("Advance ₹28,320 not invoiced yet");
    // With invoices off, the words never mention one.
    expect(moneyLineWords(dealMoneyFact(fresh, NOW, 18), fresh, { ...ctx, invoices: false })).toBe("Advance ₹28,320 not paid yet");
    expect(head(fresh)).toEqual({ amountMinor: 0, text: "₹0", of: "paid of ₹94,400" });
    const gifted = expo({ stage: "agreed", amountMinor: 0, invoices: [], paidMinor: 0 });
    expect(head(gifted).text).toBe("No fee");
    expect(line(gifted)).toBe("Gifted or barter · nothing to invoice");
    const cancelled = expo({ stage: "cancelled", invoices: [expo().invoices![0]!, invoice({ ...expo().invoices![1]!, status: "void", voidedAt: ist("2026-12-15") })] });
    expect(head(cancelled)).toEqual({ amountMinor: 2_832_000, text: "₹28,320", of: "paid · kept" });
    expect(line(cancelled)).toBe("₹66,080 voided · DM-2026-27-003");
    // Its invoice kept open: still owed, and late once its day passes.
    const kept = expo({ stage: "cancelled" });
    expect(head(kept)).toEqual({ amountMinor: 2_832_000, text: "₹28,320", of: "paid of ₹94,400" });
    expect(line(kept)).toBe("₹66,080 still owed on DM-2026-27-003 · due Tue 29 Dec");
    expect(line(kept, Date.parse("2026-12-31T04:30:00Z"))).toBe("₹66,080 still owed on DM-2026-27-003 · 2 days late");
  });
});

describe("what was agreed", () => {
  it("lists the five terms and the three that are not agreed", () => {
    const deal = expo();
    const words = agreedWords(deal, ctx, 18);
    expect(words).toMatchObject({ fee: "₹80,000 + 18% GST", payment: "30% advance, rest in 15 days", pieces: "Stage session, Reel 1, Reel 2", results: "7 days after each post", postAs: "Collab with @punerunexpo", extras: [] });
    expect(openTerms(deal.terms)).toEqual(["usage", "exclusivity", "revisions"]);
  });
  it("moves an agreed term up into the row and takes it out of the open ones", () => {
    const base = expo();
    const deal = { ...base, terms: { ...base.terms, usage: "Ads too", usageEndsAt: ist("2027-03-19"), exclusivity: "No race events", exclusivityEndsAt: ist("2027-01-18"), revisionsIncluded: 2 } } as DealDto;
    expect(agreedWords(deal, ctx, 18).extras).toEqual([
      { id: "usage", label: "Usage rights", value: "Ads too · ends Fri 19 Mar" },
      { id: "exclusivity", label: "Exclusivity", value: "No race events until Mon 18 Jan" },
      { id: "revisions", label: "Revisions", value: "2 rounds per reel" },
    ]);
    expect(openTerms(deal.terms)).toEqual([]);
  });
  it("writes one question for every open term, to copy and send yourself", () => {
    const deal = expo({ title: "Pune Run Expo race-day kit" });
    expect(askAboutTerms(["usage", "exclusivity", "revisions"], deal, "Riya")).toBe(
      "Hi Riya! Before Reel 2 goes live, could we confirm three things?\n1. Will you run the reels as ads, and for how long?\n2. Should I skip other race events for a while? If so, how long?\n3. How many rounds of changes per reel?\nThanks!",
    );
    expect(askAboutTerms(["revisions"], deal, null)).toContain("one thing");
    expect(askAboutTerms([], deal, "Riya")).toBe("");
  });
  it("takes the contact's first name from a typed name, else the brand's last answer", () => {
    const deal = expo();
    expect(contactNameOf(deal)).toBe("Riya");
    expect(contactNameOf({ ...deal, terms: { ...deal.terms, contactName: "Meera K" } })).toBe("Meera K");
    expect(contactNameOf({ ...deal, reviews: [] })).toBeNull();
  });
});

import { nextUp } from "@dealdock/core";
import { nextUpRows, nextUpSummary } from "../src/lib/next-up-rows";
import { labelKind, pieceResultsText, pieceStateWords, piecesSummary } from "../src/lib/deal-words";

describe("pieces in a sentence", () => {
  it("says each piece's stage in the guide's words, the ones that need you first", () => {
    const sentences = piecesSummary(expo(), NOW, { timeZone: TZ });
    expect(sentences.map((sentence) => `${sentence.name} ${sentence.rest}`)).toEqual([
      "Reel 2 is with Riya for round 2.",
      "Reel 1 is live, with results due Friday.",
      "The stage session is done.",
    ]);
  });

  it("agrees with a plural piece: “The 2 stories are live”", () => {
    const deal = expo({ reviews: [], terms: { ...expo().terms, deliverables: [piece({ id: "st", label: "2 stories", format: "story", status: "posted", postedAt: ist("2026-12-15") })] } });
    expect(piecesSummary(deal, NOW, { timeZone: TZ }).map((sentence) => `${sentence.name} ${sentence.rest}`)).toEqual(["The 2 stories are live, with results due Tuesday."]);
  });

  it("on a cancelled deal, a piece that hadn't gone live was dropped and asks nothing (08 · A8)", () => {
    const deal = expo({ stage: "cancelled" });
    expect(nextPostWords(expo(), NOW, { timeZone: TZ })?.pieceId).toBe("reel2");
    expect(nextPostWords(deal, NOW, { timeZone: TZ })).toBeNull();
    const words = Object.fromEntries(deal.terms.deliverables.map((item) => [item.label, pieceStateWords(deal, item, NOW, { timeZone: TZ }).text]));
    expect(words["Reel 2"]).toBe("Dropped · deal cancelled");
    expect(words["Reel 1"]).toMatch(/^Live/);
    expect(piecesSummary(deal, NOW, { timeZone: TZ }).map((sentence) => `${sentence.name} ${sentence.rest}`)).toContain("Reel 2 was dropped when the deal was cancelled.");
  });
});

describe("a piece's kind from its label", () => {
  it("reads stories as stories, not as a session", () => {
    expect(labelKind("2 stories")).toBe("story");
    expect(labelKind("Story")).toBe("story");
    expect(labelKind("Reel 1 · Stage highlights")).toBe("reel");
    expect(labelKind("Stage session")).toBe("");
  });
});

describe("the line under Next up", () => {
  it("counts the to-dos and says what the first one decides", () => {
    const deal = expo();
    const rows = nextUpRows(deal, nextUp(deal, NOW, { invoices: true, brandReview: true }), { ...ctx, taxPercent: 18, locale: "en-IN" });
    expect(nextUpSummary(deal, rows, { timeZone: TZ })).toBe("Two things for you on this deal. The first one decides whether Reel 2 can go live on Saturday.");
  });
});

describe("the results message for one piece", () => {
  it("greets the contact, gives the link and the numbers, and is only text to copy", () => {
    const deal = expo();
    const reel1 = deal.terms.deliverables.find((item) => item.id === "reel1")!;
    const text = pieceResultsText(deal, { ...reel1, postUrl: "https://www.instagram.com/reel/abc/", metrics: { views: 48_200, reach: 31_400, likes: null, comments: null, shares: null, saves: null }, metricsAt: ist("2026-12-16") }, { timeZone: TZ });
    expect(text).toContain("Hi Riya! Here are the results for Reel 1");
    expect(text).toContain("https://www.instagram.com/reel/abc/");
    expect(text).toContain("48,200 views");
  });
});

import { invoiceRowWords, markPaidCheck, totalsLine } from "../src/lib/deal-words";

describe("invoice rows in nine states", () => {
  const deal = expo();
  const bal = (patch: Partial<ReturnType<typeof invoice>>) => invoice({ id: "bal", kind: "balance", number: "DM-2026-27-003", issuedAt: ist("2026-12-14"), dueAt: ist("2026-12-29"), subtotalMinor: 5_600_000, taxMinor: 1_008_000, totalMinor: 6_608_000, ...patch });
  const words = (patch: Partial<ReturnType<typeof invoice>>, looksPaid = false, now = NOW) => invoiceRowWords(bal(patch), deal, { ...ctx, now }, looksPaid);
  it("issued, not due: the date is the news", () => {
    const row = words({});
    expect([row.title, row.sub, row.line, row.chip, row.nudge]).toEqual(["Balance · 70%", "DM-2026-27-003 · issued Mon 14 Dec", "Due Tue 29 Dec · in 13 days", null, null]);
  });
  it("due in three days or less: neutral, with a nudge", () => {
    const row = words({}, false, Date.parse(ist("2026-12-27")));
    expect(row.state).toBe("soon");
    expect(row.line).toBe("Due Tue 29 Dec · in 2 days");
    expect(row.nudge).toBe("Draft a nudge");
    expect(row.chip).toBeNull();
  });
  it("late: an amber chip and a reminder to draft", () => {
    const row = words({}, false, Date.parse(ist("2026-12-31")));
    expect([row.state, row.sub, row.chip, row.nudge]).toEqual(["late", "DM-2026-27-003 · was due Tue 29 Dec", { text: "2 days late", tone: "waiting" }, "Draft a reminder"]);
  });
  it("Docky thinks it's paid: an orange chip, the figures untouched", () => {
    const row = words({}, true);
    expect([row.state, row.line, row.chip]).toEqual(["looks_paid", "Due Tue 29 Dec", { text: "Looks paid · check Docky", tone: "docky" }]);
  });
  it("part paid: what's left is the news", () => {
    const row = words({ paidGrossMinor: 3_000_000, payments: [{ id: "p", paidAt: ist("2026-12-31"), receivedMinor: 3_000_000, tdsMinor: null, revenueMinor: 2_542_373, ledgerEntryId: "l" }] }, false, Date.parse(ist("2026-12-31", "20:00")));
    expect([row.state, row.sub, row.line]).toEqual(["part_paid", "DM-2026-27-003 · ₹30,000 arrived Thu 31 Dec", "₹36,080 still owed"]);
  });
  it("paid, with and without TDS held", () => {
    const paid = words({ status: "paid", paidAt: ist("2027-01-04"), receivedMinor: 6_048_000, tdsMinor: 560_000, paidGrossMinor: 6_608_000 });
    expect([paid.state, paid.chip, paid.note]).toEqual(["paid", { text: "Paid Mon 4 Jan", tone: "money" }, "₹60,480 arrived · ₹5,600 TDS"]);
    const plain = words({ status: "paid", paidAt: ist("2026-12-01"), receivedMinor: 6_608_000, tdsMinor: null, paidGrossMinor: 6_608_000 });
    expect(plain.note).toBeNull();
  });
  it("void: struck through, kept for the record", () => {
    const row = words({ status: "void", voidedAt: ist("2026-12-16") });
    expect([row.state, row.sub, row.chip, row.struck]).toEqual(["void", "DM-2026-27-003 · voided Wed 16 Dec", { text: "Void", tone: "neutral" }, true]);
  });
  it("remembers a reminder the creator marked", () => {
    expect(words({ lastRemindedAt: ist("2026-12-18") }).note).toBe("Reminded Fri 18");
  });
});

describe("the totals line", () => {
  it("shows the deal with GST, the TDS held, what reached the bank and the revenue as fee only", () => {
    const deal = expo();
    const fact = dealMoneyFact(deal, NOW, 18);
    expect(totalsLine(deal, fact, ctx, 18)!.map((cell) => `${cell.label}: ${cell.minor} (${cell.sub})`)).toEqual([
      "Deal: 9440000 (₹80,000 fee + ₹14,400 GST)",
      "TDS they held: 240000 (10% · claim it when you file)",
      "Reached your bank: 2592000 (Tue 1 Dec)",
      "Counted as revenue: 2400000 (December · fee only)",
    ]);
  });
  it("says the day and the month a deal paid without an invoice was paid, and the TDS rate that was held", () => {
    const deal = expo({ stage: "paid", invoices: [], amountMinor: 5_000_000, paidMinor: 5_000_000, paidAt: ist("2026-11-28"), receivedMinor: 4_900_000, tdsMinor: 100_000 });
    expect(totalsLine(deal, dealMoneyFact(deal, NOW, 0), ctx, 0)!.map((cell) => cell.sub)).toEqual(["No GST: you're not registered", "2% · claim it when you file", "Sat 28 Nov", "November · fee only"]);
  });
  it("is left out until something is paid", () => {
    const deal = expo({ paidMinor: 0, invoices: [] });
    expect(totalsLine(deal, dealMoneyFact(deal, NOW, 18), ctx, 18)).toBeNull();
  });
});

describe("Mark paid maths", () => {
  const open = { totalMinor: 6_608_000, paidGrossMinor: 0 };
  it("matches when what arrived plus the TDS is the whole invoice", () => {
    expect(markPaidCheck(open, 6_048_000, 560_000, ctx)).toEqual({ kind: "match", text: "₹60,480 + ₹5,600 TDS = ₹66,080, the whole invoice", remainingMinor: 6_608_000 });
  });
  it("is short when less arrived, and says by how much", () => {
    expect(markPaidCheck(open, 3_000_000, 0, ctx)).toEqual({ kind: "short", text: "₹30,000 arrived. ₹36,080 is still owed", shortMinor: 3_608_000, remainingMinor: 6_608_000 });
  });
  it("measures against what is still owed after a part payment", () => {
    expect(markPaidCheck({ totalMinor: 6_608_000, paidGrossMinor: 3_000_000 }, 3_608_000, null, ctx)).toMatchObject({ kind: "match", text: "₹36,080, the rest of the invoice" });
  });
  it("warns when more than the invoice asks, and stays quiet with nothing typed", () => {
    expect(markPaidCheck(open, 7_000_000, null, ctx)).toMatchObject({ kind: "over", overMinor: 392_000 });
    expect(markPaidCheck(open, null, null, ctx)).toEqual({ kind: "empty" });
  });
});

import { reminderText } from "../src/lib/deal-words";

describe("the reminder to copy", () => {
  const deal = expo();
  const open = { number: "DM-2026-27-003", totalMinor: 6_608_000, paidGrossMinor: 0, dueAt: ist("2026-12-30") };
  it("is gentle and names the invoice, the amount owed and the due date", () => {
    const text = reminderText(deal, open, "gentle", ctx);
    expect(text).toContain("DM-2026-27-003");
    expect(text).toContain("₹66,080");
    expect(text).toContain("is due on");
    expect(text).not.toMatch(/never|DealDock/i);
  });
  it("turns firm and past tense once the due date has passed, with the days late", () => {
    const text = reminderText(deal, { ...open, dueAt: ist("2026-12-01") }, "firm", ctx);
    expect(text).toContain("was due on");
    expect(text).toMatch(/is now \d+ days late/);
  });
  it("asks only for what is still owed after a part payment", () => {
    expect(reminderText(deal, { ...open, paidGrossMinor: 3_000_000 }, "gentle", ctx)).toContain("₹36,080");
  });
});

import { exclusivityKind } from "../src/lib/deal-words";

describe("asking about what's open", () => {
  it("counts one, two and three open terms in the opening line", () => {
    const deal = expo();
    expect(askAboutTerms(["usage"], deal, "Riya")).toMatch(/could we confirm one thing\?\n1\. Will you run the reels as ads/);
    expect(askAboutTerms(["usage", "revisions"], deal, "Riya")).toMatch(/could we confirm two things\?\n1\. .*\n2\. How many rounds of changes per reel\?\nThanks!$/);
    expect(askAboutTerms(["usage", "exclusivity", "revisions"], deal, "Riya")).toContain("three things");
  });
  it("talks about race events for a run, and brand work for anything else", () => {
    expect(exclusivityKind(expo())).toBe("race events");
    expect(exclusivityKind(expo({ title: "Glow serum launch", counterpartyName: "Glowlab" }))).toBe("brand work");
    expect(askAboutTerms(["exclusivity"], expo({ title: "Glow serum launch", counterpartyName: "Glowlab" }), null)).toContain("skip other brand work");
  });
});
