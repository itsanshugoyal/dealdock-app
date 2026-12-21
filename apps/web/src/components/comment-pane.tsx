"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, CheckCheck, Clock, Copy, ExternalLink, Eye, Info, Lock, RefreshCw, Settings2 } from "lucide-react";
import { isExpiredLead, isOpenLead, replyTimeLeft, samePostWords } from "../lib/comment-leads";
import { atHandle, textLang } from "../lib/format";
import { inboxSearch } from "../lib/inbox-navigation";
import { useMinuteClock } from "../lib/keyboard";
import { errorMessage } from "../lib/snapshot";
import { runUndoable, usePendingAction } from "../lib/undo";
import { appStore, useCan, useCommentLeads, useMoneyContext, useSettings } from "../lib/use-demo";
import { VoiceProvenance } from "./kit";
import { CoverTile } from "./deal/cover-tile";
import { DockyMark } from "./docky";
import { ComposerWell, DRAFT_FIELD, SendingBanner } from "./thread/composer";
import { Button, buttonClasses, IconButton } from "./ui/button";
import { Menu } from "./ui/menu";
import { cx } from "./ui/cx";
import { EmptyState, Skeleton } from "./ui/feedback";
import { Avatar } from "./ui/sender";
import { toast, toastAction } from "./ui/toast";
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
  const router = useRouter();
  const canSend = useCan("send") !== false;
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
  const answerable = lead.status !== "sent" && lead.status !== "skipped";
  const daysClosed = Math.floor((now - Date.parse(lead.replyBy)) / 86_400_000);
  const closedAgo = daysClosed >= 1 ? `${daysClosed} ${daysClosed === 1 ? "day" : "days"} ago` : "today";
  const dismiss = async () => {
    if (await toastAction(() => appStore.skipCommentLead(lead.id), { success: `Dismissed ${recipient}'s comment.`, fallback: "Couldn't dismiss it. Try again." })) router.replace(back);
  };

  const samePost = samePostWords(slice.data.leads, lead, now);

  return (
    <article data-whole-screen aria-label={`Comment from ${recipient}`} className="flex min-h-dvh flex-col lg:min-h-full">
      <header className="dd-glass sticky top-0 z-30 border-b border-hairline pt-[env(safe-area-inset-top)] md:max-lg:top-[var(--dd-topbar-h)]">
        <div className="mx-auto flex min-h-[60px] max-w-[1040px] items-center gap-2 px-2 py-1.5 md:min-h-[68px] md:gap-2.5 md:px-5">
          <Link href={back} aria-label="Back to Comments" className="dd-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink hover:bg-inset lg:hidden"><ArrowLeft aria-hidden size={22} /></Link>
          <Avatar handle={lead.commenterHandle} size={40} channel="instagram" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[16px] font-semibold leading-5 text-ink">{recipient}</h2>
            <p className="mt-0.5 flex min-w-0 items-center gap-1 text-caption text-ink-3">
              {answerable && <span className={cx("inline-flex shrink-0 items-center gap-1 font-semibold tabular-nums sm:hidden", expired ? "text-ink-2" : left.tone === "danger" ? "text-danger" : left.tone === "strong" ? "text-docky-ink" : "text-ink-2")}><Clock aria-hidden size={12} />{expired ? "Too late to reply" : left.text}<span aria-hidden className="ml-0.5 font-normal text-ink-3">·</span></span>}
              <span className="truncate"><span className="max-sm:hidden">Comment on your post{handle ? " · " : ""}</span>{handle && <>as <bdi>@{handle}</bdi></>}</span>
            </p>
          </div>
          {answerable && (
            <span className={cx("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-label font-semibold tabular-nums ring-1 ring-inset max-sm:hidden", CLOCK_TONE[expired ? "muted" : left.tone])}>
              <Clock aria-hidden size={14} />{expired ? "Too late to reply privately" : <span>{left.text.replace(" left", "")} to reply privately</span>}
            </span>
          )}
          <Menu
            label={`More actions for ${recipient}`}
            items={[
              ...(lead.mediaUrl ? [{ label: "Open the post", icon: ExternalLink, onSelect: () => window.open(lead.mediaUrl!, "_blank", "noopener") }] : []),
              { label: "Copy their handle", icon: Copy, onSelect: () => { void navigator.clipboard?.writeText(recipient).then(() => toast("Copied.", { tone: "success" }), () => toast("Couldn't copy it.", { tone: "error" })); } },
              { label: "Change your keywords", icon: Settings2, onSelect: () => router.push("/settings#comment-leads") },
            ]}
          />
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1040px] flex-1 flex-col gap-3 px-3 pb-6 pt-4 md:px-5">
        {/* The post it was on. DealDock has its link, not its picture, so the cover is drawn, as on a deal. */}
        <div className="mx-auto flex w-full max-w-[430px] items-center gap-3 rounded-card bg-surface p-2.5 pr-4 shadow-card">
          <CoverTile item={{ format: "post", label: "Post" }} index={0} seed={lead.mediaUrl ?? lead.igAccountId} size={40} height={52} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold text-ink">Your post{handle ? ` on @${handle}` : ""}</p>
            <p className="truncate text-caption text-ink-3">{samePost ?? "On Instagram"}</p>
          </div>
          {lead.mediaUrl && <a href={lead.mediaUrl} target="_blank" rel="noopener noreferrer" className="dd-hit inline-flex shrink-0 items-center gap-1 text-label font-semibold text-brand">Open post<ArrowUpRight aria-hidden size={14} /><span className="sr-only"> (opens Instagram)</span></a>}
        </div>
        <div className="flex items-start gap-2">
          <Avatar handle={lead.commenterHandle} size={32} />
          <div className="dd-bubble-in max-w-[78%] px-4 py-2.5">
            <p className="text-caption text-ink-3"><b className="font-semibold text-ink-2">{recipient}</b> commented <span className="mx-1 rounded-md bg-brand-tint px-1.5 py-0.5 text-micro font-semibold uppercase text-brand">{lead.keyword}</span>· {when}</p>
            <p lang={textLang(lead.text)} className="text-message mt-1 break-words text-ink">{lead.text}</p>
          </div>
        </div>
        {lead.status === "sent" && lead.draftBody && (
          <div className="flex flex-col items-end">
            <p lang={textLang(lead.draftBody)} className="dd-bubble-out text-message max-w-[86%] whitespace-pre-wrap break-words px-4 py-2.5 md:max-w-[72%]">{lead.draftBody}</p>
            <span className="mt-0.5 px-2 text-[11px] text-ink-3">{lead.sentAt ? `${new Date(lead.sentAt).toLocaleTimeString(locale, { timeZone: timezone, hour: "numeric", minute: "2-digit" })} · ` : ""}Sent privately with DealDock</span>
          </div>
        )}
      </div>

      <footer className="sticky bottom-0 z-10 bg-canvas px-3 pb-[max(16px,env(safe-area-inset-bottom))] pt-2 md:px-5">
        <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-2.5">
          {lead.status === "sent" ? (
            <SentNote recipient={recipient} next={next} back={back} hrefFor={hrefFor} />
          ) : lead.status === "skipped" ? (
            <p className="text-center text-[14px] text-ink-2">You skipped this comment. <Link href={back} className="font-semibold text-brand">Back to Comments</Link></p>
          ) : expired ? (
            <>
              <ComposerWell>
                <p className="flex items-start gap-2.5"><Info aria-hidden size={17} className="mt-0.5 shrink-0" /><span><b className="font-semibold text-ink">Instagram closed private replies {closedAgo}.</b> It allows one within 7 days of the comment. You can still answer in public on the post.</span></p>
              </ComposerWell>
              <div className="flex justify-end gap-2">
                {canSend && <Button variant="ghost" onClick={() => void dismiss()}>Dismiss</Button>}
                {lead.mediaUrl && <a href={lead.mediaUrl} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "secondary" })}><ArrowUpRight aria-hidden size={16} />Open post in Instagram</a>}
              </div>
            </>
          ) : (
            <Reply key={`${lead.id}:${lead.draftBody ?? ""}`} lead={lead} next={next} back={back} hrefFor={hrefFor} />
          )}
        </div>
      </footer>
    </article>
  );
}

/** Sent: what happens next in one line, then the next comment by name. Nothing moves on by itself (09 · A2). */
function SentNote({ recipient, next, back, hrefFor }: { recipient: string; next: CommentLeadDto | null; back: string; hrefFor: (id: string) => string }) {
  return (
    <>
      <p className="flex items-start gap-2.5 rounded-card bg-surface px-4 py-3 text-[13.5px] leading-5 text-ink-2 shadow-card">
        <CheckCheck aria-hidden size={18} className="mt-px shrink-0 text-brand" />
        <span><b className="font-semibold text-ink">Sent privately to {recipient}.</b> Instagram allows one private reply per comment. If they write back, the conversation moves to Needs you.</span>
      </p>
      <div className="flex justify-end">
        {next
          ? <Link href={hrefFor(next.id)} className={buttonClasses({ variant: "primary" })}>Next: {atHandle(next.commenterHandle)}<ArrowRight aria-hidden size={16} /></Link>
          : <Link href={back} className={buttonClasses({ variant: "secondary" })}>Back to Comments</Link>}
      </div>
    </>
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
    // Undo brings this comment back and reopens it, so a slow move to the next one can't leave you elsewhere.
    const pending = runUndoable({ message: `Skipped ${recipient}.`, commit: () => appStore.skipCommentLead(lead.id), onUndo: () => router.replace(hrefFor(lead.id)) });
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

  if (!canSend) {
    return (
      <ComposerWell>
        <p className="flex items-start gap-2.5"><Eye aria-hidden size={17} className="mt-0.5 shrink-0" /><span><b className="font-semibold text-ink">Your seat can read comments but not reply to them.</b> Ask an owner or an editor to reply, or to give your seat replies.</span></p>
      </ComposerWell>
    );
  }
  const sending = phase === "sending";
  return (
    <>
      {sending && <SendingBanner action={pendingSend} recipient={recipient} />}
      {error && <p role="alert" className="rounded-2xl bg-danger-tint px-3.5 py-2.5 text-[14px] text-danger">{error}</p>}
      {lead.missingFacts.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-waiting-tint px-3.5 py-2.5">
          <p className="min-w-0 flex-1 basis-64 text-[13.5px] leading-5 text-ink"><b className="font-semibold">Check before you send:</b> {lead.missingFacts.join(", ")}. Only one reply can go to this comment.</p>
          <Link href="/offers" className={buttonClasses({ variant: "secondary", size: "sm" })}>Open your offers</Link>
        </div>
      )}
      <section aria-label="Private reply" className={cx("overflow-hidden rounded-card bg-surface shadow-card ring-1 ring-hairline transition-opacity duration-200", sending && "opacity-55")}>
        <div className="flex items-center gap-x-2.5 pl-3.5 pr-1.5 pt-1.5">
          <p role={drafting ? "status" : undefined} className="flex min-h-8 min-w-0 items-center gap-1.5 text-label font-semibold text-ink"><DockyMark mood={drafting ? "thinking" : "happy"} size={20} /><span className="truncate">{drafting ? "Docky is writing another…" : lead.draftBody ? "Docky suggests: a private reply" : "Private reply"}</span></p>
          {lead.draftBody && <VoiceProvenance className="max-sm:hidden" />}
          {lead.draftBody && text !== lead.draftBody && <span role="status" className="text-caption text-ink-3">Edited by you</span>}
          <span className="ml-auto flex shrink-0 items-center">
            {lead.draftBody
              ? <IconButton size="sm" label="Draft again" icon={RefreshCw} disabled={drafting || sending} className={drafting ? "[&_svg]:animate-spin" : undefined} onClick={() => void redraft()} />
              : <Button variant="ghost" size="sm" loading={drafting} loadingLabel="Writing…" onClick={() => void redraft()}>Ask Docky for a draft</Button>}
          </span>
        </div>
        <label htmlFor={fieldId} className="sr-only">Private reply to {recipient}</label>
        <textarea
          id={fieldId}
          value={text}
          disabled={sending || drafting}
          placeholder={lead.draftBody ? undefined : "Write your reply"}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          lang={textLang(text)}
          rows={2}
          maxLength={1000}
          className={cx(DRAFT_FIELD, "mb-2 max-h-[40dvh]", drafting && "opacity-60")}
        />
      </section>
      {!sending && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-caption text-ink-3 max-sm:basis-full max-sm:justify-center sm:mr-auto"><Lock aria-hidden size={13} />One private reply per comment</span>
          <Button variant="secondary" className="shrink-0" onClick={skip}>Skip</Button>
          <Button variant="primary" className="max-sm:min-w-0 max-sm:flex-1 max-sm:px-3 max-sm:[&_kbd]:hidden" disabled={!text.trim() || drafting} iconRight={ArrowRight} onClick={approve} aria-label="Approve & send privately" aria-keyshortcuts="Meta+Enter Control+Enter" kbd="mod+enter">Approve &amp; send privately</Button>
        </div>
      )}
    </>
  );
}
