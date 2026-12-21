"use client";

import { useEffect, useRef, useState } from "react";
import { LEAD_STAGES, type Channel, type LeadStage } from "@dealdock/core";
import { SlidersHorizontal, X } from "lucide-react";
import { STAGE_TEXT } from "../pipeline";
import { ChannelMark } from "../ui/channel-mark";
import { cx } from "../ui/cx";
import { useMediaQuery } from "../../lib/keyboard";
import { Button } from "../ui/button";
import { FIGURE_LABEL } from "../ui/card-head";
import { usePopover } from "../ui/popover";
import { Sheet } from "../ui/sheet";
import { Chip, Segmented } from "../ui/selection";

/** The list's toolbar parts (design guide 01): the filter popover and the coaching stage bar. */
const STATUS_VIEWS: Array<{ id: "waiting" | "closed"; label: string; hint: string }> = [
  { id: "waiting", label: "Waiting", hint: "Replied, waiting on them" },
  { id: "closed", label: "Closed", hint: "Deals recorded or closed" },
];

/**
 * The filter: the channel (only when both channels are in scope), the two
 * status views, Waiting and Closed, and the coaching and course stages (the way
 * in to the stage bar, moved here from Revenue). A dot on the button says
 * something is on; the chips under the tabs, or the stage bar, say what.
 */
export function FilterButton({ active, channel, onChannel, view, waitingCount, closedCount, onView, onReset, stages, resultCount }: {
  active: boolean;
  /** Null when this scope has one channel only. */
  channel: Channel | "all" | null;
  onChannel: (next: Channel | "all") => void;
  view: "waiting" | "closed" | null;
  waitingCount: number;
  /** Known once Closed has been read. */
  closedCount: number | null;
  /** Every filter off. */
  onReset: () => void;
  onView: (next: "waiting" | "closed" | null) => void;
  /** Null when no coaching or course conversation is in progress. */
  stages: { count: number; on: boolean; onToggle: () => void } | null;
  /** What the list would show, for the phone sheet's "Show N conversations". */
  resultCount: number;
}) {
  const popover = usePopover("end");
  // Phones get a bottom sheet with a Show button; desks keep the popover (design guide 11 · A4).
  const phone = useMediaQuery("(max-width: 767.98px)");
  const [sheetOpen, setSheetOpen] = useState(false);
  const close = () => { if (phone) setSheetOpen(false); else popover.close(); };
  const panel = useRef<HTMLDivElement | null>(null);
  // Tapped before we knew this is a phone (or the window just got narrow): move from the popover to the sheet.
  const openAsPopover = popover.open;
  useEffect(() => {
    if (!phone || !openAsPopover) return;
    panel.current?.hidePopover();
    setSheetOpen(true);
  }, [phone, openAsPopover]);
  useEffect(() => {
    if (popover.open) panel.current?.querySelector<HTMLElement>("[aria-checked=true], button")?.focus();
  }, [popover.open]);
  const row = (key: string, on: boolean, title: string, count: number | null, hint: string, pick: () => void) => (
    <li key={key}>
      <button type="button" aria-pressed={on} onClick={() => { pick(); close(); }} className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-inset focus-visible:bg-inset">
        <span aria-hidden className={cx("flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full", on ? "bg-ink text-on-primary" : "shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--dd-text-3)_72%,transparent)]")}>{on && <span className="h-1.5 w-1.5 rounded-full bg-current" />}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] font-semibold leading-[18px] text-ink">{title}{count !== null && count > 0 && <span className="tabular-nums"> · {count}</span>}</span>
          <span className="block text-[12px] leading-4 text-ink-3">{hint}</span>
        </span>
      </button>
    </li>
  );
  const body = (
    <div className="flex flex-col gap-3">
      {channel && (
        <div>
          <p className={cx(FIGURE_LABEL, "mb-1.5")}>Channel</p>
          <Segmented
            label="Channel"
            className="flex w-full [&>button]:flex-1 [&>button]:px-2"
            value={channel}
            onChange={onChannel}
            options={[
              { value: "all", label: "All" },
              { value: "instagram", label: <span className="inline-flex items-center gap-1.5"><ChannelMark channel="instagram" size={14} />Instagram</span> },
              { value: "email", label: <span className="inline-flex items-center gap-1.5"><ChannelMark channel="email" size={14} />Email</span> },
            ]}
          />
        </div>
      )}
      <div>
        <p className={cx(FIGURE_LABEL, "mb-0.5")}>Also see</p>
        <ul className="-mx-2 flex flex-col">
          {STATUS_VIEWS.map((item) => row(item.id, view === item.id, item.label, item.id === "waiting" ? waitingCount : closedCount, item.hint, () => onView(view === item.id ? null : item.id)))}
          {stages && row("stages", stages.on, "Coaching and courses", stages.count, "By stage, from Lead to Paid", stages.onToggle)}
        </ul>
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        {...(phone ? { onClick: () => setSheetOpen(true) } : popover.triggerProps)}
        aria-haspopup="dialog"
        aria-label={active ? "Filter conversations (filters on)" : "Filter conversations"}
        className="dd-press relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface text-ink-2 shadow-[inset_0_0_0_1px_var(--dd-border),var(--dd-shadow-control)] hover:bg-inset hover:text-ink md:h-9 md:w-9"
      >
        <SlidersHorizontal aria-hidden size={17} />
        {active && <span aria-hidden className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-brand ring-2 ring-surface" />}
      </button>
      <div
        {...popover.popoverProps}
        ref={(element) => { popover.popoverProps.ref(element); panel.current = element as HTMLDivElement | null; }}
        role="dialog"
        aria-label="Filter conversations"
        className="dd-popover w-[min(20rem,calc(100vw-1rem))]"
      >
        {!phone && popover.open && (
          <>
            <div className="flex items-center justify-between pb-2 pl-3.5 pr-1.5 pt-1">
              <p className="text-[14px] font-semibold text-ink">Show</p>
              <button type="button" aria-label="Close" onClick={close} className="dd-press dd-hit flex h-8 w-8 items-center justify-center rounded-lg text-ink-3 hover:bg-inset hover:text-ink"><X aria-hidden size={16} /></button>
            </div>
            <div className="px-3.5 pb-2.5">{body}</div>
            <div className="flex items-center gap-1.5 border-t border-hairline py-2 pl-3.5 pr-2">
              <p className="min-w-0 flex-1 text-[12px] leading-4 text-ink-3">Only one of these at a time</p>
              <Button variant="ghost" size="sm" disabled={!active} onClick={() => { onReset(); close(); }}>Reset</Button>
              <Button variant="primary" size="sm" onClick={close}>Done</Button>
            </div>
          </>
        )}
      </div>
      <Sheet open={phone && sheetOpen} onClose={() => setSheetOpen(false)} title="Filter conversations" placement="center" initialFocus="title" footer={<Button variant="primary" fullWidth onClick={() => setSheetOpen(false)}>Show {resultCount} {resultCount === 1 ? "conversation" : "conversations"}</Button>}>
        {body}
      </Sheet>
    </>
  );
}

/** The coach pipeline in the inbox: one stage at a time, and the way back to every conversation. */
export function StageBar({ stage, counts, onPick }: { stage: LeadStage; counts: Record<LeadStage, number>; onPick: (stage: LeadStage | null) => void }) {
  return (
    <div className="mt-2 border-b border-hairline pb-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-label font-semibold text-ink">Coaching and courses</p>
        <button type="button" onClick={() => onPick(null)} className="dd-press dd-hit inline-flex h-8 items-center gap-1 rounded-full px-2 text-label font-semibold text-brand hover:bg-inset">
          <X aria-hidden size={15} />All conversations
        </button>
      </div>
      <div role="group" aria-label="Stage" className="dd-scroll-x -mx-4 mt-1.5 flex gap-1.5 px-4 md:-mx-5 md:px-5">
        {LEAD_STAGES.map((item) => (
          <Chip key={item} pressed={item === stage} count={counts[item]} aria-label={`${STAGE_TEXT[item]}, ${counts[item]}`} onClick={() => onPick(item)}>{STAGE_TEXT[item]}</Chip>
        ))}
      </div>
    </div>
  );
}
