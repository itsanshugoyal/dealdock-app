"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { editRatio, type AuditRow } from "@dealdock/core";
import { ChevronDown, ChevronRight, ScrollText } from "lucide-react";
import { atHandle, dayKey, dayLabel, formatTime } from "../../lib/format";
import { whoFrom } from "../../lib/deals";
import { useMinuteClock } from "../../lib/keyboard";
import { appStore, useApp, useAudit } from "../../lib/use-demo";
import { brandDid, describeAudit, type ActivityKind } from "../../components/activity-words";
import { LargeTitle, Logo } from "../../components/kit";
import { cx } from "../../components/ui/cx";
import { EmptyState, ErrorState, Skeleton } from "../../components/ui/feedback";
import { Select } from "../../components/ui/field";
import { Chip } from "../../components/ui/selection";
import { Avatar } from "../../components/ui/sender";

const FILTERS: Array<{ value: ActivityKind | "all"; label: string }> = [
  { value: "all", label: "Everything" },
  { value: "reply", label: "Replies" },
  { value: "sale", label: "Sales & deals" },
  { value: "sorting", label: "Sorting" },
  { value: "studio", label: "Voice & offers" },
  { value: "settings", label: "Settings & team" },
];

/** Share of the draft that changed (core editRatio, the measure behind voice match); at least 1% when anything changed. */
function changedPct(row: AuditRow): number | null {
  if (row.editDistance === null || !row.originalDraft || !row.finalText) return null;
  if (row.originalDraft === row.finalText) return 0;
  return Math.max(1, Math.round(editRatio(row.originalDraft, row.finalText) * 100));
}

/** Activity: who sent what and changed what. Creators see everything done on their account. */
export default function ActivityPage() {
  const audit = useAudit(200);
  const { money, timezone } = useApp();
  const now = useMinuteClock();
  const locale = money.locale ?? "en-IN";
  const [filter, setFilter] = useState<ActivityKind | "all">("all");
  const [actor, setActor] = useState("");
  const rows = useMemo(() => audit.data ?? [], [audit.data]);
  const actors = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of rows) if (row.actor) map.set(row.actor.seatId, row.actor.name ?? "Someone on your team");
    return [...map.entries()];
  }, [rows]);
  const visible = rows.filter((row) => (filter === "all" || describeAudit(row).kind === filter) && (!actor || row.actor?.seatId === actor));

  const days: Array<{ key: string; label: string; rows: AuditRow[] }> = [];
  for (const row of visible) {
    const at = Date.parse(row.at);
    const key = dayKey(at, timezone);
    const last = days[days.length - 1];
    if (last?.key === key) last.rows.push(row);
    else days.push({ key, label: dayLabel(at, now, locale, timezone), rows: [row] });
  }

  return (
    <div className="mx-auto w-full max-w-[var(--dd-page-w)] pb-16 *:max-w-[900px]">
      <LargeTitle eyebrow="Settings" title="Activity" subtitle="Every reply that went out and who approved it, plus every change to sales, voice and settings." />
      <div className="px-4 md:px-8">
        <div>
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="-mx-1 flex min-w-0 flex-wrap gap-2 px-1 pb-1" role="group" aria-label="Show">
            {FILTERS.map((item) => <Chip key={item.value} pressed={filter === item.value} onClick={() => setFilter(item.value)}>{item.label}</Chip>)}
          </div>
          {actors.length > 1 && (
            <Select label="Person" hideLabel value={actor} onChange={(event) => setActor(event.target.value)} className="w-full shrink-0 md:w-44">
              <option value="">Everyone</option>
              {actors.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </Select>
          )}
        </div>

        </div>

        <div className="mt-6">
          {audit.status === "error" && !audit.data ? (
            <ErrorState thing="activity" reason={audit.error} onRetry={() => void appStore.loadAudit(200)} />
          ) : !audit.data ? (
            <div className="flex flex-col gap-3">{[0, 1, 2, 3].map((key) => <Skeleton key={key} className="h-[72px] rounded-card" />)}</div>
          ) : visible.length === 0 ? (
            <EmptyState
              icon={ScrollText}
              title={rows.length ? "Nothing matches" : "No activity yet"}
              description={rows.length ? "Try another filter." : "Replies, sales and changes show up here as they happen."}
              action={rows.length > 0 ? <button type="button" onClick={() => { setFilter("all"); setActor(""); }} className="dd-press min-h-11 rounded-full bg-inset px-4 text-label font-semibold text-ink hover:bg-fill focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info">Clear filters</button> : undefined}
            />
          ) : (
            // One log: each day a quiet band inside the same card, not a card of its own.
            <div className="overflow-hidden rounded-card bg-surface shadow-card">
              {days.map((day, dayIndex) => (
                <section key={day.key} aria-label={day.label}>
                  <div className={cx("flex items-baseline justify-between gap-3 bg-[color-mix(in_oklab,var(--dd-inset)_55%,var(--dd-surface))] px-4 py-2 md:px-5", dayIndex > 0 && "border-t border-hairline")}>
                    <h2 className="text-label font-semibold text-ink">{day.label}</h2>
                    <span className="text-caption text-ink-3">{day.rows.length} {day.rows.length === 1 ? "event" : "events"}</span>
                  </div>
                  <ol className="border-t border-hairline">
                    {day.rows.map((row, index) => <ActivityRow key={row.id} row={row} first={index === 0} locale={locale} timezone={timezone} />)}
                  </ol>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ActivityRow({ row, first, locale, timezone }: { row: AuditRow; first: boolean; locale: string; timezone: string }) {
  const [open, setOpen] = useState(false);
  const { text } = describeAudit(row);
  const name = row.actor?.name ?? (row.actor ? "Someone on your team" : "DealDock");
  // A deal agreed outside DealDock has no conversation, and may be with a name rather than a handle.
  const handle = row.handle ? <bdi className="font-semibold text-ink">{whoFrom(row.handle, row.threadId !== null)}</bdi> : null;
  // An edit distance per row is real work; measure once, not on every expand.
  const pct = useMemo(() => (row.action === "message.sent" ? changedPct(row) : null), [row]);
  const canCompare = row.action === "message.sent" && row.originalDraft && row.finalText && row.originalDraft !== row.finalText;

  return (
    <li className={cx("px-4 py-3 md:px-5", !first && "border-t border-hairline")}>
      <div className="flex items-start gap-3">
        {row.actor ? <Avatar handle={row.actor.name ?? row.actor.seatId} name={row.actor.name} size={32} /> : <Logo size={32} variant="tile" />}
        <div className="min-w-0 flex-1">
          {/* One line: who did what, with the time on the right like a message list. */}
          <div className="flex items-baseline gap-3">
            <p className="min-w-0 flex-1 text-[15px] leading-5 text-ink-2">
              {brandDid(row) ? <>{handle ?? <span className="font-semibold text-ink">A brand</span>} {text(null)}</> : <><span className="font-semibold text-ink">{name}</span> {text(handle)}</>}
            </p>
            <time dateTime={row.at} className="shrink-0 text-caption tabular-nums text-ink-3">{formatTime(row.at, locale, timezone)}</time>
          </div>
          {row.action === "message.sent" && (
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1 text-caption text-ink-3">
              <span>
                {pct === null ? "Written by hand" : pct === 0 ? "Sent exactly as drafted" : `Changed ${pct}% of the draft`}
                {row.asVoice && " · as a voice note"}
                {row.actor?.role && row.actor.role !== "creator" && ` · approved by a ${row.actor.role}`}
              </span>
              {canCompare && (
                <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="dd-hit inline-flex min-h-11 items-center gap-0.5 rounded-full px-1.5 font-semibold text-brand md:min-h-7 hover:bg-brand-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info">
                  {open ? "Hide changes" : "See what changed"}
                  <ChevronDown aria-hidden size={14} className={cx("motion-safe:transition-transform", open && "rotate-180")} />
                </button>
              )}
            </p>
          )}
          {open && canCompare && (
            <div className="dd-rise mt-3 grid gap-2 sm:grid-cols-2">
              <div className="rounded-2xl bg-inset p-3">
                <p className="text-micro uppercase text-ink-3">Draft</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-[14px] leading-5 text-ink-2">{row.originalDraft}</p>
              </div>
              <div className="rounded-2xl bg-brand-tint p-3">
                <p className="text-micro uppercase text-brand">Sent</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-[14px] leading-5 text-ink">{row.finalText}</p>
              </div>
            </div>
          )}
        </div>
        {/* Rows without a conversation keep the same right edge, so times line up. */}
        {row.threadId ? (
          <Link href={`/thread/${row.threadId}`} aria-label={row.handle ? `Open conversation with ${atHandle(row.handle)}` : "Open conversation"} className="dd-press dd-hit -my-1 -mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-inset hover:text-ink">
            <ChevronRight aria-hidden size={18} />
          </Link>
        ) : <span aria-hidden className="-mr-2 w-9 shrink-0" />}
      </div>
    </li>
  );
}
