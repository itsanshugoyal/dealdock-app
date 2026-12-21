"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ArrowRight, MessageCircle } from "lucide-react";
import { CommentPane } from "../../../components/comment-pane";
import { Docky } from "../../../components/docky";
import { byValueDesc, displayName, needsYou } from "../../../lib/format";
import { conversationHref, inboxView } from "../../../lib/inbox-navigation";
import { useApp } from "../../../lib/use-demo";
import { buttonClasses } from "../../../components/ui/button-classes";
import { Kbd } from "../../../components/ui/kbd";

/** The list itself lives in the desk layout; on large screens this pane invites a pick. */
export default function InboxPage() {
  return (
    <Suspense fallback={<Frame><PickConversation /></Frame>}><Detail /></Suspense>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return <div className="flex h-full flex-col items-center justify-center px-8 text-center">{children}</div>;
}

/** A comment opens here, in the reading pane (design guide 09 · A); otherwise the pane invites a pick. */
function Detail() {
  const lead = useSearchParams()?.get("lead");
  if (lead) return <CommentPane id={lead} />;
  return <Frame><Placeholder /></Frame>;
}

/** On Comments the pane asks for a comment to open. */
function Placeholder() {
  const params = useSearchParams();
  if (params?.get("q")) {
    return (
      <>
        <Docky mood="curious" size={104} className="mb-4" />
        <p className="text-title text-ink">Pick a result</p>
        <p className="mt-2 max-w-sm text-body text-ink-2">Results come from every view, Closed included. Clear the search to go back to your list.</p>
      </>
    );
  }
  if (inboxView(params?.get("view")) === "check") {
    return (
      <>
        <Docky mood="thinking" size={104} className="mb-4" />
        <p className="text-title text-ink">I wasn&apos;t sure about these</p>
        <p className="mt-2 max-w-sm text-body text-ink-2">Say what each one is and I&apos;ll sort the next ones better. Open any message, or go through them one at a time. Nothing is sent.</p>
      </>
    );
  }
  if (inboxView(params?.get("view")) !== "comments") return <PickConversation><StartWithBiggest /></PickConversation>;
  return (
    <>
      <span aria-hidden className="mb-5 flex h-16 w-16 items-center justify-center rounded-card bg-surface text-ink-3 shadow-card"><MessageCircle size={28} /></span>
      <p className="text-title text-ink">Pick a comment</p>
      <p className="mt-2 max-w-sm text-body text-ink-2">Open one to see the post it was on and the private reply drafted for it. Nothing sends until you approve it.</p>
    </>
  );
}

function PickConversation({ children }: { children?: ReactNode }) {
  return (
    <>
      <Docky mood="happy" size={104} className="mb-4" />
      <p className="text-title text-ink">Pick a conversation</p>
      <p className="mt-2 max-w-sm text-body text-ink-2">They&apos;re sorted biggest first. Open one for the messages, Docky&apos;s read and a draft in your voice.</p>
      {children}
      <p className="mt-4 max-w-sm text-caption text-ink-3">Press <Kbd keys="j" /> to open the first result, then <Kbd keys="j" /> and <Kbd keys="k" /> to move through this view.</p>
    </>
  );
}

/** On "Needs you", one click opens the biggest conversation in the same creator scope as the list. */
function StartWithBiggest() {
  const params = useSearchParams();
  const { threads } = useApp();
  const account = params?.get("account") ?? null;
  if (inboxView(params?.get("view")) !== "needs" || params?.get("q") || params?.get("stage")) return null;
  const top = threads.filter((thread) => needsYou(thread) && (!account || thread.igAccountId === account)).sort(byValueDesc)[0];
  if (!top) return null;
  return (
    <Link href={conversationHref(top.id, params ?? new URLSearchParams())} className={buttonClasses({ variant: "primary", className: "mt-6 max-w-full" })}>
      <span className="truncate">Start with {displayName(top.participant, top.handle)}</span>
      <ArrowRight aria-hidden size={17} />
    </Link>
  );
}
