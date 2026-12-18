"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowRight, Check, Clock, ExternalLink, Lock, RefreshCw } from "lucide-react";
import { isExpiredLead, isOpenLead, replyTimeLeft } from "../lib/comment-leads";
import { atHandle, textLang } from "../lib/format";
import { inboxSearch } from "../lib/inbox-navigation";
import { useMinuteClock } from "../lib/keyboard";
import { errorMessage } from "../lib/snapshot";
import { runUndoable, usePendingAction } from "../lib/undo";
import { appStore, useCan, useCommentLeads, useMoneyContext, useSettings } from "../lib/use-demo";
import { VoiceProvenance } from "./kit";
import { SendingBanner } from "./thread/composer";
import { Button } from "./ui/button";
import { cx } from "./ui/cx";
import { EmptyState, Skeleton } from "./ui/feedback";
import { Avatar } from "./ui/sender";
import { toast } from "./ui/toast";
import type { CommentLeadDto } from "@dealdock/core";

/** The address of one comment in the reading pane, keeping the list's creator and search. */
export function leadHref(back: string, id: string): string {
  return `${back}${back.includes("?") ? "&" : "?"}lead=${encodeURIComponent(id)}`;
}

const CLOCK_TONE = {
  muted: "bg-inset text-ink-2 ring-hairline",
  strong: "bg-docky-tint text-docky-ink ring-[color-mix(in_oklab,var(--dd-docky)_26%,transparent)]",
  danger: "bg-danger-tint text-danger ring-[color-mix(in_oklab,var(--dd-danger)_28%,transparent)]",
} as const;

/**
 * A keyword comment in the reading pane (design guide 09 · A): the post it was on, the comment, and the one private
 * reply Instagram allows, drafted from the offer the keyword names. It sends only through "Approve & send privately",
 * behind the same Sending bar and Undo as a DM. Past 7 days there is no composer, only the way to the post.
 */
export function CommentPane({ id }: { id: string }) {
  const slice = useCommentLeads();
  const settings = useSettings();
  const { timezone, locale } = useMoneyContext();
  const params = useSearchParams();
  const clock = useMinuteClock();
  const now = clock || Date.now();
  const back = `/inbox${inboxSearch(params ?? new URLSearchParams())}`;
  const hrefFor = (leadId: string) => leadHref(back, leadId);

  if (!slice.data) return <div className="space-y-3 p-6"><Skeleton className="h-14 rounded-card" /><Skeleton className="h-24 rounded-card" /></div>;
  const lead = slice.data.leads.find((item) => item.id === id) ?? null;
  if (!lead) {
    return <EmptyState title="That comment isn't here any more." description="It was answered, skipped or cleared." action={<Link href={back} className="font-semibold text-brand">Back to Comments</Link>} />;
  }
  const handle = settings.data?.accounts.find((item) => item.id === lead.igAccountId)?.handle ?? null;
  const next = slice.data.leads.filter((item) => item.id !== lead.id && isOpenLead(item, now)).sort((a, b) => Date.parse(a.replyBy) - Date.parse(b.replyBy))[0] ?? null;
  const left = replyTimeLeft(lead, now);
  const expired = isExpiredLead(lead, now);
  const when = new Date(lead.commentedAt).toLocaleString(locale, { timeZone: timezone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const recipient = atHandle(lead.commenterHandle);

  return (
    <article aria-label={`Comment from ${recipient}`} className="flex min-h-full flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-hairline bg-canvas/95 px-3 py-2.5 backdrop-blur md:px-5">
        <Link href={back} aria-label="Back to Comments" className="dd-press dd-hit inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-inset lg:hidden"><ArrowLeft aria-hidden size={19} /></Link>
        <Avatar handle={lead.commenterHandle} size={40} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[16px] font-semibold text-ink">{recipient}</h2>
          <p className="truncate text-caption text-ink-3">Comment on your reel{handle ? ` · as @${handle}` : ""}</p>
        </div>
        {lead.status !== "sent" && lead.status !== "skipped" && (
          <span className={cx("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-label font-semibold tabular-nums ring-1 ring-inset", CLOCK_TONE[expired ? "muted" : left.tone])}>
            <Clock aria-hidden size={14} />{expired ? "Too late to reply privately" : <span>{left.text.replace(" left", "")}<span className="max-sm:sr-only"> to reply privately</span><span className="sm:hidden sr-only"> left</span></span>}
          </span>
        )}
      </header>

      <div className="mx-auto flex w-full max-w-[1040px] flex-1 flex-col gap-3 px-3 pb-6 pt-4 md:px-5">
        <div className="mx-auto flex w-full max-w-[420px] items-center gap-3 rounded-card bg-surface px-4 py-3 shadow-card">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold text-ink">Your reel</p>
            <p className="truncate text-caption text-ink-3">Posted on Instagram</p>
          </div>
          {lead.mediaUrl && <a href={lead.mediaUrl} target="_blank" rel="noopener noreferrer" className="dd-hit inline-flex shrink-0 items-center gap-1 text-label font-semibold text-brand">Open post<ExternalLink aria-hidden size={13} /><span className="sr-only"> (opens Instagram)</span></a>}
        </div>
        <div className="flex items-end gap-2">
          <Avatar handle={lead.commenterHandle} size={28} />
          <div className="max-w-[78%] rounded-2xl rounded-bl-md bg-surface px-3.5 py-2.5 shadow-card">
            <p className="text-caption text-ink-3"><b className="font-semibold text-ink-2">{recipient}</b> commented <span className="mx-1 rounded bg-brand-tint px-1.5 py-0.5 text-micro font-semibold uppercase text-brand">{lead.keyword}</span>· {when}</p>
            <p lang={textLang(lead.text)} className="mt-1 break-words text-[15px] leading-6 text-ink">{lead.text}</p>
          </div>
        </div>
        {lead.status === "sent" && lead.draftBody && (
          <div className="ml-auto max-w-[78%] rounded-2xl rounded-br-md bg-brand-tint px-3.5 py-2.5"><p lang={textLang(lead.draftBody)} className="whitespace-pre-wrap break-words text-[15px] leading-6 text-ink">{lead.draftBody}</p><p className="mt-1 inline-flex items-center gap-1 text-caption text-ink-3"><Check aria-hidden size={13} />Sent privately</p></div>
        )}
      </div>

      <footer className="sticky bottom-0 z-10 border-t border-hairline bg-canvas px-3 pb-4 pt-3 md:px-5">
        <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-3">
          {lead.status === "sent" ? (
            <SentNote next={next} back={back} hrefFor={hrefFor} />
          ) : lead.status === "skipped" ? (
            <p className="text-center text-[14px] text-ink-2">You skipped this comment. <Link href={back} className="font-semibold text-brand">Back to Comments</Link></p>
          ) : expired ? (
            <p className="rounded-2xl bg-inset px-4 py-3 text-[14px] leading-5 text-ink-2">Instagram only takes a private reply within 7 days of the comment. The way left is a public reply on the post{lead.mediaUrl ? <>: <a href={lead.mediaUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink underline underline-offset-2">Open post in Instagram</a>.</> : "."}</p>
          ) : (
            <Reply key={`${lead.id}:${lead.draftBody ?? ""}`} lead={lead} next={next} back={back} hrefFor={hrefFor} />
          )}
        </div>
      </footer>
    </article>
  );
}

function SentNote({ next, back, hrefFor }: { next: CommentLeadDto | null; back: string; hrefFor: (id: string) => string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[14px] text-ink-2">Sent. If they reply, the conversation appears in your inbox.</p>
      {next ? <Link href={hrefFor(next.id)} className="dd-press inline-flex min-h-11 items-center gap-1 font-semibold text-brand">Next: {atHandle(next.commenterHandle)}<ArrowRight aria-hidden size={15} /></Link> : <Link href={back} className="font-semibold text-brand">Back to Comments</Link>}
    </div>
  );
}

function Reply({ lead, next, back, hrefFor }: { lead: CommentLeadDto; next: CommentLeadDto | null; back: string; hrefFor: (id: string) => string }) {
  const router = useRouter();
  const canSend = useCan("send") !== false;
  const [text, setText] = useState(lead.draftBody ?? "");
  // A new draft (Draft again, or one that arrives later) replaces the text unless the person has started editing it.
  const [shownDraft, setShownDraft] = useState(lead.draftBody ?? "");
  const [redrafted, setRedrafted] = useState(false);
  if ((lead.draftBody ?? "") !== shownDraft) {
    setShownDraft(lead.draftBody ?? "");
    if (redrafted || text === shownDraft) setText(lead.draftBody ?? "");
    setRedrafted(false);
  }
  const [phase, setPhase] = useState<"editing" | "sending">(lead.status === "sending" ? "sending" : "editing");
  const [error, setError] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [sendId, setSendId] = useState<string | null>(null);
  const pendingSend = usePendingAction(sendId);
  const recipient = atHandle(lead.commenterHandle);
  const fieldId = `comment-reply-${lead.id}`;

  const approve = () => {
    const finalText = text.trim();
    if (!finalText || phase !== "editing" || !canSend) return;
    setPhase("sending");
    setError(null);
    const pending = runUndoable({
      kind: "send",
      toast: false,
      message: `Sending to ${recipient}`,
      commit: () => appStore.sendCommentLead(lead.id, finalText),
      onUndo: () => setPhase("editing"),
    });
    setSendId(pending.id);
    void pending.outcome.then((outcome) => {
      setSendId(null);
      if (outcome.status === "committed") toast(`Private reply sent to ${recipient}.`, { tone: "success" });
      else {
        setPhase("editing");
        if (outcome.status === "failed") setError(errorMessage(outcome.error, "Instagram didn't confirm this reply. Try again: it can't go twice."));
        else if (outcome.status === "cancelled") setError(outcome.reason === "offline" ? "You went offline, so nothing was sent. Your reply is still here." : "Not sent. Your reply is still here.");
      }
    });
  };
  const skip = () => {
    const pending = runUndoable({ message: `Skipped ${recipient}.`, commit: () => appStore.skipCommentLead(lead.id) });
    void pending.outcome.then((outcome) => {
      if (outcome.status === "failed") toast(errorMessage(outcome.error, "Couldn't skip it. Try again."), { tone: "error" });
    });
    // The next one opens at once; Undo keeps this one in the list.
    router.replace(next ? hrefFor(next.id) : back);
  };
  const redraft = async () => {
    setDrafting(true);
    setError(null);
    setRedrafted(true);
    try {
      await appStore.redraftCommentLead(lead.id);
    } catch (failure) {
      setRedrafted(false);
      setError(errorMessage(failure, "Couldn't draft it again. Try again."));
    } finally {
      setDrafting(false);
    }
  };
  // ⌘↵ sends this reply only: handled here, so no other composer's shortcut sees it.
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
    event.preventDefault();
    event.stopPropagation();
    approve();
  };

  if (!canSend) return <p className="text-center text-[14px] text-ink-2">Your seat can read comments but not reply to them. Ask an owner or an editor to reply.</p>;
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={fieldId} className="text-label font-semibold text-ink">Private reply to {recipient}</label>
        {lead.draftBody && <VoiceProvenance />}
      </div>
      <textarea
        id={fieldId}
        value={text}
        disabled={phase !== "editing"}
        placeholder={lead.draftBody ? undefined : "Write your reply"}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        lang={textLang(text)}
        rows={3}
        maxLength={1000}
        className={cx(
          "dd-bubble-draft text-message block min-h-[92px] w-full resize-none px-4 py-3 text-ink outline-none [field-sizing:content] max-h-[40dvh]",
          "focus-visible:shadow-[0_0_0_2px_var(--dd-brand),0_0_0_6px_color-mix(in_oklab,var(--dd-brand)_18%,transparent)]",
          phase === "sending" && "opacity-60",
        )}
      />
      {lead.missingFacts.length > 0 && (
        <div className="rounded-2xl bg-waiting-tint px-4 py-3">
          <p className="text-label font-semibold text-waiting">Missing facts</p>
          <p className="mt-1 text-[14px] text-ink">Confirm these before sending: {lead.missingFacts.join(", ")}. You can send only one reply to this comment.</p>
          <Link href="/offers" className="mt-1 inline-flex min-h-11 items-center text-label font-semibold text-brand">Review your offers</Link>
        </div>
      )}
      {error && <p role="alert" className="rounded-2xl bg-danger-tint px-3 py-2 text-[14px] text-danger">{error}</p>}
      {phase === "sending" ? (
        <SendingBanner action={pendingSend} recipient={recipient} />
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-caption text-ink-3 max-sm:w-full"><Lock aria-hidden size={13} />One private reply per comment</span>
          <span className="flex-1" />
          <Button variant="ghost" size="sm" icon={RefreshCw} loading={drafting} loadingLabel="Drafting…" onClick={() => void redraft()}>{lead.draftBody ? "Draft again" : "Draft it"}</Button>
          <Button variant="ghost" onClick={skip}>Skip</Button>
          <Button variant="primary" className="max-sm:w-full" disabled={!text.trim()} onClick={approve} aria-label="Approve & send privately" aria-keyshortcuts="Meta+Enter Control+Enter" kbd="mod+enter">Approve &amp; send privately</Button>
        </div>
      )}
    </>
  );
}
