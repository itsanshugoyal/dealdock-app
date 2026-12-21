"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { BellRing, BookUser, Check, ChevronRight, Inbox, PlugZap, X } from "lucide-react";
import type { LinePart, TodayMood } from "../lib/docky-brief";
import { useMediaQuery } from "../lib/keyboard";
import { setupProgress, type SetupStep } from "../lib/setup-checklist";
import { Docky } from "./docky";
import { buttonClasses } from "./ui/button-classes";
import { cx } from "./ui/cx";

/** Waves once on the first visit of the day (kept in this browser), never with reduced motion. */
function useDailyWave(ready: boolean, everyTime: boolean): boolean {
  const [waving, setWaving] = useState(false);
  useEffect(() => {
    if (!ready || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const today = new Date().toDateString();
    try {
      if (!everyTime && localStorage.getItem("dd-docky-hello") === today) return;
      localStorage.setItem("dd-docky-hello", today);
    } catch { return; }
    setWaving(true);
    // No cleanup: a Strict Mode re-run finds today's mark and must not leave him waving.
    window.setTimeout(() => setWaving(false), 2600);
  }, [ready, everyTime]);
  return waving;
}

/** Docky's sentence: plain text with the facts that matter in bold. */
export function LineText({ parts }: { parts: readonly LinePart[] }) {
  return <>{parts.map((part, index) => (typeof part === "string" ? <span key={index}>{part}</span> : <b key={index} className="font-semibold text-ink">{part.strong}</b>))}</>;
}

/**
 * The top of Today (DESIGN §4, 14 Dec audit §4d): Docky on a warm panel, the
 * date and time, the greeting, and one sentence that leads with progress,
 * then tonight's plan and what he found. The page's actions sit on the
 * right. The one place he waves.
 */
export function TodayHero({ eyebrow, title, line, mood, actions, hopKey, loading = false, welcome = false }: {
  eyebrow: ReactNode;
  title: ReactNode;
  line: ReactNode;
  /** From todayMood() in lib/docky-brief.ts. */
  mood: TodayMood;
  actions?: ReactNode;
  /** Changes when something on tonight's plan is done: he hops once. */
  hopKey?: number;
  loading?: boolean;
  /** First run (sheet 02 · A1): he waves each time Today opens, not once a day. */
  welcome?: boolean;
}) {
  const waving = useDailyWave(!loading, welcome);
  const desk = useMediaQuery("(min-width: 640px) and (pointer: fine)");
  // Concerned, he looks down toward the plan instead of frowning; otherwise he watches the pointer on desks.
  const concerned = mood === "concerned";
  const look: [number, number] | undefined = concerned ? [0.5, -0.75] : undefined;
  return (
    <section aria-labelledby="today-title" className="dd-today-hero relative isolate overflow-hidden rounded-card shadow-card">
      {/* CSS-module classes set display, so the responsive wrappers hide him, never his own element. */}
      <span className="pointer-events-none absolute -bottom-1 left-6 hidden md:block"><Docky mood={mood} size={140} wave={waving} look={look} follow={desk && !concerned && !waving} hopKey={hopKey} /></span>
      {/* One grid, so the sentence renders once: under Docky and the title on phones, under the title beside the actions on desks. */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-3 px-4 py-4 md:min-h-[176px] md:grid-cols-1 md:content-center lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-6 md:gap-y-2 md:py-5 md:pl-[192px] md:pr-6">
        <span className="-my-1 -ml-1 md:hidden"><Docky mood={mood} size={60} still look={look} hopKey={hopKey} /></span>
        <div className="min-w-0 md:col-start-1 md:row-start-1">
          <p className="text-label font-medium text-ink-3">{eyebrow}</p>
          <h1 id="today-title" className="mt-0.5 break-words text-display text-ink md:text-display-xl">{title}</h1>
        </div>
        <p className="col-span-2 max-w-[600px] text-body text-ink-2 md:col-span-1 md:col-start-1 md:row-start-2 md:text-[15px] md:leading-6">{line}</p>
        {actions && <div className="col-span-2 flex flex-wrap gap-2 md:col-span-1 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:flex-nowrap lg:self-start [&>*]:max-md:flex-[1_1_128px]">{actions}</div>}
      </div>
    </section>
  );
}

/**
 * First steps on Today (14 Dec audit §4d), until they are done or hidden (a
 * UI preference, never data): a ring for how many needed steps are done,
 * the next one with its button, the optional ones, and finished steps as
 * quiet ticks.
 */
export function SetupCard({ steps, onHide, bigOne, nextOnly = false, className }: { steps: SetupStep[]; onHide: () => void; /** The push threshold, formatted. */ bigOne?: ReactNode; /** First run (sheet 08 · B2): the step everything else waits on, and the others named in one line. */ nextOnly?: boolean; className?: string }) {
  const { done, total, next, rest, optional, finished } = setupProgress(steps);
  const left = total - done;
  return (
    <section aria-labelledby="setup-title" className={cx("rounded-card bg-surface px-4 pb-3.5 pt-4 shadow-card", className)}>
      <div className="flex items-center gap-3">
        <SetupMeter done={done} total={total} />
        <div className="min-w-0 flex-1">
          <h2 id="setup-title" className="text-heading text-ink">{next ? "Finish setting up" : "You're set up"}</h2>
          <p className="text-caption text-ink-3">{next ? (done === 0 ? `${total === 1 ? "One step" : `${["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven"][total] ?? total} steps`} · about 5 minutes` : left === 1 ? "One step left" : `${left} steps left`) : optional.length > 0 ? "All set · one more, if you like" : "Docky has everything he needs."}</p>
        </div>
        <button type="button" onClick={onHide} aria-label="Hide setup steps" className="dd-press dd-hit -mr-1 flex h-8 w-8 items-center justify-center rounded-md text-ink-3 hover:bg-inset focus-visible:outline-2 focus-visible:outline-info"><X aria-hidden size={16} /></button>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {next && <SetupRow step={next} lead bigOne={bigOne} />}
        {!nextOnly && rest.map((step) => <SetupRow key={step.id} step={step} bigOne={bigOne} />)}
        {!nextOnly && optional.map((step) => <SetupRow key={step.id} step={step} bigOne={bigOne} />)}
      </ul>
      {nextOnly && rest.length > 0 && <p className="mt-3 text-caption text-ink-3">Then {rest.map((step) => (step.short === "Gmail" ? step.short : step.short.toLowerCase())).join(", ")}.</p>}
      {finished.length > 0 && (
        <ul aria-label="Done" className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-caption text-ink-3">
          {finished.map((step) => <li key={step.id} className="inline-flex items-center gap-1"><Check aria-hidden size={12} className="text-success" />{step.short}</li>)}
        </ul>
      )}
    </section>
  );
}

const SETUP_ICON = { instagram: PlugZap, gmail: Inbox, offers: BookUser, push: BellRing, reply: Inbox, sale: Check, about: BookUser } as const;

function SetupRow({ step, lead = false, bigOne }: { step: SetupStep; lead?: boolean; bigOne?: ReactNode }) {
  const Icon = SETUP_ICON[step.id];
  return (
    <li className={cx("flex items-center gap-2.5 rounded-xl px-3 py-2.5", lead ? "bg-inset" : "shadow-[inset_0_0_0_1px_var(--dd-hairline)]")}>
      <span aria-hidden className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", lead ? "bg-surface text-docky shadow-control" : "bg-inset text-ink-2")}><Icon size={16} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-semibold leading-[18px] text-ink">{step.label}</p>
        <p className="text-caption text-ink-3">{step.id === "push" && bigOne ? <>A push when a DM could be worth {bigOne}+</> : step.detail}</p>
      </div>
      {lead
        ? <Link href={step.href} aria-label={`${step.cta}: ${step.label}`} className={buttonClasses({ variant: "secondary", size: "sm", className: "shrink-0" })}>{step.cta}</Link>
        : <Link href={step.href} aria-label={`${step.cta}: ${step.label}`} className="dd-press dd-hit inline-flex shrink-0 items-center gap-0.5 rounded-md text-label font-semibold text-brand hover:text-brand-strong">{step.cta}<ChevronRight aria-hidden size={14} /></Link>}
    </li>
  );
}

function SetupMeter({ done, total }: { done: number; total: number }) {
  const size = 40, stroke = 4, radius = (size - stroke) / 2, circumference = 2 * Math.PI * radius;
  return (
    <span role="img" aria-label={`${done} of ${total} setup steps done`} className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center">
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} className="fill-none stroke-fill" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={radius} className="fill-none stroke-docky" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - (total ? done / total : 1))} />
      </svg>
      <span aria-hidden className="absolute text-[11px] font-bold tabular-nums text-ink">{done}/{total}</span>
    </span>
  );
}
