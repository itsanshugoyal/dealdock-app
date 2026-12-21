"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Menu } from "../ui/menu";
import { cx } from "../ui/cx";

export interface SegmentItem {
  id: string;
  /** The accessible name of the segment ("Reel 2, with the brand"). */
  label: string;
  node: ReactNode;
}

/** Segments shown before the rest fold into the "N more" menu (08 · A9). */
export const SEGMENTS_SHOWN = 4;

/**
 * The piece switcher (08 · A): a row of segments with the selected one raised as a white segment (no pointer
 * arrow). After four, the rest open from "N more" as a menu; a selected piece that would be hidden takes the
 * last visible place so it is always on screen.
 */
export function Segmented({ items, value, onChange, overflowLabel = "more", group = "Pieces", trailing, className }: {
  items: readonly SegmentItem[];
  value: string | null;
  onChange: (id: string) => void;
  /** "more" gives "2 more". */
  overflowLabel?: string;
  group?: string;
  /** Beside the segments (the "+ Add a piece" button). */
  trailing?: ReactNode;
  className?: string;
}) {
  const hidden = items.length > SEGMENTS_SHOWN;
  let shown = hidden ? items.slice(0, SEGMENTS_SHOWN) : [...items];
  let rest = hidden ? items.slice(SEGMENTS_SHOWN) : [];
  const picked = rest.find((item) => item.id === value);
  if (picked) {
    shown = [...shown.slice(0, SEGMENTS_SHOWN - 1), picked];
    rest = [shown.length ? items[SEGMENTS_SHOWN - 1]! : picked, ...rest.filter((item) => item.id !== picked.id)];
  }
  const row = useRef<HTMLDivElement>(null);
  // Arrow keys move along the switcher and choose as they go; Home and End jump to the ends (13 · keyboard).
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (!keys.includes(event.key)) return;
    const buttons = [...(row.current?.querySelectorAll<HTMLButtonElement>("button[data-segment]") ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    const to = event.key === "ArrowRight" ? at + 1 : event.key === "ArrowLeft" ? at - 1 : event.key === "Home" ? 0 : buttons.length - 1;
    event.preventDefault();
    const target = buttons[(to + buttons.length) % buttons.length];
    target?.focus();
    target?.click();
  };
  return (
    <div ref={row} role="group" aria-label={group} onKeyDown={onKeyDown} className={cx("flex min-w-0 items-stretch gap-1 rounded-[14px] bg-inset p-1 max-sm:overflow-x-auto max-sm:[scrollbar-width:none]", className)}>
      {shown.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            data-segment=""
            aria-pressed={selected}
            aria-label={item.label}
            onClick={() => onChange(item.id)}
            className={cx(
              "dd-press group/seg flex min-w-0 items-center gap-2.5 rounded-[11px] px-2.5 py-[7px] text-left max-sm:w-[148px] max-sm:shrink-0 sm:flex-[1_1_0]",
              selected ? "bg-surface shadow-[0_1px_2px_rgba(16,16,28,.08),0_6px_14px_-8px_rgba(16,16,28,.22)]" : "hover:bg-fill",
            )}
          >
            {item.node}
          </button>
        );
      })}
      {rest.length > 0 && (
        <Menu
          label={`${rest.length} ${overflowLabel}`}
          align="end"
          items={rest.map((item) => ({ label: item.label, onSelect: () => onChange(item.id) }))}
          trigger={(props) => (
            <button type="button" {...props} className="dd-press flex shrink-0 items-center gap-1 rounded-[11px] px-3 py-2 text-[12.5px] font-semibold text-ink-2 hover:bg-fill">
              <ChevronDown aria-hidden size={14} />
              {rest.length} {overflowLabel}
            </button>
          )}
        />
      )}
      {trailing && <div className="flex shrink-0 items-center px-1">{trailing}</div>}
    </div>
  );
}
