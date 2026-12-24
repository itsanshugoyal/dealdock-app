"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ChevronRight, Handshake, Hourglass, MessagesSquare, TrendingUp } from "lucide-react";
import { formatMoney } from "./ui/money-value";
import { useMoneyContext } from "../lib/use-demo";
import { chartMax, goalOutlook, monthDelta, type MonthSeries, type StripFigures } from "../lib/today-money";
import { formatDate, pluralize } from "../lib/format";
import { HeroCard } from "./kit";
import { cx } from "./ui/cx";
import { Skeleton } from "./ui/feedback";
import { MoneyCounter, MoneyValue } from "./ui/money-value";

/** The element's size, once it has one; follows resizes. */
function useSize<T extends HTMLElement>(): [RefObject<T | null>, number, number] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setSize({ width: el.clientWidth, height: el.clientHeight });
    const observer = new ResizeObserver(([entry]) => setSize({ width: Math.round(entry!.contentRect.width), height: Math.round(entry!.contentRect.height) }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size.width, size.height];
}

/**
 * Today's money card (14 Dec audit §4d): the one dark money surface on the
 * page. Earned this month in emerald with the change against last month,
 * the month as a cumulative line with the goal, the pace to month end and a
 * dashed marker for what Docky found today, then the goal ring and what
 * confirming today's finds would do.
 */
export function MoneyCard({ month, monthShort, lastMonthShort, earnedMinor, sales, team, series, goal, lastMonthMinor, foundMinor, loading, stale = false, className }: {
  month: string;
  monthShort: string;
  lastMonthShort: string;
  /** Null while loading. */
  earnedMinor: number | null;
  sales: number;
  team: boolean;
  series: MonthSeries | null;
  goal: { goalMinor: number | null; pct: number | null; projectedMinor: number | null } | null;
  lastMonthMinor: number | null;
  foundMinor: number;
  loading: boolean;
  /** A refresh failed: keep the last total, hide only the chart and say so (sheet 02 · C3). */
  stale?: boolean;
  className?: string;
}) {
  const { money, locale } = useMoneyContext();
  const compact = (minor: number) => formatMoney(minor, null, "compact", money);
  const delta = earnedMinor !== null ? monthDelta(earnedMinor, lastMonthMinor) : null;
  const goalMinor = goal?.goalMinor ?? null;
  const outlook = earnedMinor !== null ? goalOutlook({ earnedMinor, goalMinor, foundMinor }) : null;
  const pct = goalMinor && earnedMinor !== null ? (earnedMinor / goalMinor) * 100 : null;
  return (
    <HeroCard aria-labelledby="money-title" className={cx("flex min-w-0 flex-col px-5 pt-5 md:px-[22px]", className)}>
      <div className="flex items-center gap-3">
        <h2 id="money-title" className="text-label font-medium text-on-hero/65">Earned in {month}</h2>
        <Link href="/ledger" className="dd-press dd-hit ml-auto inline-flex items-center gap-0.5 rounded-md text-label font-semibold text-on-hero/75 hover:text-on-hero">Revenue<ChevronRight aria-hidden size={15} /></Link>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        {earnedMinor === null
          ? <Skeleton className="h-10 w-48 opacity-20" />
          : <MoneyCounter countId="today-mtd" data-testid="mtd-recovered" minor={earnedMinor} mode="exact" className="text-[34px] font-bold leading-[40px] tracking-[-0.035em] text-hero-money md:text-[36px]" />}
        {delta?.kind === "up" && <span className="inline-flex h-6 items-center gap-1 rounded-full bg-hero-money/15 px-2 text-caption font-semibold text-hero-money"><TrendingUp aria-hidden size={12} />{delta.pct}% vs {lastMonthShort}</span>}
        {delta?.kind === "behind" && <span className="inline-flex h-6 items-center rounded-full bg-on-hero/10 px-2 text-caption font-semibold text-on-hero/75">{lastMonthShort}: {compact(delta.lastMinor)}</span>}
      </div>
      <p className="mt-0.5 text-caption text-on-hero/60">{earnedMinor === 0 && sales === 0 ? "No payments yet this month" : <>{sales} {pluralize(sales, "sale")} {team ? "your team" : "you"} confirmed</>}</p>
      <div className="mb-3 mt-4 flex min-h-[172px] flex-1 flex-col">
        {stale ? <p className="flex flex-1 items-center justify-center text-center text-label text-on-hero/65">I couldn&apos;t refresh this chart just now. The total is from your last look.</p> : loading || !series ? <Skeleton className="h-[172px] w-full opacity-10" /> : series.earnedMinor === 0 && foundMinor === 0 ? (
          // Sheet 05 · A5: no chart until there's a point to draw.
          <p className="flex flex-1 items-center justify-center rounded-xl bg-on-hero/[0.04] px-4 text-center text-label text-on-hero/60">Your first payment starts the line</p>
        ) : (
          <MonthChart series={series} monthShort={monthShort} goalMinor={goalMinor} projectedMinor={goal?.projectedMinor ?? null} foundMinor={foundMinor} format={compact} locale={locale} />
        )}
      </div>
      <div className="mt-auto flex items-center gap-3 border-t border-on-hero/10 pb-4 pt-3 text-label text-on-hero/70">
        {goalMinor && pct !== null ? (
          <>
            <GoalRing pct={pct} />
            <p className="min-w-0">
              {earnedMinor !== null && earnedMinor >= goalMinor
                ? <><b className="font-semibold text-on-hero">{compact(earnedMinor - goalMinor)}</b> past your <b className="font-semibold text-on-hero">{compact(goalMinor)}</b> goal</>
                : <>of your <b className="font-semibold text-on-hero">{compact(goalMinor)}</b> goal{goal?.projectedMinor ? <> · on pace for <b className="font-semibold text-on-hero">{compact(goal.projectedMinor)}</b></> : null}</>}
              <br />
              {outlook?.kind === "pass" ? <>Confirm today&apos;s finds and you pass it: <b className="font-semibold text-hero-money">{compact(outlook.totalMinor)}</b></>
                : outlook?.kind === "toGo" ? <><b className="font-semibold text-on-hero">{compact(outlook.toGoMinor)}</b> to go{series && series.days > series.today ? <> in {series.days - series.today} {pluralize(series.days - series.today, "day")}</> : null}</>
                : <>Goal reached{series ? <> on {goalReachedOn(series, goalMinor, monthShort, locale)}</> : null}</>}
            </p>
          </>
        ) : earnedMinor !== null ? (
          <p className="min-w-0">
            No monthly goal yet
            <br />
            <Link href="/settings#goal" className="dd-press font-semibold text-on-hero hover:text-hero-money">Set a monthly goal<ChevronRight aria-hidden size={15} className="ml-0.5 inline align-[-3px]" /></Link>
          </p>
        ) : <Skeleton className="h-9 w-56 opacity-10" />}
      </div>
    </HeroCard>
  );
}

/** "14 Dec": the day the running total first reached the goal. */
function goalReachedOn(series: MonthSeries, goalMinor: number, monthShort: string, locale: string): string {
  const index = series.cumulative.findIndex((value) => value >= goalMinor);
  return `${(index >= 0 ? index + 1 : series.today).toLocaleString(locale)} ${monthShort}`;
}

function GoalRing({ pct }: { pct: number }) {
  const size = 44, stroke = 4.5, radius = (size - stroke) / 2, circumference = 2 * Math.PI * radius;
  const shown = Math.max(0, Math.min(100, pct));
  return (
    <span role="img" aria-label={`${Math.floor(pct)}% of your monthly goal`} className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center">
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} className="fill-none stroke-on-hero/10" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={radius} className="fill-none stroke-hero-money" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - shown / 100)} />
      </svg>
      <span aria-hidden className="absolute text-[11px] font-bold tabular-nums text-on-hero">{Math.floor(pct)}%</span>
    </span>
  );
}

/** The chart fills what the card gives it, between these heights, so no gap opens under it beside a tall Tonight. */
const CHART_MIN = 150, CHART_MAX = 210;

/** Cumulative earnings this month as a step line, with the goal, the pace to month end, today and what Docky found. */
function MonthChart({ series, monthShort, goalMinor, projectedMinor, foundMinor, format, locale }: {
  series: MonthSeries;
  monthShort: string;
  goalMinor: number | null;
  projectedMinor: number | null;
  foundMinor: number;
  format: (minor: number) => string;
  locale: string;
}) {
  const [ref, w, box] = useSize<HTMLDivElement>();
  const { days, today, cumulative, earnedMinor } = series;
  const projection = projectedMinor !== null && projectedMinor > earnedMinor && today < days ? projectedMinor : null;
  const max = chartMax([earnedMinor, goalMinor, projection, earnedMinor + foundMinor]);
  const h = Math.min(CHART_MAX, Math.max(CHART_MIN, box - 22));
  const x = (day: number) => (days > 1 ? ((day - 1) / (days - 1)) * w : 0);
  const y = (minor: number) => h - (minor / max) * h;
  let path = `M0 ${y(0)}`;
  let previous = 0;
  cumulative.forEach((value, index) => {
    if (value !== previous) path += ` L${x(index + 1)} ${y(previous)} L${x(index + 1)} ${y(value)}`;
    previous = value;
  });
  const tx = x(today), ty = y(earnedMinor);
  path += ` L${tx} ${ty}`;
  const area = `${path} L${tx} ${h} L0 ${h} Z`;
  const ticks = [...new Set([1, 8, 15, 22, days])];
  const todayText = `Today ${format(earnedMinor)}`;
  const foundText = `+${format(foundMinor)} found`;
  const pill = (text: string) => 16 + text.length * 6.6;
  const found = foundMinor > 0 ? y(earnedMinor + foundMinor) : null;
  const todayW = pill(todayText);
  const foundW = pill(foundText);
  // The Today label sits left of the point when the found marker rises from it, else above it; never on the dates below.
  // The found chip sits right of its bar; left of it when that would cover "On pace for" or leave the chart.
  const paceText = projection ? `On pace for ${format(projection)}` : "";
  const paceLeft = projection ? x(days) - paceText.length * 6.2 : w;
  // Late in the month on a phone the label reaches back past today: it goes under the line there, clear of the found bar.
  const paceUnder = projection !== null && found !== null && paceLeft < tx + 8 && y(projection) - 12 > found - 8;
  const paceY = !projection ? 0 : paceUnder ? Math.min(h - 6, ty + 27) : y(projection) - 12;
  // Above the point, the Today label would also cover "On pace for" when the two are close: then it goes left of the point, and further left if the line is that flat.
  const covers = (left: number, top: number) => projection !== null && left + todayW > paceLeft - 6 && top < paceY + 4 && top + 26 > paceY - 12;
  const above = { left: Math.max(0, Math.min(w - todayW, tx - todayW / 2)), top: Math.max(0, ty - 40) };
  const beside = { left: Math.max(0, tx - todayW - 10), top: Math.min(ty - 13, h - 30) };
  const useBeside = found !== null || covers(above.left, above.top);
  const todayY = useBeside ? beside.top : above.top;
  const todayX = !useBeside ? above.left : found === null && covers(beside.left, beside.top) ? Math.max(0, paceLeft - 8 - todayW) : beside.left;
  const foundTop = found !== null ? Math.max(0, found - 12) : 0;
  const hitsPace = projection !== null && tx + 10 + foundW > paceLeft - 6 && Math.abs(paceY - 5 - (foundTop + 11)) < 24;
  const foundLeft = found !== null && (tx + 10 + foundW > w || hitsPace);
  const foundX = found === null ? 0 : foundLeft ? Math.max(0, tx - foundW - 10) : tx + 10;
  const foundY = foundLeft && foundTop + 22 > todayY - 4 ? Math.max(0, todayY - 26) : foundTop;
  const summary = [
    `${format(earnedMinor)} earned by ${today} ${monthShort}`,
    goalMinor ? `goal ${format(goalMinor)}` : null,
    projection ? `on pace for ${format(projection)}` : null,
    foundMinor > 0 ? `${format(foundMinor)} found today, waiting for you to confirm` : null,
  ].filter(Boolean).join(", ");
  return (
    <div ref={ref} className="relative min-h-[172px] w-full flex-1">
      {w > 0 && (
        <svg role="img" aria-label={`${summary}.`} width={w} height={h + 22} className="absolute inset-x-0 bottom-0 block overflow-visible">
          <defs>
            <linearGradient id="today-earned" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--dd-hero-money)" stopOpacity="0.3" />
              <stop offset="1" stopColor="var(--dd-hero-money)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1={0} x2={w} y1={h * f} y2={h * f} className="stroke-on-hero/[0.07]" />)}
          {goalMinor ? (
            <>
              <line x1={0} x2={w} y1={y(goalMinor)} y2={y(goalMinor)} className="stroke-on-hero/40" strokeWidth={1.2} />
              <text x={4} y={y(goalMinor) - 7} fontSize={11} fontWeight={600} className="fill-on-hero/70">Goal {format(goalMinor)}</text>
            </>
          ) : null}
          <path d={area} fill="url(#today-earned)" />
          <path d={path} fill="none" className="stroke-hero-money" strokeWidth={2.2} strokeLinejoin="round" />
          {projection && (
            <>
              <path d={`M${tx} ${ty} L${x(days)} ${y(projection)}`} fill="none" className="stroke-hero-money" strokeWidth={2} strokeLinecap="round" opacity={0.7} />
              <circle cx={x(days)} cy={y(projection)} r={3.5} className="fill-hero stroke-hero-money" strokeWidth={2} />
              <text x={x(days)} y={paceY} textAnchor="end" fontSize={11} fontWeight={600} className="fill-on-hero/70">{paceText}</text>
            </>
          )}
          <line x1={tx} x2={tx} y1={ty} y2={h} className="stroke-hero-money" opacity={0.35} />
          <circle cx={tx} cy={ty} r={5} className="fill-hero-money stroke-hero" strokeWidth={2.5} />
          {found !== null && (
            <>
              <line x1={tx} x2={tx} y1={ty - 6} y2={found} className="dd-found-bar stroke-docky" strokeWidth={6} strokeLinecap="round" opacity={0.9} />
              <circle cx={tx} cy={found} r={4} fill="none" className="stroke-docky" strokeWidth={2} />
              <g transform={`translate(${foundX},${foundY})`}>
                <rect width={foundW} height={22} rx={6} className="fill-hero stroke-docky/60" />
                <text x={foundW / 2} y={15} textAnchor="middle" fontSize={11.5} fontWeight={600} className="fill-docky">{foundText}</text>
              </g>
            </>
          )}
          <g transform={`translate(${todayX},${todayY})`}>
            <rect width={todayW} height={26} rx={7} className="fill-on-hero" />
            <text x={todayW / 2} y={17} textAnchor="middle" fontSize={12} fontWeight={600} className="fill-hero">{todayText}</text>
          </g>
          {ticks.map((day) => (
            <text key={day} x={x(day)} y={h + 18} textAnchor={day === 1 ? "start" : day === days ? "end" : "middle"} fontSize={11} className="fill-on-hero/55">{`${day.toLocaleString(locale)} ${monthShort}`}</text>
          ))}
        </svg>
      )}
    </div>
  );
}

/**
 * "Where the money is" (Today guide 03, decision 1): three cells in the Deals words, each opening where
 * that money is handled: In talks, Agreed in progress, Owed to you. Late is amber, never red.
 */
export function MoneyStrip({ figures, dealsHref, owedHref, loading, locale, timeZone }: {
  figures: StripFigures;
  dealsHref: string;
  owedHref: string;
  loading: boolean;
  locale: string;
  timeZone: string;
}) {
  const { inTalks, agreed, owed } = figures;
  const nextDue = owed.nextDue ? `${formatDate(owed.nextDue.at, locale, timeZone, { weekday: "short", day: "numeric" }).replace(",", "")} · ${owed.nextDue.brand}` : null;
  return (
    <section aria-label="Where the money is" className="grid grid-cols-1 overflow-hidden rounded-card bg-surface shadow-card sm:grid-cols-3">
      <StripCell href="/inbox" tile="bg-info-tint text-info" icon={<MessagesSquare size={17} />} label="In talks" arrow
        value={loading ? <Skeleton className="h-6 w-20" /> : <><MoneyValue minor={inTalks.minor} mode="compact" kind="neutral" /><span className="text-ink-3" title="At least this much">+</span></>}
        sub={inTalks.count === 0 ? "Every one has your reply" : `${inTalks.count} ${pluralize(inTalks.count, "conversation")}`} />
      <StripCell href={dealsHref} tile="bg-review-tint text-review" icon={<Handshake size={17} />} label="Agreed, in progress" arrow
        value={loading ? <Skeleton className="h-6 w-20" /> : <MoneyValue minor={agreed.minor} mode="compact" kind="neutral" />}
        sub={agreed.count === 0 ? "No deals in progress" : <>{agreed.count} {pluralize(agreed.count, "deal")}{agreed.dueThisWeek ? <> · {agreed.dueThisWeek} due this week</> : null}</>} />
      <StripCell href={owedHref} tile="bg-waiting-tint text-waiting" icon={<Hourglass size={17} />} label="Owed to you"
        value={loading ? <Skeleton className="h-6 w-20" /> : <MoneyValue minor={owed.minor} mode="compact" kind="neutral" />}
        sub={owed.lateMinor > 0
          ? <span className="font-semibold text-waiting"><MoneyValue minor={owed.lateMinor} mode="compact" kind="neutral" className="text-waiting" /> late{owed.lateBrand ? <> · <bdi>{owed.lateBrand}</bdi></> : null}</span>
          : owed.minor === 0 ? "Nothing owed" : nextDue ? <>next due <bdi>{nextDue}</bdi></> : "Nothing late"} />
    </section>
  );
}

function StripCell({ href, tile, icon, label, value, sub, arrow = false }: { href: string; tile: string; icon: ReactNode; label: string; value: ReactNode; sub: ReactNode; arrow?: boolean }) {
  return (
    <div className="relative min-w-0 border-hairline max-sm:[&:not(:first-child)]:border-t sm:[&:not(:first-child)]:border-l">
      <Link href={href} className="dd-row-press flex h-full min-w-0 items-start gap-3 px-3.5 py-3.5 outline-none hover:bg-[color-mix(in_oklab,var(--dd-inset)_50%,transparent)] focus-visible:bg-inset focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus md:px-4">
        <span aria-hidden className={cx("flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px]", tile)}>{icon}</span>
        <span className="min-w-0">
          <span className="block text-[12.5px] font-medium leading-4 text-ink-3">{label}</span>
          <span className="mt-0.5 block text-[21px] font-[650] leading-[26px] tracking-[-0.025em] text-ink tabular-nums">{value}</span>
          <span className="mt-px block truncate text-caption text-ink-3">{sub}</span>
        </span>
      </Link>
      {arrow && <span aria-hidden className="pointer-events-none absolute -right-[11px] top-1/2 z-10 hidden h-[22px] w-[22px] -translate-y-1/2 items-center justify-center rounded-full bg-surface text-ink-3 shadow-card sm:flex"><ChevronRight size={13} /></span>}
    </div>
  );
}
