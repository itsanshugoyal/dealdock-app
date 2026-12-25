"use client";

import type { ReactNode } from "react";
import { Archive, Ban, CheckCheck, CircleX, FileText, Handshake, Hourglass, Image as ImageIcon, Mail, ShieldAlert } from "lucide-react";
import { formatMoneyExact, type DealDto, type ExclusivityNote } from "@dealdock/core";
import { dealTypeText } from "../../lib/format";
import { systemLines } from "../../lib/inbox-rules";
import { useMoneyContext } from "../../lib/use-demo";
import { atHandle, dayKey, dayLabel, fileSize, formatDate, formatTime, languageName, textLang } from "../../lib/format";
import { appStore, type DemoMessage, type DemoThread } from "../../lib/use-demo";
import { VoiceNote } from "../kit";
import { cx } from "../ui/cx";
import { toastAction } from "../ui/toast";

/** One calm note on a brand's conversation: exclusivities this creator agreed with other brands that are still running. */
export function ExclusivityWarning({ notes, locale, timezone }: { notes: ExclusivityNote[]; locale: string; timezone: string }) {
  const terms = notes.map((note) => `${note.threadId ? atHandle(note.counterpartyHandle) : note.counterpartyName?.trim() || note.counterpartyHandle} until ${formatDate(note.endsAt, locale, timezone, { day: "numeric", month: "short" })}: ‘${note.exclusivity}’`);
  return (
    // The same shape as "Watch out" in Docky's read, and as wide: one thing to check before replying.
    <p role="note" className="mt-2 flex w-full max-w-[820px] items-start gap-2 rounded-xl bg-waiting-tint px-3.5 py-2.5 text-[13.5px] leading-5 text-ink">
      <ShieldAlert aria-hidden size={16} className="mt-0.5 shrink-0 text-waiting" />
      <span><b className="font-semibold">Check this brand doesn&apos;t compete.</b> You agreed to exclusivity with {terms.join(", and with ")}.</span>
    </p>
  );
}

/** The subject, who wrote and to which inbox, at the top of an email conversation's first message (08 · B4). */
export interface EmailLead { subject: string; from: string; to: string | null }

export function MessageBubble({ message, locale, timezone, lead = null }: { message: DemoMessage; locale: string; timezone: string; lead?: EmailLead | null }) {
  const inbound = message.direction === "inbound";
  const audio = message.contentType === "audio" || message.audio;
  return (
    <li data-message-id={message.id} className={cx("flex scroll-mt-[132px] flex-col", inbound ? "items-start" : "items-end")}>
      <div className={cx("max-w-[86%] px-4 py-2.5 md:max-w-[72%]", inbound ? "dd-bubble-in text-ink" : "dd-bubble-out")}>
        {lead && (
          <div className="mb-2.5 grid grid-cols-[18px_minmax(0,1fr)] gap-x-2">
            <Mail aria-hidden size={16} className="mt-0.5" />
            <p className="text-[14.5px] font-semibold leading-5"><span className="sr-only">Subject: </span><bdi>{lead.subject}</bdi></p>
            <p className={cx("col-start-2 text-caption", inbound ? "text-ink-3" : "text-on-primary/70")}><bdi>{lead.from}</bdi>{lead.to && <> to <bdi>{lead.to}</bdi></>}</p>
          </div>
        )}
        {audio ? (
          <div className="flex min-w-[220px] flex-col gap-2">
            <VoiceNote id={message.id} url={message.audio?.url ?? null} durationMs={message.audio?.durationMs ?? null} tone={inbound ? "in" : "out"} />
            {message.audio?.transcript && (
              <p lang={textLang(message.audio.transcript)} className={cx("border-t pt-2 text-[14px] leading-5", inbound ? "border-hairline text-ink-2" : "border-white/15 text-on-primary/80")}>
                <span className={cx("mb-0.5 block text-[11px] font-semibold uppercase tracking-[0.04em]", inbound ? "text-ink-3" : "text-on-primary/60")}>
                  Transcript{languageName(message.audio.transcriptLanguage) ? ` · ${languageName(message.audio.transcriptLanguage)}` : ""}
                </span>
                {message.audio.transcript}
              </p>
            )}
            {!message.audio?.transcript && message.text && <p className="text-message">{message.text}</p>}
          </div>
        ) : message.shared && !message.text.trim() ? (
          <SharedNote shared={message.shared} inbound={inbound} />
        ) : (
          <p lang={textLang(message.text)} className="text-message whitespace-pre-wrap break-words">{message.text}</p>
        )}
        {message.attachments && message.attachments.length > 0 && (
          <ul aria-label="Attachments" className="mt-2.5 flex flex-col gap-1.5">
            {message.attachments.map((file) => (
              <li key={file.partId}>
                <button
                  type="button"
                  onClick={() => void toastAction(() => appStore.download(`/email/messages/${encodeURIComponent(message.id)}/attachments/${encodeURIComponent(file.partId)}`, file.filename), { fallback: "This file couldn't be downloaded. Try again." })}
                  className={cx("dd-press flex w-full min-w-0 items-center gap-2.5 rounded-xl px-3 py-2 text-left", inbound ? "bg-inset hover:bg-fill" : "bg-white/10 hover:bg-white/15")}
                >
                  <FileText aria-hidden size={18} className="shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{file.filename}</span>
                    <span className={cx("block text-caption", inbound ? "text-ink-3" : "text-on-primary/70")}>{fileSize(file.size)} · Download</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <span className="mt-0.5 px-2 text-[11px] text-ink-3">
        {formatTime(message.sentAt, locale, timezone)}
        {!inbound && message.origin === "dealdock" && " · Sent with DealDock"}
        {!inbound && message.origin === "native" && " · Sent in Instagram"}
      </span>
    </li>
  );
}

/** A reel, photo or story someone sent, or a message they unsent: named in words. */
export function SharedNote({ shared, inbound = true }: { shared: NonNullable<DemoMessage["shared"]>; inbound?: boolean }) {
  const Icon = shared.unsent ? Ban : ImageIcon;
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-message">
      <span className="inline-flex items-center gap-2"><Icon aria-hidden size={16} className={cx("shrink-0", inbound ? "text-ink-3" : "text-on-primary/70")} />{shared.label}</span>
      {shared.url && <a href={shared.url} target="_blank" rel="noopener noreferrer" className={cx("rounded text-[13.5px] font-medium underline underline-offset-2", inbound ? "text-ink-2 hover:text-ink" : "text-on-primary/80")}>Open on Instagram</a>}
    </p>
  );
}

type Entry = { at: number; node: ReactNode };

/** A quiet line for something that happened: grey, centred, with the time. Green only where money arrived. */
function SystemLine({ icon: Icon, text, tone, at, locale, timezone }: { icon: typeof Handshake; text: string; tone: "neutral" | "money"; /** Null when DealDock doesn't know when it happened. */ at: number | null; locale: string; timezone: string }) {
  const [what, ...rest] = text.split(" · ");
  return (
    <li className="my-1.5 flex justify-center">
      <span className={cx("inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] leading-5", tone === "money" ? "bg-money-tint text-recovered shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-money)_22%,transparent)]" : "bg-surface text-ink-2 shadow-card")}>
        <Icon aria-hidden size={13} className="shrink-0" />
        <span className="truncate"><b className={cx("font-semibold", tone !== "money" && "text-ink")}>{what}</b>{rest.length > 0 && ` · ${rest.join(" · ")}`}</span>
        {at !== null && <span className="shrink-0">· {formatTime(at, locale, timezone)}</span>}
      </span>
    </li>
  );
}

/**
 * Messages, day lines and system lines, oldest first, with Docky's read in place right under the message it reads
 * (design guide 08 · B, 06). The read scrolls with the conversation; it is never pinned.
 */
export function Timeline({ view, thread, deals, now, locale, timezone, read, readMessageId, inboxAddress = null }: {
  view: DemoThread;
  thread: DemoThread | null;
  deals: DealDto[];
  now: number;
  locale: string;
  timezone: string;
  read: ReactNode;
  readMessageId: string | null;
  /** The Gmail inbox an email conversation came to. */
  inboxAddress?: string | null;
}) {
  const { money } = useMoneyContext();
  const entries: Entry[] = [];
  const ordered = [...view.messages].sort((a, b) => a.sentAt - b.sentAt);
  const name = view.participant.name?.trim();
  for (const [index, message] of ordered.entries()) {
    const lead: EmailLead | null = index === 0 && view.channel === "email" && view.subject
      ? { subject: view.subject, from: message.direction === "inbound" ? (name ? `${name} <${view.handle}>` : view.handle) : inboxAddress ?? "You", to: message.direction === "inbound" ? inboxAddress : view.handle }
      : null;
    entries.push({ at: message.sentAt, node: <MessageBubble key={message.id} message={message} locale={locale} timezone={timezone} lead={lead} /> });
    if (read && message.id === readMessageId) entries.push({ at: message.sentAt + 0.5, node: <li key={`read-${message.id}`} className="list-none">{read}</li> });
  }
  for (const line of systemLines(view, deals)) {
    const Icon = line.tone === "money" ? CheckCheck : line.text.startsWith("Deal recorded") ? Handshake : line.text.startsWith("Conversation closed") ? Archive : line.text.startsWith("Deal cancelled") ? CircleX : Hourglass;
    entries.push({ at: line.at, node: <SystemLine key={`sys-${line.at}-${line.text}`} icon={Icon} text={line.text} tone={line.tone} at={line.undated ? null : line.at} locale={locale} timezone={timezone} /> });
  }
  // A payment on a deal already has its own line (Part paid, Marked paid): the sale it recorded isn't said twice.
  const onDeals = new Set(deals.flatMap((deal) => deal.payments ?? []).map((payment) => payment.id));
  for (const deal of view.closedDeals) {
    if (onDeals.has(deal.id)) continue;
    const at = Date.parse(deal.closedAt ?? "") || view.lastMessageAt;
    entries.push({ at, node: <SystemLine key={`sale-${deal.id}`} icon={CheckCheck} text={`Sale recorded · ${formatMoneyExact(deal.amountMinor, money)} · ${dealTypeText(deal.dealType)}`} tone="money" at={at} locale={locale} timezone={timezone} /> });
  }
  entries.sort((a, b) => a.at - b.at);
  const days: Array<{ key: string; label: string; entries: Entry[] }> = [];
  for (const entry of entries) {
    const key = dayKey(entry.at, timezone);
    const last = days[days.length - 1];
    if (last && last.key === key) last.entries.push(entry);
    else days.push({ key, label: dayLabel(entry.at, now, locale, timezone, "short").replace(/^(\w{3}),\s/, "$1 "), entries: [entry] });
  }
  void thread;
  return (
    <ol aria-label="Conversation history" className="mt-2 flex flex-col gap-1.5">
      {days.map((day) => (
        <li key={day.key} className="flex flex-col gap-1.5">
          <p className="my-3 text-center text-caption font-semibold text-ink-3">{day.label}</p>
          <ol className="flex flex-col gap-1.5">{day.entries.map((entry) => entry.node)}</ol>
        </li>
      ))}
    </ol>
  );
}
