"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import type { DealDeliverable, DealDto } from "@dealdock/core";
import { contactNameOf } from "../../lib/deal-words";
import { deliverableName } from "../../lib/deals";
import { runUndoable } from "../../lib/undo";
import { appStore } from "../../lib/use-demo";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { Sheet } from "../ui/sheet";
import { toast, toastAction } from "../ui/toast";

type Via = "chat" | "call" | "email";
const VIA: ReadonlyArray<{ id: Via; label: string; said: string }> = [
  { id: "chat", label: "In chat", said: "in chat" },
  { id: "call", label: "On a call", said: "on a call" },
  { id: "email", label: "By email", said: "by email" },
];

/**
 * "Brand approved" (11 · A2): for an approval that didn't come through the review link, the creator says where the brand
 * said so: chat, a call or email. The change shows at once, and undoes for as long as the undo window runs.
 */
export function BrandApprovedButton({ deal, item, variant = "secondary", compact = false, small = false, open: controlled, onClose }: { deal: DealDto; item: DealDeliverable; variant?: "primary" | "secondary"; /** The board card's half-width button. */ compact?: boolean; small?: boolean; open?: boolean; onClose?: () => void }) {
  const [inner, setInner] = useState(false);
  // Controlled (the board asks it when a card is moved to Ready to post), the button is left out.
  const open = controlled ?? inner;
  const setOpen = (value: boolean) => { setInner(value); if (!value) onClose?.(); };
  const [via, setVia] = useState<Via>("chat");
  const [busy, setBusy] = useState(false);
  const name = deliverableName(item.label);
  const who = contactNameOf(deal) ?? "the brand";

  const approve = async () => {
    const before = item.status ?? "todo";
    setBusy(true);
    const saved = await toastAction(() => appStore.updateDeliverable(deal.id, item.id, { status: "approved", approvedVia: via }), { fallback: "That didn't save. Try again." });
    setBusy(false);
    if (!saved) return;
    setOpen(false);
    if (before === "approved") return;
    runUndoable({
      message: `${name} marked approved, ${VIA.find((entry) => entry.id === via)!.said}.`,
      commit: async () => {},
      reverse: () => appStore.updateDeliverable(deal.id, item.id, { status: before }),
      onUndo: () => toast(`${name}: back to ${before === "approval" ? "waiting on the brand" : "drafting"}.`),
    });
  };

  return (
    <>
      {controlled === undefined && <Button variant={variant} size={compact || small ? "sm" : "md"} icon={compact ? undefined : Check} onClick={() => setOpen(true)} className={compact ? "min-w-0 flex-auto !px-1 !text-[12px] !tracking-[-0.01em]" : undefined}>Brand approved</Button>}
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={`Mark ${name} approved?`}
        description={<>For an approval that came by chat, a call or email, not through the review link.</>}
        placement="dialog"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button><Button variant="primary" icon={Check} loading={busy} loadingLabel="Saving…" onClick={() => void approve()}>Mark approved</Button></>}
      >
        <fieldset className="pb-1">
          <legend className="text-[14px] font-semibold text-ink">Where did {who} say so?</legend>
          <div className="mt-2 inline-flex rounded-xl bg-inset p-1" role="radiogroup" aria-label={`Where did ${who} say so?`}>
            {VIA.map((entry) => (
              <button key={entry.id} type="button" role="radio" aria-checked={via === entry.id} onClick={() => setVia(entry.id)} className={cx("dd-press rounded-lg px-3 py-1.5 text-[14px] font-semibold", via === entry.id ? "bg-surface text-ink shadow-raised" : "text-ink-2 hover:text-ink")}>{entry.label}</button>
            ))}
          </div>
          <p className="mt-3 text-caption text-ink-3">Only your deal changes. Nothing is sent to {who}. You can undo it for a few seconds after.</p>
        </fieldset>
      </Sheet>
    </>
  );
}
