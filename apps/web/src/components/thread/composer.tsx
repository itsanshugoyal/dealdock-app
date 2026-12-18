"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { InvoiceDto, LearnedSignal } from "@dealdock/core";
import { ArrowRight, BookOpenText, CheckCheck, ChevronRight, Clock, Download, ExternalLink, FileText, Hourglass, Info, Undo2 } from "lucide-react";
import { atHandle } from "../../lib/format";
import { secondsLeft, undoAction, type PendingAction } from "../../lib/undo";
import { appStore, type DemoThread } from "../../lib/use-demo";
import type { SendResult } from "../../lib/types";
import type { DraftNote } from "../../lib/draft-notes";
import { ListenButton, Tag } from "../kit";
import { downloadInvoice } from "../invoices";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { Switch } from "../ui/field";
import { Sheet } from "../ui/sheet";
import { toastAction } from "../ui/toast";
import type { ReactNode } from "react";

/**
 * What the draft drew on and what it couldn't, with the fix one tap away (lib/draft-notes.ts): one quiet line
 * under the draft. It ends with "Why this draft", the one way in to the draft's sources.
 */
export function DockyPutIn({ notes, onWhy }: { notes: DraftNote[]; onWhy: () => void }) {
  return (
    <div className="flex items-start gap-2 px-3.5 pb-2">
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <p className="shrink-0 text-caption font-semibold text-docky-ink">Docky put in</p>
        <ul className="contents text-caption">
          {notes.map((note) => (
            <li key={note.text} className={cx("inline-flex min-w-0 items-center gap-1", note.tone === "used" ? "text-ink-2" : note.tone === "check" ? "text-waiting" : "text-ink")}>
              {note.tone === "used" ? <CheckCheck aria-hidden size={13} className="shrink-0 text-brand" /> : note.tone === "check" ? <Info aria-hidden size={13} className="shrink-0" /> : <span aria-hidden className="h-3 w-3 shrink-0 rounded-full border-[1.5px] border-dashed border-ink-3" />}
              <span className={note.tone === "check" ? "line-clamp-2" : "truncate"}>{note.tone === "missing" && <span className="sr-only">Missing: </span>}{note.text}</span>
              {note.fix && <Link href={note.fix.href} className="dd-hit shrink-0 font-semibold text-brand underline-offset-2 hover:underline">{note.fix.label}</Link>}
            </li>
          ))}
        </ul>
        <button type="button" onClick={onWhy} className="dd-hit inline-flex shrink-0 items-center gap-0.5 text-caption font-semibold text-ink-3 hover:text-ink">
          Why this draft<ChevronRight aria-hidden size={13} />
        </button>
      </div>
    </div>
  );
}

/** The invoice PDF that goes with a cover note, under the draft like an attachment; it opens the invoice. */
export function InvoiceChip({ invoice, onOpen }: { invoice: InvoiceDto; onOpen: () => void }) {
  return (
    <div className="flex justify-end">
      <button type="button" onClick={onOpen} className="dd-press flex min-h-11 min-w-0 max-w-[94%] items-center gap-2.5 rounded-2xl bg-surface px-3 py-2 text-left shadow-card hover:bg-inset md:max-w-[84%]">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-inset text-ink-2"><FileText aria-hidden size={18} /></span>
        <span className="min-w-0">
          <span className="block truncate text-[14px] font-semibold text-ink">{invoice.number}.pdf</span>
          <span className="block text-caption text-ink-3">Attached · goes with this note</span>
        </span>
      </button>
    </div>
  );
}

export function VoiceToggle({ checked, onChange, text, igAccountId }: { checked: boolean; onChange: (value: boolean) => void; text: string; igAccountId?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-surface px-3 py-2 shadow-card">
      <Switch checked={checked} onChange={onChange} label={<span className="text-[14px] font-semibold">Send as a voice note in your voice</span>} className="flex-1 items-center" />
      <ListenButton text={text} igAccountId={igAccountId} />
    </div>
  );
}

/**
 * The send's undo window: it counts down the creator's undo setting (5, 10 or
 * 20 s). Undo stops being offered once the reply has gone to Instagram.
 * Comment leads' private replies use it too.
 */
export function SendingBanner({ action, recipient }: { action: PendingAction | null; recipient: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  return (
    <div role="status" className="relative flex h-[60px] items-center gap-3 overflow-hidden rounded-full bg-brand px-5 text-on-brand">
      {action && <span aria-hidden className="dd-drain absolute inset-x-0 bottom-0 h-1 bg-on-brand/40" style={{ ["--dd-drain" as string]: `${action.seconds}s` }} />}
      <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">
        Sending to {recipient}
        {action && <><span aria-hidden> in {secondsLeft(action, now)}s</span><span className="sr-only">. You have {action.seconds} seconds to undo.</span></>}
      </span>
      <button type="button" disabled={!action} onClick={() => { if (action) undoAction(action.id); }} className="dd-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-on-brand px-4 text-label font-semibold text-brand disabled:opacity-60">
        <Undo2 aria-hidden size={16} />Undo
      </button>
    </div>
  );
}

export function SentPanel({ result, attachment = null, learned, recipient, email = false, igAccountId, waiting, onWaiting, onDismissLearned, next, onNext }: {
  result: SendResult | null;
  /** The invoice whose PDF went with the message (an invoice's cover note). */
  attachment?: InvoiceDto | null;
  learned: LearnedSignal[];
  /** "@handle" or an email address. */
  recipient: string;
  email?: boolean;
  igAccountId: string | null;
  waiting: boolean;
  onWaiting: () => void;
  onDismissLearned: (key: string) => void;
  next: DemoThread | null;
  onNext: () => void;
}) {
  const uncertain = result?.pending || result?.ambiguous;
  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="flex items-center gap-2 text-[15px] font-semibold text-ink">
        <span className={cx("flex h-7 w-7 shrink-0 items-center justify-center rounded-full", uncertain ? "bg-waiting-tint text-waiting" : "dd-stamp bg-brand text-on-brand")}>{uncertain ? <Clock aria-hidden size={16} /> : <CheckCheck aria-hidden size={16} />}</span>
        {uncertain ? <>Approval recorded. {email ? "Gmail" : "Instagram"} hasn&apos;t confirmed it yet; DealDock won&apos;t send it again.</> : <>{email ? "Email" : "Reply"} sent to {recipient}</>}
      </p>
      {attachment && result?.attachmentSent && <p className="flex items-center gap-2 text-[14px] text-ink-2"><FileText aria-hidden size={16} className="shrink-0 text-ink-3" />{attachment.number}.pdf went with it.</p>}
      {result?.hint && <p role="note" className="rounded-2xl bg-waiting-tint px-3 py-2 text-[14px] text-ink">{result.hint}</p>}
      {attachment && result?.attachmentSent === false && <Button variant="secondary" icon={Download} className="self-start" onClick={() => void downloadInvoice(attachment)}>Download {attachment.number}.pdf</Button>}
      {uncertain && !email && <a href={`https://ig.me/m/${encodeURIComponent(recipient.replace(/^@/, ""))}`} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit items-center gap-1.5 py-1 text-label font-semibold text-ink underline underline-offset-4">Check in Instagram <ExternalLink aria-hidden size={14} /></a>}
      {!uncertain && igAccountId && learned.map((signal) => <LearnedHint key={signal.key} igAccountId={igAccountId} signal={signal} onDone={() => onDismissLearned(signal.key)} />)}
      <div className="flex flex-wrap gap-2">
        {!uncertain && !waiting && <Button variant="secondary" icon={Hourglass} onClick={onWaiting}>Move to waiting</Button>}
        {next && <Button variant="primary" iconRight={ArrowRight} onClick={onNext}>Next: {atHandle(next.handle)}</Button>}
      </div>
    </div>
  );
}

function LearnedHint({ signal, igAccountId, onDone }: { signal: LearnedSignal; igAccountId: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const keep = async () => {
    setBusy(true);
    const kept = await toastAction(() => appStore.createRule({ text: signal.text, key: signal.key, scope: signal.scope, status: "active", igAccountId }), {
      success: "Added to Your voice. Drafts will do this from now on.",
      fallback: "Couldn't save that. Try again.",
    });
    setBusy(false);
    if (kept) onDone();
  };
  return (
    <div className="dd-rise flex flex-wrap items-center gap-3 rounded-2xl bg-surface p-3 shadow-card">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand"><BookOpenText aria-hidden size={18} /></span>
      <p className="min-w-0 flex-1 text-[14px] text-ink"><b className="font-semibold">Noted:</b> {signal.text}</p>
      <div className="flex gap-1.5">
        <Button size="sm" variant="primary" loading={busy} onClick={() => void keep()}>Keep it</Button>
        <Button size="sm" variant="ghost" onClick={onDone}>Not me</Button>
      </div>
    </div>
  );
}

export function WhyDraftSheet({ open, onClose, thread }: { open: boolean; onClose: () => void; thread: DemoThread }) {
  const context = thread.draft?.context ?? null;
  return (
    <Sheet open={open} onClose={onClose} title="Why this draft" placement="center" initialFocus="title" description="The sources and guidance supplied for this reply. Check prices, dates and availability before approving.">
      <div className="flex flex-col gap-5 pt-3">
        {!context ? <p className="text-body text-ink-2">This draft was written before DealDock started recording its sources.</p> : (
          <>
            {context.rules.length > 0 && (
              <WhySection title="Your writing rules">
                <ul className="flex flex-col gap-1.5">{context.rules.map((rule) => <li key={rule.id} className="rounded-xl bg-inset px-3 py-2 text-[14px] text-ink">{rule.text}</li>)}</ul>
              </WhySection>
            )}
            {context.exemplars.length > 0 && (
              <WhySection title="Your reply examples">
                <ul className="flex flex-col gap-2">
                  {context.exemplars.map((exemplar) => (
                    <li key={exemplar.messageId} className="flex flex-col items-end gap-1">
                      {exemplar.inboundText && <span className="dd-bubble-in max-w-[90%] self-start px-3 py-2 text-[13px] text-ink-2">{exemplar.inboundText}</span>}
                      <span className="dd-bubble-out max-w-[90%] px-3 py-2 text-[13px]">{exemplar.text}</span>
                    </li>
                  ))}
                </ul>
              </WhySection>
            )}
            {context.offers.length > 0 && (
              <WhySection title="Offers available to the draft">
                <div className="flex flex-wrap gap-1.5">{context.offers.map((offer) => <Tag key={offer.id} tone="money">{offer.name}</Tag>)}</div>
              </WhySection>
            )}
            {context.lessons.length > 0 && (
              <WhySection title="Lessons from your edits">
                <ul className="list-disc space-y-1 pl-5 text-[14px] text-ink-2">{context.lessons.map((lesson) => <li key={lesson}>{lesson}</li>)}</ul>
              </WhySection>
            )}
            {context.missingFacts.length > 0 && (
              <div className="rounded-2xl bg-waiting-tint p-4">
                <p className="text-label font-semibold text-waiting">Missing facts</p>
                <p className="mt-1 text-[14px] text-ink">Confirm these before sending: {context.missingFacts.join(", ")}.</p>
                <Link href="/offers" className="mt-2 inline-flex min-h-11 items-center gap-1 text-label font-semibold text-brand">Review your offers <ArrowRight aria-hidden size={14} /></Link>
              </div>
            )}
          </>
        )}
        {thread.igAccountId && <Link href={`/voice?account=${encodeURIComponent(thread.igAccountId)}`} className="inline-flex min-h-11 items-center gap-1 border-t border-hairline pt-3 text-label font-semibold text-brand">Review this creator&apos;s voice <ArrowRight aria-hidden size={14} /></Link>}
      </div>
    </Sheet>
  );
}

function WhySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-micro uppercase text-ink-3">{title}</h3>
      {children}
    </section>
  );
}
