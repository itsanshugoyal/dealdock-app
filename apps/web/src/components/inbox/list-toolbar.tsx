"use client";

import { useEffect, useRef, useState } from "react";
import { LEAD_STAGES, type Channel, type LeadStage } from "@dealdock/core";
import { Archive, Check, ChevronDown, Hourglass, SlidersHorizontal, X } from "lucide-react";
import { STAGE_TEXT } from "../pipeline";
import { ChannelMark } from "../ui/channel-mark";
import { cx } from "../ui/cx";
import { Menu } from "../ui/menu";
import { useMediaQuery } from "../../lib/keyboard";
import { Button } from "../ui/button";
import { usePopover } from "../ui/popover";
import { Sheet } from "../ui/sheet";
import { Chip, Segmented } from "../ui/selection";
import { Avatar } from "../ui/sender";

/** The list's toolbar parts (design guide 01): the creator picker, the filter popover and the coaching stage bar. */
const STATUS_VIEWS: Array<{ id: "waiting" | "closed"; label: string; hint: string }> = [
  { id: "waiting", label: "Waiting", hint: "Replied, waiting on them" },
  { id: "closed", label: "Closed", hint: "Deals recorded or closed" },
];

/** Roster: whose inbox. Every creator's face when all are in scope, the one creator's otherwise. */
export function CreatorPicker({ accounts, account, onPick }: { accounts: Array<{ id: string; handle: string }>; account: string | null; onPick: (id: string | null) => void }) {
  return (
    <Menu
      label="Creator"
      items={[
        { label: "All creators", checked: !account, onSelect: () => onPick(null) },
        ...accounts.map((item) => ({ label: `@${item.handle}`, checked: account === item.id, onSelect: () => onPick(item.id) })),
      ]}
      trigger={(props) => {
        const current = accounts.find((item) => item.id === account);
        return (
          <button type="button" {...props} aria-label={`Creator: ${current ? `@${current.handle}` : "All creators"}`} className="dd-press inline-flex h-11 min-w-11 max-w-[46%] shrink-0 items-center gap-1.5 rounded-lg bg-surface pl-1.5 pr-2 text-label font-semibold text-ink shadow-[inset_0_0_0_1px_var(--dd-border),var(--dd-shadow-control)] hover:bg-inset md:h-9">
            {current
              ? <><Avatar handle={current.handle} size={24} /><span className="truncate max-sm:sr-only">@{current.handle}</span></>
              : <span aria-hidden className="flex shrink-0 -space-x-1.5 py-0.5 pl-0.5">{accounts.slice(0, 3).map((item) => <Avatar key={item.id} handle={item.handle} size={22} className="rounded-full ring-2 ring-surface" />)}</span>}
            <ChevronDown aria-hidden size={15} className="shrink-0 text-ink-3" />
          </button>
        );
      }}
    />
  );
}

/**
 * The filter: the channel (only when both channels are in scope) and the two
 * status views, Waiting and Closed. A dot on the button says something is on;
 * the chips under the tabs say what.
 */
export function FilterButton({ active, channel, onChannel, view, waitingCount, onView, resultCount }: {
  active: boolean;
  /** Null when this scope has one channel only. */
  channel: Channel | "all" | null;
  onChannel: (next: Channel | "all") => void;
  view: "waiting" | "closed" | null;
  waitingCount: number;
  onView: (next: "waiting" | "closed" | null) => void;
  /** What the list would show, for the phone sheet's "Show N conversations". */
  resultCount: number;
}) {
  const popover = usePopover("end");
  // Phones get a bottom sheet with a Show button; desks keep the popover (design guide 11 · A4).
  const phone = useMediaQuery("(max-width: 767.98px)");
  const [sheetOpen, setSheetOpen] = useState(false);
  const close = () => { if (phone) setSheetOpen(false); else popover.close(); };
  const panel = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (popover.open) panel.current?.querySelector<HTMLElement>("[aria-checked=true], button")?.focus();
  }, [popover.open]);
  const body = (
          <div className="flex flex-col gap-3 p-1">
            {channel && (
              <div>
                <p className="mb-1.5 text-caption font-semibold text-ink-3">Channel</p>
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
              <p className="mb-1 text-caption font-semibold text-ink-3">Also show</p>
              <ul className="flex flex-col">
                {STATUS_VIEWS.map((item) => {
                  const on = view === item.id;
                  const Icon = item.id === "waiting" ? Hourglass : Archive;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => { onView(on ? null : item.id); close(); }}
                        className={cx("flex min-h-11 w-full items-center gap-2.5 rounded-md px-2 text-left hover:bg-inset md:min-h-10", on && "bg-inset")}
                      >
                        <Icon aria-hidden size={16} className="shrink-0 text-ink-3" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14px] font-semibold leading-5 text-ink">{item.label}{item.id === "waiting" && waitingCount > 0 && <span className="font-medium tabular-nums text-ink-3"> {waitingCount}</span>}</span>
                          <span className="block text-caption text-ink-3">{item.hint}</span>
                        </span>
                        {on && <Check aria-hidden size={16} className="shrink-0 text-brand" />}
                      </button>
                    </li>
                  );
                })}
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
        className="dd-popover w-[min(18rem,calc(100vw-1rem))]"
      >
        {!phone && popover.open && body}
      </div>
      <Sheet open={phone && sheetOpen} onClose={() => setSheetOpen(false)} title="Filter conversations" placement="center" initialFocus="title" footer={<Button variant="primary" fullWidth onClick={() => setSheetOpen(false)}>Show {resultCount} {resultCount === 1 ? "conversation" : "conversations"}</Button>}>
        <div className="pt-2">{body}</div>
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
