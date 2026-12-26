"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { isDealOpen, isMoneyOpen, type ClassificationLabel, type DealDto, type DraftPurpose } from "@dealdock/core";
import { AudioLines, BellRing, Check, CheckCheck, ChevronDown, ChevronRight, Clock, Copy, ExternalLink, Hourglass, Inbox, ListChecks, Lock, PenLine, PlugZap, ScanSearch, SkipForward } from "lucide-react";
import { openInvoice } from "../lib/deals";
import type { MoneyWordsContext } from "../lib/deal-words";
import { searchFor } from "../lib/deal-page";
import { replyTimer, timerText, timerTone, type BriefItem } from "../lib/docky-brief";
import { atHandle, confidenceWords, displayName, formatTime, labelText, textLang, toCheck } from "../lib/format";
import { useOnline, useShortcut } from "../lib/keyboard";
import { holdNewItems, keyOf } from "../lib/live-refresh";
import { sendBlocker } from "../lib/send-check";
import { errorMessage } from "../lib/snapshot";
import { runUndoable } from "../lib/undo";
import { appStore, useApp, useEmailAccounts, useFeature, useMoneyContext, useThread, type DemoThread } from "../lib/use-demo";
import { BrandApprovedButton } from "./deal/brand-approved";
import { DateChip } from "./deal/date-chip";
import { MarkPaidDialog, type MarkPaid } from "./deal/mark-paid-dialog";
import { useNextUpActions } from "./deal/next-up-actions";
import { ReminderSheet } from "./deal/reminder-sheet";
import { PaidSheet, type Paying } from "./deals";
import { DockyMark } from "./docky";
import { LeftToYouNote } from "./thread/composer";
import { Button, buttonClasses } from "./ui/button";
import { cx } from "./ui/cx";
import { Skeleton } from "./ui/feedback";
import { LABEL_META } from "./ui/label-chip";
import { Menu } from "./ui/menu";
import { MoneyValue } from "./ui/money-value";
import { Avatar } from "./ui/sender";
import { toast } from "./ui/toast";

const STEP_ICON = { reconnect: PlugZap, overdue: BellRing, deal_todo: ListChecks, followup: Hourglass, check: ScanSearch, reply: Clock, calm: Inbox } as const;

/** "Remind TeaLeaf" already says what the button does; "Check: 5 messages …" needs the verb first. */
const stepLabel = (item: BriefItem) => (item.title.startsWith(item.cta) ? item.title : `${item.cta}: ${item.title}`);

/*
 * Things done from Tonight in this tab: a send waiting out its undo window, a reminder copied into
 * Instagram, follow-ups skipped. They leave the plan at once and stay off it when Today opens again,
 * until the data says the same (a sent reply is no longer waiting) or the tab reloads.
 */
const doneHere = new Set<string>();

/**
 * Tonight on Today (14 Dec audit §4c; 16 Dec audit: done in place). Docky's plan for the evening:
 * the most urgent thing open, the rest under Up next, each opening right where it is. A reply's draft
 * is approved and sent here; a late payment gets a reminder to approve, or is marked paid;
 * follow-ups go one at a time; a lost connection reconnects; an unsure message is sorted. Every
 * message is a draft until a person approves it, through the same send route and undo window as the
 * conversation, and an Instagram window that closed means copying it into Instagram instead.
 * tonightPlan() gives three things when a reply leads and up to five otherwise; with fewer, the room
 * left says that's everything rather than leaving a gap beside the money card.
 */
export function TonightCard({ items, when = "tonight", deals, now, ctx, loading = false, firstRun = false, className }: {
  items: readonly BriefItem[];
  /** The card's word for the plan: "tonight" beside "Good evening", "today" beside "Good morning". */
  when?: "today" | "tonight";
  /** Open deals, for a late payment's reminder and Mark paid, and a deal to-do's button. */
  deals: readonly DealDto[];
  now: number;
  /** The words and money rules the deal page uses, for Mark paid, the reminder sheet and a deal to-do. */
  ctx: MoneyWordsContext;
  loading?: boolean;
  /** Instagram isn't connected yet (design guide 02 · A1): the card says so, with no second button. */
  firstRun?: boolean;
  className?: string;
}) {
  // Sends waiting out their undo window leave the plan at once; what DealDock can't see done (copied into Instagram, skipped) stays off it in this tab.
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [remembered, setRemembered] = useState<ReadonlySet<string>>(() => new Set(doneHere));
  const [openKey, setOpenKey] = useState<string | null>(null);
  // What the creator typed into each draft (by draft id), so Undo brings their edit back with it.
  const [edits, setEdits] = useState<Record<string, string>>({});
  const hide = (key: string, remember: boolean) => {
    if (remember) { doneHere.add(key); setRemembered(new Set(doneHere)); } else setPending((set) => new Set(set).add(key));
    setOpenKey((open) => (open === key ? null : open));
  };
  const restore = (key: string) => {
    doneHere.delete(key);
    setRemembered(new Set(doneHere));
    setPending((set) => { const next = new Set(set); next.delete(key); return next; });
  };
  // A draft being edited keeps the plan still: what arrives meanwhile waits behind "N new for tonight" (rule 15).
  const [editors, setEditors] = useState(0);
  const editing = editors > 0;
  const keys = items.map(keyOf);
  const [snapshot, setSnapshot] = useState<string[]>(keys);
  if (!editing && snapshot.join("|") !== keys.join("|")) setSnapshot(keys);
  const held = holdNewItems(snapshot, items, editing);
  const shown = held.shown.filter((item) => !pending.has(keyOf(item)) && !remembered.has(keyOf(item)));
  const first = shown[0];
  const rest = shown.slice(1);
  const calm = !first || first.id === "calm";
  const count = calm ? 0 : shown.length;
  // What the card holds beside the money card (lib/docky-brief tonightPlan): fewer leaves room to fill.
  const room = !loading && !calm && shown.length < (first?.id === "reply" ? 3 : 5);
  const action = (item: BriefItem, autoStart: boolean) => (
    <ItemAction
      item={item}
      deals={deals}
      now={now}
      autoStart={autoStart}
      edits={edits}
      onEdit={(draftId, text) => setEdits((current) => {
        const next = { ...current };
        if (text === null) delete next[draftId]; else next[draftId] = text;
        return next;
      })}
      onDone={(remember) => hide(keyOf(item), remember)}
      onRestore={() => restore(keyOf(item))}
      ctx={ctx}
      onEditing={(on) => setEditors((count) => Math.max(0, count + (on ? 1 : -1)))}
    />
  );
  return (
    <section aria-labelledby="tonight-title" className={cx("flex min-w-0 flex-col rounded-card bg-surface p-4 shadow-card md:p-5", className)}>
      <div className="flex items-center gap-2">
        <h2 id="tonight-title" className="text-heading text-ink">{when === "today" ? "For today" : "Tonight"}</h2>
        {count > 0 && <span className="rounded-full bg-inset px-2 text-caption font-semibold text-ink-2"><span className="sr-only">, </span>{count}<span className="sr-only"> to do</span></span>}
        <span className="ml-auto inline-flex items-center gap-1 text-caption text-ink-3"><Lock aria-hidden size={11} className="shrink-0" />Nothing sends without you</span>
      </div>
      {held.waiting > 0 && !loading && (
        <button type="button" onClick={() => setSnapshot(keys)} className="dd-press mt-3 inline-flex h-7 items-center gap-1.5 self-start rounded-full bg-docky-tint px-3 text-label font-semibold text-docky-ink">
          {held.waiting} new for {when}
        </button>
      )}
      {firstRun && !loading ? (
        <FirstRunTonight />
      ) : loading || !first ? (
        <div className="mt-4 flex items-center gap-3.5"><Skeleton className="h-11 w-11 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-5 w-1/2" /><Skeleton className="h-3.5 w-3/4" /></div></div>
      ) : calm ? (
        <CalmTonight item={first} />
      ) : (
        <div key={keyOf(first)} className="dd-rise">
          <FocusHead item={first} now={now} />
          {action(first, false)}
        </div>
      )}
      {!loading && rest.length > 0 && (
        <div className="mt-4 border-t border-hairline pt-3">
          <h3 className="text-micro uppercase tracking-[0.06em] text-ink-3">Up next</h3>
          <ul className="mt-1">
            {rest.map((item) => {
              const key = keyOf(item);
              const open = openKey === key;
              return (
                <UpNextRow key={key} item={item} open={open} onToggle={() => setOpenKey(open ? null : key)}>
                  {open && action(item, true)}
                </UpNextRow>
              );
            })}
          </ul>
        </div>
      )}
      {room && <AllForTonight when={when} />}
    </section>
  );
}

/** The room left when tonight has fewer things than the card holds (desks, beside the money card): that's everything. */
function AllForTonight({ when }: { when: "today" | "tonight" }) {
  return (
    <div className="mt-4 hidden min-h-[88px] flex-1 flex-col items-center justify-center gap-1 rounded-xl bg-[color-mix(in_oklab,var(--dd-docky-tint)_60%,var(--dd-surface))] px-4 py-4 text-center lg:flex">
      <DockyMark mood="wink" size={40} className="bg-surface shadow-control" />
      <p className="mt-1.5 text-label font-semibold text-ink">That&apos;s everything for {when}</p>
      <p className="text-caption text-ink-3">I&apos;ll add anything new that could pay, right here.</p>
      <Link href="/inbox" className="dd-hit mt-1.5 inline-flex items-center gap-0.5 text-caption font-semibold text-brand hover:text-brand-strong">Open inbox<ChevronRight aria-hidden size={13} /></Link>
    </div>
  );
}

/** Before Instagram is connected: no plan to make yet, and no second Connect button (the hero has it). */
function FirstRunTonight() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center">
      <DockyMark mood="happy" size={52} />
      <h3 className="mt-1 text-[18px] font-bold leading-6 tracking-[-0.025em] text-ink">Once Instagram is connected, I&apos;ll plan your day.</h3>
      <p className="max-w-[320px] text-[13px] leading-[18px] text-ink-3">Replies to send, payments to chase and posts to check will line up here.</p>
    </div>
  );
}

/** Nothing on the plan: Docky, the calm line and the inbox, centred in the card rather than a short row over a gap. */
function CalmTonight({ item }: { item: BriefItem }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center">
      <DockyMark mood="wink" size={52} />
      <h3 className="mt-1 text-[18px] font-bold leading-6 tracking-[-0.025em] text-ink">{item.title}</h3>
      <p className="max-w-[320px] text-[13px] leading-[18px] text-ink-3">{item.detail}</p>
      <Link href={item.href} className={buttonClasses({ variant: "secondary", size: "sm", className: "mt-2" })}>{item.cta}</Link>
    </div>
  );
}

/* ── The thing in focus ───────────────────────────────────────────────── */

/** The top of the thing in focus: who and what for a reply (with its clock), otherwise its icon, title and detail. */
function FocusHead({ item, now }: { item: BriefItem; now: number }) {
  const { locale, timezone } = useMoneyContext();
  const { thread: detail, row } = useThread(item.id === "reply" ? item.threadId : null);
  const thread = detail ?? row;
  if (item.id === "reply" && thread) {
    const timer = replyTimer(thread.replyWindow, now);
    const ask = thread.channel === "email" && thread.subject ? thread.subject : thread.preview;
    const worth = item.estimate && (item.estimate.minMinor ?? item.estimate.maxMinor) !== null
      ? <MoneyValue minor={(item.estimate.minMinor ?? item.estimate.maxMinor)!} maxMinor={item.estimate.maxMinor} source={item.estimate.source} className="font-semibold text-ink-2" />
      : null;
    return (
      <div className="mt-3.5 grid grid-cols-[44px_minmax(0,1fr)] items-center gap-x-3.5 gap-y-3 sm:grid-cols-[44px_minmax(0,1fr)_auto]">
        <Avatar handle={thread.handle} name={thread.participant.name} src={thread.participant.avatarUrl} size={44} channel={thread.channel} />
        <div className="min-w-0">
          <h3 className="text-[18px] font-bold leading-6 tracking-[-0.025em] text-ink">
            <Link href={`/thread/${encodeURIComponent(thread.id)}`} className="hover:underline hover:decoration-hairline hover:underline-offset-4"><bdi>{item.title}</bdi></Link>
          </h3>
          <p className="mt-0.5 line-clamp-2 text-[13px] leading-[18px] text-ink-3 sm:line-clamp-1">
            {detail?.draft ? <bdi lang={textLang(ask)}>{ask}</bdi> : thread.channel === "email" ? "Email" : "Instagram DM"}
            {worth && <> · could be worth {worth}</>}
          </p>
        </div>
        {timer && <ReplyClock msLeft={timer.msLeft} closes={formatTime(timer.closesAt, locale, timezone)} className="col-span-2 sm:col-span-1" />}
      </div>
    );
  }
  const Icon = STEP_ICON[item.id];
  const late = item.id === "overdue" && item.daysLate ? { words: `${item.daysLate} ${item.daysLate === 1 ? "day" : "days"} late`, tone: "waiting" as const } : null;
  const chip = item.id === "deal_todo" ? item.chip ?? null : late;
  return (
    <div className="mt-3.5 flex items-center gap-3.5">
      <span aria-hidden className={cx("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", item.id === "overdue" ? "bg-waiting-tint text-waiting" : item.id === "check" || item.id === "deal_todo" ? "bg-review-tint text-review" : "bg-inset text-ink-2")}><Icon size={20} /></span>
      <div className="min-w-0 flex-1">
        <h3 className="text-[18px] font-bold leading-6 tracking-[-0.025em] text-ink"><bdi>{item.title}</bdi></h3>
        <p className="mt-0.5 text-[13px] leading-[18px] text-ink-3">
          {item.amountMinor ? <><MoneyValue minor={item.amountMinor} mode="exact" kind="neutral" className="font-semibold text-ink-2" /> · </> : null}
          {item.detail}
        </p>
      </div>
      {chip && <DateChip words={chip.words} tone={chip.tone} className="max-sm:hidden" />}
    </div>
  );
}

/** The clock on the reply in focus: calm on a warm tint, red only in its last ten minutes. */
function ReplyClock({ msLeft, closes, className }: { msLeft: number; closes: string; className?: string }) {
  const danger = timerTone(msLeft) === "danger";
  return (
    <p className={cx("flex items-center gap-2.5 rounded-xl py-2 pl-2 pr-3", danger ? "bg-danger-tint shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-danger)_22%,transparent)]" : "bg-docky-tint shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-docky)_20%,transparent)]", className)}>
      <span aria-hidden className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-surface shadow-control", danger ? "text-danger" : "text-docky")}><Clock size={17} /></span>
      <span className="min-w-0">
        <b className={cx("block text-[16px] font-bold leading-[18px] tracking-[-0.02em] tabular-nums", danger ? "text-danger" : "text-ink")}>{timerText(msLeft)}</b>
        <span className="text-caption text-ink-3">left · closes {closes}</span>
      </span>
    </p>
  );
}

/** A slim row under "Up next": an icon, the title and its detail, and the button that opens it right here. */
function UpNextRow({ item, open, onToggle, children }: { item: BriefItem; open: boolean; onToggle: () => void; children: ReactNode }) {
  const Icon = STEP_ICON[item.id];
  // The deal page's date chip: amber when it's late ("6 days late"), grey when it's a date ("before Sat 19").
  const chip = item.id === "deal_todo" ? item.chip ?? null : item.id === "overdue" && item.daysLate ? { words: `${item.daysLate} ${item.daysLate === 1 ? "day" : "days"} late`, tone: "waiting" as const } : null;
  const connect = useReconnect();
  // Reconnecting leaves for Instagram's own sign-in, so its button goes straight there.
  const button = item.id === "reconnect"
    ? <Button size="sm" variant="secondary" loading={connect.busy} loadingLabel="Opening…" aria-label={stepLabel(item)} onClick={connect.go} className="shrink-0">{item.cta}</Button>
    : <Button size="sm" variant={open ? "ghost" : "secondary"} aria-expanded={open} aria-label={open ? `Close: ${item.title}` : stepLabel(item)} onClick={onToggle} className="shrink-0">{open ? "Close" : item.cta}</Button>;
  return (
    <li className={cx("mt-2 rounded-xl", open ? "bg-surface shadow-[inset_0_0_0_1px_var(--dd-hairline)]" : "bg-inset")}>
      <div className="flex min-h-12 items-center gap-2.5 py-2 pl-3 pr-2">
        <Icon aria-hidden size={16} className={cx("shrink-0", item.id === "overdue" ? "text-waiting" : item.id === "check" || item.id === "deal_todo" ? "text-review" : "text-ink-2")} />
        <p className="min-w-0 flex-1 text-[13.5px] font-semibold leading-[18px] text-ink">
          <bdi>{item.title}</bdi>
          <span className="font-medium text-ink-3">
            {" · "}{item.amountMinor ? <><MoneyValue minor={item.amountMinor} mode="exact" kind="neutral" className="text-ink-3" />{" · "}</> : null}{item.detail}
          </span>
        </p>
        {chip && <DateChip words={chip.words} tone={chip.tone} className="max-md:hidden" />}
        {button}
      </div>
      {children && <div className="px-3 pb-3">{children}</div>}
    </li>
  );
}

/* ── Doing it in place ────────────────────────────────────────────────── */

function ItemAction({ item, deals, now, ctx, autoStart, edits, onEdit, onDone, onRestore, onEditing }: {
  item: BriefItem;
  deals: readonly DealDto[];
  now: number;
  ctx: MoneyWordsContext;
  /** A draft in here is being typed into (true) or isn't any more (false). */
  onEditing: (on: boolean) => void;
  /** Opened from its Up next button: start at once (draft the reminder). */
  autoStart: boolean;
  edits: Record<string, string>;
  onEdit: (draftId: string, text: string | null) => void;
  /** Done here; `remember` keeps it off the plan in this tab (DealDock can't see it done). */
  onDone: (remember: boolean) => void;
  onRestore: () => void;
}) {
  if (item.id === "reply" && item.threadId) {
    return <DraftAction threadId={item.threadId} now={now} edits={edits} onEdit={onEdit} onEditing={onEditing} sendLabel="Approve & send" onSent={() => onDone(false)} onRestore={onRestore} onCopied={() => onDone(true)} />;
  }
  if (item.id === "followup" && item.threadIds?.length) {
    return <FollowUps threadIds={item.threadIds} now={now} edits={edits} onEdit={onEdit} onEditing={onEditing} onDone={onDone} onRestore={onRestore} />;
  }
  if (item.id === "overdue" && item.dealId) {
    const deal = deals.find((entry) => entry.id === item.dealId);
    return deal ? <Remind deal={deal} invoiceId={item.invoiceId ?? null} now={now} ctx={ctx} autoStart={autoStart} edits={edits} onEdit={onEdit} onEditing={onEditing} onDone={onDone} onRestore={onRestore} /> : null;
  }
  if (item.id === "deal_todo" && item.dealId && item.row) {
    const deal = deals.find((entry) => entry.id === item.dealId);
    return deal ? <DealTodoAction deal={deal} row={item.row} ctx={ctx} /> : null;
  }
  if (item.id === "reconnect") return <ReconnectNow />;
  if (item.id === "check") return <CheckOne onDone={() => onDone(false)} onRestore={onRestore} />;
  return null;
}

/**
 * One draft, approved here: read it, edit it in place, then Approve & send (with the usual undo).
 * No draft yet: their message and Write a draft. A closed Instagram window: copy it into Instagram.
 * Anything else unusual (a draft with another job, writing permission off) opens the conversation.
 */
function DraftAction({ threadId, now, purpose = null, dealId, autoWrite = false, edits, onEdit, onEditing, afterSent, sendLabel, writeLabel = "Write a draft", onSent, onRestore, onCopied, extra }: {
  threadId: string;
  now: number;
  /** Write the draft as soon as the conversation has loaded, when there is none (Remind was pressed). */
  autoWrite?: boolean;
  /** A payment reminder for `dealId`; null for a reply or a follow-up. */
  purpose?: DraftPurpose | null;
  dealId?: string;
  /** What the creator typed, by draft: a new draft starts from Docky's words again. */
  edits: Record<string, string>;
  onEdit: (draftId: string, text: string | null) => void;
  /** Tells the card a textarea is open, so live updates wait. */
  onEditing?: (on: boolean) => void;
  /** After the send has gone through (the reminder is marked on its invoice). */
  afterSent?: () => Promise<unknown>;
  sendLabel: string;
  writeLabel?: string;
  onSent: () => void;
  onRestore: () => void;
  /** Copied into Instagram (its window closed): done here, as far as DealDock can tell. */
  onCopied: () => void;
  /** Another way to finish it, beside the send (Skip, Mark paid). */
  extra?: ReactNode;
}) {
  const { thread: detail, row, status } = useThread(threadId);
  const view = detail ?? row;
  const { settings, features } = useApp();
  const email = view?.channel === "email";
  const inboxes = useEmailAccounts(email);
  const [editing, setEditing] = useState(false);
  const [writing, setWriting] = useState(false);
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const raw = detail?.draft ?? null;
  // A reminder is this deal's reminder; anything else Docky drafted is a reply (sendBlocker catches other jobs).
  const draft = purpose ? (raw?.purpose === purpose && raw.dealId === dealId ? raw : null) : raw;
  const text = (draft ? edits[draft.id] : undefined) ?? draft?.body ?? "";
  useEffect(() => { if (editing) field.current?.focus(); }, [editing]);
  // They wrote again and Docky redrafted while the creator was typing here: what they typed moves on to the new draft.
  const draftId = draft?.id ?? null;
  const lastDraftId = useRef(draftId);
  useEffect(() => {
    const was = lastDraftId.current;
    lastDraftId.current = draftId;
    if (editing && was && draftId && was !== draftId && edits[was] !== undefined && edits[draftId] === undefined) onEdit(draftId, edits[was]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId]);
  // The card holds new items back while this textarea is open (and lets go if it unmounts open).
  useEffect(() => {
    if (!editing || !onEditing) return;
    onEditing(true);
    return () => onEditing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);
  const online = useOnline();
  // Leave to me: only the holding line was drafted.
  const left = features.leaveToMe ? draft?.context?.leftToYou ?? null : null;

  const accounts = settings.data?.accounts ?? [];
  const inbox = email ? inboxes.data?.accounts.find((item) => (item.ownerAccountId ?? item.id) === view?.igAccountId) : undefined;
  const reconnect = view ? (email ? inbox?.status === "token_expired" : accounts.some((item) => item.id === view.igAccountId && item.status !== "active")) : false;
  const consented = settings.data?.voiceConsent.find((item) => item.igAccountId === view?.igAccountId)?.consented;
  const blocker = view && draft ? sendBlocker({ replyWindow: view.replyWindow, draft, now, reconnect, consented, purpose }) : null;
  const copyOut = blocker?.closedWindow && !email;
  const name = view ? displayName(view.participant, view.handle) : "";

  const send = () => {
    if (!view || !text.trim() || blocker) return;
    const finalText = text.trim();
    const handle = view.handle;
    const approved = { draftId: draft?.id, seenInboundAt: view.lastInboundAt };
    if (draft) onEdit(draft.id, finalText);
    onSent();
    const pending = runUndoable({
      kind: "send",
      // The card closes at once, so the undo is a toast here, as in the ready-drafts queue.
      toast: true,
      message: `Sending to ${atHandle(handle)}`,
      commit: async () => { await appStore.send(view.id, finalText, approved); if (afterSent) await afterSent().catch(() => undefined); },
      onUndo: onRestore,
    });
    void pending.outcome.then((outcome) => {
      if (outcome.status === "failed") { onRestore(); toast(errorMessage(outcome.error, `Not sent to ${atHandle(handle)}. The draft is still in the conversation.`), { tone: "error" }); }
      else if (outcome.status === "cancelled") { onRestore(); toast(`Not sent to ${atHandle(handle)}. The draft is still in the conversation.`); }
    });
  };
  useShortcut("mod+enter", (event) => { event.preventDefault(); send(); }, { allowInInputs: true, enabled: editing && Boolean(text.trim()) && !blocker });

  const write = async () => {
    if (!view) return;
    setWriting(true);
    try {
      await appStore.generateDraft(view.id, purpose && dealId ? { purpose, dealId } : {});
    } catch (failure) {
      toast(errorMessage(failure, "Docky couldn't write that right now. Try again, or open the conversation."), { tone: "error" });
    } finally {
      setWriting(false);
    }
  };

  // Cancel drops the edit: the draft reads as Docky wrote it again.
  const cancel = () => { if (draft) onEdit(draft.id, null); setEditing(false); };

  const copy = () => {
    if (!navigator.clipboard) { toast("Couldn't copy it. Select the text and copy it yourself.", { tone: "error" }); return; }
    void navigator.clipboard.writeText(text.trim()).then(
      () => { setCopied(true); toast("Copied. Paste it into Instagram and send it there.", { tone: "success" }); },
      () => toast("Couldn't copy it. Select the text and copy it yourself.", { tone: "error" }),
    );
  };

  // Remind pressed: write the reminder once, as soon as the conversation is here.
  const asked = useRef(false);
  useEffect(() => {
    if (!autoWrite || asked.current || !detail || draft) return;
    asked.current = true;
    void write();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoWrite, detail, draft]);

  const conversation = view ? `/thread/${encodeURIComponent(view.id)}` : "/inbox";
  const openLink = <Link href={conversation} className={buttonClasses({ variant: "ghost", size: "sm", className: "max-sm:h-11" })}>Open conversation</Link>;

  if (!view || (!detail && status !== "error")) {
    return <div className="mt-3.5 space-y-2 rounded-xl bg-inset/50 px-3 py-3"><Skeleton className="h-3.5 w-11/12" /><Skeleton className="h-3.5 w-3/4" /></div>;
  }

  if (writing) {
    return (
      <div role="status" className="mt-3.5 flex items-center gap-2.5 rounded-xl bg-docky-tint px-3 py-3 text-[13px] text-ink-2">
        <DockyMark mood="thinking" size={24} />Docky is writing it in your voice…
      </div>
    );
  }

  if (!draft) {
    const lastInbound = detail ? [...detail.messages].reverse().find((message) => message.direction === "inbound")?.text?.trim() : null;
    const theirs = purpose ? null : lastInbound || (view.previewOutbound ? null : view.preview?.trim()) || null;
    return (
      <>
        {theirs && (
          <p lang={textLang(theirs)} className="mt-3.5 line-clamp-3 whitespace-pre-line break-words rounded-xl border-l-[3px] border-hairline bg-[color-mix(in_oklab,var(--dd-inset)_40%,var(--dd-surface))] px-3 py-2.5 text-[13px] leading-5 text-ink-2 shadow-[inset_0_0_0_1px_var(--dd-hairline)]">
            <span className="sr-only">{name} wrote: </span>{theirs}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {purpose ? <span className="mr-auto text-caption text-ink-3">Docky drafts it from the deal; you read it before it goes.</span> : <span className="mr-auto text-caption text-ink-3">No draft yet.</span>}
          {extra}
          {!purpose && openLink}
          <Button size="sm" variant="primary" icon={PenLine} onClick={() => void write()} className="max-sm:h-11">{writeLabel}</Button>
        </div>
      </>
    );
  }

  if (blocker && !copyOut) {
    return (
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <p role="status" className="mr-auto min-w-0 flex-1 basis-60 rounded-xl bg-waiting-tint px-3 py-2 text-[13px] leading-5 text-waiting">{blocker.text}</p>
        {extra}
        <Link href={conversation} className={buttonClasses({ variant: "secondary", size: "sm", className: "max-sm:h-11" })}>Open conversation</Link>
      </div>
    );
  }

  return (
    <>
      {editing ? (
        <label className="mt-3.5 block">
          <span className="sr-only">{purpose ? "Reminder" : "Reply"} to {name}</span>
          <textarea
            ref={field}
            value={text}
            lang={textLang(text)}
            onChange={(event) => { if (draft) onEdit(draft.id, event.target.value); }}
            onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); cancel(); } }}
            rows={3}
            className="block max-h-[40dvh] min-h-[96px] w-full resize-none rounded-xl border-l-[3px] border-docky bg-surface px-3 py-2.5 text-[13.5px] leading-5 text-ink shadow-[inset_0_0_0_1px_var(--dd-border)] outline-none [field-sizing:content] focus-visible:shadow-[inset_0_0_0_1px_var(--dd-brand),0_0_0_3px_color-mix(in_oklab,var(--dd-brand)_18%,transparent)]"
          />
        </label>
      ) : (
        <p lang={textLang(text)} className="mt-3.5 line-clamp-4 whitespace-pre-line break-words rounded-xl border-l-[3px] border-docky bg-[color-mix(in_oklab,var(--dd-inset)_40%,var(--dd-surface))] px-3 py-2.5 text-[13px] leading-5 text-ink-2 shadow-[inset_0_0_0_1px_var(--dd-hairline)]">
          <span className="sr-only">{purpose ? "Draft reminder" : "Draft reply"} to {name}: </span>{text}
        </p>
      )}
      {left && <LeftToYouNote topic={left} className="mt-2" />}
      {copyOut && <p className="mt-2 flex items-start gap-1.5 text-caption text-ink-3"><Clock aria-hidden size={13} className="mt-[3px] shrink-0" />Instagram&apos;s reply window has closed, so DealDock can&apos;t send this one. Copy it and send it from Instagram.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!copyOut && left && <span className="mr-auto" />}
        {!copyOut && !left && (editing
          ? <span className="mr-auto text-caption text-ink-3 max-sm:hidden">Esc cancels · Ctrl ↵ sends</span>
          : <span className="mr-auto inline-flex h-[22px] items-center gap-1.5 rounded-full bg-brand-tint px-2 text-caption font-semibold text-brand"><AudioLines aria-hidden size={12} />In your voice</span>)}
        {!copyOut && !left && editing && <span className="mr-auto sm:hidden" />}
        {copyOut && <span className="mr-auto" />}
        {extra}
        {editing
          ? <Button size="sm" variant="ghost" onClick={cancel} className="max-sm:h-11">Cancel</Button>
          : <Button size="sm" variant="secondary" onClick={() => setEditing(true)} aria-label={`Edit the draft to ${name}`} className="max-sm:h-11">Edit</Button>}
        {copyOut ? (
          copied
            ? <Button size="sm" variant="primary" icon={Check} onClick={onCopied} className="max-sm:h-11">Sent it in Instagram</Button>
            : <a href={`https://ig.me/m/${encodeURIComponent(view.handle)}`} target="_blank" rel="noopener noreferrer" onClick={copy} className={buttonClasses({ variant: "primary", size: "sm", className: "max-sm:h-11" })}><Copy aria-hidden size={15} className="shrink-0" />Copy and open Instagram<ExternalLink aria-hidden size={13} className="shrink-0" /></a>
        ) : (
          <Button size="sm" variant="primary" disabled={!text.trim() || !online} title={online ? undefined : "You're offline. Nothing is queued, so this waits until you're back."} onClick={send} aria-label={`${sendLabel} your ${purpose ? "reminder" : "reply"} to ${name}`} className="max-sm:h-11">{sendLabel}</Button>
        )}
      </div>
    </>
  );
}

/** Follow-ups, one at a time: each conversation's nudge to approve, or Skip to the next. */
function FollowUps({ threadIds, now, edits, onEdit, onEditing, onDone, onRestore }: {
  threadIds: readonly string[];
  now: number;
  edits: Record<string, string>;
  onEdit: (draftId: string, text: string | null) => void;
  onEditing: (on: boolean) => void;
  onDone: (remember: boolean) => void;
  onRestore: () => void;
}) {
  const [handled, setHandled] = useState<readonly string[]>([]);
  // Skipped or copied into Instagram: DealDock can't see those done, so the item stays off the plan in this tab.
  const [unseen, setUnseen] = useState(false);
  const left = threadIds.filter((id) => !handled.includes(id));
  const current = left[0];
  const { row } = useThread(current);
  const next = (id: string, seen: boolean) => {
    const after = [...handled, id];
    setHandled(after);
    if (!seen) setUnseen(true);
    if (threadIds.every((item) => after.includes(item))) onDone(unseen || !seen);
  };
  if (!current) return null;
  const skip = <Button size="sm" variant="ghost" icon={SkipForward} onClick={() => next(current, false)} className="max-sm:h-11">Skip</Button>;
  return (
    <div>
      {threadIds.length > 1 && (
        <p className="mt-3 text-caption text-ink-3">
          <b className="font-semibold text-ink-2">{row ? <bdi>{displayName(row.participant, row.handle)}</bdi> : "…"}</b>
          {" · "}{threadIds.length - left.length + 1} of {threadIds.length}
        </p>
      )}
      <DraftAction
        key={current}
        threadId={current}
        now={now}
        edits={edits}
        onEdit={onEdit}
        onEditing={onEditing}
        sendLabel="Send follow-up"
        writeLabel="Write a follow-up"
        onSent={() => next(current, true)}
        onRestore={() => { setHandled((list) => list.filter((id) => id !== current)); onRestore(); }}
        onCopied={() => next(current, false)}
        extra={threadIds.length > 1 ? skip : null}
      />
    </div>
  );
}

/**
 * A late payment: Remind drafts a payment reminder from the deal, to read and approve here (and once it goes, the
 * invoice is marked reminded, so the payment leaves tonight's plan for three days); Mark paid opens the deal page's
 * dialog (the bank amount, TDS and "Only part arrived"). A deal agreed outside DealDock has no conversation: Copy message
 * opens the reminder sheet, where Mark reminded lives. With invoices off there is no invoice, so no Mark reminded and
 * Mark paid is the deal-level sheet.
 */
function Remind({ deal, invoiceId, now, ctx, autoStart, edits, onEdit, onEditing, onDone, onRestore }: {
  deal: DealDto;
  invoiceId: string | null;
  now: number;
  ctx: MoneyWordsContext;
  autoStart: boolean;
  edits: Record<string, string>;
  onEdit: (draftId: string, text: string | null) => void;
  onEditing: (on: boolean) => void;
  onDone: (remember: boolean) => void;
  onRestore: () => void;
}) {
  const invoicesOn = useFeature("invoices");
  const [paying, setPaying] = useState<MarkPaid | null>(null);
  const [dealPaying, setDealPaying] = useState<Paying | null>(null);
  const [reminding, setReminding] = useState(false);
  const [started, setStarted] = useState(autoStart);
  const { thread } = useThread(deal.threadId);
  const invoice = invoicesOn ? (deal.invoices ?? []).find((entry) => entry.id === invoiceId) ?? openInvoice(deal) ?? null : null;
  // A reminder drafted earlier (here or in the conversation) shows as it is.
  const drafted = thread?.draft?.purpose === "payment_reminder" && thread.draft.dealId === deal.id;
  const markPaid = <Button size="sm" variant="secondary" icon={CheckCheck} onClick={() => (invoice ? setPaying({ deal, invoice }) : setDealPaying({ deal, invoice: null }))} className="max-sm:h-11">Mark paid</Button>;
  const sheets = (
    <>
      <MarkPaidDialog paying={paying && isMoneyOpen(paying.deal) ? paying : null} ctx={ctx} onClose={() => setPaying(null)} />
      <PaidSheet paying={dealPaying && isDealOpen(dealPaying.deal) ? dealPaying : null} onClose={() => setDealPaying(null)} />
      <ReminderSheet deal={reminding && invoice ? deal : null} invoice={reminding ? invoice : null} ctx={ctx} onClose={() => { setReminding(false); }} />
    </>
  );
  if (!deal.threadId) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <p className="mr-auto text-caption text-ink-3">Agreed outside DealDock, so remind them where you talk.</p>
        {markPaid}
        {invoice && <Button size="sm" variant="primary" icon={Copy} onClick={() => setReminding(true)} className="max-sm:h-11">Copy message</Button>}
        {sheets}
      </div>
    );
  }
  if (!started && !drafted) {
    return (
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {markPaid}
        <Button size="sm" variant="primary" icon={BellRing} onClick={() => setStarted(true)} className="max-sm:h-11">Draft a reminder</Button>
        {sheets}
      </div>
    );
  }
  return (
    <>
      <DraftAction
        threadId={deal.threadId}
        now={now}
        purpose="payment_reminder"
        dealId={deal.id}
        autoWrite={started}
        edits={edits}
        onEdit={onEdit}
        onEditing={onEditing}
        afterSent={invoice ? () => appStore.markInvoiceReminded(invoice.id) : undefined}
        sendLabel="Send reminder"
        writeLabel="Draft the reminder"
        onSent={() => onDone(false)}
        onRestore={onRestore}
        onCopied={() => onDone(true)}
        extra={markPaid}
      />
      {sheets}
    </>
  );
}

/**
 * A deal to-do from Tonight: the deal page's own step, run here. "Copy review link", "Share for review", "Open
 * checklist", "Mark done" and "Create invoice" are the deal page's buttons (useNextUpActions); an approval that
 * blocks a post also gets "Brand approved" beside it. Nothing here sends anything.
 */
function DealTodoAction({ deal, row, ctx }: { deal: DealDto; row: NonNullable<BriefItem["row"]>; ctx: MoneyWordsContext }) {
  const router = useRouter();
  const open = (pieceId: string, tab?: "review" | "post" | "results") => router.push(`/deals/${encodeURIComponent(deal.id)}${searchFor(pieceId, tab ?? "review")}`);
  const { run, sheets } = useNextUpActions(deal, ctx, { onOpenPiece: open });
  const piece = deal.terms.deliverables.find((entry) => entry.id === row.pieceId);
  const brandReview = useFeature("brandReview");
  return (
    <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2">
      <Link href={`/deals/${encodeURIComponent(deal.id)}`} className={buttonClasses({ variant: "ghost", size: "sm", className: "mr-auto max-sm:h-11" })}>Open the deal</Link>
      {piece && row.kind === "approval_blocks_post" && brandReview && <BrandApprovedButton deal={deal} item={piece} />}
      {row.action && <Button size="sm" variant="primary" onClick={() => void run(row)} className="max-sm:h-11">{row.action.label}</Button>}
      {sheets}
    </div>
  );
}

/** Reconnecting goes through Instagram's own sign-in, so the button leaves for it straight away. */
function useReconnect() {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const { authorizeUrl } = await appStore.connectInstagram();
      window.location.assign(authorizeUrl);
    } catch (failure) {
      toast(errorMessage(failure, "Couldn't open Instagram. Try again."), { tone: "error" });
      setBusy(false);
    }
  };
  return { busy, go: () => void go() };
}

function ReconnectNow() {
  const connect = useReconnect();
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <p className="mr-auto text-caption text-ink-3">Replies from this account wait until it&apos;s reconnected. You&apos;ll sign in on Instagram and come straight back.</p>
      <Button size="sm" variant="primary" icon={PlugZap} loading={connect.busy} loadingLabel="Opening Instagram…" onClick={connect.go} className="max-sm:h-11">Reconnect</Button>
    </div>
  );
}

/** The labels a message can be sorted into, as on Check. */
const SORT_LABELS: readonly ClassificationLabel[] = ["brand_deal", "coaching_lead", "course_inquiry", "other_commerce", "fan", "personal", "spam"];

/** A message Docky isn't sure about, sorted here: yes to his guess, or what it really is. Nothing is drafted or sent. */
function CheckOne({ onDone, onRestore }: { onDone: () => void; onRestore: () => void }) {
  const { threads } = useApp();
  const [decided, setDecided] = useState<readonly string[]>([]);
  const queue = threads.filter((thread) => toCheck(thread) && !decided.includes(thread.id)).sort((a, b) => b.lastMessageAt - a.lastMessageAt);
  const current: DemoThread | undefined = queue[0];
  if (!current) return null;
  const message = current.messages.find((item) => item.direction === "inbound" && (item.text || item.audio)) ?? null;
  const guess = message?.classification ?? (current.topLabel ? { label: current.topLabel, confidence: 0.5 } : null);
  const sure = guess && guess.label !== "uncertain" ? guess : null;
  const decide = (label: ClassificationLabel) => {
    const outcome = sure && label === sure.label ? "confirmed" : "overridden";
    const after = [...decided, current.id];
    setDecided(after);
    if (queue.length === 1) onDone();
    const action = runUndoable({
      message: `Marked as ${labelText(label).toLowerCase()}.`,
      commit: () => appStore.review(current.classificationId ?? current.id, outcome, outcome === "overridden" ? label : undefined),
      onUndo: () => { setDecided((list) => list.filter((id) => id !== current.id)); onRestore(); },
    });
    void action.outcome.then((result) => {
      if (result.status !== "failed") return;
      setDecided((list) => list.filter((id) => id !== current.id));
      onRestore();
      toast(errorMessage(result.error, "That wasn't saved. The message is back to check."), { tone: "error" });
    });
  };
  const text = message?.audio?.transcript ?? (message?.text || current.preview);
  return (
    <div className="mt-3.5">
      <div className="flex items-start gap-2.5 rounded-xl bg-[color-mix(in_oklab,var(--dd-inset)_40%,var(--dd-surface))] px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--dd-hairline)]">
        <Avatar handle={current.handle} name={current.participant.name} src={current.participant.avatarUrl} size={28} channel={current.channel} />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold leading-5 text-ink"><bdi>{displayName(current.participant, current.handle)}</bdi></p>
          <p lang={textLang(text)} className="line-clamp-3 text-[13px] leading-5 text-ink-2">{text}</p>
        </div>
      </div>
      {guess && <p className="mt-2 text-caption text-ink-3">{confidenceWords(guess.confidence, guess.label)}</p>}
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <Menu
          label={`Something else: ${displayName(current.participant, current.handle)}`}
          items={SORT_LABELS.filter((label) => label !== sure?.label).map((label) => ({ label: labelText(label), icon: LABEL_META[label].icon, onSelect: () => decide(label) }))}
          trigger={(props) => (
            <button type="button" {...props} className={buttonClasses({ variant: "secondary", size: "sm", className: "max-sm:h-11" })}>
              {sure ? "It's something else" : "It's a…"}<ChevronDown aria-hidden size={15} className="shrink-0" />
            </button>
          )}
        />
        {sure && <Button size="sm" variant="primary" icon={Check} onClick={() => decide(sure.label)} className="max-sm:h-11">Yes, {labelText(sure.label).toLowerCase()}</Button>}
      </div>
    </div>
  );
}
