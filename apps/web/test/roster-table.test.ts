import { describe, expect, it } from "vitest";
import type { DealDto } from "@dealdock/core";
import { rosterLines, sortRoster } from "../src/lib/roster-table";
import type { DemoThread, RosterRow } from "../src/lib/types";

const NOW = Date.parse("2026-12-14T09:00:00.000Z");
const row = (igAccountId: string, handle: string, patch: Partial<RosterRow> = {}): RosterRow => ({ igAccountId, handle, status: "active", mtdRecoveredMinor: 0, unreadHighPriority: 0, reviewQueueSize: 0, ...patch });
const thread = (igAccountId: string, low: number) => ({ id: `t-${igAccountId}-${low}`, igAccountId, routedTo: "inbox", state: "open", unreplied: true, topLabel: "brand_deal", estValueMinMinor: low, estValueMaxMinor: low * 2 }) as unknown as DemoThread;
const deal = (igAccountId: string, amountMinor: number) => ({ id: `d-${igAccountId}`, igAccountId, stage: "invoiced", amountMinor, receivedMinor: null, tdsMinor: null, dueAt: null, invoices: [], terms: { deliverables: [{ id: "a", label: "1 reel", done: false, dueAt: "2026-12-16T00:00:00.000Z" }] } }) as unknown as DealDto;

describe("All creators' table", () => {
  const rows = [row("a", "diya.moves", { mtdRecoveredMinor: 300 }), row("b", "rohan.cooks", { status: "token_expired", mtdRecoveredMinor: 900 }), row("c", "ira.wanders")];
  const lines = rosterLines(rows, [thread("a", 5_000_000), thread("a", 1_000_000), thread("c", 2_000_000)], [deal("b", 7_000_000)], NOW, true);

  it("puts each creator's possible, owed, due and earned money on one line", () => {
    expect(lines.find((line) => line.handle === "diya.moves")).toMatchObject({ possibleMinor: 6_000_000, owedMinor: 0, dueThisWeek: 0, earnedMinor: 300, connected: true });
    expect(lines.find((line) => line.handle === "rohan.cooks")).toMatchObject({ owedMinor: 7_000_000, dueThisWeek: 1, connected: false });
    expect(rosterLines(rows, [], [], NOW, false)[0]!.dueThisWeek).toBeNull();
  });

  it("sorts biggest first, or by handle", () => {
    expect(sortRoster(lines, "possible").map((line) => line.handle)).toEqual(["diya.moves", "ira.wanders", "rohan.cooks"]);
    expect(sortRoster(lines, "owed").map((line) => line.handle)).toEqual(["rohan.cooks", "diya.moves", "ira.wanders"]);
    expect(sortRoster(lines, "earned").map((line) => line.handle)).toEqual(["rohan.cooks", "diya.moves", "ira.wanders"]);
    expect(sortRoster(lines, "handle").map((line) => line.handle)).toEqual(["diya.moves", "ira.wanders", "rohan.cooks"]);
  });
});
