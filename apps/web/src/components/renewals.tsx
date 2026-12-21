"use client";

import { useEffect, useState } from "react";
import { dealRevenueMinor, type DealDto, type RenewalDto } from "@dealdock/core";
import { Copy } from "lucide-react";
import { dealWith, deliverableName } from "../lib/deals";
import { compactCount, formatDate } from "../lib/format";
import { errorMessage } from "../lib/snapshot";
import { appStore, useMoneyContext } from "../lib/use-demo";
import { SaveError, useLast } from "./sheet-parts";
import { Button } from "./ui/button";
import { TextArea } from "./ui/field";
import { Skeleton } from "./ui/feedback";
import { MoneyValue } from "./ui/money-value";
import { Sheet } from "./ui/sheet";
import { toastAction } from "./ui/toast";

/** A deal's pitch opens in its conversation and is drafted there once (?pitch=); without one it is text to copy. */
export const pitchHref = (deal: Pick<DealDto, "id" | "threadId">) => `/thread/${encodeURIComponent(deal.threadId!)}?pitch=${encodeURIComponent(deal.id)}`;

/**
 * "Not now" on a brand worth pitching again (Docky's finds on Today): it
 * comes back only after another paid deal. Nothing is sent from Today: the
 * pitch is a draft to approve in its conversation, or text to copy
 * (CopyPitchSheet) when the deal has no conversation.
 */
export function useRenewalNotNow(deal: DealDto) {
  const [busy, setBusy] = useState(false);
  const notNow = async () => {
    setBusy(true);
    await toastAction(() => appStore.handleRenewal(deal.id, "not_now"), { success: `Okay. ${dealWith(deal)} comes back here only after another paid deal.`, fallback: "That didn't save. Try again." });
    setBusy(false);
  };
  return { busy, notNow };
}

/** Why pitch them now: what they paid and when, their best post's views when results were recorded, festive season. */
export function RenewalDetail({ renewal }: { renewal: RenewalDto }) {
  const { deal, festive } = renewal;
  const { locale, timezone } = useMoneyContext();
  const best = deal.terms.deliverables.reduce<{ label: string; views: number } | null>((top, item) => {
    const views = item.metrics?.views ?? null;
    return views !== null && views > (top?.views ?? 0) ? { label: deliverableName(item.label).toLowerCase(), views } : top;
  }, null);
  return (
    <>
      Paid <MoneyValue minor={dealRevenueMinor(deal)} mode="exact" className="font-semibold text-ink-2" />{deal.paidAt && <> on {formatDate(deal.paidAt, locale, timezone, { day: "numeric", month: "short" })}</>}
      {best && <> · your {best.label} got {compactCount(best.views, locale)} views</>}
      {festive && <> · festive budgets are being set now</>}
    </>
  );
}

/**
 * A pitch for a paid deal agreed outside DealDock: there's no conversation to
 * send it from, so DealDock writes it in the creator's voice to copy into
 * Instagram or an email. Copying counts as pitching them.
 */
export function CopyPitchSheet({ deal, onClose }: { deal: DealDto | null; onClose: () => void }) {
  const shown = useLast(deal);
  const [text, setText] = useState("");
  const [state, setState] = useState<"writing" | "ready" | "failed">("writing");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!deal) return;
    let live = true;
    setState("writing");
    setError(null);
    appStore.draftForDeal(deal.id).then(
      (body) => { if (live) { setText(body); setState("ready"); } },
      (failure) => { if (live) { setError(errorMessage(failure, "DealDock couldn't write a pitch right now. Try again.")); setState("failed"); } },
    );
    return () => { live = false; };
  }, [deal]);

  const copy = async () => {
    if (!deal) return;
    if (!navigator.clipboard) { setError("Couldn't copy it. Select the text and copy it yourself."); return; }
    setBusy(true);
    try {
      await navigator.clipboard.writeText(text.trim());
    } catch {
      setBusy(false);
      setError("Couldn't copy it. Select the text and copy it yourself.");
      return;
    }
    const saved = await toastAction(() => appStore.handleRenewal(deal.id, "copied"), { success: "Copied. Send it from Instagram or your email.", fallback: "Copied, but DealDock couldn't take it off Today. Use Not now." });
    setBusy(false);
    if (saved) onClose();
  };

  return (
    <Sheet
      open={deal !== null}
      onClose={onClose}
      title={shown ? `Pitch ${dealWith(shown)} again` : "Pitch again"}
      description="Agreed outside DealDock, so there's no conversation to send it from. Check it, then copy it and send it yourself."
      placement="center"
      footer={<Button variant="primary" size="lg" fullWidth icon={Copy} disabled={state !== "ready" || !text.trim()} loading={busy} loadingLabel="Copying…" onClick={() => void copy()}>Copy the pitch</Button>}
    >
      <div className="flex flex-col gap-3">
        {state === "writing" ? (
          <div role="status" className="flex flex-col gap-2"><span className="sr-only">Writing it in your voice…</span><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-4/5" /><Skeleton className="h-4 w-3/5" /></div>
        ) : state === "ready" ? (
          <TextArea label="Your pitch" rows={6} value={text} onChange={(event) => setText(event.target.value)} helper="Written in your voice from this deal. Nothing is sent." />
        ) : null}
        <SaveError message={error} />
      </div>
    </Sheet>
  );
}
