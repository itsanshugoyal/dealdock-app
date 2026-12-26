"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, MessageSquareText, SkipForward } from "lucide-react";
import { estimateSourceText } from "@dealdock/core";
import { atHandle, byValueDesc, displayName, pluralize, relativeAge } from "../../lib/format";
import { readyReply, sendBlocker } from "../../lib/send-check";
import { useMinuteClock, useShortcut } from "../../lib/keyboard";
import { runUndoable } from "../../lib/undo";
import { errorMessage } from "../../lib/snapshot";
import { appStore, useApp, useEmailAccounts, useFeature, useThread } from "../../lib/use-demo";
import { Docky } from "../../components/docky";
import { LargeTitle } from "../../components/kit";
import { LeftToYouNote } from "../../components/thread/composer";
import { Button, buttonClasses } from "../../components/ui/button";
import { TextArea } from "../../components/ui/field";
import { Kbd } from "../../components/ui/kbd";
import { MoneyValue } from "../../components/ui/money-value";
import { Skeleton } from "../../components/ui/feedback";
import { Avatar } from "../../components/ui/sender";
import { toast } from "../../components/ui/toast";
import NotFound from "../not-found";

/**
 * Ready drafts, one after another (flag draftQueue): the message, Docky's
 * draft to edit, and Approve & send, Skip or Open conversation. Each send is
 * the creator approving that draft, through the same send route as the
 * conversation, with the same undo window. Anything unusual (a closed reply
 * window, a draft with a job, a reconnect) opens the conversation instead.
 */
export default function DraftQueuePage() {
  const enabled = useFeature("draftQueue");
  const { threads, settings, state, loadedAt } = useApp();
  const now = useMinuteClock() || Date.now();
  // The queue is fixed when the page opens, so rows don't jump while the creator works.
  const [ids, setIds] = useState<string[] | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [sent, setSent] = useState(0);
  // What the creator typed, so an Undo brings their edit back with the draft.
  const [edits, setEdits] = useState<Record<string, string>>({});
  useEffect(() => {
    if (ids === null && loadedAt !== null) setIds(threads.filter((thread) => readyReply(thread, Date.now())).sort(byValueDesc).map((thread) => thread.id));
  }, [ids, loadedAt, threads]);
  const remaining = (ids ?? []).filter((id) => !done.has(id));
  const currentId = remaining[0] ?? null;
  // The last step hands focus to the end of the queue, so it isn't lost with the step.
  const doneHeading = useRef<HTMLHeadingElement>(null);
  const finished = ids !== null && ids.length > 0 && currentId === null;
  useEffect(() => { if (finished) doneHeading.current?.focus(); }, [finished]);

  if (state === "idle" || (state === "loading" && loadedAt === null)) return <div className="mx-auto w-full max-w-[var(--dd-page-w)] px-4 pt-9 md:px-8"><Skeleton className="h-64 rounded-card" /></div>;
  if (!enabled) return <NotFound />;

  const total = ids?.length ?? 0;
  const step = total - remaining.length + 1;
  const finish = (id: string) => setDone((current) => new Set(current).add(id));
  const restore = (id: string) => setDone((current) => { const next = new Set(current); next.delete(id); return next; });

  return (
    <div className="mx-auto w-full max-w-[var(--dd-page-w)] pb-12 *:max-w-[820px]">
      <div className="px-4 pt-4 md:px-8 md:pt-8">
        <Link href="/" className="dd-press inline-flex min-h-9 items-center gap-1.5 rounded-full text-label font-semibold text-ink-2 hover:text-ink"><ArrowLeft aria-hidden size={16} />Today</Link>
      </div>
      <LargeTitle title="Ready drafts" subtitle={currentId ? `${step} of ${total} · nothing sends until you approve it` : undefined} />
      <div className="px-4 md:px-8">
        {ids === null ? <Skeleton className="h-64 rounded-card" /> : currentId ? (
          <DraftStep
            key={currentId}
            threadId={currentId}
            now={now}
            accounts={settings.data?.accounts ?? []}
            consent={settings.data?.voiceConsent ?? []}
            edited={edits[currentId] ?? null}
            onSent={(text) => { setEdits((current) => ({ ...current, [currentId]: text })); setSent((count) => count + 1); finish(currentId); }}
            onUndone={() => { setSent((count) => count - 1); restore(currentId); }}
            onSkip={() => finish(currentId)}
          />
        ) : (
          <section aria-labelledby="queue-done" className="flex flex-col items-center gap-3 rounded-card bg-surface px-6 py-10 text-center shadow-card">
            <Docky mood="happy" size={72} />
            <h2 id="queue-done" ref={doneHeading} tabIndex={-1} className="text-heading text-ink outline-none">{total === 0 ? "No drafts waiting." : sent > 0 ? `${sent} ${pluralize(sent, "reply", "replies")} sent.` : "That's every draft."}</h2>
            <p className="max-w-sm text-[14px] text-ink-2">{total === 0 ? "When Docky drafts a reply to a money message, it waits here and in the conversation." : "Skipped ones are still in your inbox, with their drafts."}</p>
            <Link href="/" className={buttonClasses({ variant: "secondary" })}>Back to Today</Link>
          </section>
        )}
      </div>
    </div>
  );
}

function DraftStep({ threadId, now, accounts, consent, edited, onSent, onUndone, onSkip }: {
  threadId: string;
  now: number;
  accounts: Array<{ id: string; status: string }>;
  consent: Array<{ igAccountId: string; consented: boolean }>;
  /** The creator's own edit, back after an Undo. */
  edited: string | null;
  onSent: (text: string) => void;
  /** Undo puts this draft back as the current step. */
  onUndone: () => void;
  onSkip: () => void;
}) {
  const { thread, row, status } = useThread(threadId);
  const { money, timezone, features } = useApp();
  const locale = money.locale ?? "en-IN";
  const view = thread ?? row;
  const email = view?.channel === "email";
  const inboxes = useEmailAccounts(email);
  const [text, setText] = useState<string | null>(edited);
  const heading = useRef<HTMLHeadingElement>(null);
  // Each step takes focus once its conversation has loaded, so keyboard and screen reader users start at the sender.
  const shown = Boolean(view) && (status === "ready" || Boolean(thread));
  useEffect(() => { if (shown) heading.current?.focus(); }, [shown]);
  const draft = thread?.draft ?? null;
  // Docky's words follow the newest draft; the creator's own stay.
  const loaded = useRef<string | null>(null);
  useEffect(() => {
    if (!draft) return;
    if (text === null || text === loaded.current) setText(draft.body);
    loaded.current = draft.body;
  }, [draft, text]);

  const blocker = useMemo(() => {
    if (!view || !thread) return null;
    const inbox = email ? inboxes.data?.accounts.find((item) => (item.ownerAccountId ?? item.id) === view.igAccountId) : undefined;
    const reconnect = email ? inbox?.status === "token_expired" : accounts.some((item) => item.id === view.igAccountId && item.status !== "active");
    const consented = consent.find((item) => item.igAccountId === view.igAccountId)?.consented;
    return sendBlocker({ replyWindow: view.replyWindow, draft, now, reconnect, consented })?.text ?? null;
  }, [view, thread, draft, now, email, inboxes.data, accounts, consent]);

  const send = () => {
    if (!view || !text?.trim() || blocker) return;
    const finalText = text.trim();
    const handle = view.handle;
    const approved = { draftId: draft?.id, seenInboundAt: view.lastInboundAt };
    const pending = runUndoable({
      kind: "send",
      // No conversation on screen to show the undo, so it is a toast here.
      toast: true,
      message: `Sending to ${atHandle(handle)}`,
      commit: async () => { await appStore.send(view.id, finalText, approved); },
      onUndo: onUndone,
    });
    onSent(finalText);
    void pending.outcome.then((outcome) => {
      // A failed send puts the draft back in the queue as well as in the conversation.
      if (outcome.status === "failed") { onUndone(); toast(errorMessage(outcome.error, `Not sent to ${atHandle(handle)}. The draft is still in the conversation.`), { tone: "error" }); }
      else if (outcome.status === "cancelled") toast(`Not sent to ${atHandle(handle)}. The draft is still in the conversation.`);
    });
  };
  useShortcut("mod+enter", (event) => { event.preventDefault(); send(); }, { allowInInputs: true, enabled: Boolean(text?.trim()) && !blocker });

  if (!view || !shown) return <Skeleton className="h-64 rounded-card" />;
  const name = displayName(view.participant, view.handle);
  const inbound = [...(thread?.messages ?? [])].reverse().find((message) => message.direction === "inbound" && message.text);

  return (
    <section aria-labelledby="draft-step" className="overflow-hidden rounded-card bg-surface shadow-card">
      <header className="flex items-center gap-3 border-b border-hairline px-4 py-3 md:px-5">
        <Avatar handle={view.handle} name={view.participant?.name ?? null} src={view.participant?.avatarUrl ?? row?.participant?.avatarUrl ?? null} size={44} />
        <div className="min-w-0 flex-1">
          <h2 id="draft-step" ref={heading} tabIndex={-1} className="truncate text-[17px] font-semibold text-ink outline-none">{name}</h2>
          <p className="truncate text-caption text-ink-3">
            {atHandle(view.handle)}
            {view.lastInboundAt ? <> · {relativeAge(view.lastInboundAt, now, locale, timezone)}</> : null}
            {view.estValueMaxMinor !== null ? <> · <MoneyValue minor={view.estValueMinMinor ?? view.estValueMaxMinor} maxMinor={view.estValueMaxMinor} source={view.estValueSource} kind="estimate" estimatePrefix={false} />{estimateSourceText(view.estValueSource) && <> {estimateSourceText(view.estValueSource)}</>}</> : null}
          </p>
        </div>
      </header>
      <div className="flex flex-col gap-4 px-4 py-4 md:px-5">
        {inbound ? (
          <figure>
            <figcaption className="text-caption font-semibold text-ink-3">Their message</figcaption>
            <blockquote className="mt-1 line-clamp-6 whitespace-pre-line break-words rounded-2xl bg-inset px-3.5 py-2.5 text-[15px] text-ink">{inbound.text}</blockquote>
          </figure>
        ) : <Skeleton className="h-16 rounded-2xl" />}
        {blocker ? (
          <p role="status" className="rounded-2xl bg-waiting-tint px-3.5 py-2.5 text-[14px] text-waiting">{blocker}</p>
        ) : (
          <TextArea label="Docky's draft" helper="Edit it here if you like. It sends only when you approve it." value={text ?? ""} onChange={(event) => setText(event.target.value)} rows={6} />
        )}
        {/* Leave to me: only the holding line was drafted. */}
        {features.leaveToMe && draft?.context?.leftToYou && <LeftToYouNote topic={draft.context.leftToYou} />}
        <div className="flex flex-wrap items-center gap-2">
          {!blocker && <Button variant="primary" icon={Check} disabled={!text?.trim()} onClick={send} aria-keyshortcuts="Meta+Enter Control+Enter">Approve &amp; send<Kbd keys="mod+enter" className="ml-1 max-sm:hidden" /></Button>}
          <Link href={`/thread/${encodeURIComponent(view.id)}`} className={buttonClasses({ variant: "secondary" })}><MessageSquareText aria-hidden size={16} className="shrink-0" />Open conversation</Link>
          <Button variant="ghost" icon={SkipForward} onClick={onSkip}>Skip</Button>
        </div>
      </div>
    </section>
  );
}
