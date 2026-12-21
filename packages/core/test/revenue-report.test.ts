import { describe, expect, it } from "vitest";
import {
  monthCsvHeader,
  rangeCsvHeader,
  addMonths, buildRevenueReport, daysBetween, fiscalYearLabel, fiscalYearStart, fiscalYearStartMonth, isValidRange, monthsIn, presetOf, presetRange, rangeLabel,
  type ReportEntryRow,
} from "../src/revenue-report";

describe("financial years", () => {
  it("starts in April for rupees and pounds, July for Australian dollars, January elsewhere", () => {
    expect(fiscalYearStartMonth("INR")).toBe(4);
    expect(fiscalYearStartMonth("gbp")).toBe(4);
    expect(fiscalYearStartMonth("AUD")).toBe(7);
    expect(fiscalYearStartMonth("USD")).toBe(1);
  });

  it("finds the year a month falls in, across the calendar year", () => {
    expect(fiscalYearStart("2026-12", 4)).toBe("2026-04");
    expect(fiscalYearStart("2027-03", 4)).toBe("2026-04");
    expect(fiscalYearStart("2027-04", 4)).toBe("2027-04");
    expect(fiscalYearStart("2026-12", 1)).toBe("2026-01");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });

  it("gives this year, last year and this year's quarters", () => {
    expect(presetRange("this_fy", "2026-12", 4)).toEqual({ from: "2026-04", to: "2027-03" });
    expect(presetRange("last_fy", "2026-12", 4)).toEqual({ from: "2025-04", to: "2026-03" });
    expect(presetRange("q3", "2026-12", 4)).toEqual({ from: "2026-10", to: "2026-12" });
    expect(presetRange("q4", "2026-12", 4)).toEqual({ from: "2027-01", to: "2027-03" });
    expect(presetRange("q1", "2026-12", 1)).toEqual({ from: "2026-01", to: "2026-03" });
    expect(presetOf({ from: "2026-10", to: "2026-12" }, "2026-12", 4)).toBe("q3");
    expect(presetOf({ from: "2026-10", to: "2026-11" }, "2026-12", 4)).toBeNull();
  });

  it("names years and quarters the way an accountant would", () => {
    expect(fiscalYearLabel("2026-04", 4)).toBe("FY 2026–27");
    expect(fiscalYearLabel("2099-04", 4)).toBe("FY 2099–00");
    expect(fiscalYearLabel("2026-01", 1)).toBe("2026");
    expect(rangeLabel({ from: "2026-04", to: "2027-03" }, 4)).toBe("FY 2026–27");
    expect(rangeLabel({ from: "2027-01", to: "2027-03" }, 4)).toBe("Q4 · FY 2026–27");
    expect(rangeLabel({ from: "2026-05", to: "2026-07" }, 4)).toBeNull();
  });

  it("accepts one to 24 months in order, nothing else", () => {
    expect(isValidRange({ from: "2026-04", to: "2026-04" })).toBe(true);
    expect(isValidRange({ from: "2025-04", to: "2027-03" })).toBe(true);
    expect(isValidRange({ from: "2025-04", to: "2027-04" })).toBe(false);
    expect(isValidRange({ from: "2026-05", to: "2026-04" })).toBe(false);
    expect(isValidRange({ from: "2026-13", to: "2027-01" })).toBe(false);
    expect(isValidRange({ from: "2026-04" })).toBe(false);
    expect(monthsIn({ from: "2026-11", to: "2027-02" })).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });
});

describe("the revenue report", () => {
  const sale = (patch: Partial<ReportEntryRow>): ReportEntryRow => ({ month: "2026-10", handle: "punerunexpo", channel: "instagram", dealType: "brand", amountMinor: 1_000_000, tdsMinor: null, daysToPay: null, ...patch });

  it("adds up the range only, by month, type and brand, biggest brand first", () => {
    const report = buildRevenueReport({
      entries: [
        sale({ amountMinor: 2_400_000, daysToPay: 30, tdsMinor: 240_000 }),
        sale({ month: "2026-12", handle: "PuneRunExpo", amountMinor: 5_600_000, daysToPay: 40, tdsMinor: 560_000 }),
        sale({ month: "2026-11", handle: "lumen@lumenskin.in", channel: "email", amountMinor: 1_500_000 }),
        sale({ month: "2026-11", handle: "coach", channel: null, dealType: "coaching", amountMinor: 500_000 }),
        sale({ month: "2026-09", amountMinor: 9_900_000 }),
      ],
      invoices: [
        { month: "2026-10", subtotalMinor: 2_000_000, taxMinor: 360_000 },
        { month: "2026-12", subtotalMinor: 5_600_000, taxMinor: 1_008_000 },
        { month: "2027-01", subtotalMinor: 1_000_000, taxMinor: 180_000 },
      ],
    }, { from: "2026-10", to: "2026-12" }, "INR");

    expect(report).toMatchObject({ from: "2026-10", to: "2026-12", currencyCode: "INR", fiscalYearStartMonth: 4, earnedMinor: 10_000_000, saleCount: 4 });
    expect(report.byMonth).toEqual([
      { month: "2026-10", earnedMinor: 2_400_000, saleCount: 1, invoicedMinor: 2_000_000, taxChargedMinor: 360_000, tdsMinor: 240_000 },
      { month: "2026-11", earnedMinor: 2_000_000, saleCount: 2, invoicedMinor: 0, taxChargedMinor: 0, tdsMinor: 0 },
      { month: "2026-12", earnedMinor: 5_600_000, saleCount: 1, invoicedMinor: 5_600_000, taxChargedMinor: 1_008_000, tdsMinor: 560_000 },
    ]);
    expect(report.byType).toEqual({ brand: 9_500_000, coaching: 500_000 });
    expect(report.byBrand[0]).toEqual({ handle: "punerunexpo", name: null, channel: "instagram", dealType: "brand", earnedMinor: 8_000_000, saleCount: 2, avgDaysToPay: 35 });
    expect(report.byBrand.map((brand) => brand.handle)).toEqual(["punerunexpo", "lumen@lumenskin.in", "coach"]);
    expect(report.byBrand[1]!.avgDaysToPay).toBeNull();
    expect(report.tax).toEqual({ invoicedMinor: 7_600_000, taxChargedMinor: 1_368_000, invoiceCount: 2, tdsMinor: 800_000, tdsCount: 2 });
  });

  it("shows every month of an empty range", () => {
    const report = buildRevenueReport({ entries: [], invoices: [] }, { from: "2027-01", to: "2027-03" }, "USD");
    expect(report.byMonth.map((month) => month.earnedMinor)).toEqual([0, 0, 0]);
    expect(report).toMatchObject({ earnedMinor: 0, saleCount: 0, fiscalYearStartMonth: 1, byBrand: [] });
  });

  it("counts whole days to pay, never negative", () => {
    expect(daysBetween("2026-11-01T10:00:00Z", "2026-12-01T09:00:00Z")).toBe(30);
    expect(daysBetween("2026-12-02T00:00:00Z", "2026-12-01T00:00:00Z")).toBe(0);
  });
});

describe("the CSV headers", () => {
  it("name the workspace's currency in the money columns", () => {
    expect(monthCsvHeader("INR")).toBe("date,brand_or_client,creator,type,for,invoice,fee_inr,tds_inr");
    expect(monthCsvHeader("USD")).toBe("date,brand_or_client,creator,type,for,invoice,fee_usd,tds_usd");
    expect(rangeCsvHeader("INR")).toBe("date,brand_or_client,creator,type,for,invoice,fee_inr,gst_inr,invoice_total_inr,tds_inr");
  });
});
