"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { ClassificationLabel } from "@dealdock/core";
import { ArrowRight, BriefcaseBusiness, Check, GraduationCap, Heart, ShieldAlert, ShoppingBag, SkipForward, UserRound, UsersRound, X, type LucideIcon } from "lucide-react";
import { atHandle, compactCount, confidenceReason, confidenceWords, displayName, isCommerceLabel, labelNoun, textLang, toCheck } from "../../../lib/format";
import { useShortcut } from "../../../lib/keyboard";
import { runUndoable } from "../../../lib/undo";
import { setSorting } from "../../../lib/sorting";
import { errorMessage } from "../../../lib/snapshot";
import { appStore, useApp } from "../../../lib/use-demo";
import { Docky } from "../../../components/docky";
import { SharedNote } from "../../../components/thread/timeline";
import { Button, buttonClasses } from "../../../components/ui/button";
import { Kbd } from "../../../components/ui/kbd";
import { cx } from "../../../components/ui/cx";
import { FIGURE_LABEL } from "../../../components/ui/card-head";
import { Avatar, VerifiedBadge } from "../../../components/ui/sender";
import { ErrorState } from "../../../components/ui/feedback";
import { toast } from "../../../components/ui/toast";

/** The labels a message can be sorted into, with their fixed number keys. `yes` is how the big button says it. */
const CHOICES: Array<{ label: ClassificationLabel; key: string; text: string; yes?: string; icon: LucideIcon }> = [
  { label: "brand_deal", key: "1", text: "Brand or agency", yes: "brand deal", icon: BriefcaseBusiness },
  { label: "coaching_lead", key: "2", text: "Coaching lead", icon: UserRound },
  { label: "course_inquiry", key: "3", text: "Course question", icon: GraduationCap },
  { label: "other_commerce", key: "4", text: "Other sale", icon: ShoppingBag },
  { label: "fan", key: "5", text: "Fan", icon: Heart },
  { label: "personal", key: "6", text: "Personal", icon: UsersRound },
  { label: "spam", key: "7", text: "Spam or scam", icon: ShieldAlert },
];

/** What the toast says happened: the label, and where the message went (09 · B5). */
function decidedWords(label: ClassificationLabel): string {
  return `Marked as ${label === "spam" ? "spam or a scam" : labelNoun(label)} · ${isCommerceLabel(label) ? "moved to Needs you" : "kept out of your tabs"}`;
}

export default function ReviewPage() {
  return <Suspense fallback={null}><Review /></Suspense>;
}

/**
 * Check, one at a time (Inbox guide 09 · B): what Docky wasn't sure about, one card in the reading pane while the Check
 * list beside it follows along; a phone gives it the whole screen. It only labels: nothing is drafted or sent here.
 */
function Review() {
  const router = useRouter();
  const params = useSearchParams();
  const { threads, money, state, loadedAt } = useApp();
  const locale = money.locale ?? "en-IN";
  const [decided, setDecided] = useState<Set<string>>(new Set());
  const [skipped, setSkipped] = useState<string[]>([]);
  const cardHeading = useRef<HTMLHeadingElement>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const account = params?.get("account");
  // Stopping goes back to the Check list, where you left off; a finished queue goes back to the inbox.
  const scope = account ? `&account=${encodeURIComponent(account)}` : "";
  const stopHref = `/inbox?view=check${scope}`;
  const inboxHref = account ? `/inbox?account=${encodeURIComponent(account)}` : "/inbox";

  const queue = useMemo(() => {
    const items = threads.filter((thread) => toCheck(thread) && !decided.has(thread.id) && (!account || thread.igAccountId === account));
    const first = params?.get("item");
    const ordered = items.sort((a, b) => b.lastMessageAt - a.lastMessageAt);
    const pinned = first ? ordered.filter((thread) => thread.id === first) : [];
    const rest = ordered.filter((thread) => thread.id !== first);
    return [...pinned, ...rest].filter((thread) => !skipped.includes(thread.id));
  }, [threads, decided, skipped, params, account]);
  const deferred = threads.filter((thread) => toCheck(thread) && !decided.has(thread.id) && skipped.includes(thread.id) && (!account || thread.igAccountId === account)).length;
  const remaining = queue.length + deferred;
  const total = remaining + decided.size;
  const current = queue[0] ?? null;
  const position = total - queue.length + 1;
  const currentId = current?.id ?? null;
  useEffect(() => setSorting(currentId ? { id: currentId, position, total } : null), [currentId, position, total]);
  useEffect(() => () => setSorting(null), []);
  const message = current?.messages.find((item) => item.direction === "inbound" && (item.text || item.audio || item.shared)) ?? null;
  const guess = message?.classification ?? (current?.topLabel ? { label: current.topLabel, confidence: 0.5, rationale: current.rationale } : null);
  // "Not sure" isn't an answer: a review files the message in the inbox, so it needs a real label (or a skip).
  const confirmable = guess && guess.label !== "uncertain" ? guess : null;

  const decide = (label: ClassificationLabel) => {
    if (!current || !guess) return;
    const thread = current;
    const outcome = label === guess.label ? "confirmed" : "overridden";
    moveFocus.current = true;
    setDecided((set) => new Set(set).add(thread.id));
    const action = runUndoable({
      message: decidedWords(label),
      commit: () => appStore.review(thread.classificationId ?? thread.id, outcome, outcome === "overridden" ? label : undefined),
      onUndo: () => { moveFocus.current = true; setDecided((set) => { const next = new Set(set); next.delete(thread.id); return next; }); },
    });
    void action.outcome.then((result) => {
      if (result.status !== "failed") return;
      moveFocus.current = true;
      setDecided((set) => { const next = new Set(set); next.delete(thread.id); return next; });
      toast(errorMessage(result.error, "That classification wasn't saved. The message is back in your queue."), { tone: "error" });
    });
  };
  const skip = () => { if (current) { moveFocus.current = true; setSkipped((list) => [...list.filter((id) => id !== current.id), current.id]); } };

  useShortcut("y", () => { if (confirmable) decide(confirmable.label); }, { enabled: Boolean(current && confirmable) });
  useShortcut(CHOICES.map((choice) => choice.key), (event) => { const choice = CHOICES.find((item) => item.key === event.key); if (choice) decide(choice.label); }, { enabled: Boolean(current) });
  useShortcut("8", skip, { enabled: Boolean(current) });
  useShortcut("escape", () => router.push(stopHref));
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    window.scrollTo({ top: 0 });
    document.getElementById("desk-detail")?.scrollTo({ top: 0 });
    (cardHeading.current ?? doneHeading.current)?.focus({ preventScroll: true });
  }, [current?.id]);

  const firstLoad = loadedAt === null;
  const done = !firstLoad && !current;

  if (state === "error" && loadedAt === null) {
    return <ErrorState as="h1" thing="your review queue" onRetry={() => void appStore.refresh()} className="min-h-[60dvh] justify-center" />;
  }

  const participant = current?.participant;
  const sub = participant && [
    participant.name?.trim() ? atHandle(current.handle) : null,
    participant.followerCount !== null ? `${compactCount(participant.followerCount, locale)} followers` : null,
    participant.followsYou === null ? null : participant.followsYou ? "follows you" : "doesn't follow you",
  ].filter(Boolean).join(" · ");
  return (
    <div className="flex min-h-dvh flex-col lg:min-h-full">
      {/* A phone's own header; on a desk the list beside says where you are, so the heading is for screen readers. */}
      <header className="dd-glass sticky top-0 z-20 flex items-center gap-2 border-b border-hairline px-2 pb-2 pt-[max(8px,env(safe-area-inset-top))] md:top-[var(--dd-topbar-h)] lg:sr-only">
        <Link href={stopHref} aria-label="Stop sorting" className="dd-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-inset"><X aria-hidden size={21} /></Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-[16px] font-semibold leading-5 text-ink">Check</h1>
          <p className="text-caption text-ink-3">{current ? `${position} of ${total} · nothing is sent` : "Nothing is sent from here"}</p>
        </div>
      </header>

      {done ? (
        <div className="dd-rise flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
          <Docky mood={deferred ? "happy" : "wink"} size={104} className="mb-4" />
          <h2 ref={doneHeading} tabIndex={-1} className="rounded text-title text-ink outline-offset-4 focus-visible:outline-2 focus-visible:outline-info">{deferred ? "Left for later" : "All sorted"}</h2>
          <p className="mt-1.5 max-w-xs text-body text-ink-2">{deferred ? `${deferred} skipped ${deferred === 1 ? "message still needs" : "messages still need"} a decision. ${deferred === 1 ? "It stays" : "They stay"} in Check; nothing was labelled or sent.` : "Every correction teaches DealDock how to sort your inbox."}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {deferred > 0 && <Button variant="primary" onClick={() => { moveFocus.current = true; setSkipped([]); }}>Review skipped</Button>}
            <Link href={inboxHref} className={buttonClasses({ variant: deferred ? "secondary" : "primary" })}>Back to inbox</Link>
          </div>
        </div>
      ) : current ? (
        <div className="mx-auto flex w-full max-w-[600px] flex-1 flex-col justify-center px-3 py-4 md:px-5 lg:py-8">
          <article key={current.id} className="dd-rise rounded-card bg-surface p-4 shadow-card sm:p-5">
            <div className="mb-4 flex items-center gap-3 text-caption text-ink-3 max-lg:hidden">
              <span role="status" aria-live="polite" className="shrink-0 font-medium tabular-nums text-ink-2">{position} of {total}</span>
              <span aria-hidden className="h-1 flex-1 overflow-hidden rounded-full bg-fill"><span className="block h-full rounded-full bg-review transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${((position - 1) / total) * 100}%` }} /></span>
              <span className="shrink-0">Nothing is sent</span>
            </div>
            <div className="flex items-center gap-3">
              <Avatar handle={current.handle} name={current.participant.name} src={current.participant.avatarUrl} size={44} channel={current.channel} />
              <div className="min-w-0 flex-1">
                <h2 ref={cardHeading} tabIndex={-1} className="flex items-center gap-1 rounded text-[16px] font-semibold leading-5 text-ink outline-offset-4 focus-visible:outline-2 focus-visible:outline-info"><span className="truncate">{displayName(current.participant, current.handle)}</span>{current.participant.verified && <VerifiedBadge size={15} title="Verified" className="shrink-0" />}</h2>
                {sub && <p className="mt-0.5 truncate text-[13px] text-ink-3">{sub}</p>}
              </div>
            </div>
            {message?.shared && !message.text.trim()
              ? <div className="mt-4 rounded-2xl bg-inset px-4 py-3 text-ink"><SharedNote shared={message.shared} /></div>
              : (
                <p lang={textLang(message?.text || current.preview)} className="mt-4 whitespace-pre-wrap break-words rounded-2xl bg-inset px-4 py-3 text-[15px] leading-[22px] text-ink">
                  {(message?.audio?.transcript ?? (message?.text || current.preview)) || "A message without text"}
                </p>
              )}
            <Link href={`/thread/${encodeURIComponent(current.id)}`} className="mt-1.5 inline-flex min-h-9 items-center gap-1 rounded text-[13px] font-medium text-ink-2 hover:text-ink">See the whole conversation<ArrowRight aria-hidden size={14} /></Link>
            {guess && (
              <div className="mt-3 rounded-xl bg-review-tint px-3.5 py-3">
                <p className="text-[15px] font-semibold leading-5 text-ink">{current.scamReason && guess.label === "spam" ? "Looks like spam or a scam" : confidenceWords(guess.confidence, guess.label)}</p>
                <p className="mt-0.5 text-[13px] leading-[18px] text-ink-2">{confidenceReason(current.scamReason ?? guess.rationale ?? current.rationale)}</p>
              </div>
            )}
            {confirmable && (
              <button type="button" aria-keyshortcuts="y" onClick={() => decide(confirmable.label)} className="dd-press mt-3.5 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-[15px] font-semibold text-on-primary">
                <Check aria-hidden size={18} />Yes, {CHOICES.find((choice) => choice.label === confirmable.label)?.yes ?? CHOICES.find((choice) => choice.label === confirmable.label)?.text.toLowerCase()}
                <Kbd keys="y" className="ml-0.5 bg-white/15 text-on-primary max-lg:hidden" />
              </button>
            )}
            <p className={cx(FIGURE_LABEL, "mb-2 mt-4")}>{confirmable ? "Or it\u2019s actually" : "What is it?"}</p>
            <div className="grid gap-1.5 sm:grid-cols-2 sm:gap-2">
              {CHOICES.filter((choice) => choice.label !== guess?.label).map((choice) => (
                <button key={choice.label} type="button" aria-keyshortcuts={choice.key} onClick={() => decide(choice.label)} className="dd-press flex min-h-11 items-center gap-2.5 rounded-xl bg-inset px-3 text-left text-[14px] font-medium text-ink hover:bg-fill">
                  <choice.icon aria-hidden size={17} className="shrink-0 text-ink-2" />
                  <span className="min-w-0 flex-1">{choice.text}</span>
                  <Kbd keys={choice.key} className="max-lg:hidden" />
                </button>
              ))}
              <button type="button" aria-keyshortcuts="8" onClick={skip} className="dd-press flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-left text-[14px] font-medium text-ink-2 hover:bg-inset">
                <SkipForward aria-hidden size={17} className="shrink-0" />
                <span className="min-w-0 flex-1">Not sure, skip</span>
                <Kbd keys="8" className="max-lg:hidden" />
              </button>
            </div>
          </article>
        </div>
      ) : (
        <div className="mx-auto mt-8 w-full max-w-[600px] px-4"><div className="dd-skeleton h-96 rounded-card" /></div>
      )}
    </div>
  );
}
