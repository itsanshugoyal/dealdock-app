import { dueWithin, isDealOpen, owedTotals, type DealDto } from "@dealdock/core";
import { needsYou, waitingLowMinor } from "./format";
import type { DemoThread, RosterRow } from "./types";

/** One creator's line in All creators' table. */
export interface RosterLine {
  igAccountId: string;
  handle: string;
  connected: boolean;
  /** At least this much in money conversations waiting on a reply. */
  possibleMinor: number;
  needReply: number;
  toCheck: number;
  owedMinor: number;
  overdueMinor: number;
  /** Deliverables due in the next 7 days; null while the Deals workspace is off. */
  dueThisWeek: number | null;
  earnedMinor: number;
}

export const ROSTER_SORTS = ["possible", "owed", "due", "earned", "handle"] as const;
export type RosterSort = (typeof ROSTER_SORTS)[number];

export function rosterLines(rows: readonly RosterRow[], threads: readonly DemoThread[], deals: readonly DealDto[], now: number, dealsWorkspace: boolean): RosterLine[] {
  return rows.map((row) => {
    const mine = threads.filter((thread) => thread.igAccountId === row.igAccountId && needsYou(thread));
    const theirDeals = deals.filter((deal) => deal.igAccountId === row.igAccountId);
    const owed = owedTotals(theirDeals.filter(isDealOpen), now);
    return {
      igAccountId: row.igAccountId,
      handle: row.handle,
      connected: row.status === "active",
      possibleMinor: waitingLowMinor(mine),
      needReply: row.unreadHighPriority,
      toCheck: row.reviewQueueSize,
      owedMinor: owed.owedMinor,
      overdueMinor: owed.overdueMinor,
      dueThisWeek: dealsWorkspace ? dueWithin(theirDeals, now, 7).length : null,
      earnedMinor: row.mtdRecoveredMinor,
    };
  });
}

/** Biggest first for money and counts; A to Z for handles. Ties keep the handle order. */
export function sortRoster(lines: readonly RosterLine[], by: RosterSort): RosterLine[] {
  const value = (line: RosterLine): number => by === "possible" ? line.possibleMinor : by === "owed" ? line.owedMinor : by === "due" ? line.dueThisWeek ?? 0 : by === "earned" ? line.earnedMinor : 0;
  return [...lines].sort((a, b) => (by === "handle" ? 0 : value(b) - value(a)) || a.handle.localeCompare(b.handle));
}
