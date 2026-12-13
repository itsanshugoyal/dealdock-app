"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, BellRing, ChevronRight, Clock, Inbox, MessageSquareText, PlugZap, ScanSearch, X } from "lucide-react";
import type { BriefItem, TodayMood } from "../lib/docky-brief";
import { useMediaQuery } from "../lib/keyboard";
import type { SetupStep } from "../lib/setup-checklist";
import { Docky } from "./docky";
import { buttonClasses } from "./ui/button-classes";
import { cx } from "./ui/cx";
import { MoneyValue } from "./ui/money-value";

const TILE: Record<BriefItem["tone"], string> = {
  alert: "bg-danger-tint text-danger",
  money: "bg-money-tint text-recovered",
  waiting: "bg-waiting-tint text-waiting",
  review: "bg-review-tint text-review",
  neutral: "bg-inset text-ink-2",
};

function briefIcon(item: BriefItem) {
  switch (item.id) {
    case "reconnect": return PlugZap;
    case "reply": return item.tone === "alert" ? Clock : MessageSquareText;
    case "overdue": return BellRing;
    case "check": return ScanSearch;
    default: return Inbox;
  }
}

/** Waves once on the first visit of the day (kept in this browser), never with reduced motion. */
function useDailyWave(ready: boolean): boolean {
  const [waving, setWaving] = useState(false);
  useEffect(() => {
    if (!ready || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const today = new Date().toDateString();
    try {
      if (localStorage.getItem("dd-docky-hello") === today) return;
      localStorage.setItem("dd-docky-hello", today);
    } catch { return; }
    setWaving(true);
    // No cleanup: a Strict Mode re-run finds today's mark and must not leave him waving.
    window.setTimeout(() => setWaving(false), 2600);
  }, [ready]);
  return waving;
}

/**
 * The top of Today (DESIGN §4): Docky, the greeting, one sentence on where
 * things stand, then at most three things to do, each with its own button.
 * The one Docky moment on the page.
 */
export function TodayBriefing({ eyebrow, title, summary, items, mood, accessory, loading = false }: {
  eyebrow: ReactNode;
  title: ReactNode;
  summary: ReactNode;
  items: BriefItem[];
  /** From todayMood() in lib/docky-brief.ts. */
  mood: TodayMood;
  accessory?: ReactNode;
  loading?: boolean;
}) {
  const calm = items.length === 1 && items[0]!.id === "calm";
  // A small hop each time the list gets shorter: something on it was done.
  const open = calm ? 0 : items.length;
  const [seen, setSeen] = useState(open);
  const [hops, setHops] = useState(0);
  if (open !== seen) {
    setSeen(open);
    if (open < seen && !loading) setHops(hops + 1);
  }
  const waving = useDailyWave(!loading);
  const desk = useMediaQuery("(min-width: 640px) and (pointer: fine)");
  // Concerned, he looks down toward the row that needs fixing instead of frowning; otherwise he watches the pointer on desks.
  const concerned = mood === "concerned";
  const look: [number, number] | undefined = concerned ? [0.5, -0.75] : undefined;
  return (
    <section aria-labelledby="today-title" className="dd-briefing relative overflow-hidden rounded-[28px] bg-surface shadow-card">
      <div className="flex items-center gap-4 px-5 pb-4 pt-5 md:gap-6 md:px-7 md:pb-5 md:pt-6">
        <span className="hidden shrink-0 sm:block"><Docky mood={mood} size={92} wave={waving} look={look} follow={desk && !concerned && !waving} hopKey={hops} /></span>
        <span className="-ml-1 shrink-0 self-start sm:hidden"><Docky mood={mood} size={56} still look={look} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-3">{eyebrow}</p>
          <h1 id="today-title" className="mt-1 break-words text-display text-ink md:text-display-xl">{title}</h1>
          <p className="mt-1.5 max-w-[60ch] text-body text-ink-2">{summary}</p>
        </div>
        {accessory && <div className="shrink-0 self-start">{accessory}</div>}
      </div>
      {!loading && !calm && (
        <ol aria-label="Docky's brief" className="border-t border-hairline">
          {items.map((item, index) => <BriefRow key={item.id} item={item} first={index === 0} />)}
        </ol>
      )}
    </section>
  );
}

function BriefRow({ item, first }: { item: BriefItem; first: boolean }) {
  const Icon = briefIcon(item);
  const hasEstimate = item.estimate && (item.estimate.minMinor ?? item.estimate.maxMinor) !== null;
  return (
    <li className={cx(!first && "border-t border-hairline")}>
      <Link href={item.href} className="dd-row-press group flex min-h-[68px] items-center gap-3 px-5 py-3 hover:bg-[color-mix(in_oklab,var(--dd-inset)_55%,transparent)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-info md:gap-4 md:px-7">
        <span className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px]", TILE[item.tone])}><Icon aria-hidden size={19} strokeWidth={2.1} /></span>
        <span className="min-w-0 flex-1">
          <span className={cx("block text-[15px] font-semibold leading-5", item.tone === "alert" && item.id === "reconnect" ? "text-danger" : "text-ink")}>{item.title}</span>
          <span className="mt-0.5 block text-[13px] leading-[18px] text-ink-3">
            {item.detail}
            {hasEstimate && <> · could be worth <MoneyValue minor={(item.estimate!.minMinor ?? item.estimate!.maxMinor)!} maxMinor={item.estimate!.maxMinor} className="font-semibold text-ink-2" /></>}
            {item.amountMinor ? <> · <MoneyValue minor={item.amountMinor} className="font-semibold text-ink-2" /> owed</> : null}
          </span>
        </span>
        <span aria-hidden className="hidden shrink-0 sm:block"><span className={buttonClasses({ variant: item.id === "reply" ? "primary" : "secondary", size: "sm" })}>{item.cta}</span></span>
        <ChevronRight aria-hidden size={18} className="shrink-0 text-ink-3 sm:hidden" />
      </Link>
    </li>
  );
}

/**
 * First steps, until they are done or hidden (a UI preference, never data).
 * Only what is left is listed; done steps fold into the count.
 */
export function SetupCard({ steps, onHide, className }: { steps: SetupStep[]; onHide: () => void; className?: string }) {
  // Optional steps are listed but never counted: "6 of 6 done" can still offer one.
  const needed = steps.filter((step) => !step.optional);
  const done = needed.filter((step) => step.done).length;
  const left = steps.filter((step) => !step.done);
  const allNeeded = done === needed.length;
  return (
    <section aria-labelledby="setup-title" className={cx("overflow-hidden rounded-[22px] bg-surface shadow-card", className)}>
      <div className="flex items-center gap-3 px-4 pb-3 pt-4">
        <SetupMeter done={done} total={needed.length} />
        <div className="min-w-0 flex-1">
          <h2 id="setup-title" className="text-heading text-ink">{allNeeded ? "You're set up" : "Finish setting up"}</h2>
          <p className="text-caption text-ink-3">{allNeeded ? "One more, if you like" : `${done} of ${needed.length} done`}</p>
        </div>
        <button type="button" onClick={onHide} aria-label="Hide setup steps" className="dd-press dd-hit -mr-1 flex h-8 w-8 items-center justify-center rounded-full text-ink-3 hover:bg-inset focus-visible:outline-2 focus-visible:outline-info"><X aria-hidden size={16} /></button>
      </div>
      <ul className="border-t border-hairline">
        {left.map((step, index) => (
          <li key={step.id} className={cx(index > 0 && "border-t border-hairline")}>
            <Link href={step.href} className="dd-row-press flex min-h-12 items-center gap-3 px-4 py-2.5 hover:bg-[color-mix(in_oklab,var(--dd-inset)_55%,transparent)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-info">
              <span aria-hidden className="h-5 w-5 shrink-0 rounded-full border-2 border-separator" />
              <span className="min-w-0 flex-1 text-[15px] text-ink">{step.label}</span>
              {step.optional && <span className="shrink-0 text-caption text-ink-3">Optional</span>}
              <ArrowRight aria-hidden size={16} className="shrink-0 text-ink-3" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SetupMeter({ done, total }: { done: number; total: number }) {
  const size = 40, stroke = 4, radius = (size - stroke) / 2, circumference = 2 * Math.PI * radius;
  return (
    <span role="img" aria-label={`${done} of ${total} setup steps done`} className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center">
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} className="fill-none stroke-fill" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={radius} className="fill-none stroke-brand" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - done / total)} />
      </svg>
      <span aria-hidden className="absolute text-[12px] font-semibold text-ink">{done}/{total}</span>
    </span>
  );
}

/** One row in a shortcut card on Today's side: an icon tile, a line, a quieter line. */
export function ShortcutRow({ href, icon, tone, title, detail, first = false }: {
  href: string;
  icon: ReactNode;
  tone: "review" | "info" | "waiting" | "neutral";
  title: ReactNode;
  detail: ReactNode;
  first?: boolean;
}) {
  const tile = { review: "bg-review-tint text-review", info: "bg-info-tint text-info", waiting: "bg-waiting-tint text-waiting", neutral: "bg-inset text-ink-2" }[tone];
  return (
    <li className={cx(!first && "border-t border-hairline")}>
      <Link href={href} className="dd-row-press flex items-center gap-3 px-4 py-3 hover:bg-[color-mix(in_oklab,var(--dd-inset)_55%,transparent)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-info">
        <span className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px]", tile)}>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-5 text-ink">{title}</span>
          <span className="block text-[13px] leading-[18px] text-ink-3">{detail}</span>
        </span>
        <ChevronRight aria-hidden size={18} className="shrink-0 text-ink-3" />
      </Link>
    </li>
  );
}
