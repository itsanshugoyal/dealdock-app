"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, ChartNoAxesColumn, Flag, Link2, Mic, Send, ShieldCheck, Sparkles, IndianRupee, type LucideIcon } from "lucide-react";
import type { ComingDay, DealEvent, EventKind } from "../../lib/deals-home";
import { cx } from "../ui/cx";

export const EVENT_ICON: Record<EventKind, LucideIcon> = {
  results: ChartNoAxesColumn, live: Send, posted: Send, deadline: Flag, review_closes: Link2, money_due: IndianRupee, rights_end: ShieldCheck,
  session: Mic, shared: Send, approved: ShieldCheck, changes: Link2, paid: IndianRupee, invoiced: IndianRupee, agreed: Flag, done: Mic,
};
export const TONE_TEXT = { ink: "text-ink", brand: "text-review", money: "text-recovered", late: "text-waiting", docky: "text-docky-ink", neutral: "text-ink-2" } as const;
export const TONE_ICON_BOX = { ink: "bg-inset text-ink", brand: "bg-review-tint text-review", money: "bg-money-tint text-recovered", late: "bg-waiting-tint text-waiting", docky: "bg-docky-tint text-docky-ink", neutral: "bg-inset text-ink-2" } as const;

/** The text after a coming-up entry's label: the brand, or the weakness the entry has. */
function Aside({ event }: { event: DealEvent }) {
  if (event.kind === "live" && event.approved === false) return <span className="ml-auto shrink-0 rounded-full bg-review-tint px-2 py-0.5 text-caption font-semibold text-review">Not approved</span>;
  if (event.looksPaid) return <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-docky-tint px-2 py-0.5 text-caption font-semibold text-docky-ink"><Sparkles aria-hidden size={11} />Looks paid</span>;
  return null;
}

/**
 * Coming up (01 · D): the next fortnight's dates grouped by day, with the brand after each one. "Open the calendar"
 * switches the list below to the calendar. Dates only: nothing here changes a deal.
 */
export function ComingUp({ days, label, calendarHref, nextLine }: { days: readonly ComingDay[]; label: (day: ComingDay) => { weekday: string; date: string; long: string }; calendarHref: string; nextLine: string | null }) {
  const router = useRouter();
  const total = days.reduce((sum, day) => sum + day.entries.length, 0);
  const busiest = days.reduce<{ day: ComingDay; n: number } | null>((best, day) => (!best || day.entries.length > best.n ? { day, n: day.entries.length } : best), null);
  return (
    <section aria-labelledby="coming-heading" className="hidden min-w-0 flex-col rounded-card bg-surface shadow-card sm:flex">
      <div className="flex items-center justify-between gap-3 px-5 pt-4">
        <h2 id="coming-heading" className="text-[17px] font-semibold text-ink">Coming up</h2>
        <span className="text-label text-ink-3">Next 14 days</span>
      </div>
      {days.length === 0 ? (
        <div className="flex flex-1 flex-col items-center gap-2 px-6 py-8 text-center">
          <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl bg-inset text-ink-2"><CalendarDays size={18} /></span>
          <p className="text-[15px] font-semibold text-ink">A quiet two weeks</p>
          <p className="max-w-[34ch] text-[13.5px] text-ink-2">{nextLine ?? "No posts, reviews or payments are due in the next 14 days."}</p>
        </div>
      ) : (
        <ul className="mt-2">
          {days.slice(0, 6).map((day, index) => {
            const { weekday, date } = label(day);
            return (
              <li key={day.day} className={cx("flex gap-4 px-5 py-3", index > 0 && "border-t border-hairline")}>
                <div className="w-9 shrink-0 text-center"><p className="text-eyebrow uppercase tracking-[0.08em] text-ink-3">{weekday}</p><p className="text-[19px] font-semibold leading-6 text-ink">{date}</p></div>
                <ul className="flex min-w-0 flex-1 flex-col gap-2">
                  {day.entries.map((event) => {
                    const Icon = EVENT_ICON[event.kind];
                    return (
                      <li key={event.id}>
                        <button type="button" onClick={() => router.push(`/deals/${encodeURIComponent(event.dealId)}${event.pieceId ? `?piece=${encodeURIComponent(event.pieceId)}` : ""}`)} className="dd-press flex w-full min-w-0 items-center gap-2.5 rounded-lg text-left hover:bg-inset">
                          <span aria-hidden className={cx("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", TONE_ICON_BOX[event.tone])}><Icon size={14} /></span>
                          <span className="min-w-0 truncate text-[14px] text-ink"><span className="font-semibold">{event.label}</span>{event.kind !== "rights_end" && event.kind !== "review_closes" ? <span className="text-ink-2"> · {event.brand}</span> : null}</span>
                          <Aside event={event} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-hairline px-5 py-3 text-[13px]">
        <span className="text-ink-3">{total} {total === 1 ? "date" : "dates"}{busiest && busiest.n > 1 ? ` · ${busiest.n} on ${label(busiest.day).long}` : ""}</span>
        <Link href={calendarHref} className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline"><CalendarDays aria-hidden size={14} />Open the calendar</Link>
      </div>
    </section>
  );
}
