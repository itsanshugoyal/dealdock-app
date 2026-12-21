"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type SyntheticEvent } from "react";

type Align = "start" | "end" | "center";
/** Below the trigger (flipping above when there is no room), or beside it on the right (the desk's rail). */
export type Side = "bottom" | "right";

/** Places a top-layer popover next to its trigger, flipping above when there is no room below. */
export function anchorPopover(popover: HTMLElement, trigger: HTMLElement, align: Align = "start", side: Side = "bottom") {
  const anchor = trigger.getBoundingClientRect();
  const box = popover.getBoundingClientRect();
  const gap = 4;
  const edge = 8;
  if (side === "right") {
    // Beside the trigger: its top edge at the trigger's (start), its bottom at the trigger's (end), or centred.
    let top = align === "end" ? anchor.bottom - box.height : align === "center" ? anchor.top + anchor.height / 2 - box.height / 2 : anchor.top;
    top = Math.max(edge, Math.min(top, window.innerHeight - box.height - edge));
    const left = Math.min(anchor.right + gap * 2, window.innerWidth - box.width - edge);
    popover.style.left = `${Math.round(Math.max(edge, left))}px`;
    popover.style.top = `${Math.round(top)}px`;
    return;
  }
  let left = align === "end" ? anchor.right - box.width : align === "center" ? anchor.left + anchor.width / 2 - box.width / 2 : anchor.left;
  left = Math.max(edge, Math.min(left, window.innerWidth - box.width - edge));
  let top = anchor.bottom + gap;
  if (top + box.height > window.innerHeight - edge && anchor.top - gap - box.height >= edge) top = anchor.top - gap - box.height;
  popover.style.left = `${Math.round(left)}px`;
  popover.style.top = `${Math.round(top)}px`;
}

/**
 * Native popover (Popover API, light dismiss, Escape) anchored to a trigger
 * button. Spread `triggerProps` on a <button> and `popoverProps` on the panel.
 */
export function usePopover(align: Align = "start", side: Side = "bottom") {
  const id = useId();
  const trigger = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const onToggle = useCallback((event: SyntheticEvent) => {
    const isOpen = (event.nativeEvent as ToggleEvent).newState === "open";
    setOpen(isOpen);
    if (isOpen && panel.current && trigger.current) anchorPopover(panel.current, trigger.current, align, side);
  }, [align, side]);
  // The trigger works before the page's script does, so a quick tap can open the panel while it's still empty:
  // once we're running, catch up with it.
  useEffect(() => {
    if (panel.current?.matches(":popover-open")) setOpen(true);
  }, []);
  // Re-anchor once the content has rendered (it mounts only while open).
  useLayoutEffect(() => {
    if (open && panel.current && trigger.current) anchorPopover(panel.current, trigger.current, align, side);
  }, [open, align, side]);
  return {
    open,
    close: () => panel.current?.hidePopover(),
    triggerProps: {
      ref: (element: HTMLElement | null) => { trigger.current = element; },
      popoverTarget: id,
      "aria-expanded": open,
    },
    popoverProps: {
      ref: (element: HTMLElement | null) => { panel.current = element; },
      id,
      popover: "auto" as const,
      onToggle,
    },
  };
}
