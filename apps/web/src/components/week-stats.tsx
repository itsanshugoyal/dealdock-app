"use client";

import Link from "next/link";
import { Gauge, Waves } from "lucide-react";
import { useInsights } from "../lib/use-demo";
import { Stat } from "./kit";
import { cx } from "./ui/cx";

/** This week's pace: median first reply and how often drafts went out with light edits. */
export function WeekStats({ className }: { className?: string }) {
  const insights = useInsights(6);
  const speed = insights.data?.speed;
  const voice = insights.data?.voice;
  return (
    <section aria-labelledby="week-title" className={cx("rounded-[22px] bg-surface p-5 shadow-card md:p-6", className)}>
      <h2 id="week-title" className="text-heading text-ink">This week</h2>
      <div className="mt-4 grid grid-cols-2 gap-4">
        <div className="flex gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-info-tint text-info"><Gauge aria-hidden size={20} /></span>
          <Stat label="Median first reply">{speed?.medianFirstReplyMinutes != null ? formatMinutes(speed.medianFirstReplyMinutes) : "—"}</Stat>
        </div>
        {/* The voice stat opens Your voice, where the same figure is explained week by week. */}
        <Link href="/voice" className="dd-press -m-2 flex gap-3 rounded-2xl p-2 hover:bg-inset">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand"><Waves aria-hidden size={20} /></span>
          <Stat label="Drafts sent with light edits">{voice?.voiceMatchPct != null ? `${Math.round(voice.voiceMatchPct)}%` : "—"}</Stat>
        </Link>
      </div>
      {(speed?.prevMedianFirstReplyMinutes != null && speed?.medianFirstReplyMinutes != null) && (
        <p className="mt-4 rounded-2xl bg-inset px-4 py-3 text-label text-ink-2">
          {speed.medianFirstReplyMinutes === speed.prevMedianFirstReplyMinutes
            ? <>Your median first reply time is unchanged from last week.</>
            : speed.medianFirstReplyMinutes < speed.prevMedianFirstReplyMinutes
              ? <>You&apos;re replying <b className="font-semibold text-ink">{formatMinutes(speed.prevMedianFirstReplyMinutes - speed.medianFirstReplyMinutes)} faster</b> than last week.</>
              : <>Replies are <b className="font-semibold text-ink">{formatMinutes(speed.medianFirstReplyMinutes - speed.prevMedianFirstReplyMinutes)} slower</b> than last week.</>}
        </p>
      )}
    </section>
  );
}

function formatMinutes(minutes: number): string {
  const value = Math.max(0, Math.round(minutes));
  if (value < 60) return `${value}m`;
  const h = Math.floor(value / 60);
  const m = value % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}
