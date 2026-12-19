import { describe, expect, it } from "vitest";
import {
  canRemindAgain,
  changePct,
  compareOwed,
  dealOwedMinor,
  defaultTab,
  filledOwedId,
  goalPct,
  owedDeals,
  owedStatus,
  owedStatusWords,
  secondTile,
  sharePcts,
  type DealDto,
  type OwedFacts,
} from "../src/index";
import { expoDeal, invoice, ist } from "./expo-fixture";

/** The demo world: Fri 18 Dec 2026, 2:20 pm IST. */
const NOW = Date.parse(ist("2026-12-18", "14:20"));
const TZ = "Asia/Kolkata";
const DAY = 86_400_000;

const expo = expoDeal({
  invoices: [
    invoice({ id: "inv-adv", kind: "advance", number: "DM-2026-27-002", status: "paid", subtotalMinor: 2_400_000, taxMinor: 432_000, totalMinor: 2_832_000, paidAt: ist("2026-12-03"), receivedMinor: 2_592_000, tdsMinor: 240_000, dueAt: ist("2026-12-03") }),
    invoice({ id: "inv-bal", kind: "balance", number: "DM-2026-27-003", status: "issued", issuedAt: ist("2026-12-16"), sentAt: ist("2026-12-16"), dueAt: ist("2026-12-31"), subtotalMinor: 5_600_000, taxMinor: 1_008_000, totalMinor: 6_608_000 }),
  ],
  dueAt: ist("2026-12-31"),
});

const tealeaf = expoDeal({
  id: "tealeaf",
  counterpartyHandle: "tealeaf",
  counterpartyName: "TeaLeaf",
  title: "Winter blend reel + 2 stories",
  amountMinor: 6_000_000,
  paidMinor: 0,
  agreedAt: ist("2026-11-24"),
  dueAt: ist("2026-12-12"),
  invoices: [invoice({ id: "inv-tea", dealId: "tealeaf", number: "DM-2026-27-001", status: "issued", issuedAt: ist("2026-12-02"), sentAt: ist("2026-12-02"), dueAt: ist("2026-12-12"), subtotalMinor: 6_000_000, taxMinor: 1_080_000, totalMinor: 7_080_000 })],
});

const founders = expoDeal({ id: "founders", counterpartyName: "The Founders Circle", stage: "agreed", amountMinor: 5_000_000, paidMinor: 0, invoices: [], dueAt: null, agreedAt: ist("2026-12-15"), invoicedAt: null });
const gifted = expoDeal({ id: "nomad", counterpartyName: "Nomad Loop", stage: "agreed", amountMinor: 0, paidMinor: 0, invoices: [], dueAt: null });

const facts = (deal: DealDto, looksPaid = false, now = NOW): OwedFacts => ({
  id: deal.id,
  status: owedStatus(deal, now, TZ, looksPaid),
  owedMinor: dealOwedMinor(deal),
  dueAt: deal.invoices?.find((item) => item.status === "issued")?.dueAt ?? deal.dueAt,
  agreedAt: deal.agreedAt,
});

describe("owedDeals", () => {
  it("lists open deals with money owed, never a gifted one", () => {
    expect(owedDeals([expo, tealeaf, founders, gifted]).map((deal) => deal.id)).toEqual(["expo", "tealeaf", "founders"]);
  });

  it("a payment in two parts: ₹35,400 of ₹70,800 leaves ₹35,400, part paid and still late; the rest closes it", () => {
    const half = { ...tealeaf.invoices![0]!, payments: [{ id: "p1", paidAt: ist("2026-12-18", "10:00"), receivedMinor: 3_540_000, tdsMinor: null, revenueMinor: 3_000_000, ledgerEntryId: "l1" }], paidGrossMinor: 3_540_000 };
    const part = { ...tealeaf, paidMinor: 3_000_000, invoices: [half] };
    expect(dealOwedMinor(part)).toBe(3_540_000);
    expect(owedStatus(part, NOW, TZ, false)).toEqual({ kind: "late", days: 6, partPaid: true });
    const paid = { ...part, stage: "paid" as const, paidMinor: 6_000_000, invoices: [{ ...half, status: "paid" as const, paidGrossMinor: 7_080_000 }] };
    expect(owedDeals([paid])).toEqual([]);
  });
});

describe("owedStatus and its words", () => {
  it("TeaLeaf is 6 days late; Pune Run Expo without Docky's find is sent, due in 13 days", () => {
    expect(owedStatusWords(owedStatus(tealeaf, NOW, TZ, false))).toBe("6 days late");
    expect(owedStatusWords(owedStatus(expo, NOW, TZ, false))).toBe("Sent · due in 13 days");
    expect(owedStatusWords(owedStatus(expo, NOW, TZ, true))).toBe("Looks paid");
    expect(owedStatusWords(owedStatus(founders, NOW, TZ, false))).toBe("Agreed");
  });

  it("an issued invoice not sent yet, a draft, and due today", () => {
    const unsent = { ...tealeaf, invoices: [{ ...tealeaf.invoices![0]!, sentAt: null, dueAt: ist("2026-12-28") }] };
    expect(owedStatusWords(owedStatus(unsent, NOW, TZ, false))).toBe("Not sent yet");
    const draft = { ...founders, invoices: [invoice({ id: "d", status: "draft", number: null, subtotalMinor: 5_000_000, taxMinor: 900_000, totalMinor: 5_900_000 })] };
    expect(owedStatusWords(owedStatus(draft, NOW, TZ, false))).toBe("Invoice draft");
    const today = { ...tealeaf, invoices: [{ ...tealeaf.invoices![0]!, dueAt: ist("2026-12-18", "23:00") }] };
    expect(owedStatus(today, NOW, TZ, false).kind).toBe("due_today");
  });
});

describe("compareOwed and filledOwedId", () => {
  it("Pune Run Expo (looks paid) → TeaLeaf (6 days late) → Founders (agreed); only Pune Run Expo is filled", () => {
    const ordered = [facts(founders), facts(tealeaf), facts(expo, true)].sort(compareOwed);
    expect(ordered.map((item) => item.id)).toEqual(["expo", "tealeaf", "founders"]);
    expect(filledOwedId(ordered)).toBe("expo");
  });

  it("two looks-paid rows: the bigger first, and it alone gets the filled button", () => {
    const zen = { ...tealeaf, id: "zen", amountMinor: 4_000_000, invoices: [{ ...tealeaf.invoices![0]!, id: "inv-zen", subtotalMinor: 4_000_000, taxMinor: 720_000, totalMinor: 4_720_000 }] };
    const ordered = [facts(zen, true), facts(expo, true)].sort(compareOwed);
    expect(ordered.map((item) => item.id)).toEqual(["expo", "zen"]);
    expect(filledOwedId(ordered)).toBe("expo");
    expect(filledOwedId([facts(tealeaf), facts(founders)])).toBeNull();
  });

  it("a sent invoice due today comes before one due tomorrow", () => {
    const at = (id: string, due: string) => ({ ...tealeaf, id, invoices: [{ ...tealeaf.invoices![0]!, id: `inv-${id}`, dueAt: due }] });
    const ordered = [facts(at("tomorrow", ist("2026-12-19"))), facts(at("today", ist("2026-12-18", "20:00")))].sort(compareOwed);
    expect(ordered.map((item) => item.id)).toEqual(["today", "tomorrow"]);
  });
});

describe("canRemindAgain", () => {
  const reminded = ist("2026-12-18", "11:00");
  it("reminded Fri 18 Dec: not on Sun 20, yes on Mon 21, in org-local days", () => {
    expect(canRemindAgain(reminded, null, Date.parse(ist("2026-12-20", "23:30")), TZ)).toBe(false);
    expect(canRemindAgain(reminded, null, Date.parse(ist("2026-12-21", "00:30")), TZ)).toBe(true);
    expect(canRemindAgain(null, null, NOW, TZ)).toBe(true);
  });

  it("a payment after the reminder makes it yes at once", () => {
    expect(canRemindAgain(reminded, ist("2026-12-18", "13:00"), NOW, TZ)).toBe(true);
    expect(canRemindAgain(reminded, ist("2026-12-17"), NOW + DAY, TZ)).toBe(false);
  });
});

describe("the band's numbers", () => {
  it("goal: rounded down, 100 only once reached", () => {
    expect(goalPct(32_599_900, 40_000_000)).toBe(81);
    expect(goalPct(38_199_900, 40_000_000)).toBe(95);
    expect(goalPct(39_999_900, 40_000_000)).toBe(99);
    expect(goalPct(40_000_000, 40_000_000)).toBe(100);
    expect(goalPct(100, null)).toBeNull();
  });

  it("change vs last month, hidden against ₹0", () => {
    expect(changePct(32_599_900, 23_699_900)).toBe(38);
    expect(changePct(19_850_000, 23_699_900)).toBe(-16);
    expect(changePct(100, 0)).toBeNull();
  });

  it("December's types read 67, 17, 14 and 2, adding up to 100", () => {
    expect(sharePcts([21_900_000, 5_400_000, 4_500_000, 799_900])).toEqual([67, 17, 14, 2]);
    expect(sharePcts([])).toEqual([]);
    expect(sharePcts([0, 0])).toEqual([0, 0]);
  });

  it("tile 2 and the first tab", () => {
    expect(secondTile({ isCurrentMonth: true, accountPicked: false })).toBe("goal");
    expect(secondTile({ isCurrentMonth: true, accountPicked: true })).toBe("share");
    expect(secondTile({ isCurrentMonth: false, accountPicked: false })).toBe("biggest");
    expect(defaultTab({ isCurrentMonth: false, owedCount: 3 })).toBe("sales");
    expect(defaultTab({ isCurrentMonth: true, owedCount: 3 })).toBe("owed");
    expect(defaultTab({ isCurrentMonth: true, owedCount: 0 })).toBe("sales");
  });
});
