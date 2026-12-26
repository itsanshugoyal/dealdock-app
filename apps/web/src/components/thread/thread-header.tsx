"use client";

import type { ReactNode } from "react";
import { estimateSourceText } from "@dealdock/core";
import { ChevronDown, Copy, ExternalLink, ShieldAlert, TriangleAlert, X } from "lucide-react";
import { compactCount, confidenceWords, formatDate, pluralize } from "../../lib/format";
import type { DemoMessage, DemoThread } from "../../lib/use-demo";
import { useMoneyContext } from "../../lib/use-demo";
import { Button, buttonClasses, IconButton } from "../ui/button";
import { cx } from "../ui/cx";
import { MoneyValue } from "../ui/money-value";
import { usePopover } from "../ui/popover";
import { Avatar, sourceText, VerifiedBadge } from "../ui/sender";
import { toast } from "../ui/toast";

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
      <div {...popover.popoverProps} role="dialog" aria-label="About this sender" className="dd-popover w-[min(380px,calc(100vw-16px))] p-0">
        {popover.open && <SenderPanel view={view} name={name} recipient={recipient} email={email} classification={classification} scam={scam} onClose={popover.close} />}
      </div>
    </>
  );
}

/** Who they are, how they found the creator, sales together, how sure DealDock is and what it could be worth (05 · B2). */
function SenderPanel({ view, name, recipient, email, classification, scam, onClose }: {
  view: DemoThread;
  name: string;
  recipient: string;
  email: boolean;
  classification: DemoMessage["classification"] | null;
  scam: boolean;
  onClose: () => void;
}) {
  const { locale, timezone } = useMoneyContext();
  const { participant } = view;
  const first = view.messages[0]?.sentAt ?? null;
  const found = sourceText(view.source);
  const reason = (classification?.rationale ?? view.rationale)?.trim();
  const rows: Array<[string, ReactNode]> = [
    ...(found ? [["Found you through", found] as [string, ReactNode]] : []),
    ...(first ? [["First wrote", formatDate(first, locale, timezone)] as [string, ReactNode]] : []),
    ["Sales together", participant.closedDeals > 0
      ? <><MoneyValue minor={participant.closedTotalMinor} mode="exact" kind="confirmed" className="font-semibold" /> · {participant.closedDeals} {pluralize(participant.closedDeals, "sale")}</>
      : "None yet"],
    ...(classification ? [["How sure DealDock is", <>{confidenceWords(classification.confidence, classification.label)}{reason && <span className="mt-0.5 block text-ink-3">{reason}</span>}</>] as [string, ReactNode]] : []),
    ...(view.estValueMaxMinor !== null && !scam ? [["Could be worth", <><MoneyValue minor={view.estValueMinMinor ?? view.estValueMaxMinor} maxMinor={view.estValueMaxMinor} source={view.estValueSource} kind="neutral" className="font-semibold" /> · {estimateSourceText(view.estValueSource) ?? "Docky's estimate"}</>] as [string, ReactNode]] : []),
  ];
  return (
    <>
      <div className="flex items-center gap-2 pl-4 pr-2 pt-2">
        <p className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink"><bdi>{name}</bdi></p>
        <IconButton size="sm" label="Close" icon={X} onClick={onClose} />
      </div>
      <div className="flex items-center gap-3 px-4 pb-1 pt-1">
        <Avatar handle={view.handle} name={participant.name} src={participant.avatarUrl} size={44} channel={view.channel} />
        <div className="min-w-0">
          <p className="flex min-w-0 items-center gap-1 text-[14px] font-semibold text-ink"><bdi className="truncate">{recipient}</bdi>{participant.verified && <VerifiedBadge size={14} title="Verified" className="shrink-0" />}</p>
          <p className="text-[13px] leading-5 text-ink-3">
            {[participant.followerCount !== null ? `${compactCount(participant.followerCount, locale)} followers` : null, participant.followsYou === null ? null : participant.followsYou ? "follows you" : "doesn't follow you"].filter(Boolean).join(" · ") || (email ? "Writes by email" : "Followers not shown yet")}
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-[132px_minmax(0,1fr)] gap-x-3 gap-y-2 px-4 pb-4 pt-3 text-[13px] leading-5">
        {rows.map(([term, value]) => <div key={term} className="contents"><dt className="text-ink-2">{term}</dt><dd className="min-w-0 text-ink">{value}</dd></div>)}
      </dl>
      <div className="flex justify-end rounded-b-[inherit] border-t border-hairline bg-inset/60 px-3.5 py-2.5">
        {email
          ? <Button size="sm" variant="secondary" icon={Copy} onClick={() => void navigator.clipboard?.writeText(view.handle).then(() => toast("Copied.", { tone: "success" }), () => toast("Couldn't copy it.", { tone: "error" }))}>Copy their address</Button>
          : <a href={`https://www.instagram.com/${encodeURIComponent(view.handle.replace(/^@/, ""))}/`} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "secondary", size: "sm" })}><ExternalLink aria-hidden size={14} />Open on Instagram</a>}
      </div>
    </>
  );
}

/** A warning about the sender, the first thing under the header and as wide as it (05 · A8): red for a likely scam, amber for something to check. */
export function SenderWarning({ tone, title, children, action }: { tone: "danger" | "waiting"; title: string; children: ReactNode; action?: ReactNode }) {
  const Icon = tone === "danger" ? ShieldAlert : TriangleAlert;
  return (
    <div role="note" className={cx("border-t", tone === "danger" ? "border-[color-mix(in_oklab,var(--dd-danger)_18%,transparent)] bg-danger-tint" : "border-[color-mix(in_oklab,var(--dd-waiting)_22%,transparent)] bg-waiting-tint")}>
      <div className="mx-auto flex max-w-[1040px] flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 md:px-5">
        <p className="flex min-w-0 flex-1 basis-64 items-start gap-2.5 text-[13.5px] leading-5 text-ink">
          <Icon aria-hidden size={17} className={cx("mt-px shrink-0", tone === "danger" ? "text-danger" : "text-waiting")} />
          <span><b className="font-semibold">{title}</b> {children}</span>
        </p>
        {action}
      </div>
    </div>
  );
}
