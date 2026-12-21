import { describe, expect, it } from "vitest";
import { calendarMonth, calendarWeek, filterCounts, monthOf, shiftMonth, weekStart } from "../src/lib/deals-calendar";
import { dealEvents } from "../src/lib/deals-home";
import { NOW, TZ, expo } from "./expo-fixture";

const money = (minor: number) => `₹${(minor / 100).toLocaleString("en-IN")}`;
const events = dealEvents([expo()], { now: NOW, timeZone: TZ, money, flags: { invoices: true, brandReview: true } });

describe("the calendar's month", () => {
  it("is whole Monday-first weeks around December 2026", () => {
    const cells = calendarMonth(events, "2026-12", TZ, NOW);
    expect(cells).toHaveLength(35);
    expect(cells[0]!.day).toBe("2026-11-30");
    expect(cells[0]!.inMonth).toBe(false);
    expect(cells[34]!.day).toBe("2027-01-03");
    expect(cells.filter((cell) => cell.today).map((cell) => cell.day)).toEqual(["2026-12-16"]);
  });

  it("puts each date on the day it falls in the creator's time zone", () => {
    const cells = calendarMonth(events, "2026-12", TZ, NOW);
    const on = (day: string) => cells.find((cell) => cell.day === day)!.events.map((event) => event.label);
    expect(on("2026-12-19")).toContain("Reel 2 goes live");
    expect(on("2026-12-21")).toContain("Reel 2 deadline");
    expect(on("2026-12-11")).toContain("Reel 1 went live");
    expect(on("2026-12-14")).toContain("Invoice ₹66,080 sent");
  });

  it("leaves out the filters that are off", () => {
    const only = calendarMonth(events, "2026-12", TZ, NOW, new Set(["money"]));
    expect(only.flatMap((cell) => cell.events).every((event) => event.category === "money")).toBe(true);
    expect(only.flatMap((cell) => cell.events).length).toBeGreaterThan(0);
  });

  it("counts each filter for the month shown", () => {
    const counts = filterCounts(events, "2026-12", TZ);
    expect(counts.money).toBeGreaterThanOrEqual(2);
    expect(counts.brand).toBeGreaterThanOrEqual(3);
    expect(Object.values(filterCounts(events, "2027-06", TZ)).every((count) => count === 0)).toBe(true);
  });

  it("moves between months and weeks", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(monthOf(NOW, TZ)).toBe("2026-12");
    expect(weekStart("2026-12-19")).toBe("2026-12-14");
    expect(calendarWeek(events, "2026-12-19", TZ, NOW).map((cell) => cell.day)).toEqual(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
  });
});
