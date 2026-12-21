"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Clock, Sparkles, X } from "lucide-react";
import { latestReview, nextUp, type DealDto, type DealViewFlags } from "@dealdock/core";
import { CALENDAR_FILTERS, calendarMonth, calendarWeek, filterCounts, monthOf, shiftMonth, type CalendarDay } from "../../lib/deals-calendar";
import type { DealEvent, EventCategory } from "../../lib/deals-home";
import { reviewRound, weekdayDate, weekdayDay, type MoneyWordsContext } from "../../lib/deal-words";
import { nextUpRows } from "../../lib/next-up-rows";
import { dayKey, formatTime } from "../../lib/format";
import { runUndoable } from "../../lib/undo";
import { appStore, useFeature } from "../../lib/use-demo";
import { ACTION_ICON } from "../deal/action-icon";
import { CoverTile } from "../deal/cover-tile";
import { useNextUpActions } from "../deal/next-up-actions";
import { Button, IconButton } from "../ui/button";
import { buttonClasses } from "../ui/button-classes";
import { Count } from "../ui/card-head";
import { ChannelMark } from "../ui/channel-mark";
import { TextField } from "../ui/field";
import { Sheet } from "../ui/sheet";
import { anchorPopover } from "../ui/popover";
import { cx } from "../ui/cx";
import { toast, toastAction } from "../ui/toast";
import { EVENT_ICON, TONE_ICON_BOX } from "./coming-up";

export type CalendarMode = "month" | "week";
const DAY_MS = 86_400_000;
const CHIPS_SHOWN = 2;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** A chip says what it is by icon, words and colour together: a live post ink, the brand violet, money emerald (amber once late), Docky orange. */
function chipClass(event: DealEvent): string {
  if (event.kind === "posted") return "bg-[#2E2E36] text-white";
  if (event.kind === "live") return cx("bg-surface text-ink", event.approved === false ? "shadow-[inset_0_0_0_1.5px_var(--dd-review)]" : "shadow-[inset_0_0_0_1.5px_var(--dd-info)]");
  if (event.looksPaid || event.tone === "docky") return "bg-docky-tint text-docky-ink";
  if (event.tone === "late") return "bg-waiting-tint text-waiting";
  if (event.kind === "money_due") return "bg-surface text-recovered shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-recovered)_50%,transparent)]";
  if (event.tone === "money") return "bg-money-tint text-recovered";
  if (event.kind === "shared" || event.kind === "review_closes") return "bg-surface text-review shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-review)_45%,transparent)]";
  if (event.tone === "brand") return "bg-review-tint text-review";
  if (event.kind === "deadline" || event.kind === "results") return "bg-surface text-ink shadow-[inset_0_0_0_1px_var(--dd-border)]";
  if (event.kind === "session" || event.kind === "done") return "bg-[color-mix(in_oklab,var(--dd-info)_9%,var(--dd-inset))] text-ink-2";
  return "bg-inset text-ink-2";
}

function chipIcon(event: DealEvent) {
  if (event.looksPaid || event.tone === "docky") return Sparkles;
  return event.tone === "late" ? Clock : EVENT_ICON[event.kind];
}

function Chip({ event, deal, time = null }: { event: DealEvent; deal: DealDto | null; time?: string | null }) {
  const Icon = chipIcon(event);
  const item = event.kind === "live" ? deal?.terms.deliverables.find((entry) => entry.id === event.pieceId) : undefined;
  if (time !== null) {
    // Week view (04 · F1): room for the time and a second line, the brand or what the date still waits on.
    const sub = event.kind === "live" && event.approved === false && !event.past ? "not approved yet" : event.brand;
    return (
      <span title={`${event.label} · ${event.brand}`} className={cx("flex min-w-0 items-start gap-[5px] rounded-[7px] px-1.5 py-[5px] text-[11.5px] font-semibold", item && "pl-[3px]", chipClass(event))}>
        {item && deal ? <CoverTile item={item} index={deal.terms.deliverables.indexOf(item)} seed={deal.id} size={12} height={16} className="mt-px [&>span]:!rounded-[3px]" />
          : event.kind === "posted" ? <span aria-hidden className="mt-0.5 flex shrink-0 overflow-hidden rounded-[3px]"><ChannelMark channel="instagram" size={12} /></span>
          : <Icon aria-hidden size={11} className="mt-[3px] shrink-0" />}
        <span className="min-w-0">
          <span className="line-clamp-2 leading-4">{time ? `${time} · ` : ""}{event.label}</span>
          <span className="block truncate text-[10.5px] font-normal leading-[14px]">{sub}</span>
        </span>
      </span>
    );
  }
  return (
    <span title={`${event.label} · ${event.brand}`} className={cx("flex h-[22px] min-w-0 items-center gap-[5px] rounded-[7px] px-1.5 text-[11.5px] font-semibold leading-none", item && "pl-[3px]", chipClass(event))}>
      {item && deal ? <CoverTile item={item} index={deal.terms.deliverables.indexOf(item)} seed={deal.id} size={12} height={16} className="[&>span]:!rounded-[3px]" />
        : event.kind === "posted" ? <span aria-hidden className="flex shrink-0 overflow-hidden rounded-[3px]"><ChannelMark channel="instagram" size={12} /></span>
        : <Icon aria-hidden size={11} className="shrink-0" />}
      <span className="truncate leading-4">{event.label}</span>
    </span>
  );
}

/** What each chip means, under the month (03). */
const LEGEND: ReadonlyArray<{ label: string; swatch: string }> = [
  { label: "Live post", swatch: "bg-[#2E2E36]" },
  { label: "Goes live, not approved yet", swatch: "bg-surface shadow-[inset_0_0_0_1.5px_var(--dd-review)]" },
  { label: "Brand's answer", swatch: "bg-review-tint" },
  { label: "You shared a draft", swatch: "bg-surface shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-review)_45%,transparent)]" },
  { label: "Paid", swatch: "bg-money-tint" },
  { label: "Money due", swatch: "bg-surface shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-recovered)_50%,transparent)]" },
  { label: "Late", swatch: "bg-waiting-tint" },
  { label: "Docky's guess", swatch: "bg-docky-tint shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-docky)_35%,transparent)]" },
];
const SWATCH: Record<EventCategory, string> = { post: "bg-[#2E2E36] dark:bg-ink", brand: "bg-review", money: "bg-recovered", event: "bg-chart-muted", right: "bg-edge" };

/** One date in the popover: what it is, whose, and the one-tap actions the deal page has for it. Nothing here is sent. */
function EventRow({ event, deal, ctx, flags, brandReview, onChangeDate }: { event: DealEvent; deal: DealDto; ctx: MoneyWordsContext; flags: DealViewFlags; brandReview: boolean; onChangeDate: (event: DealEvent) => void }) {
  const router = useRouter();
  const item = event.pieceId ? deal.terms.deliverables.find((entry) => entry.id === event.pieceId) ?? null : null;
  const { run, sheets } = useNextUpActions(deal, ctx, { onOpenPiece: (pieceId, tab) => router.push(`/deals/${encodeURIComponent(deal.id)}?piece=${encodeURIComponent(pieceId)}${tab ? `&tab=${tab}` : ""}`) });
  const wanted = item ? (entry: { pieceId: string | null }) => entry.pieceId === item.id : (entry: { kind: string }) => entry.kind === "payment_late";
  const row = (event.category === "post" || event.category === "money") && !event.past
    ? nextUpRows(deal, nextUp(deal, ctx.now, flags).filter((entry) => entry.kind !== "nothing" && wanted(entry as never)).slice(0, 1), { now: ctx.now, timeZone: ctx.timeZone, locale: ctx.locale, money: ctx.money, taxPercent: 0, brandReview })[0] ?? null
    : null;
  const Icon = EVENT_ICON[event.kind];
  const round = item ? reviewRound(deal, item.id) : 0;
  const shared = item ? latestReview(deal, item.id) : null;
  const timed = event.kind === "live" || event.kind === "session";
  const ActionIcon = row?.action ? ACTION_ICON[row.action.id] : null;
  const canMove = !event.past && (event.kind === "live" || event.kind === "session" || event.kind === "deadline");
  const href = `/deals/${encodeURIComponent(deal.id)}${event.pieceId ? `?piece=${encodeURIComponent(event.pieceId)}` : ""}`;
  return (
    <li className="grid grid-cols-[40px_minmax(0,1fr)] gap-3 px-4 pb-3 pt-2.5">
      {item && event.kind !== "session" ? <CoverTile item={item} index={deal.terms.deliverables.indexOf(item)} seed={deal.id} size={40} height={70} corner={round > 1 ? `v${round}` : null} /> : <span aria-hidden className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", TONE_ICON_BOX[event.tone])}><Icon size={18} /></span>}
      <div className="min-w-0">
        <p className="text-[13.5px] font-[650] leading-[19px] text-ink">{event.label}{timed && !event.past ? ` · ${formatTime(event.at, ctx.locale ?? "en-IN", ctx.timeZone).toLowerCase()}` : ""}</p>
        <p className="truncate text-[12.3px] leading-[17px] text-ink-3">{event.brand}{item ? ` · ${item.label}` : ""}</p>
        {(event.kind === "live" || event.looksPaid) && (
          <p className="mt-1.5 flex flex-wrap gap-1 empty:hidden">
            {event.kind === "live" && shared?.status === "open" && <span className="inline-flex h-5 items-center rounded-full bg-review-tint px-[7px] text-[11px] font-semibold text-review">Round {round} · waiting since {weekdayDay(shared.createdAt, ctx.locale ?? "en-IN", ctx.timeZone)}</span>}
            {event.kind === "live" && event.approved === false && <span className="inline-flex h-5 items-center rounded-full bg-waiting-tint px-[7px] text-[11px] font-semibold text-waiting">Not approved yet</span>}
            {event.looksPaid && <span className="inline-flex h-5 items-center gap-1 rounded-full bg-docky-tint px-[7px] text-[11px] font-semibold text-docky-ink"><Sparkles aria-hidden size={11} />Looks paid</span>}
          </p>
        )}
        <div className="mt-[9px] flex flex-wrap items-center gap-1.5">
          {row?.action && <Button size="sm" variant="secondary" icon={ActionIcon ?? undefined} onClick={() => void run(row)}>{row.action.label}</Button>}
          <Link href={href} aria-label={`Open ${event.label}, ${event.brand}`} className={buttonClasses({ variant: row?.action ? "ghost" : "secondary", size: "sm" })}><ArrowUpRight aria-hidden size={14} />Open</Link>
          {canMove && <Button size="sm" variant="ghost" onClick={() => onChangeDate(event)}>Change date</Button>}
        </div>
      </div>
      {sheets}
    </li>
  );
}

/** "Change date": moves the date on the deal, keeping the time of day. Only DealDock changes; nothing is sent. */
function ChangeDateDialog({ event, deal, ctx, onClose }: { event: DealEvent; deal: DealDto; ctx: MoneyWordsContext; onClose: () => void }) {
  const [day, setDay] = useState(dayKey(event.at, ctx.timeZone));
  const [busy, setBusy] = useState(false);
  const field = event.kind === "deadline" ? "dueAt" : "goLiveAt";
  const save = async () => {
    const delta = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${dayKey(event.at, ctx.timeZone)}T00:00:00Z`)) / DAY_MS);
    if (!Number.isFinite(delta) || delta === 0) { onClose(); return; }
    const before = deal.terms.deliverables;
    const moved = new Date(Date.parse(event.at) + delta * DAY_MS).toISOString();
    setBusy(true);
    const saved = await toastAction(() => appStore.updateDeal(deal.id, { terms: { deliverables: before.map((entry) => (entry.id === event.pieceId ? { ...entry, [field]: moved } : entry)) } }), { fallback: "That didn't save. Try again." });
    setBusy(false);
    if (!saved) return;
    onClose();
    runUndoable({ message: `${event.label}: moved to ${weekdayDate(moved, ctx.locale ?? "en-IN", ctx.timeZone)}.`, commit: async () => {}, reverse: async () => { await appStore.updateDeal(deal.id, { terms: { deliverables: before } }); }, onUndo: () => toast("The date is back where it was.") });
  };
  return (
    <Sheet open onClose={onClose} title="Change the date" description="It only changes the date on your deal. Nothing is sent to the brand." placement="dialog"
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="primary" loading={busy} loadingLabel="Saving…" onClick={() => void save()}>Save date</Button></>}>
      <TextField label={event.label} type="date" value={day} onChange={(change) => setDay(change.target.value)} />
    </Sheet>
  );
}

/**
 * The calendar (sheet 03): a month (or week) of every date on the creator's deals, as chips. A day opens a popover with
 * its dates and the same one-tap actions as the deal page; "Change date" moves a date on the deal only.
 */
export function DealsCalendar({ events, deals, ctx, now, mode, flags }: { events: readonly DealEvent[]; deals: readonly DealDto[]; ctx: MoneyWordsContext; now: number; mode: CalendarMode; flags: DealViewFlags }) {
  const brandReview = useFeature("brandReview");
  const tz = ctx.timeZone;
  const locale = ctx.locale ?? "en-IN";
  const today = dayKey(now, tz);
  // A post or a session has a time of day; deadlines and money are whole days.
  const weekTime = (event: DealEvent) => (event.kind === "live" || event.kind === "session" ? formatTime(event.at, locale, tz).toLowerCase().replace(":00", "") : "");
  const [month, setMonth] = useState(monthOf(now, tz));
  const [weekDay, setWeekDay] = useState(today);
  const [active, setActive] = useState<ReadonlySet<EventCategory>>(new Set(CALENDAR_FILTERS.map((entry) => entry.id)));
  const [selected, setSelected] = useState<{ day: string; trigger: HTMLElement } | null>(null);
  const [changing, setChanging] = useState<DealEvent | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const cells = useMemo(() => (mode === "month" ? calendarMonth(events, month, tz, now, active) : calendarWeek(events, weekDay, tz, now, active)), [mode, events, month, weekDay, tz, now, active]);
  const counts = useMemo(() => filterCounts(events, mode === "month" ? month : monthOf(`${weekDay}T12:00:00Z`, "UTC"), tz), [events, mode, month, weekDay, tz]);
  const selectedCell = selected ? cells.find((cell) => cell.day === selected.day) ?? null : null;
  const dateIn = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options }).format(new Date(`${day}T12:00:00Z`));
  const title = mode === "month" ? dateIn(`${month}-01`, { month: "long", year: "numeric" }) : `${dateIn(cells[0]!.day, { day: "numeric", month: "short" })} to ${dateIn(cells[6]!.day, { day: "numeric", month: "short", year: "numeric" })}`;
  // A phone's agenda starts today: what is coming first, then the days already gone this month.
  const todayAt = cells.findIndex((cell) => cell.today);
  const withEvents = cells.filter((cell) => cell.events.length > 0);
  const agendaCells = todayAt < 0 ? withEvents : [...withEvents.filter((cell) => cells.indexOf(cell) >= todayAt), ...withEvents.filter((cell) => cells.indexOf(cell) < todayAt)];
  const firstEarlier = todayAt < 0 ? null : withEvents.find((cell) => cells.indexOf(cell) < todayAt) ?? null;
  const step = (delta: number) => { setSelected(null); if (mode === "month") setMonth((current) => shiftMonth(current, delta)); else setWeekDay((current) => new Date(Date.parse(`${current}T12:00:00Z`) + delta * 7 * DAY_MS).toISOString().slice(0, 10)); };

  useLayoutEffect(() => {
    const node = panel.current;
    if (!selected || !node) return;
    if (!node.matches(":popover-open")) node.showPopover();
    anchorPopover(node, selected.trigger, "start");
  }, [selected, selectedCell]);

  const toggle = (id: EventCategory) => setActive((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const open = (cell: CalendarDay, trigger: HTMLElement) => setSelected({ day: cell.day, trigger });
  const dealOf = (event: DealEvent) => deals.find((entry) => entry.id === event.dealId) ?? null;

  return (
    <div className="border-t border-hairline">
      <div className="flex flex-wrap items-center gap-2.5 px-4 py-3 md:px-[18px]">
        <h3 className="mr-1 text-[18px] font-bold tracking-[-0.025em] text-ink">{title}</h3>
        <IconButton label={mode === "month" ? "Previous month" : "Previous week"} icon={ChevronLeft} variant="secondary" size="sm" onClick={() => step(-1)} />
        <IconButton label={mode === "month" ? "Next month" : "Next week"} icon={ChevronRight} variant="secondary" size="sm" onClick={() => step(1)} />
        <Button variant="secondary" size="sm" onClick={() => { setMonth(monthOf(now, tz)); setWeekDay(today); setSelected(null); }}>Today</Button>
        <div role="group" aria-label="Show on the calendar" className="ml-auto flex flex-wrap gap-1.5">
          {CALENDAR_FILTERS.map((filter) => (
            <button key={filter.id} type="button" aria-pressed={active.has(filter.id)} onClick={() => toggle(filter.id)}
              className={cx("dd-press dd-hit inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12.3px] font-semibold max-md:h-9", active.has(filter.id) ? "bg-surface text-ink-2 shadow-[inset_0_0_0_1px_var(--dd-border)] hover:bg-inset" : "bg-inset text-ink-3 line-through")}>
              <span aria-hidden className={cx("h-2 w-2 rounded-[3px]", SWATCH[filter.id], !active.has(filter.id) && "opacity-40")} />
              {filter.label}<span className="font-medium text-ink-3">{counts[filter.id]}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="hidden lg:block">
        <div className="grid grid-cols-7 border-y border-hairline bg-inset/45 text-[11.5px] font-[650] uppercase tracking-[0.05em] text-ink-3">
          {WEEKDAYS.map((day) => <div key={day} className="flex h-[34px] items-center px-2.5">{day}</div>)}
        </div>
        <ol data-testid="calendar-grid" aria-label={title} className="grid grid-cols-7">
          {cells.map((cell, position) => {
            const shown = mode === "week" ? cell.events : cell.events.slice(0, CHIPS_SHOWN);
            const more = cell.events.length - shown.length;
            const isSelected = selected?.day === cell.day;
            return (
              <li key={cell.day} className={cx("relative border-b border-r border-hairline last:border-r-0 [&:nth-child(7n)]:border-r-0", mode === "week" ? "min-h-[220px]" : "min-h-[128px]", position % 7 >= 5 && "bg-inset/25", !cell.inMonth && "bg-inset/60", cell.today && "bg-docky-tint/45", isSelected && "z-10 outline outline-2 -outline-offset-2 outline-ink")}>
                <button type="button" aria-label={`${dateIn(cell.day, { weekday: "long", day: "numeric", month: "long" })}, ${cell.events.length} ${cell.events.length === 1 ? "date" : "dates"}${cell.today ? ", today" : ""}`} onClick={(event) => open(cell, event.currentTarget)} className="absolute inset-0 hover:bg-inset/50 focus-visible:z-10" />
                <div className="pointer-events-none relative flex h-[29px] items-center justify-between px-2.5 pt-[7px]">
                  {cell.today ? <span className="-ml-1 flex h-6 w-6 items-center justify-center rounded-full bg-docky text-[12.5px] font-bold text-black">{Number(cell.day.slice(8))}</span> : <span className={cx("text-[12.5px] font-semibold", cell.inMonth ? "text-ink-2" : "text-ink-3/70")}>{Number(cell.day.slice(8)) === 1 || cell.day === cells[0]!.day ? dateIn(cell.day, { day: "numeric", month: "short" }) : Number(cell.day.slice(8))}</span>}
                  {cell.today && <span className="text-[10.5px] font-bold uppercase tracking-[0.04em] text-docky-ink">Today</span>}
                </div>
                <ul className="pointer-events-none relative mt-[3px] flex flex-col gap-[3px] px-[7px] pb-2">
                  {shown.map((event) => <li key={event.id}><Chip event={event} deal={dealOf(event)} time={mode === "week" ? weekTime(event) : null} /></li>)}
                  {more > 0 && <li className="px-1.5 text-[11.5px] font-semibold leading-5 text-ink-2">+{more} more</li>}
                </ul>
              </li>
            );
          })}
        </ol>
        <ul aria-label="What the colours mean" className="flex flex-wrap items-center gap-x-4 gap-y-2 px-[18px] py-3 text-[12px] leading-4 text-ink-2">
          {LEGEND.map((entry) => <li key={entry.label} className="inline-flex items-center gap-1.5"><span aria-hidden className={cx("h-3 w-[22px] rounded-[4px]", entry.swatch)} />{entry.label}</li>)}
        </ul>
      </div>
      <ul className="lg:hidden" aria-label={`${title}, as an agenda`}>
        {cells.filter((cell) => cell.events.length > 0 && cell.inMonth).length === 0 ? (
          <li className="flex flex-col items-center gap-2 px-6 py-10 text-center"><span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl bg-inset text-ink-2"><CalendarDays size={18} /></span><p className="text-[15px] font-semibold text-ink">Nothing on the calendar</p><p className="text-[13.5px] text-ink-2">No dates in {title}, or they are hidden by the filters.</p></li>
        ) : agendaCells.map((cell) => (
          <li key={cell.day} className="border-t border-hairline">
            {cell === firstEarlier && <p className="bg-inset/60 px-4 py-2 text-label font-semibold text-ink-2">Earlier</p>}
            <p className={cx("px-4 pt-3 text-label font-semibold uppercase tracking-[0.06em]", cell.today ? "text-docky-ink" : "text-ink-3")}>{dateIn(cell.day, { weekday: "short", day: "numeric", month: "short" })}{cell.today ? " · Today" : ""}</p>
            <ul>{cell.events.map((event) => { const deal = dealOf(event); return deal ? <EventRow key={event.id} event={event} deal={deal} ctx={ctx} flags={flags} brandReview={brandReview} onChangeDate={setChanging} /> : null; })}</ul>
          </li>
        ))}
      </ul>
      <div ref={panel} popover="auto" aria-label={selectedCell ? dateIn(selectedCell.day, { weekday: "long", day: "numeric", month: "long" }) : "Day"} role="dialog"
        onToggle={(event) => { if ((event.nativeEvent as ToggleEvent).newState === "closed") setSelected((current) => (current ? null : current)); }}
        className="dd-popover m-0 w-[min(372px,calc(100vw-16px))] p-0">
        {selectedCell && (
          <>
            <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 pb-2.5 pt-3.5">
              <h4 className="flex items-center gap-2 text-[15px] font-[650] text-ink">{dateIn(selectedCell.day, { weekday: "long", day: "numeric", month: "long" })}<Count>{selectedCell.events.length}</Count></h4>
              <button type="button" aria-label="Close" onClick={() => panel.current?.hidePopover()} className="flex h-7 w-7 items-center justify-center rounded-full text-ink-3 hover:bg-fill"><X aria-hidden size={15} /></button>
            </div>
            {selectedCell.events.length === 0
              ? <p className="px-4 py-6 text-center text-[13.5px] text-ink-2">Nothing on this day.</p>
              : <ul className="max-h-[60vh] divide-y divide-hairline overflow-y-auto">{selectedCell.events.map((event) => { const deal = dealOf(event); return deal ? <EventRow key={event.id} event={event} deal={deal} ctx={ctx} flags={flags} brandReview={brandReview} onChangeDate={(entry) => { panel.current?.hidePopover(); setChanging(entry); }} /> : null; })}</ul>}
            {selectedCell.events.length > 0 && <p className="flex items-center gap-1.5 rounded-b-[inherit] border-t border-hairline bg-inset/45 px-4 pb-3 pt-2.5 text-[12px] leading-4 text-ink-3"><CalendarDays aria-hidden size={12} />Changing a date changes your deal only. Nothing is sent.</p>}
          </>
        )}
      </div>
      {changing && dealOf(changing) && <ChangeDateDialog event={changing} deal={dealOf(changing)!} ctx={ctx} onClose={() => setChanging(null)} />}
    </div>
  );
}
