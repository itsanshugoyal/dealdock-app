"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { ArrowRight, BadgeCheck, Banknote, ChartNoAxesColumn, Check, CheckCheck, ChevronDown, ChevronRight, CircleCheck, Clapperboard, ExternalLink, FilePlus2, Handshake, Link2, MessageSquareText, Send, ShieldCheck } from "lucide-react";
import type { ClassificationLabel, CommentLeadDto, DealDto, InvoiceKind, RenewalDto } from "@dealdock/core";
import { dealWith, deliverableName, resultsReminderText, usageReminderText } from "../lib/deals";
import { brandOf } from "../lib/today-deals";
import { agoText, atHandle, displayName, formatDate, labelText, textLang } from "../lib/format";
import { changeTiles, confidence, deltaChip, findAsk, findReason, findTitle, isNews, revenueDelta, type ChangeTile, type FindText, type ReadyFind } from "../lib/today-finds";
import { PUT_OFF_DAYS, putOff, SEEN_DAYS } from "../lib/put-off";
import { errorMessage } from "../lib/snapshot";
import { runUndoable } from "../lib/undo";
import { appStore, useCan, useFeature, useMoneyContext, type DemoThread } from "../lib/use-demo";
import { MarkPaidDialog, type MarkPaid } from "./deal/mark-paid-dialog";
import { PaidSheet, ProofSheet, UsageNoteSheet, type Paying } from "./deals";
import { payingFor, useHintDismiss, usePostAnswer } from "./detection";
import { InvoiceSheet } from "./invoices";
import { CopyPitchSheet, pitchHref, RenewalDetail, useRenewalNotNow } from "./renewals";
import { Button, buttonClasses } from "./ui/button";
import { ChannelMark } from "./ui/channel-mark";
import { cx } from "./ui/cx";
import { Menu } from "./ui/menu";
import { Avatar } from "./ui/sender";
import { toast } from "./ui/toast";

/*
 * One find, the way it looks everywhere (Today guide 06 · A and B): the open one is the peach card with where it came
 * from, the words it came from, why, what applying changes as two tiles, and its buttons; the rest are one line each.
 * Today's card and Docky's page both use these. Applying keeps each find's usual confirmation (the deal sheet, the Mark
 * paid dialog, a yes), and nothing here sends a message.
 */

const TILE: Record<ReadyFind["kind"], { icon: typeof CheckCheck; tone: string }> = {
  agreed: { icon: Handshake, tone: "bg-inset text-ink-2" },
  payment: { icon: Banknote, tone: "bg-money-tint text-recovered" },
  post: { icon: Clapperboard, tone: "bg-review-tint text-review" },
  brand: { icon: BadgeCheck, tone: "bg-review-tint text-review" },
  invoice: { icon: FilePlus2, tone: "bg-inset text-ink-2" },
  usage: { icon: ShieldCheck, tone: "bg-waiting-tint text-waiting" },
  results: { icon: ChartNoAxesColumn, tone: "bg-inset text-ink-2" },
};
const tileOf = (find: ReadyFind) => (find.kind === "agreed" && revenueDelta(find) > 0 ? { icon: CheckCheck, tone: "bg-money-tint text-recovered" } : TILE[find.kind]);

/** A find's title in the creator's words, with the sentences usage rights and results have of their own. */
function titleOf(find: ReadyFind, text: FindText, now: number, locale: string, timezone: string): string {
  return findTitle(find, text, find.kind === "usage" ? usageReminderText(find.deal, now, locale, timezone) : undefined, find.kind === "results" ? resultsReminderText(find.deal, find.due) : undefined);
}

const accountOf = (find: ReadyFind) => (find.kind === "agreed" ? find.thread.igAccountId : find.deal.igAccountId);

/* ── What a find opens ─────────────────────────────────────────────── */

export interface FindActions {
  onPay: (find: Extract<ReadyFind, { kind: "payment" }>) => void;
  onInvoice: (find: Extract<ReadyFind, { kind: "invoice" }>) => void;
  onProof: (deal: DealDto) => void;
  onNote: (deal: DealDto) => void;
  onPitch: (deal: DealDto) => void;
}

/** The sheets finds open, held once per page. `deals` is every deal, so a sheet keeps its deal after its find is settled. */
export function useFindSheets(deals: readonly DealDto[], now: number): { actions: FindActions; sheets: ReactNode } {
  const { locale, timezone, money } = useMoneyContext();
  const invoicesOn = useFeature("invoices");
  const [paying, setPaying] = useState<Paying | null>(null);
  const [markPaid, setMarkPaid] = useState<MarkPaid | null>(null);
  const [invoicing, setInvoicing] = useState<{ deal: DealDto; kind: InvoiceKind } | null>(null);
  const [proofing, setProofing] = useState<string | null>(null);
  const [noting, setNoting] = useState<string | null>(null);
  const [pitching, setPitching] = useState<DealDto | null>(null);
  return {
    actions: {
      // An invoice opens the Deals Mark paid dialog (TDS filled from what Docky read); without one, the deal-level sheet.
      onPay: (find) => {
        if (invoicesOn && find.invoice) setMarkPaid({ deal: find.deal, invoice: find.invoice, tdsMinor: find.hint.tdsMinor, receivedMinor: find.hint.amountMinor, source: { title: "From a message", excerpt: find.hint.excerpt, when: agoText(Date.parse(find.hint.at), now, locale, timezone) } });
        else setPaying(payingFor(find.hint, find.deal));
      },
      onInvoice: (find) => setInvoicing({ deal: find.deal, kind: find.invoiceKind }),
      onProof: (deal) => setProofing(deal.id),
      onNote: (deal) => setNoting(deal.id),
      onPitch: setPitching,
    },
    sheets: (
      <>
        <PaidSheet paying={paying} onClose={() => setPaying(null)} />
        <MarkPaidDialog paying={markPaid} ctx={{ now, timeZone: timezone, money, locale }} onClose={() => setMarkPaid(null)} />
        <InvoiceSheet deal={invoicing?.deal ?? null} kind={invoicing?.kind} onClose={() => setInvoicing(null)} />
        <ProofSheet deal={deals.find((deal) => deal.id === proofing) ?? null} onClose={() => setProofing(null)} />
        <UsageNoteSheet deal={deals.find((deal) => deal.id === noting) ?? null} onClose={() => setNoting(null)} />
        <CopyPitchSheet deal={pitching} onClose={() => setPitching(null)} />
      </>
    ),
  };
}

/* ── The open find ─────────────────────────────────────────────────── */

export function OpenFind({ find, text, now, creatorOf, actions, className }: {
  find: ReadyFind;
  text: FindText;
  now: number;
  creatorOf: (igAccountId: string | null) => string | null | undefined;
  actions: FindActions;
  className?: string;
}) {
  const { locale, timezone } = useMoneyContext();
  const id = useId();
  const title = titleOf(find, text, now, locale, timezone);
  const ago = (at: number) => agoText(at, now, locale, timezone);
  const tile = tileOf(find);
  return (
    <article aria-labelledby={id} data-find={find.kind} data-open className={cx("dd-find flex min-w-0 flex-col gap-2.5 rounded-[14px] p-4", className)}>
      <div className="flex items-center gap-2.5">
        <span aria-hidden className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]", tile.tone)}><tile.icon size={17} /></span>
        <div className="min-w-0 flex-1">
          <h3 id={id} className="text-[15px] font-[650] leading-5 tracking-[-0.015em] text-ink"><bdi>{title}</bdi></h3>
          <Source find={find} creator={creatorOf(accountOf(find))} ago={ago} text={text} />
        </div>
        <SureMeter find={find} />
      </div>
      <Words find={find} ago={ago} now={now} />
      <p className="flex items-start gap-1.5 text-[13px] leading-[19px] text-ink-2"><CircleCheck aria-hidden size={14} className="mt-[3px] shrink-0 text-recovered" />{findReason(find, text)}</p>
      <dl className="grid gap-2 min-[420px]:grid-cols-2">{changeTiles(find, text, now).map((change) => <Tile key={change.label} change={change} />)}</dl>
      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
        <Apply find={find} title={title} actions={actions} />
        <Secondary find={find} title={title} />
      </div>
    </article>
  );
}

function Tile({ change }: { change: ChangeTile }) {
  return (
    <div className="min-w-0 rounded-[10px] bg-surface px-2.5 py-[7px] shadow-[inset_0_0_0_1px_var(--dd-hairline)]">
      <dt className="text-[11.8px] leading-4 text-ink-3">{change.label}</dt>
      <dd className="mt-px">
        <span className="flex flex-wrap items-center gap-x-1.5 text-[13px] leading-[19px]">
          {change.before && <><s className="text-ink-3"><span className="sr-only">from </span>{change.before}</s><ArrowRight aria-hidden size={11} className="shrink-0 text-ink-3" /><span className="sr-only">to </span></>}
          <b className={cx("min-w-0 break-words font-[650]", change.money ? "text-recovered" : "text-ink")}><bdi>{change.after}</bdi></b>
        </span>
        <span className="block text-[11.8px] leading-4 text-ink-3">{change.sub}</span>
      </dd>
    </div>
  );
}

/** Three bars for how sure Docky is, with the word. Facts (an answer, a date, the terms) carry none. */
function SureMeter({ find }: { find: ReadyFind }) {
  const sure = confidence(find);
  if (!sure) return null;
  return (
    <span role="img" aria-label={`Docky is ${sure.label === "Sure" ? "sure" : "fairly sure"}`} className="inline-flex shrink-0 items-center gap-1.5 text-[12.5px] font-semibold text-docky-ink">
      <span aria-hidden className="inline-flex gap-0.5">{[1, 2, 3].map((bar) => <i key={bar} className={cx("block h-3 w-1 rounded-[2px]", bar <= sure.bars ? "bg-docky" : "bg-[color-mix(in_oklab,var(--dd-docky)_28%,transparent)]")} />)}</span>
      <span aria-hidden>{sure.label}</span>
    </span>
  );
}

/** "In their DM to @diya.moves · 39m ago": where it came from and when. */
function Source({ find, creator, ago, text }: { find: ReadyFind; creator: string | null | undefined; ago: (at: number) => string; text: FindText }) {
  let glyph: ReactNode = <Handshake aria-hidden size={13} className="shrink-0" />;
  let where = `${creator ? `${atHandle(creator)} · ` : ""}${find.kind === "agreed" ? "" : find.deal.title}`;
  switch (find.kind) {
    case "agreed": {
      const email = find.thread.channel === "email";
      glyph = <ChannelMark channel={email ? "email" : "instagram"} size={13} />;
      where = `${email ? "In their email" : "In their DM"}${creator ? ` to ${atHandle(creator)}` : ""} · ${ago(find.thread.lastInboundAt ?? find.thread.lastMessageAt)}`;
      break;
    }
    case "payment":
      glyph = <MessageSquareText aria-hidden size={13} className="shrink-0" />;
      where = `${find.hint.sameThread ? "In their conversation" : "In your messages"} · ${ago(Date.parse(find.hint.at))}`;
      break;
    case "post":
      glyph = <ChannelMark channel="instagram" size={13} />;
      where = `Your post${creator ? ` on ${atHandle(creator)}` : ""}${find.suggestion.postedAt ? ` · ${ago(Date.parse(find.suggestion.postedAt))}` : ""}`;
      break;
    case "brand":
      glyph = <Link2 aria-hidden size={13} className="shrink-0" />;
      where = `On your approval link${find.link.decidedAt ? ` · ${ago(Date.parse(find.link.decidedAt))}` : ""}`;
      break;
    case "results": {
      const posted = Math.min(...find.due.map((item) => Date.parse(item.postedAt ?? "")).filter(Number.isFinite));
      glyph = <ChartNoAxesColumn aria-hidden size={13} className="shrink-0" />;
      where = `${creator ? `${atHandle(creator)} · ` : ""}${Number.isFinite(posted) ? `Posted ${text.date(posted)}` : "Posted"}`;
      break;
    }
    default:
  }
  return <p className="mt-px flex min-w-0 items-center gap-1.5 text-[12.5px] leading-[18px] text-ink-3">{glyph}<span className="min-w-0 truncate">{where}</span></p>;
}

/** What Docky read: the message, the caption or the brand's note, quoted; the deal's own facts when there is nothing to quote. */
function Words({ find, now, ago }: { find: ReadyFind; now: number; ago: (at: number) => string }) {
  const { locale, timezone } = useMoneyContext();
  const day = (at: string) => formatDate(at, locale, timezone, { day: "numeric", month: "short" });
  let quote: string | null = null;
  let extra: ReactNode = null;
  switch (find.kind) {
    case "agreed": quote = !find.thread.previewOutbound && find.thread.preview ? find.thread.preview : find.thread.dealSignal?.phrase ?? null; break;
    case "payment": quote = find.hint.excerpt; break;
    case "post": quote = find.suggestion.caption; break;
    case "brand":
      if (find.link.decisionNote) quote = find.link.decisionNote;
      else extra = <>{find.link.status === "approved" ? "Approved" : "Asked for changes"}{find.link.decidedBy ? <> by <bdi>{find.link.decidedBy}</bdi></> : null}{find.link.decidedAt ? ` · ${ago(Date.parse(find.link.decidedAt))}` : ""}.</>;
      break;
    case "invoice": extra = <><bdi>{find.deal.title}</bdi> · agreed {day(find.deal.agreedAt)}. This part isn&apos;t invoiced yet.</>; break;
    case "usage": extra = <>Usage: <bdi>{find.deal.terms.usage?.trim() || "as agreed"}</bdi>{find.deal.terms.usageEndsAt ? ` · until ${day(find.deal.terms.usageEndsAt)}` : ""}.</>; break;
    case "results":
      extra = <>{find.due.map((item) => deliverableName(item.label)).join(", ")} posted{find.due[0]?.postedAt ? ` ${agoText(Date.parse(find.due[0].postedAt), now, locale, timezone)}` : ""}. No results yet.</>;
      break;
  }
  if (!quote && !extra) return null;
  return (
    <p lang={textLang(quote)} className="line-clamp-4 rounded-[10px] bg-surface px-3 py-2 text-[13px] leading-[19px] text-ink-2 shadow-[inset_0_0_0_1px_var(--dd-hairline)]">
      {quote ? <>&ldquo;<bdi>{quote}</bdi>&rdquo;</> : extra}
    </p>
  );
}

/** The one filled button: it opens the same confirmation it has everywhere else. Emerald only when money arrived. */
function Apply({ find, title, actions }: { find: ReadyFind; title: string; actions: FindActions }) {
  switch (find.kind) {
    case "agreed": {
      const sale = find.thread.topLabel === "coaching_lead" || find.thread.topLabel === "course_inquiry";
      const paid = revenueDelta(find) > 0;
      // The deal is recorded in its sheet, in the conversation, where the amount and terms are checked first.
      return <Link href={`/thread/${encodeURIComponent(find.thread.id)}?record=1`} aria-label={`Record ${sale ? "the sale" : "the deal"}: ${title}`} className={buttonClasses({ variant: paid ? "money" : "primary", size: "sm" })}>{paid && <CheckCheck aria-hidden size={14} />}Record the {sale ? "sale" : "deal"}</Link>;
    }
    case "payment":
      return <Button size="sm" variant="money" icon={CheckCheck} onClick={() => actions.onPay(find)} aria-label={`Mark paid: ${brandOf(find.deal)}`}>Mark paid</Button>;
    case "post":
      return <PostYes find={find} />;
    case "brand": {
      const approved = find.link.status === "approved";
      return <Link href={`/deals/${encodeURIComponent(find.deal.id)}?piece=${encodeURIComponent(find.item.id)}&tab=${approved ? "post" : "review"}`} onClick={() => { if (approved) seen(find); }} aria-label={`${approved ? "Open checklist" : "See their note"}: ${title}`} className={buttonClasses({ variant: "primary", size: "sm" })}>{approved ? "Open checklist" : "See their note"}</Link>;
    }
    case "invoice":
      return <Button size="sm" variant="primary" icon={FilePlus2} onClick={() => actions.onInvoice(find)} aria-label={`Create invoice: ${brandOf(find.deal)}`}>Create invoice</Button>;
    case "usage": {
      const words = `Draft renewal: ${title}`;
      return find.deal.threadId
        ? <Link href={`/thread/${encodeURIComponent(find.deal.threadId)}?usage=${encodeURIComponent(find.deal.id)}`} aria-label={words} className={buttonClasses({ variant: "primary", size: "sm" })}>Draft renewal</Link>
        : <Button size="sm" variant="primary" aria-label={words} onClick={() => actions.onNote(find.deal)}>Draft renewal</Button>;
    }
    case "results":
      return <Button size="sm" variant="primary" aria-label={title} onClick={() => actions.onProof(find.deal)}>Add results</Button>;
  }
}

function PostYes({ find }: { find: Extract<ReadyFind, { kind: "post" }> }) {
  const { busy, answer } = usePostAnswer(find.suggestion, find.item);
  return <Button size="sm" variant="primary" icon={Check} loading={busy === "yes"} disabled={busy !== null} onClick={() => void answer(true)} aria-label={`Yes, it's live: ${deliverableName(find.item.label)}, ${brandOf(find.deal)}`}>Yes, it&apos;s live</Button>;
}

const quiet = buttonClasses({ variant: "ghost", size: "sm" });

/** The quieter answers: not this, done, or a look at the source. */
function Secondary({ find, title }: { find: ReadyFind; title: string }) {
  const dealsWorkspace = useFeature("dealsWorkspace");
  const openDeal = (deal: DealDto) => (dealsWorkspace ? <Link onClick={() => { if (isNews(find)) seen(find); }} href={`/deals/${encodeURIComponent(deal.id)}`} aria-label={`Open the deal with ${brandOf(deal)}`} className={quiet}>Open deal</Link> : null);
  switch (find.kind) {
    case "agreed":
      return <><NotNow find={find} title={title} label="Not yet" /><Link href={`/thread/${encodeURIComponent(find.thread.id)}`} aria-label={`See the message from ${displayName(find.thread.participant, find.thread.handle)}`} className={quiet}>See the message</Link></>;
    case "payment": return <><PaymentSecondary find={find} />{openDeal(find.deal)}</>;
    case "post": return <PostSecondary find={find} />;
    case "usage": return <><UsageDone deal={find.deal} text={title} />{openDeal(find.deal)}</>;
    case "invoice": case "results": return <><NotNow find={find} title={title} label="Not now" />{openDeal(find.deal)}</>;
    // An approval already moved the piece: read it and it's gone. Asked-for changes are work, so they can only wait.
    case "brand": return <>{isNews(find) ? <GotIt find={find} title={title} /> : <NotNow find={find} title={title} label="Not now" />}{openDeal(find.deal)}</>;
  }
}

const seen = (find: ReadyFind) => putOff(find.key, Date.now() + SEEN_DAYS * 86_400_000);

/** News read: off the list for good. The approval stays on the deal and in Activity. */
function GotIt({ find, title }: { find: ReadyFind; title: string }) {
  const read = () => {
    seen(find);
    toast("Cleared. It's still on the deal.", { action: { label: "Undo", onClick: () => putOff(find.key, null) } });
  };
  return <Button size="sm" variant="secondary" icon={Check} onClick={read} aria-label={`Got it: ${title}`}>Got it</Button>;
}

/** Put off for three days: only this browser's list changes. */
function NotNow({ find, title, label }: { find: ReadyFind; title: string; label: string }) {
  const later = () => {
    putOff(find.key, Date.now() + PUT_OFF_DAYS * 86_400_000);
    toast(`Put off. I'll show it again in ${PUT_OFF_DAYS} days.`, { action: { label: "Undo", onClick: () => putOff(find.key, null) } });
  };
  return <Button size="sm" variant="ghost" onClick={later} aria-label={`${label}: ${title}`}>{label}</Button>;
}

function PaymentSecondary({ find }: { find: Extract<ReadyFind, { kind: "payment" }> }) {
  const { busy, dismiss } = useHintDismiss(find.hint);
  const brand = brandOf(find.deal);
  // Not this asks why (06 · D2), then teaches Docky and offers Undo for as long as the toast stays.
  const not = () => {
    void dismiss().then(() => toast(`Not a payment from ${brand}. I'll remember that.`, { action: { label: "Undo", onClick: () => void appStore.restorePaymentHint(find.hint.id) } }));
  };
  const reasons = ["A different deal with " + brand, "Someone else paid this", "Not a payment to me"];
  return (
    <>
      <Menu
        label={`Not this: why is it not a payment from ${brand}?`}
        header="Not this payment?"
        align="start"
        items={reasons.map((reason) => ({ label: reason, onSelect: not }))}
        trigger={(props) => <button type="button" {...props} disabled={busy} className={quiet}>Not a payment</button>}
      />
      {find.hint.threadId && !find.hint.sameThread && <Link href={`/thread/${encodeURIComponent(find.hint.threadId)}`} aria-label={`See the message about ${brand}'s payment`} className={quiet}>See the message</Link>}
    </>
  );
}

function PostSecondary({ find }: { find: Extract<ReadyFind, { kind: "post" }> }) {
  const { busy, answer } = usePostAnswer(find.suggestion, find.item);
  const name = deliverableName(find.item.label);
  const brand = brandOf(find.deal);
  return (
    <>
      <Button size="sm" variant="ghost" loading={busy === "no"} disabled={busy !== null} onClick={() => void answer(false)} aria-label={`Not this post: ${name}, ${brand}`}>Not this post</Button>
      <a href={find.suggestion.permalink} target="_blank" rel="noreferrer" aria-label={`View post on Instagram: ${name}, ${brand}`} className={quiet}>View post<ExternalLink aria-hidden size={13} /></a>
    </>
  );
}

/** Usage rights dealt with: off Today, with Undo. */
function UsageDone({ deal, text }: { deal: DealDto; text: string }) {
  const [busy, setBusy] = useState(false);
  const handle = async (handled: boolean) => {
    setBusy(true);
    try {
      await appStore.setUsageHandled(deal.id, handled);
      if (handled) toast("Done. Today won't remind you about these usage rights again.", { tone: "success", action: { label: "Undo", onClick: () => void handle(false) } });
    } catch {
      toast("That didn't save. Try again.", { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return <Button size="sm" variant="ghost" loading={busy} loadingLabel="Saving…" onClick={() => void handle(true)} aria-label={`Done: ${text}`}>Done</Button>;
}

/* ── One line each ─────────────────────────────────────────────────── */

const LINE = "dd-press -mx-2 grid min-h-[46px] w-[calc(100%+16px)] grid-cols-[30px_minmax(0,1fr)_auto_16px] items-center gap-2.5 rounded-[10px] px-2 py-2 text-left hover:bg-inset";

/** A find waiting its turn: what it is, what it asks, the money it moves. Opens it in the peach card. */
export function FindLine({ find, text, now, onOpen, wide = false }: { find: ReadyFind; text: FindText; now: number; onOpen: () => void; wide?: boolean }) {
  const { locale, timezone } = useMoneyContext();
  const tile = tileOf(find);
  const chip = deltaChip(find, text);
  const title = titleOf(find, text, now, locale, timezone);
  return (
    <li data-find={find.kind} className="border-t border-hairline first:border-t-0">
      <button type="button" onClick={onOpen} aria-label={`Open: ${title}`} className={LINE}>
        <span aria-hidden className={cx("flex h-[30px] w-[30px] items-center justify-center rounded-[9px]", tile.tone)}><tile.icon size={15} /></span>
        <span className="min-w-0 truncate text-[13px] leading-5 text-ink-3 max-sm:line-clamp-2 max-sm:whitespace-normal"><b className="font-[650] text-ink"><bdi>{title}</bdi></b> · {findAsk(find)}</span>
        {chip.money || wide ? <span className={cx("inline-flex h-[22px] shrink-0 items-center rounded-full px-2 text-[11.5px] font-[650]", chip.money ? "bg-money-tint text-recovered" : "bg-inset text-ink-2")}>{chip.text}</span> : <span />}
        <ChevronRight aria-hidden size={14} className="text-ink-3" />
      </button>
    </li>
  );
}

/** A group on one line, with how many: "Drafted for you · 4 comment replies, 1 pitch (5)". */
export function GroupLine({ icon, tone, title, ask, count, href, onClick, label }: { icon: ReactNode; tone: string; title: string; ask: string; count: number; href?: string; onClick?: () => void; label: string }) {
  const inner = (
    <>
      <span aria-hidden className={cx("flex h-[30px] w-[30px] items-center justify-center rounded-[9px]", tone)}>{icon}</span>
      <span className="min-w-0 truncate text-[13px] leading-5 text-ink-3 max-sm:line-clamp-2 max-sm:whitespace-normal"><b className="font-[650] text-ink">{title}</b> · {ask}</span>
      <span className="inline-flex h-[22px] min-w-[26px] items-center justify-center rounded-full bg-inset px-2 text-[11.5px] font-bold text-ink-2 tabular-nums">{count}</span>
      <ChevronRight aria-hidden size={14} className="text-ink-3" />
    </>
  );
  return <li className="border-t border-hairline first:border-t-0">{href ? <Link href={href} aria-label={label} className={LINE}>{inner}</Link> : <button type="button" onClick={onClick} aria-label={label} className={LINE}>{inner}</button>}</li>;
}

/* ── Drafted for you, and Teach me ─────────────────────────────────── */

const ROW = "flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-hairline py-2.5 first:border-t-0";

/** "4 comment replies, 1 pitch": what's drafted, named for what it is. */
export function draftedWords(leads: number, renewals: number): string {
  return [leads > 0 && `${leads} comment ${leads === 1 ? "reply" : "replies"}`, renewals > 0 && `${renewals} ${renewals === 1 ? "pitch" : "pitches"}`].filter(Boolean).join(", ");
}

/** Replies to comments and pitches to brands, each drafted and waiting for a person (06 · C). Nothing sends from here. */
export function DraftedRows({ leads, renewals, onPitch }: { leads: readonly CommentLeadDto[]; renewals: readonly RenewalDto[]; onPitch: (deal: DealDto) => void }) {
  return (
    <ul aria-label="Drafted for you">
      {leads.map((lead) => (
        <li key={lead.id} className={ROW} data-drafted="comment">
          <Avatar handle={lead.commenterHandle} size={32} />
          <div className="min-w-0 flex-1 basis-56">
            <p className="truncate text-[13.5px] font-[650] leading-5 text-ink"><bdi>{atHandle(lead.commenterHandle)}</bdi> commented {lead.keyword}</p>
            <p lang={textLang(lead.text)} className="truncate text-[12.5px] leading-[18px] text-ink-3">&ldquo;<bdi>{lead.text}</bdi>&rdquo; · {lead.draftBody ? "private reply drafted" : "reply not drafted yet"}</p>
          </div>
          <Link href={`/inbox?view=comments&lead=${encodeURIComponent(lead.id)}`} aria-label={`Review the reply to ${atHandle(lead.commenterHandle)}`} className={buttonClasses({ variant: "secondary", size: "sm", className: "ml-auto" })}>Review &amp; send</Link>
        </li>
      ))}
      {renewals.map((renewal) => <PitchRow key={renewal.deal.id} renewal={renewal} onPitch={() => onPitch(renewal.deal)} />)}
    </ul>
  );
}

/** A brand worth pitching again: the pitch is drafted in their conversation (or as text to copy), never sent from here. */
function PitchRow({ renewal, onPitch }: { renewal: RenewalDto; onPitch: () => void }) {
  const { deal } = renewal;
  const who = dealWith(deal);
  const { busy, notNow } = useRenewalNotNow(deal);
  return (
    <li className={ROW} data-drafted="pitch">
      <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-docky-tint text-docky-ink"><Send size={15} /></span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="truncate text-[13.5px] font-[650] leading-5 text-ink">Pitch <bdi>{who}</bdi> again</p>
        <p className="text-[12.5px] leading-[18px] text-ink-3"><RenewalDetail renewal={renewal} /></p>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <Button size="sm" variant="ghost" loading={busy} loadingLabel="Saving…" aria-label={`Not now: ${who}`} onClick={() => void notNow()}>Not now</Button>
        {deal.threadId
          ? <Link href={pitchHref(deal)} aria-label={`Review pitch for ${who}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>Review pitch</Link>
          : <Button size="sm" variant="secondary" aria-label={`Review pitch for ${who}`} onClick={onPitch}>Review pitch</Button>}
      </div>
    </li>
  );
}

/** What a message can be instead, behind "Something else". */
const OTHER: readonly ClassificationLabel[] = ["coaching_lead", "course_inquiry", "other_commerce", "fan", "personal"];

/** The preview names what was shared ("Shared a reel"): Docky's words, so no quote marks. */
const wordless = (thread: DemoThread) => !!thread.messages.at(-1)?.shared && !thread.messages.at(-1)?.text.trim();

/** Messages Docky isn't sure of, each answered in a tap with Undo (06 · C). It files the message; nothing is drafted or sent. */
export function TeachRows({ threads, limit, now }: { threads: readonly DemoThread[]; limit?: number; now: number }) {
  const { locale, timezone } = useMoneyContext();
  const canSort = useCan("send") !== false;
  // Answered here: out of the list at once, back if Undo or the save fails.
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const put = (id: string, on: boolean) => setDone((set) => { const next = new Set(set); if (on) next.add(id); else next.delete(id); return next; });
  const answer = (thread: DemoThread, label: ClassificationLabel) => {
    const guess = thread.messages.find((item) => item.direction === "inbound" && item.classification)?.classification?.label ?? thread.topLabel;
    const outcome = guess === label ? "confirmed" : "overridden";
    put(thread.id, true);
    const action = runUndoable({
      message: `Marked as ${labelText(label).toLowerCase()}. I'll remember that.`,
      commit: () => appStore.review(thread.classificationId ?? thread.id, outcome, outcome === "overridden" ? label : undefined),
      onUndo: () => put(thread.id, false),
    });
    void action.outcome.then((result) => {
      if (result.status !== "failed") return;
      put(thread.id, false);
      toast(errorMessage(result.error, "That answer wasn't saved. The message is back in the list."), { tone: "error" });
    });
  };
  const left = threads.filter((thread) => !done.has(thread.id));
  return (
    <ul aria-label="Teach me">
      {left.slice(0, limit ?? left.length).map((thread) => {
        const name = displayName(thread.participant, thread.handle);
        return (
          <li key={thread.id} className={ROW} data-teach={thread.id}>
            <Avatar handle={thread.handle} name={thread.participant.name} src={thread.participant.avatarUrl} size={32} />
            <div className="min-w-0 flex-1 basis-56">
              <p className="truncate text-[13.5px] font-[650] leading-5 text-ink"><Link href={`/thread/${encodeURIComponent(thread.id)}`} className="rounded hover:underline"><bdi>{name}</bdi></Link><span className="font-normal text-ink-3"> · {agoText(thread.lastMessageAt, now, locale, timezone)}</span></p>
              <p lang={textLang(thread.preview)} className="truncate text-[12.5px] leading-[18px] text-ink-3">{!thread.preview ? "A message without text" : wordless(thread) ? thread.preview : <>&ldquo;<bdi>{thread.preview}</bdi>&rdquo;</>}</p>
            </div>
            <div className="ml-auto flex shrink-0 flex-wrap items-center gap-1.5">
              {canSort ? (
                <>
                  <Button size="sm" variant="secondary" aria-label={`${name}: brand deal`} onClick={() => answer(thread, "brand_deal")}>Brand deal</Button>
                  <Button size="sm" variant="secondary" aria-label={`${name}: possible scam`} onClick={() => answer(thread, "spam")}>Possible scam</Button>
                  <Menu
                    label={`${name}: something else`}
                    header="It's actually"
                    align="end"
                    items={OTHER.map((label) => ({ label: labelText(label), onSelect: () => answer(thread, label) }))}
                    trigger={(props) => <button type="button" {...props} className={quiet}>Something else<ChevronDown aria-hidden size={13} /></button>}
                  />
                </>
              ) : <Link href={`/thread/${encodeURIComponent(thread.id)}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>Open</Link>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
