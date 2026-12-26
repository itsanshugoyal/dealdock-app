"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUp, ChevronRight, Mail, PlugZap } from "lucide-react";
import { Docky } from "../docky";
import { buttonClasses } from "../ui/button-classes";
import { cx } from "../ui/cx";
import { EmptyState } from "../ui/feedback";
import { usePoll } from "../use-poll";
import { emptyInboxWords, replySpeedWords, type EmptyInboxStatus } from "../../lib/inbox-rules";
import { appStore, useInsights } from "../../lib/use-demo";

/**
 * The Inbox list's whole-page states (design guide 02): the first run, the first sync, all caught up, a search with no
 * match, one creator that needs reconnecting, and the "N new · Show" pill. The words come from the sheet.
 */

/** First run: nothing connected. One card; Connect Instagram is the main button and email sits beside it. */
export function FirstRun({ openAccess }: { openAccess: boolean }) {
  return (
    <EmptyState
      as="h2"
      docky="happy"
      className="mx-auto max-w-md py-16"
      title="Connect Instagram to bring in your DMs"
      description={
        <>
          DealDock reads your brand DMs, spots the deals, and drafts replies in your voice. Nothing sends without you.
          <span className="mt-1 block text-ink-3">{openAccess ? "About a minute. You can disconnect any time in Settings." : "Instagram is in a private pilot, so you'll be added as a Tester first. The next screen walks you through it."}</span>
        </>
      }
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/onboarding" className={buttonClasses({ variant: "primary" })}>Connect Instagram</Link>
          <Link href="/settings#email" className={buttonClasses({ variant: "secondary" })}><Mail aria-hidden size={16} />Add an email inbox</Link>
        </div>
      }
    />
  );
}

/** How often the first sync checks whether the scan is over. */
const SCAN_POLL = { delays: [3_000, 5_000, 10_000], maxMs: 10 * 60_000 } as const;

/** Connected, and nothing has arrived: still reading the last 30 days, or done and waiting for new messages. No made-up progress. */
export function FirstSync() {
  const [read, setStatus] = useState<EmptyInboxStatus | null>(null);
  const expired = usePoll(async () => {
    try {
      const next = (await appStore.getLeakScan()).status;
      setStatus(next);
      return next !== "running";
    } catch {
      setStatus("error");
      return true;
    }
  }, { ...SCAN_POLL, enabled: true, immediate: true });
  const status = expired ? "error" : read;
  if (!status) return null;
  const words = emptyInboxWords(status);
  return <EmptyState as="h2" docky={status === "running" ? "thinking" : "happy"} className="mx-auto max-w-md py-16" title={words.title} description={words.description} />;
}

/** All caught up, with the other tabs that still have work and, quietly, how fast replies went out this week. */
export function CaughtUp({ followUps, check, onFollowUps, onCheck }: { followUps: number; check: number; onFollowUps: () => void; onCheck: () => void }) {
  const speed = replySpeedWords(useInsights(6).data?.speed);
  return (
    <div className="mx-auto flex max-w-xs flex-col items-center px-6 py-14 text-center">
      <Docky mood="wink" size={88} className="mb-3" />
      <p className="text-heading text-ink">All caught up</p>
      <p className="mt-1 text-body text-ink-2">Every DM that needs a reply has one. New DMs land here as they arrive; Docky checks every minute while this tab is open.</p>
      {(followUps > 0 || check > 0) && (
        <div className="mt-4 grid justify-items-center gap-1.5">
          {followUps > 0 && <button type="button" onClick={onFollowUps} className="dd-press inline-flex min-h-9 items-center gap-0.5 text-label font-semibold text-brand">{followUps} {followUps === 1 ? "follow-up is" : "follow-ups are"} due<ChevronRight aria-hidden size={14} /></button>}
          {check > 0 && <button type="button" onClick={onCheck} className="dd-press inline-flex min-h-9 items-center gap-0.5 text-label font-semibold text-review">{check} to check<ChevronRight aria-hidden size={14} /></button>}
        </div>
      )}
      {speed && <p className="mt-5 text-caption text-ink-3">{speed}</p>}
    </div>
  );
}

/** A search with no match, in any view (02 · C). */
export function NoMatches({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <div className="mx-auto flex max-w-xs flex-col items-center px-6 py-16 text-center">
      <Docky mood="happy" size={64} className="mb-3" />
      <p className="text-[15px] font-semibold text-ink">Nothing matches &ldquo;{query.trim()}&rdquo;</p>
      <p className="mt-1 text-[13px] leading-[19px] text-ink-2">Search looks at names, handles, subjects and the latest message in every view.</p>
      <button type="button" onClick={onClear} className={buttonClasses({ variant: "secondary", size: "sm", className: "mt-3" })}>Clear search</button>
    </div>
  );
}

/** One creator needs reconnecting: amber, not red, because the others still work. */
export function ReconnectBanner({ handles }: { handles: string[] }) {
  if (!handles.length) return null;
  return (
    <div role="status" className="mx-2 mt-2 flex items-center gap-2 rounded-xl bg-waiting-tint px-3 py-2 text-[13px] text-ink">
      <PlugZap aria-hidden size={16} className="shrink-0 text-waiting" />
      <span className="min-w-0 flex-1"><b className="font-semibold">{handles.map((handle) => `@${handle}`).join(", ")}</b> needs reconnecting. The other creators still work.</span>
      <Link href="/settings#instagram" className="dd-press shrink-0 font-semibold text-waiting">Reconnect</Link>
    </div>
  );
}

/** "3 new · Show": new rows wait here so the list never moves under the pointer. */
export function NewRowsPill({ count, onShow }: { count: number; onShow: () => void }) {
  if (count <= 0) return null;
  return (
    <div className="pointer-events-none sticky top-1 z-20 flex justify-center">
      <button type="button" onClick={onShow} className={cx("dd-press dd-fade-in pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[13px] font-semibold text-on-primary shadow-card")}>
        <ArrowUp aria-hidden size={13} />{count} new · Show
      </button>
    </div>
  );
}
