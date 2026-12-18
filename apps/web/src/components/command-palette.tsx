"use client";

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { dispatchCommand, useCommand } from "../lib/commands";
import { useShortcut } from "../lib/keyboard";

// cmdk loads only when the palette first opens (performance budget, DESIGN §10).
const PaletteContent = lazy(() => import("./palette-content"));

/** Opens the palette; `query` starts its search with what was already typed (the top bar's field). */
export function openCommandPalette(query?: string) {
  dispatchCommand("open-palette", undefined, query ? { query } : {});
}

/**
 * ⌘K command palette (DESIGN §4.3): cmdk inside a native <dialog>, centred
 * 640 px on desktop, full-screen on phones. Contents mount only while open so
 * their names never collide with page controls in strict locators. The desk's
 * top bar opens it from its search field (frame, 16 Dec).
 */
export function CommandPalette() {
  const dialog = useRef<HTMLDialogElement>(null);
  const returnTo = useRef<Element | null>(null);
  const [open, setOpen] = useState(false);
  const [seed, setSeed] = useState("");

  useCommand("open-palette", (detail) => { setSeed(detail.query ?? ""); setOpen(true); });
  useShortcut("mod+k", () => { setSeed(""); setOpen((value) => !value); }, { allowInInputs: true });

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) {
      returnTo.current = document.activeElement;
      node.showModal();
    } else if (!open && node.open) {
      node.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialog}
      data-placement="palette"
      aria-label="Command palette"
      className="dd-sheet"
      onCancel={(event) => { event.preventDefault(); setOpen(false); }}
      onClose={() => {
        setOpen(false);
        const target = returnTo.current;
        if (target instanceof HTMLElement && target.isConnected) target.focus();
      }}
      onClick={(event) => { if (event.target === dialog.current) setOpen(false); }}
    >
      {open && (
        <Suspense fallback={<p role="status" className="p-4 text-body text-ink-2">Loading…</p>}>
          <PaletteContent onClose={() => setOpen(false)} initialSearch={seed} />
        </Suspense>
      )}
    </dialog>
  );
}
