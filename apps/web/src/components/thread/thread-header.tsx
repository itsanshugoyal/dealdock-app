"use client";

import { ChevronDown } from "lucide-react";
import { confidenceReason, confidenceWords } from "../../lib/format";
import type { DemoMessage, DemoThread } from "../../lib/use-demo";
import { cx } from "../ui/cx";
import { MoneyValue } from "../ui/money-value";
import { usePopover } from "../ui/popover";
import { SenderCard, VerifiedBadge } from "../ui/sender";

/**
 * The sender's name in the conversation header, and the card it opens beneath it: who they are, how they found
 * the creator, sales together, and how sure DealDock is about what they asked. The one way in to sender details.
 */
export function SenderName({ view, name, recipient, email, classification, scam }: {
  view: DemoThread;
  name: string;
  recipient: string;
  email: boolean;
  classification: DemoMessage["classification"] | null;
  scam: boolean;
}) {
  const popover = usePopover("start");
  return (
    <>
      <h1 className="flex min-w-0 items-center text-[16px] font-semibold leading-5 tracking-[-0.01em] text-ink">
        <button
          type="button"
          {...popover.triggerProps}
          aria-haspopup="dialog"
          title="About this sender"
          className="dd-press -mx-1.5 flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 outline-none hover:bg-inset focus-visible:ring-2 focus-visible:ring-focus"
        >
          <bdi className="truncate">{name}</bdi>
          {view.participant.verified && <VerifiedBadge size={15} title="Verified" className="shrink-0" />}
          {view.participant.name?.trim() && !email && <span className="sr-only"> {recipient}</span>}
          <ChevronDown aria-hidden size={15} className={cx("shrink-0 text-ink-3 transition-transform", popover.open && "rotate-180")} />
        </button>
      </h1>
      <div {...popover.popoverProps} role="dialog" aria-label="About this sender" className="dd-popover w-[min(360px,calc(100vw-16px))] p-3.5">
        {popover.open && (
          <>
            <SenderCard participant={view.participant} variant="panel" source={view.source} firstMessageAt={view.messages[0]?.sentAt ?? null} />
            {classification && (
              <div className="mt-3 rounded-xl bg-inset px-3.5 py-3">
                <p className="text-label font-semibold text-ink">{confidenceWords(classification.confidence, classification.label)}</p>
                <p className="mt-0.5 text-[13.5px] leading-5 text-ink-2">{confidenceReason(classification.rationale ?? view.rationale)}</p>
                {view.estValueMaxMinor !== null && !scam && (
                  <p className="mt-2 text-[13.5px] leading-5 text-ink-2">Could be worth <MoneyValue minor={view.estValueMinMinor ?? view.estValueMaxMinor} maxMinor={view.estValueMaxMinor} kind="estimate" estimatePrefix={false} className="font-semibold text-ink" />: a signal from what they asked, who they are and your prices, not a promise.</p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
