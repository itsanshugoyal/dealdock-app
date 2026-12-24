"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { TriangleAlert, X } from "lucide-react";
import { Button, IconButton } from "./button";
import { cx } from "./cx";
import { dismissToast, useSheetError } from "./toast";

export interface SheetProps {
  open: boolean;
  /** Called for Escape, backdrop, the Close button or a swipe down — the parent sets `open=false`. */
  onClose: () => void;
  /** Visible h2, and the dialog's accessible name: the name always matches what people see (WCAG 2.5.3). */
  title: ReactNode;
  description?: ReactNode;
  /** Before the title: whose sheet it is (a 40 px face). */
  lead?: ReactNode;
  /** Under the title: the pills that say where it stands. */
  chips?: ReactNode;
  /** Before Close: the sheet's own ⋯. */
  actions?: ReactNode;
  /** Desktop placement: "side" (460 px reference panel), "drawer" (a 560 px form from the right) or "center" (480 px form). Phones always get a bottom sheet. */
  placement?: "side" | "drawer" | "center" | "dialog";
  /** Sticky footer actions (safe-area padded). */
  footer?: ReactNode;
  /** When true, closing asks "Discard changes?" inside the sheet instead of closing. */
  dirty?: boolean;
  /** "first" focuses the first field (forms); "title" the heading (reference); or a specific element. */
  initialFocus?: "first" | "title" | RefObject<HTMLElement | null>;
  className?: string;
  children?: ReactNode;
}

const FIELD = "input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])";

/**
 * Native <dialog> + showModal(): focus trap, Escape, top layer, inert page,
 * scroll lock (CSS) and focus return to the trigger. Content mounts only while
 * open so its controls never collide with page locators.
 */
export function Sheet({ open, onClose, title, description, lead, chips, actions, placement = "center", footer, dirty = false, initialFocus = "first", className, children }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const returnTo = useRef<Element | null>(null);
  const pressedOnBackdrop = useRef(false);
  const drag = useRef<{ y: number; at: number } | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [mounted, setMounted] = useState(open);
  const [confirming, setConfirming] = useState(false);
  const failure = useSheetError(open);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) {
      returnTo.current = document.activeElement;
      setMounted(true);
      setConfirming(false);
      node.showModal();
    } else if (!open && node.open) {
      node.close();
    }
  }, [open]);

  // A sheet that is only mounted while it is wanted (`{asking && <Sheet open />}`) leaves with its dialog still open, so
  // the native close never runs: give focus back to what opened it then too.
  useEffect(() => {
    const node = dialog.current;
    return () => {
      const target = returnTo.current;
      if (node?.open && target instanceof HTMLElement && target.isConnected) queueMicrotask(() => target.focus());
    };
  }, []);

  // Initial focus once the content has mounted.
  useEffect(() => {
    if (!open || !mounted) return;
    const node = dialog.current;
    const target = typeof initialFocus === "object" ? initialFocus.current : initialFocus === "title" ? titleRef.current : node?.querySelector<HTMLElement>(`[data-sheet-body] :is(${FIELD})`) ?? titleRef.current;
    target?.focus();
    // initialFocus is read once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mounted]);

  const requestClose = () => {
    if (dirty && !confirming) { setConfirming(true); return; }
    onClose();
  };

  return (
    <dialog
      ref={dialog}
      data-placement={placement}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className={cx("dd-sheet", className)}
      // A sheet opened from inside this one is its own dialog: its Escape and close are not this sheet's.
      onCancel={(event) => { if (event.target !== event.currentTarget) return; event.preventDefault(); requestClose(); }}
      onClose={(event) => {
        if (event.target !== event.currentTarget) return;
        const target = returnTo.current;
        if (target instanceof HTMLElement && target.isConnected) target.focus();
        // Keep content through the exit transition, then unmount.
        setTimeout(() => { if (!dialog.current?.open) setMounted(false); }, 360);
      }}
      onPointerDown={(event) => { pressedOnBackdrop.current = event.target === dialog.current; }}
      onClick={(event) => { if (pressedOnBackdrop.current && event.target === dialog.current) requestClose(); }}
    >
      {mounted && (
        <>
          <div
            aria-hidden
            className="flex h-6 shrink-0 cursor-grab touch-none items-center justify-center md:hidden"
            onPointerDown={(event) => { drag.current = { y: event.clientY, at: event.timeStamp }; event.currentTarget.setPointerCapture(event.pointerId); }}
            onPointerMove={(event) => {
              if (!drag.current || !dialog.current) return;
              dialog.current.style.transform = `translateY(${Math.max(0, event.clientY - drag.current.y)}px)`;
            }}
            onPointerUp={(event) => {
              const start = drag.current;
              drag.current = null;
              if (dialog.current) dialog.current.style.transform = "";
              if (!start) return;
              const distance = event.clientY - start.y;
              const fast = distance > 40 && distance / Math.max(1, event.timeStamp - start.at) > 0.6;
              if (distance > 96 || fast) requestClose();
            }}
          >
            <span className="h-1 w-9 rounded-full bg-hairline" />
          </div>
          <div className={cx("flex shrink-0 items-start gap-3 px-4 md:px-5", placement === "drawer" || placement === "side" ? "border-b border-hairline pb-3 md:pt-[18px]" : "pb-2 md:pt-4")}>
            {lead && <span className="shrink-0 pt-0.5">{lead}</span>}
            <div className={cx("min-w-0 flex-1", lead ? "pt-0.5" : "pt-1")}>
              <h2 id={titleId} ref={titleRef} tabIndex={-1} className="text-[17px] font-bold leading-6 tracking-[-0.02em] text-ink outline-none">{title}</h2>
              {description && <div id={descriptionId} className="mt-0.5 text-[13px] leading-[19px] text-ink-3">{description}</div>}
              {chips && <div className="-mr-20 mt-2 flex flex-wrap items-center gap-1.5">{chips}</div>}
            </div>
            {actions}
            <IconButton label="Close" icon={X} onClick={requestClose} />
          </div>
          {confirming && (
            <div role="alert" className="mx-4 mb-2 flex flex-wrap items-center gap-2 rounded-md bg-inset p-3 md:mx-5">
              <p className="flex-1 text-body text-ink">Discard changes?</p>
              <Button size="sm" variant="secondary" autoFocus onClick={() => setConfirming(false)}>Keep editing</Button>
              <Button size="sm" variant="danger-ghost" onClick={onClose}>Discard</Button>
            </div>
          )}
          {/* relative: a switch's hidden input stays inside the part that scrolls, or focusing it would scroll the header away. */}
          <div data-sheet-body className={cx("relative min-h-0 flex-1 overflow-y-auto px-4 pb-4 md:px-5", placement === "drawer" || placement === "side" ? "pt-4" : "pt-2")}>{children}</div>
          <div role="alert">
            {failure && (
              <div key={failure.id} className="flex items-center gap-2.5 border-t border-hairline bg-danger-tint px-4 py-2 text-[13.5px] text-ink md:px-5">
                <TriangleAlert aria-hidden size={16} className="shrink-0 text-danger" />
                <p className="min-w-0 flex-1">{failure.message}</p>
                <IconButton size="sm" label="Dismiss" icon={X} onClick={() => dismissToast(failure.id)} />
              </div>
            )}
          </div>
          {footer && (
            <div className="dd-sheet-foot flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-hairline bg-inset/40 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] md:px-5">
              {footer}
            </div>
          )}
        </>
      )}
    </dialog>
  );
}

/**
 * ConfirmDialog (DESIGN §3.2) — replaces every window.confirm. Title states the
 * action; Cancel gets initial focus; the verb is danger for destructive actions.
 */
export function ConfirmDialog({ open, onClose, title, children, confirmLabel, onConfirm, destructive = false, busy = false, busyLabel, cancelLabel = "Cancel", error }: {
  open: boolean;
  onClose: () => void;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  destructive?: boolean;
  busy?: boolean;
  busyLabel?: string;
  cancelLabel?: string;
  error?: string | null;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      placement="dialog"
      initialFocus={cancel}
      footer={
        <>
          <Button ref={cancel} variant="ghost" onClick={onClose} disabled={busy}>{cancelLabel}</Button>
          <Button variant={destructive ? "danger" : "primary"} onClick={onConfirm} loading={busy} loadingLabel={busyLabel}>{confirmLabel}</Button>
        </>
      }
    >
      {children && <div className="text-body text-ink-2">{children}</div>}
      {error && <p role="alert" className="mt-3 text-caption text-danger">{error}</p>}
    </Sheet>
  );
}
