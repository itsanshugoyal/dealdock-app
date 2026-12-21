"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, ChartNoAxesColumn, Check, CircleCheck, FileText, Flag, Handshake, IndianRupee, Link2, MessageSquareText, Mic, Send, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import type { DealDto } from "@dealdock/core";
import type { ComingDay, DealEvent, EventKind } from "../../lib/deals-home";
import { CoverTile } from "../deal/cover-tile";
import { CardHead } from "../ui/card-head";
import { cx } from "../ui/cx";

export const EVENT_ICON: Record<EventKind, LucideIcon> = {
  results: ChartNoAxesColumn, live: Send, posted: Send, deadline: Flag, review_closes: Link2, money_due: IndianRupee, rights_end: ShieldCheck,
  session: Mic, shared: Send, approved: CircleCheck, changes: MessageSquareText, paid: Check, invoiced: FileText, agreed: Handshake, done: Mic,
};
export const TONE_ICON_BOX = { ink: "bg-inset text-ink", brand: "bg-review-tint text-review", money: "bg-money-tint text-recovered", late: "bg-waiting-tint text-waiting", docky: "bg-docky-tint text-docky-ink", neutral: "bg-inset text-ink-2" } as const;

/** The text after a coming-up entry's label: the brand, or the weakness the entry has. */
function Aside({ event }: { event: DealEvent }) {
  if (event.kind === "live" && event.approved === false) return <span className="ml-auto inline-flex h-5 shrink-0 items-center gap-1.5 rounded-full bg-review-tint px-[7px] text-[11px] font-semibold text-review"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-review" />Not approved</span>;
  if (event.looksPaid) return <span className="ml-auto inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-docky-tint px-[7px] text-[11px] font-semibold text-docky-ink"><Sparkles aria-hidden size={11} />Looks paid</span>;
  return null;
}

/**
 * Coming up (01 · D): the next fortnight's dates grouped by day, with the brand after each one. "Open the calendar"
 * switches the list below to the calendar. Dates only: nothing here changes a deal.
 */
export function ComingUp({ days, deals, label, calendarHref, nextLine }: { days: readonly ComingDay[]; deals: readonly DealDto[]; label: (day: ComingDay) => { weekday: string; date: string; long: string }; calendarHref: string; nextLine: string | null }) {
  const router = useRouter();
  const total = days.reduce((sum, day) => sum + day.entries.length, 0);
  const busiest = days.reduce<{ day: ComingDay; n: number } | null>((best, day) => (!best || day.entries.length > best.n ? { day, n: day.entries.length } : best), null);
  return (
    <section aria-labelledby="coming-heading" className="hidden min-w-0 flex-col rounded-card bg-surface shadow-card sm:flex">
      <CardHead id="coming-heading" title="Coming up" aside="Next 14 days" />
      {days.length === 0 ? (
        <div className="flex flex-1 flex-col items-center gap-2 px-6 py-8 text-center">
          <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl bg-inset text-ink-2"><CalendarDays size={18} /></span>
          <p className="text-[15px] font-semibold text-ink">A quiet two weeks</p>
          <p className="max-w-[34ch] text-[13.5px] text-ink-2">{nextLine ?? "No posts, reviews or payments are due in the next 14 days."}</p>
        </div>
      ) : (
        <ul>
          {days.slice(0, 6).map((day, index) => {
            const { weekday, date } = label(day);
            return (
              <li key={day.day} className={cx("grid grid-cols-[44px_minmax(0,1fr)] gap-2.5 px-4 py-[9px]", index > 0 && "border-t border-hairline")}>
                <div className="pt-0.5 text-center leading-[1.1]"><p className={cx("text-[10.5px] font-bold uppercase tracking-[0.06em]", index === 0 ? "text-docky-ink" : "text-ink-3")}>{weekday}</p><p className="text-[20px] font-bold tracking-[-0.03em] text-ink">{date}</p></div>
                <ul className="flex min-w-0 flex-col justify-center">
                  {day.entries.map((event) => {
                    const Icon = EVENT_ICON[event.kind];
                    const deal = deals.find((entry) => entry.id === event.dealId);
                    const item = event.kind === "live" ? deal?.terms.deliverables.find((entry) => entry.id === event.pieceId) : undefined;
                    return (
                      <li key={event.id}>
                        <button type="button" onClick={() => router.push(`/deals/${encodeURIComponent(event.dealId)}${event.pieceId ? `?piece=${encodeURIComponent(event.pieceId)}` : ""}`)} className="dd-press -mx-1 flex min-h-7 w-[calc(100%+8px)] min-w-0 items-center gap-[9px] rounded-md px-1 text-left hover:bg-inset">
                          {deal && item
                            ? <CoverTile item={item} index={deal.terms.deliverables.indexOf(item)} seed={deal.id} size={22} height={22} />
                            : <span aria-hidden className={cx("flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[7px]", TONE_ICON_BOX[event.tone])}><Icon size={13} /></span>}
                          <span className="min-w-0 truncate text-[12.8px] leading-5 text-ink"><span className="font-semibold">{event.label}</span>{event.kind !== "rights_end" && event.kind !== "review_closes" ? <span className="text-ink-3"> · {event.brand}</span> : null}</span>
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
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-hairline px-4 pb-3 pt-2.5 text-[12.5px] leading-5">
        <span className="text-ink-3">{total} {total === 1 ? "date" : "dates"}{busiest && busiest.n > 1 ? ` · ${busiest.n} on ${label(busiest.day).long}` : ""}</span>
        <Link href={calendarHref} className="inline-flex items-center gap-1.5 font-semibold text-brand hover:underline"><CalendarDays aria-hidden size={14} />Open the calendar</Link>
      </div>
    </section>
  );
}
