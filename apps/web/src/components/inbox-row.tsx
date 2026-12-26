"use client";

import Link from "next/link";
import { memo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { NextStep } from "@dealdock/core";
import { pipelineStage } from "@dealdock/core";
import { Archive, ArrowRight, CalendarDays, Clock, Copy, ExternalLink, Handshake, Hourglass, Mic, PenLine, ShieldAlert, Undo2 } from "lucide-react";
import { atHandle, displayName, listTime, replyWindowInfo, textLang } from "../lib/format";
import { markMatch, viewWords } from "../lib/inbox-rules";
import { NEXT_STEP_TEXT, nextStepIcon, nextStepTone } from "../lib/next-step";
import { appStore, useMoneyContext, type DemoThread } from "../lib/use-demo";
import { StageChip } from "./pipeline";
import { cx } from "./ui/cx";
import { MoneyValue } from "./ui/money-value";
import { Avatar, VerifiedBadge } from "./ui/sender";
import { Sheet } from "./ui/sheet";
import { toast } from "./ui/toast";

/**
 * One conversation in the Inbox list (Inbox redesign, 16 December; the
 * mockup's left column). Two lines and a chip: who and when; what they said
 * and what it could be worth; then Docky's next step on the left, and one
 * status mark plus, with every creator in scope, whose inbox it is. The
 * selected row is a white card with an orange edge; the others have no fill.
 */
export const InboxListRow = memo(function InboxListRow({ thread, href, now, step, selected = false, unread = false, creator = null, deal = null, dealLate = false, query = "" }: {
  thread: DemoThread;
  href: string;
  now: number;
  /** lib/next-step rowNextStep: the words come from NEXT_STEP_TEXT. */
  step: NextStep | null;
  selected?: boolean;
  /** A message came in after this conversation was last opened in this browser (lib/inbox-seen). */
  unread?: boolean;
  /** All creators in scope: whose inbox this conversation is in. */
  creator?: string | null;
  /** Deals workspace: what's due on this conversation's deal ("Reel due Fri"). */
  deal?: string | null;
  dealLate?: boolean;
  /** A search result: the matched words are marked, and the row names the view it's in instead of a status. */
  query?: string;
}) {
  const { timezone, locale } = useMoneyContext();
  const name = displayName(thread.participant, thread.handle);
  const email = thread.channel === "email";
  const review = thread.routedTo === "review_queue";
  const answered = !thread.unreplied || thread.state !== "open";
  // A message that looks like a scam never shows money.
  const value = thread.estValueMaxMinor !== null && !review && !thread.scamReason;
  const stage = review ? null : pipelineStage(thread);
  const status = query ? <span className="text-ink-3">{viewWords(thread)}</span> : statusMark(thread, now, deal, dealLate);
  // Long-press (a phone) or the context menu opens the row's menu in a bottom sheet; there are no swipe actions (design guide 11 · A5).
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const timer = useRef<number | null>(null);
  const pressed = useRef(false);
  const cancel = () => { if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; } };
  return (
    <>
    <Link
      href={href}
      onContextMenu={(event) => { event.preventDefault(); pressed.current = true; setMenu(true); }}
      onPointerDown={(event) => { if (event.pointerType !== "touch") return; pressed.current = false; cancel(); timer.current = window.setTimeout(() => { pressed.current = true; setMenu(true); }, 500); }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onClick={(event) => { if (pressed.current) { event.preventDefault(); pressed.current = false; } }}
      aria-current={selected ? "true" : undefined}
      data-thread-row={thread.id}
      data-channel={thread.channel ?? "instagram"}
      className={cx(
        "dd-row-press group relative mx-2 flex min-w-0 items-start gap-3 rounded-xl border px-3 py-2.5 outline-none",
        selected ? "border-hairline bg-surface shadow-card" : "border-transparent hover:bg-[color-mix(in_oklab,var(--dd-inset)_70%,transparent)]",
        "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus",
      )}
    >
      {/* The orange edge sits on the list's own left edge, beside the card. */}
      {selected && <span aria-hidden className="absolute -left-2 inset-y-1.5 w-[3px] rounded-r-full bg-brand" />}
      <Avatar handle={thread.handle} name={thread.participant.name} src={thread.participant.avatarUrl} size={40} channel={thread.channel} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <p className={cx("flex min-w-0 flex-1 items-center gap-1 text-[14.5px] leading-5 tracking-[-0.01em] text-ink", answered ? "font-medium" : "font-semibold")}>
            <bdi className="truncate"><Marked text={name} query={query} /></bdi>
            {thread.participant.verified && <VerifiedBadge size={14} title="Verified" className="shrink-0" />}
            {unread && <span className="ml-0.5 h-[7px] w-[7px] shrink-0 rounded-full bg-brand"><span className="sr-only">, new message</span></span>}
            <span className="sr-only">, {atHandle(thread.handle)}, {email ? "email" : "Instagram"}</span>
          </p>
          <span className="shrink-0 text-caption tabular-nums text-ink-3">{listTime(thread.lastMessageAt, now, locale, timezone)}</span>
        </div>
        <div className="mt-0.5 flex items-baseline gap-2">
          {/* An email reads like email (its subject first), a DM like chat. */}
          <p lang={textLang(thread.preview)} className={cx("min-w-0 flex-1 truncate text-[13.5px] leading-5", answered ? "text-ink-3" : "text-ink-2")}>
            {email && thread.subject && <><bdi className={cx("text-ink", answered ? "font-medium" : "font-semibold")}><Marked text={thread.subject} query={query} /></bdi><span className="text-ink-3"> · </span></>}
            {thread.hasAudio && !thread.preview
              ? <span className="inline-flex items-center gap-1"><Mic aria-hidden size={13} />Voice note</span>
              : <>{thread.previewOutbound && <span className="text-ink-3">You: </span>}<bdi><Marked text={thread.preview} query={query} /></bdi></>}
          </p>
          {thread.scamReason
            ? <span className="shrink-0 text-[13px] font-semibold leading-5 text-danger">Possible scam</span>
            : value && <MoneyValue minor={thread.estValueMinMinor ?? thread.estValueMaxMinor!} maxMinor={thread.estValueMaxMinor} source={thread.estValueSource} kind="estimate" estimatePrefix={false} className="shrink-0 text-[13.5px] font-semibold text-ink" />}
        </div>
        {(step || stage || status || creator) && (
          <div className="mt-1.5 flex min-h-6 min-w-0 items-center gap-2">
            {step ? <StepChip step={step} selected={selected} draft={thread.draftReady} /> : <span className="flex-1" />}
            <span className="ml-auto flex min-w-0 shrink-0 items-center gap-2 text-caption">
              {/* At most one status mark (rule 3): the coach stage shows only when nothing more pressing does. */}
              {status ?? (stage && <StageChip stage={stage} />)}
              {creator && (
                <span title={`@${creator}`} className="inline-flex shrink-0">
                  <Avatar handle={creator} size={18} />
                  <span className="sr-only">, in @{creator}&apos;s inbox</span>
                </span>
              )}
            </span>
          </div>
        )}
      </div>
    </Link>
    <Sheet open={menu} onClose={() => setMenu(false)} title={name} placement="center" initialFocus="title">
      <ul className="flex flex-col pb-2 pt-1">
        <li><button type="button" className={MENU_ROW} onClick={() => { setMenu(false); router.push(href); }}><ArrowRight aria-hidden size={18} className="text-ink-3" />Open</button></li>
        {thread.state !== "closed" && (
          <li>
            <button type="button" className={MENU_ROW} onClick={() => {
              setMenu(false);
              const next = thread.state === "waiting" ? "open" : "waiting";
              void appStore.setState(thread.id, next).then(
                () => toast(next === "waiting" ? "Moved to Waiting." : "Back in your inbox.", { action: { label: "Undo", onClick: () => void appStore.setState(thread.id, thread.state === "waiting" ? "waiting" : "open") } }),
                () => toast("That didn't save. Try again.", { tone: "error" }),
              );
            }}>
              {thread.state === "waiting" ? <Undo2 aria-hidden size={18} className="text-ink-3" /> : <Hourglass aria-hidden size={18} className="text-ink-3" />}{thread.state === "waiting" ? "Back to open" : "Move to waiting"}
            </button>
          </li>
        )}
        {!email && <li><a href={`https://ig.me/m/${encodeURIComponent(thread.handle)}`} target="_blank" rel="noopener noreferrer" className={MENU_ROW} onClick={() => setMenu(false)}><ExternalLink aria-hidden size={18} className="text-ink-3" />Open in Instagram</a></li>}
        <li><button type="button" className={MENU_ROW} onClick={() => { setMenu(false); void navigator.clipboard?.writeText(email ? thread.handle : atHandle(thread.handle)).then(() => toast("Copied.", { tone: "success" }), () => toast("Couldn't copy it.", { tone: "error" })); }}><Copy aria-hidden size={18} className="text-ink-3" />{email ? "Copy their address" : "Copy their handle"}</button></li>
        {thread.state !== "closed" && !review && (
          <li>
            <button type="button" className={MENU_ROW} onClick={() => {
              setMenu(false);
              const before = thread.state;
              void appStore.setState(thread.id, "closed").then(
                () => toast("Conversation closed.", { action: { label: "Undo", onClick: () => void appStore.setState(thread.id, before) } }),
                () => toast("That didn't save. Try again.", { tone: "error" }),
              );
            }}><Archive aria-hidden size={18} className="text-ink-3" />Close conversation</button>
          </li>
        )}
      </ul>
    </Sheet>
    </>
  );
});

/** One line of the row's long-press menu. */
const MENU_ROW = "dd-press flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left text-[15px] font-medium text-ink hover:bg-inset";

/** The words a search matched, marked in place. */
export function Marked({ text, query }: { text: string; query: string }) {
  const hit = query ? markMatch(text, query) : null;
  if (!hit) return <>{text}</>;
  return <>{hit.before}<mark className="rounded-[3px] bg-docky-tint text-inherit shadow-[0_0_0_1px_var(--dd-docky-tint)]">{hit.match}</mark>{hit.after}</>;
}

/**
 * Docky's next step: grey, brand-tinted on the selected row, red for a likely scam, emerald for a deal to record and violet for
 * a label to check. A pencil says Docky has written the reply for you to review; any other step is an arrow (03 · B6).
 * Today's Reply next uses it too.
 */
export function StepChip({ step, selected = false, draft = false }: { step: NextStep; selected?: boolean; draft?: boolean }) {
  const tone = nextStepTone(step);
  const Icon = tone === "danger" ? ShieldAlert : tone === "money" ? Handshake : nextStepIcon(step, draft) === "pencil" ? PenLine : ArrowRight;
  return (
    <span
      data-next-step={step}
      className={cx(
        "inline-flex h-6 min-w-0 shrink items-center gap-1 rounded-full px-2.5 text-[12.5px] font-medium",
        tone === "danger" ? "bg-danger-tint text-danger" : tone === "money" ? "bg-money-tint text-recovered" : tone === "review" ? "bg-review-tint text-review" : selected ? "bg-brand-tint text-brand" : "bg-inset text-ink-2",
      )}
    >
      <Icon aria-hidden size={13} className="shrink-0" />
      <span className="sr-only">Next: </span>
      <span className="truncate">{NEXT_STEP_TEXT[step]}</span>
    </span>
  );
}

/**
 * One status mark at most, the most pressing first (Inbox guide 03 · D): a
 * reply window closing within six hours (red only in its last hour), what's
 * due on an agreed deal (amber when late), or how long it has been quiet.
 * Nothing Docky's chip already says: the pencil is the draft, "Record the
 * deal" is the yes.
 */
export function statusMark(thread: DemoThread, now: number, deal: string | null = null, dealLate = false): ReactNode {
  const window = replyWindowInfo(thread.replyWindow, now, "row");
  // Check rows say it once, in the violet chip; a scam row says it in red where the worth would be.
  if (thread.routedTo === "review_queue") return null;
  // The clock shows only in its last 6 hours: warm (Docky's ink), red in the last hour (12 · B).
  if (thread.unreplied && thread.state === "open" && window.visible && !window.closed) {
    return (
      <span className={cx("inline-flex items-center gap-1 font-semibold tabular-nums", window.tone === "danger" ? "text-danger" : "text-docky-ink")}>
        <Clock aria-hidden size={12} /><span className="sr-only">Reply window: </span>{window.text.replace(/ left$/, "")}<span className="sr-only"> left</span>
      </span>
    );
  }
  if (deal) return <span className={cx("inline-flex min-w-0 items-center gap-1", dealLate ? "font-semibold text-waiting" : "text-ink-2")}>{dealLate ? <Clock aria-hidden size={12} className="shrink-0" /> : <CalendarDays aria-hidden size={12} className="shrink-0" />}<span className="max-w-[9rem] truncate">{deal}</span></span>;
  // Your message was last: how long it has been quiet, or how long you've waited (03 · D).
  if (thread.previewOutbound && (thread.nudgeDue || thread.state === "waiting")) {
    const days = Math.floor((now - thread.lastMessageAt) / 86_400_000);
    const word = thread.nudgeDue ? "Quiet" : "Waiting";
    return <span className="text-ink-3">{days >= 1 ? `${word} ${days} ${days === 1 ? "day" : "days"}` : word}</span>;
  }
  if (thread.state === "waiting" && !thread.nudgeDue) return <span className="text-ink-3">Waiting</span>;
  return null;
}
