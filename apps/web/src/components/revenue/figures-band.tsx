"use client";

import type { ReactNode } from "react";
import { CircleCheck, Target, TrendingDown, TrendingUp } from "lucide-react";
import { HeroCard } from "../kit";
import { cx } from "../ui/cx";
import { MoneyCounter, MoneyValue } from "../ui/money-value";
import { Skeleton } from "../ui/feedback";

/** The band's goal tile, in each of its states (03 · B). */
export type GoalTile =
  | { kind: "goal"; goalMinor: number; pct: number; pace: { kind: "on" | "behind"; minor: number; /** "₹5.6L" */ amount: string; /** "31 Dec" */ by: string } | { kind: "passed"; on: string } | { kind: "early" } }
  | { kind: "no_goal" }
  | { kind: "share"; pct: number; ofMinor: number; who: string; monthName: string }
  | { kind: "biggest"; minor: number; name: string | null; title: string | null };

export interface BandFigures {
  monthName: string;
  /** For count-up ids: the month and creator on screen. */
  scope: string;
  earnedMinor: number;
  sales: number;
  change: { pct: number; lastName: string } | null;
  firstMonth: boolean;
  lastMonth: { name: string; minor: number; sales: number } | null;
  goal: GoalTile;
  owed: { minor: number; agreedMinor: number; lateMinor: number; late: string[]; next: { day: string; name: string } | null };
  average: { minor: number; biggest: { minor: number; name: string } | null };
}

/**
 * The dark figures band (03 · A–D): Earned, the goal (or a creator's share, or
 * a past month's biggest sale), Owed to you and Average sale. Each tile is a
 * button with its full name; green is money that arrived, amber is late.
 */
export function FiguresBand({ figures, onEarned, onGoal, onOwed, onAverage, onSetGoal }: {
  figures: BandFigures | null;
  onEarned: () => void;
  onGoal: (() => void) | null;
  onOwed: () => void;
  onAverage: () => void;
  onSetGoal: (() => void) | null;
}) {
  if (!figures) {
    return (
      <HeroCard glow="money" className="grid grid-cols-2 gap-px overflow-hidden xl:grid-cols-4" aria-label="Revenue figures loading">
        {[0, 1, 2, 3].map((key) => <div key={key} className="p-5"><Skeleton className="h-4 w-28 bg-on-hero/10" /><Skeleton className="mt-3 h-9 w-40 bg-on-hero/10" /><Skeleton className="mt-3 h-4 w-48 bg-on-hero/10" /></div>)}
      </HeroCard>
    );
  }
  const f = figures;
  const scope = f.scope;
  const earnedSub = f.earnedMinor === 0
    ? f.lastMonth ? <>No sales yet this month · {f.lastMonth.name} was <MoneyValue minor={f.lastMonth.minor} mode="exact" className="font-semibold text-on-hero" /></> : "No sales yet this month"
    : f.firstMonth ? <>Your first month in DealDock · <b className="font-semibold text-on-hero">{f.sales} {f.sales === 1 ? "sale" : "sales"}</b></>
    : <>
        {f.change && f.change.pct !== 0 ? (
          <span className={cx("mr-1 inline-flex items-center gap-0.5 font-semibold", f.change.pct > 0 ? "text-hero-money" : "text-on-hero")}>
            {f.change.pct > 0 ? <TrendingUp aria-hidden size={14} /> : <TrendingDown aria-hidden size={14} />}{Math.abs(f.change.pct)}%
          </span>
        ) : null}
        {f.change ? <>{f.change.pct === 0 ? "Level with" : "vs"} {f.change.lastName} · </> : null}
        <b className="font-semibold text-on-hero">{f.sales} {f.sales === 1 ? "sale" : "sales"}</b> you confirmed
      </>;
  const goal = f.goal;
  return (
    <HeroCard glow="money" aria-label={`${f.monthName} figures`} className="grid grid-cols-2 overflow-hidden xl:grid-cols-[1.3fr_1fr_1fr_1fr] [&>*]:border-on-hero/10 max-xl:[&>*:nth-child(even)]:border-r max-xl:[&>*:nth-child(n+4)]:border-t xl:[&>*:nth-child(n+3)]:border-l">
      <Tile label={`Earned in ${f.monthName}`} onClick={onEarned} name={`Earned in ${f.monthName}: open its sales`}>
        <MoneyCounter countId={`rev-earned-${scope}`} minor={f.earnedMinor} mode="exact" className={cx("text-[26px] font-bold leading-[30px] tracking-[-0.035em] md:text-[38px] md:leading-none", f.earnedMinor > 0 ? "text-hero-money" : "text-on-hero")} />
        <Sub>{earnedSub}</Sub>
      </Tile>
      {goal.kind === "goal" ? (
        <Tile label="Monthly goal" onClick={onGoal ?? undefined} name="Monthly goal: change it">
          <span className="flex items-baseline gap-2 leading-none">
            <span className="text-[23px] font-bold leading-[30px] tracking-[-0.03em] text-on-hero md:text-[30px] md:leading-[38px]">{goal.pct}%</span>
            <span className="text-[15px] font-semibold text-on-hero/60 max-sm:hidden">of <MoneyValue minor={goal.goalMinor} mode="exact" className="text-on-hero/60" /></span>
          </span>
          <span aria-hidden className="mt-3 block h-2 w-full max-w-[240px] overflow-hidden rounded-full bg-on-hero/12">
            <span className="dd-grow-x block h-full rounded-full bg-hero-money" style={{ width: `${Math.min(100, goal.pct)}%` }} />
          </span>
          <Sub>
            {goal.pace.kind === "on" ? <>On pace for <b className="font-semibold text-on-hero">{goal.pace.amount}</b> by {goal.pace.by}</>
              : goal.pace.kind === "behind" ? <>At this pace, <b className="font-semibold text-on-hero">{goal.pace.amount}</b> by {goal.pace.by}</>
              : goal.pace.kind === "passed" ? <span className="inline-flex items-center gap-1.5"><CircleCheck aria-hidden size={14} />Passed on {goal.pace.on}</span>
              : "Pace shows after a few days of sales"}
          </Sub>
        </Tile>
      ) : goal.kind === "no_goal" ? (
        <div className="flex flex-col justify-center p-4 md:p-6">
          <p className="text-[13px] font-semibold text-on-hero/70">Monthly goal</p>
          <p className="mt-2 text-[22px] font-bold tracking-[-0.02em] text-on-hero">No goal yet</p>
          <p className="mt-1 text-[13px] text-on-hero/60">Set one to see your pace</p>
          {onSetGoal && <button type="button" onClick={onSetGoal} className="dd-press mt-3 inline-flex h-8 w-fit items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold text-on-hero shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-on-hero)_35%,transparent)] hover:bg-on-hero/10"><Target aria-hidden size={14} />Set a goal</button>}
        </div>
      ) : goal.kind === "share" ? (
        <Tile label="Of all creators" onClick={onEarned} name={`${goal.who}'s share of ${goal.monthName}`}>
          <span className="flex items-baseline gap-2 leading-none">
            <span className="text-[23px] font-bold leading-[30px] tracking-[-0.03em] text-on-hero md:text-[30px] md:leading-[38px]">{goal.pct}%</span>
            <span className="text-[15px] font-semibold text-on-hero/60 max-sm:hidden">of <MoneyValue minor={goal.ofMinor} mode="exact" className="text-on-hero/60" /></span>
          </span>
          <Sub>{goal.who}&apos;s share of {goal.monthName}</Sub>
        </Tile>
      ) : (
        <Tile label="Biggest sale" onClick={onAverage} name="Biggest sale: open the sales, biggest first">
          <MoneyValue minor={goal.minor} mode="exact" className="text-[23px] font-bold leading-[30px] tracking-[-0.03em] text-on-hero md:text-[30px] md:leading-[38px]" />
          <Sub>{goal.name ? <><b className="font-semibold text-on-hero">{goal.name}</b>{goal.title ? ` · ${goal.title}` : ""}</> : "No sales this month"}</Sub>
        </Tile>
      )}
      <Tile label={goal.kind === "biggest" ? "Owed to you today" : "Owed to you"} onClick={onOwed} name="Owed to you: open it">
        <MoneyCounter countId={`rev-owed-${scope}`} minor={f.owed.minor} mode="exact" className="text-[23px] font-bold leading-[30px] tracking-[-0.03em] text-on-hero md:text-[30px] md:leading-[38px]" />
        <Sub>
          {f.owed.minor === 0 ? f.owed.agreedMinor > 0 ? <><b className="font-semibold text-on-hero"><MoneyValue minor={f.owed.agreedMinor} mode="exact" className="text-on-hero" /></b> agreed, not asked for yet</> : "Nothing owed right now"
            : f.owed.lateMinor > 0 ? <><b className="font-semibold text-hero-waiting"><MoneyValue minor={f.owed.lateMinor} mode="exact" className="text-hero-waiting" /> late</b> · {f.owed.late.length === 1 ? f.owed.late[0] : `${f.owed.late.length} brands`}</>
            : f.owed.next ? <>Next due <b className="font-semibold text-on-hero">{f.owed.next.day}</b> · {f.owed.next.name}</> : "Nothing due yet"}
        </Sub>
      </Tile>
      <Tile label="Average sale" onClick={onAverage} name="Average sale: open the sales, biggest first">
        <MoneyValue minor={wholeRupees(f.average.minor)} mode="exact" className="text-[23px] font-bold leading-[30px] tracking-[-0.03em] text-on-hero md:text-[30px] md:leading-[38px]" />
        <Sub>
          {f.sales === 0 ? f.lastMonth && f.lastMonth.sales > 0 ? <>No sales yet · {f.lastMonth.name}: <MoneyValue minor={wholeRupees(f.lastMonth.minor / f.lastMonth.sales)} mode="exact" className="text-on-hero" /> from {f.lastMonth.sales} {f.lastMonth.sales === 1 ? "sale" : "sales"}</> : "No sales yet"
            : f.sales === 1 ? "1 sale so far"
            : goal.kind === "biggest" ? <>Of {f.sales} sales</>
            : f.average.biggest ? <>Biggest <b className="font-semibold text-on-hero"><MoneyValue minor={f.average.biggest.minor} mode="exact" className="text-on-hero" /></b> · {f.average.biggest.name}</> : null}
        </Sub>
      </Tile>
    </HeroCard>
  );
}

/** An average is shown in whole rupees: integer paise, rounded to the nearest 100. */
export function wholeRupees(minor: number): number {
  return Math.round(minor / 100) * 100;
}

/** A tile is a button; its words are its name, and `name` says where it goes. */
export function Tile({ label, name, onClick, children }: { label: string; name: string; onClick?: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick} title={name} className="dd-press group flex min-w-0 flex-col items-start p-4 text-left transition-colors duration-140 hover:bg-on-hero/[0.04] disabled:cursor-default md:px-6 md:py-5">
      <span className="text-[13px] font-semibold text-on-hero/70">{label}</span>
      <span className="mt-2.5 flex w-full min-w-0 flex-col items-start">{children}</span>
    </button>
  );
}

export function Sub({ children }: { children: ReactNode }) {
  return <span className="mt-2 block text-[12.5px] leading-[17px] text-on-hero/65 md:mt-2.5 md:text-[13px] md:leading-snug">{children}</span>;
}
