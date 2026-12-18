"use client";

import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { ArrowRight, Banknote, BadgeCheck, ChartNoAxesCombined, CheckCheck, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, FilePlus2, GraduationCap, Handshake, Lock, Clapperboard, MessageSquareText, ShieldCheck, Link2 } from "lucide-react";
import type { CommentLeadDto, DealDto, InvoiceKind, RenewalDto } from "@dealdock/core";
import { dealWith, deliverableName, resultsReminderText, usageReminderText } from "../lib/deals";
import { brandOf } from "../lib/today-deals";
import { agoText, atHandle, displayName, formatDate, pluralize, textLang } from "../lib/format";
import { commentRepliesTitle } from "../lib/comment-leads";
import { useCommand } from "../lib/commands";
import {
  changeBox, confidence, deltaChip, digestCounts, digestSummary, digestView, findEffect, findReason, findsTotal, findTitle, revenueDelta,
  type FindText, type ReadyFind,
} from "../lib/today-finds";
import { appStore, useFeature, useMoneyContext } from "../lib/use-demo";
import { payingFor, useHintDismiss, usePostAnswer } from "./detection";
import { CardNote } from "./today-states";
import { MarkPaidDialog, type MarkPaid } from "./deal/mark-paid-dialog";
import { PaidSheet, ProofSheet, UsageNoteSheet, type Paying } from "./deals";
import { InvoiceSheet } from "./invoices";
import { Menu } from "./ui/menu";
import { Docky } from "./docky";
import { CopyPitchSheet, pitchHref, RenewalDetail, useRenewalNotNow } from "./renewals";
import { Button, buttonClasses } from "./ui/button";
import { ChannelMark } from "./ui/channel-mark";
import { cx } from "./ui/cx";
import { Avatar } from "./ui/sender";
import { toast } from "./ui/toast";

/**
 * Docky's finds on Today (14 Dec audit §4b–§4d; the digest list, chosen 16
 * Dec): one card, one row per thing he found that a tap can settle, money
 * first. A row opens in place to show the evidence and exactly what applying
 * changes. Three rows show until See all, which also opens the drafts
 * waiting for a send and the messages he'd like to learn from. Apply keeps
 * each find's usual confirmation (a deal sheet, the Mark paid sheet, a yes),
 * and nothing here sends a message.
 */
export function DockyFinds({ ready, deals, leads, renewals, review, text, away, now, creatorOf, note }: {
  ready: readonly ReadyFind[];
  /** Every deal loaded, so a sheet keeps its deal after the find it opened from is settled. */
  deals: readonly DealDto[];
  /** Comment leads waiting for their private reply (flag commentLeads). */
  leads: readonly CommentLeadDto[];
  renewals: readonly RenewalDto[];
  /** Messages Docky isn't sure about. */
  review: number;
  text: FindText;
  /** Docky knows the last visit: "while you were away" reads true. */
  away: boolean;
  now: number;
  creatorOf: (igAccountId: string | null) => string | null | undefined;
  /** A part failed to load: what's missing, in words (sheet 02 · C3). */
  note?: string | null;
}) {
  const { locale, timezone, money } = useMoneyContext();
  const invoicesOn = useFeature("invoices");
  // One find open at a time, the first by default; null once the person closes it.
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const open = picked === undefined ? ready[0]?.key ?? null : picked;
  const setOpen = (value: string | null | ((current: string | null) => string | null)) => setPicked((current) => (typeof value === "function" ? value(current === undefined ? ready[0]?.key ?? null : current) : value));
  const [seeAll, setSeeAll] = useState(false);
  const [paying, setPaying] = useState<Paying | null>(null);
  const [markPaid, setMarkPaid] = useState<MarkPaid | null>(null);
  const [invoicing, setInvoicing] = useState<{ deal: DealDto; kind: InvoiceKind } | null>(null);
  const [proofing, setProofing] = useState<string | null>(null);
  const [noting, setNoting] = useState<string | null>(null);
  const [pitching, setPitching] = useState<DealDto | null>(null);
  const moreId = useId();
  // Docky in the rail opens Today here with every find shown: /#finds from another page, the command while Today is open.
  const reveal = () => {
    setSeeAll(true);
    requestAnimationFrame(() => {
      const section = document.getElementById("finds");
      section?.scrollIntoView({ block: "start" });
      section?.focus({ preventScroll: true });
    });
  };
  useCommand("open-finds", reveal);
  // Once, on arrival: the address asked for the finds.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (window.location.hash === "#finds") reveal(); }, []);
  const drafted = leads.length + renewals.length;
  const total = findsTotal({ ready: ready.length, leads: leads.length, renewals: renewals.length, review });
  const view = digestView({ ready: ready.length, drafted, teach: review, expanded: seeAll });
  if (total === 0) return null;
  const openIndex = Math.max(0, ready.findIndex((find) => find.key === open));
  // ‹ › move the open find along the ready ones, opening the rest of the list when it runs past the first rows.
  const step = (by: number) => {
    const next = ready[(openIndex + by + ready.length) % ready.length];
    if (!next) return;
    setPicked(next.key);
    if (ready.indexOf(next) >= ready.length - view.extraReady && view.extraReady > 0) setSeeAll(true);
  };
  const toggle = (key: string) => setOpen((current) => (current === key ? null : key));
  const row = (find: ReadyFind) => (
    <FindRow
      key={find.key}
      find={find}
      text={text}
      now={now}
      open={open === find.key}
      onToggle={() => toggle(find.key)}
      creator={creatorOf(find.kind === "agreed" ? find.thread.igAccountId : find.deal.igAccountId)}
      ago={(at) => agoText(at, now, locale, timezone)}
      usageText={find.kind === "usage" ? usageReminderText(find.deal, now, locale, timezone) : undefined}
      onPay={find.kind === "payment" ? () => {
        // An invoice opens the Deals Mark paid dialog (TDS filled from what Docky read); without one, the deal-level sheet.
        if (invoicesOn && find.invoice) setMarkPaid({ deal: find.deal, invoice: find.invoice, tdsMinor: find.hint.tdsMinor, source: { title: "Bank email", excerpt: find.hint.excerpt, when: agoText(Date.parse(find.hint.at), now, locale, timezone) } });
        else setPaying(payingFor(find.hint, find.deal));
      } : undefined}
      onInvoice={find.kind === "invoice" ? () => setInvoicing({ deal: find.deal, kind: find.invoiceKind }) : undefined}
      onProof={() => find.kind !== "agreed" && setProofing(find.deal.id)}
      onNote={() => find.kind !== "agreed" && setNoting(find.deal.id)}
    />
  );
  const limit = ready.length - view.extraReady;
  const firstRows = ready.slice(0, limit);
  const extraRows = view.shownReady > limit ? ready.slice(limit) : [];
  const groups = view.showGroups;
  return (
    <section id="finds" tabIndex={-1} aria-labelledby="finds-title" className="scroll-mt-6 overflow-hidden rounded-card bg-surface shadow-card outline-none">
      <div className="dd-finds-head flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hairline px-4 py-3.5 md:px-[18px]">
        <span aria-hidden className="-my-1 shrink-0"><Docky mood="happy" size={34} still /></span>
        <div className="min-w-0 flex-1 basis-52">
          <h2 id="finds-title" className="text-[15.5px] font-[650] leading-5 tracking-[-0.015em] text-ink">{total} {pluralize(total, "thing")} I found {away ? "while you were away" : "for you"}</h2>
          <p className="mt-0.5 flex items-center gap-1 text-caption text-ink-3"><Lock aria-hidden size={11} className="shrink-0" />Only you see these · nothing changes until you apply</p>
        </div>
        <p className="text-caption font-semibold text-ink-3 max-sm:basis-full max-sm:pl-[46px]">{digestCounts({ ready: ready.length, drafted, teach: review })}</p>
        {ready.length > 1 && (
          <span className="flex items-center gap-1.5 max-sm:ml-auto">
            <span className="text-caption text-ink-3 tabular-nums">{openIndex + 1} of {ready.length}</span>
            <button type="button" aria-label="Previous find" onClick={() => step(-1)} className="dd-press flex h-8 w-8 items-center justify-center rounded-md bg-surface text-ink-2 shadow-control hover:bg-inset"><ChevronLeft aria-hidden size={15} /></button>
            <button type="button" aria-label="Next find" onClick={() => step(1)} className="dd-press flex h-8 w-8 items-center justify-center rounded-md bg-surface text-ink-2 shadow-control hover:bg-inset"><ChevronRight aria-hidden size={15} /></button>
          </span>
        )}
      </div>
      {firstRows.length > 0 && <ul aria-label="Ready to apply">{firstRows.map(row)}</ul>}
      {view.showSummary && (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-hairline bg-[color-mix(in_oklab,var(--dd-inset)_35%,var(--dd-surface))] px-4 py-2.5 text-[13px] leading-5 text-ink-2 md:px-[18px]">
          <SummaryFaces leads={leads} renewals={renewals} />
          <p className="min-w-0 flex-1">Also: {digestSummary({ extraReady: view.extraReady, drafted, comments: leads.length, teach: review })}</p>
          <button type="button" aria-expanded={seeAll} aria-controls={moreId} onClick={() => setSeeAll((value) => !value)} className="dd-press dd-hit inline-flex shrink-0 items-center gap-0.5 rounded-md text-label font-semibold text-brand hover:text-brand-strong focus-visible:outline-2 focus-visible:outline-info">
            {seeAll ? "Show less" : "See all"}<ChevronRight aria-hidden size={14} className={cx("transition-transform", seeAll && "-rotate-90")} />
          </button>
        </div>
      )}
      <div id={moreId} hidden={!(seeAll || ready.length === 0)}>
        {extraRows.length > 0 && <ul aria-label="More ready to apply" className="border-t border-hairline">{extraRows.map(row)}</ul>}
        {groups && drafted > 0 && (
          <div className="border-t border-hairline">
            <GroupHeading>Drafted for you</GroupHeading>
            <ul aria-label="Drafted for you">
              {leads.length > 0 && <CommentRepliesRow leads={leads} />}
              {renewals.map((renewal) => <RenewalFindRow key={renewal.deal.id} renewal={renewal} onCopy={() => setPitching(renewal.deal)} />)}
            </ul>
          </div>
        )}
        {groups && review > 0 && (
          <div className="border-t border-hairline">
            <GroupHeading>Teach me</GroupHeading>
            <ul aria-label="Teach me">
              <SimpleRow tile="bg-review-tint text-review" icon={<GraduationCap size={16} />} title={`${review} ${pluralize(review, "message")} I'm unsure of`} detail="A tap each, and I learn from your answer"
                action={<Link href="/review" aria-label={`Check ${review} ${pluralize(review, "message")} I'm unsure of`} className={buttonClasses({ variant: "secondary", size: "sm" })}>Check</Link>} />
            </ul>
          </div>
        )}
      </div>
      {note && <CardNote>{note}</CardNote>}
      {/* The sheets show the deal as it is now. */}
      <PaidSheet paying={paying} onClose={() => setPaying(null)} />
      <MarkPaidDialog paying={markPaid} ctx={{ now, timeZone: timezone, money, locale }} onClose={() => setMarkPaid(null)} />
      <InvoiceSheet deal={invoicing?.deal ?? null} kind={invoicing?.kind} onClose={() => setInvoicing(null)} />
      <ProofSheet deal={deals.find((deal) => deal.id === proofing) ?? null} onClose={() => setProofing(null)} />
      <UsageNoteSheet deal={deals.find((deal) => deal.id === noting) ?? null} onClose={() => setNoting(null)} />
      <CopyPitchSheet deal={pitching} onClose={() => setPitching(null)} />
    </section>
  );
}

function GroupHeading({ children }: { children: ReactNode }) {
  return <h3 className="px-4 pb-1 pt-3 text-micro uppercase tracking-[0.06em] text-ink-3 md:px-[18px]">{children}</h3>;
}

/** Faces of the people behind the drafts, beside the summary line. */
function SummaryFaces({ leads, renewals }: { leads: readonly CommentLeadDto[]; renewals: readonly RenewalDto[] }) {
  const handles = [...leads.slice(0, 1).map((lead) => lead.commenterHandle), ...renewals.slice(0, 1).map((renewal) => renewal.deal.counterpartyHandle)];
  if (!handles.length) return null;
  return <span aria-hidden className="flex shrink-0">{handles.map((handle, index) => <Avatar key={handle} handle={handle} size={20} className={cx("rounded-full shadow-[0_0_0_2px_var(--dd-surface)]", index > 0 && "-ml-1.5")} />)}</span>;
}

const TILE: Record<ReadyFind["kind"], { icon: typeof CheckCheck; tone: string }> = {
  agreed: { icon: Handshake, tone: "bg-inset text-ink-2" },
  payment: { icon: Banknote, tone: "bg-money-tint text-recovered" },
  post: { icon: Clapperboard, tone: "bg-review-tint text-review" },
  brand: { icon: BadgeCheck, tone: "bg-info-tint text-info" },
  invoice: { icon: FilePlus2, tone: "bg-inset text-ink-2" },
  usage: { icon: ShieldCheck, tone: "bg-waiting-tint text-waiting" },
  results: { icon: ChartNoAxesCombined, tone: "bg-inset text-ink-2" },
};

/** Three bars for how sure Docky is; the word is for screen readers and the tooltip. */
function SureMeter({ find }: { find: ReadyFind }) {
  const sure = confidence(find);
  if (!sure) return <span aria-hidden className="hidden w-[19px] sm:block" />;
  return (
    <span role="img" aria-label={`Docky is ${sure.label === "Sure" ? "sure" : "fairly sure"}`} title={sure.label} className="inline-flex shrink-0 gap-0.5">
      {[1, 2, 3].map((bar) => <i key={bar} className={cx("block h-2.5 w-[5px] rounded-[2px]", bar <= sure.bars ? "bg-docky" : "bg-fill")} />)}
    </span>
  );
}

/**
 * One find: its kind, what happened, where it came from and what applying
 * records, the change as a chip, how sure Docky is, Apply, and a chevron
 * that opens the evidence and the before → after in place.
 */
function FindRow({ find, text, now, open, onToggle, creator, ago, usageText, onPay, onInvoice, onProof, onNote }: {
  find: ReadyFind;
  text: FindText;
  now: number;
  open: boolean;
  onToggle: () => void;
  creator: string | null | undefined;
  ago: (at: number) => string;
  usageText?: string;
  onPay?: () => void;
  onInvoice?: () => void;
  onProof: () => void;
  onNote: () => void;
}) {
  const detailId = useId();
  const resultsText = find.kind === "results" ? resultsReminderText(find.deal, find.due) : undefined;
  const title = findTitle(find, text, usageText, resultsText);
  const chip = deltaChip(find, text);
  const moneyTile = find.kind === "agreed" && revenueDelta(find) > 0;
  const tile = moneyTile ? { icon: CheckCheck, tone: "bg-money-tint text-recovered" } : TILE[find.kind];
  const Icon = tile.icon;
  return (
    <li className={cx("border-t border-hairline first:border-t-0", open && "bg-[color-mix(in_oklab,var(--dd-docky-tint)_55%,var(--dd-surface))]")} data-find={find.kind}>
      <article aria-labelledby={`${detailId}-title`}>
        <div className="grid grid-cols-[34px_minmax(0,1fr)_44px] items-center gap-x-3 gap-y-2 px-4 py-3 sm:grid-cols-[34px_minmax(0,1fr)_auto_auto_auto_32px] sm:gap-x-3.5 sm:py-[11px] md:px-[18px]">
          <span aria-hidden className={cx("flex h-[34px] w-[34px] items-center justify-center rounded-[10px] sm:row-start-1", tile.tone)}><Icon size={16} /></span>
          <div className="min-w-0 sm:row-start-1">
            <h3 id={`${detailId}-title`} className="text-[14px] font-semibold leading-5 text-ink"><bdi>{title}</bdi></h3>
            <Source find={find} creator={creator} ago={ago} text={text} />
          </div>
          <button type="button" aria-expanded={open} aria-controls={detailId} aria-label={`Details: ${title}`} onClick={onToggle} className="dd-press col-start-3 row-start-1 flex h-11 w-11 items-center justify-center justify-self-end rounded-md text-ink-3 hover:bg-inset hover:text-ink focus-visible:outline-2 focus-visible:outline-info sm:col-start-6 sm:h-8 sm:w-8">
            <ChevronDown aria-hidden size={16} className={cx("transition-transform", open && "rotate-180")} />
          </button>
          {/* Phones: chip and meter, then Apply, on a second line under the title; desks: one row. */}
          <div className="col-span-2 col-start-2 row-start-2 flex min-w-0 items-center gap-2.5 sm:contents">
            <span className={cx("inline-flex h-6 min-w-0 items-center truncate rounded-full px-2.5 text-[12.5px] font-[650] sm:col-start-3 sm:row-start-1", chip.money ? "bg-money-tint text-recovered" : "bg-inset text-ink-2")}>{chip.text}</span>
            <span className="flex sm:col-start-4 sm:row-start-1"><SureMeter find={find} /></span>
            {/* The card's one filled button belongs to the open find; the rest are one line each. */}
            <span className="ml-auto flex sm:col-start-5 sm:row-start-1 sm:ml-0 sm:min-w-[86px] [&>*]:w-full">{open ? <Apply find={find} title={title} usageText={usageText} resultsText={resultsText} onPay={onPay} onInvoice={onInvoice} onProof={onProof} onNote={onNote} /> : null}</span>
          </div>
        </div>
        <div id={detailId} role="region" aria-label={`Details: ${title}`} hidden={!open} className="px-4 pb-3.5 sm:pl-[66px] md:pr-[18px]">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2">
              <Evidence find={find} now={now} ago={ago} />
              <p className="text-caption text-ink-3">{findReason(find, text)}</p>
              <Secondary find={find} title={title} usageText={usageText} />
            </div>
            <ChangeBox find={find} text={text} now={now} />
          </div>
        </div>
      </article>
    </li>
  );
}

/** "In their DM to @diya.moves · 2h ago · records the deal": where it came from, when, and what applying records. */
function Source({ find, creator, ago, text }: { find: ReadyFind; creator: string | null | undefined; ago: (at: number) => string; text: FindText }) {
  let glyph: ReactNode = null;
  let where = "";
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
      where = `Approval link${find.link.decidedAt ? ` · ${ago(Date.parse(find.link.decidedAt))}` : ""}`;
      break;
    case "results": {
      const posted = Math.min(...find.due.map((item) => Date.parse(item.postedAt ?? "")).filter(Number.isFinite));
      where = `${creator ? `${atHandle(creator)} · ` : ""}${Number.isFinite(posted) ? `Posted ${text.date(posted)}` : "Posted"}`;
      break;
    }
    default:
      where = `${creator ? `${atHandle(creator)} · ` : ""}Your deal`;
  }
  return (
    <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12.5px] leading-[18px] text-ink-3">
      {glyph}
      <span className="min-w-0 truncate">{where} · {findEffect(find)}</span>
    </p>
  );
}

/** The one button that applies a find, with the same confirmation it has everywhere else. */
function Apply({ find, title, usageText, resultsText, onPay, onInvoice, onProof, onNote }: { find: ReadyFind; title: string; usageText?: string; resultsText?: string; onPay?: () => void; onInvoice?: () => void; onProof: () => void; onNote: () => void }) {
  switch (find.kind) {
    case "agreed": {
      const sale = find.thread.topLabel === "coaching_lead" || find.thread.topLabel === "course_inquiry";
      // The deal is recorded in its sheet, in the conversation, where the amount and terms are checked first.
      return <Link href={`/thread/${encodeURIComponent(find.thread.id)}?record=1`} aria-label={`Record ${sale ? "a sale" : "a deal"}: ${title}`} className={buttonClasses({ variant: "money", size: "sm" })}>Record</Link>;
    }
    case "payment":
      return <Button size="sm" variant="money" onClick={onPay} aria-label={`Mark paid: ${brandOf(find.deal)}`}>Mark paid</Button>;
    case "post":
      return <PostYes find={find} />;
    case "brand":
      return <Link href={`/deals/${encodeURIComponent(find.deal.id)}`} aria-label={`${find.link.status === "approved" ? "Open deal" : "See the note"}: ${title}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>{find.link.status === "approved" ? "Open deal" : "See the note"}</Link>;
    case "invoice":
      return <Button size="sm" variant="primary" onClick={onInvoice} aria-label={`Create invoice: ${brandOf(find.deal)}`}>Create invoice</Button>;
    case "usage":
      return find.deal.threadId
        ? <Link href={`/thread/${encodeURIComponent(find.deal.threadId)}?usage=${encodeURIComponent(find.deal.id)}`} aria-label={`Draft renewal: ${usageText}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>Draft renewal</Link>
        : <Button size="sm" variant="secondary" aria-label={`Draft renewal: ${usageText}`} onClick={onNote}>Draft renewal</Button>;
    case "results":
      return <Button size="sm" variant="secondary" aria-label={resultsText} onClick={onProof}>Add results</Button>;
  }
}

function PostYes({ find }: { find: Extract<ReadyFind, { kind: "post" }> }) {
  const { busy, answer } = usePostAnswer(find.suggestion, find.item);
  return <Button size="sm" variant="secondary" loading={busy === "yes"} disabled={busy !== null} onClick={() => void answer(true)} aria-label={`Yes, it's live: ${deliverableName(find.item.label)}, ${brandOf(find.deal)}`}>Yes, it&apos;s live</Button>;
}

/** What Docky read: the message, the caption or the brand's note, quoted. */
function Evidence({ find, now, ago }: { find: ReadyFind; now: number; ago: (at: number) => string }) {
  const { locale, timezone } = useMoneyContext();
  let quote: string | null = null;
  let extra: ReactNode = null;
  switch (find.kind) {
    case "agreed": quote = !find.thread.previewOutbound && find.thread.preview ? find.thread.preview : find.thread.dealSignal?.phrase ?? null; break;
    case "payment": quote = find.hint.excerpt; break;
    case "post": quote = find.suggestion.caption; break;
    case "brand":
      if (find.link.status === "changes") quote = find.link.decisionNote;
      else extra = <>Approved{find.link.decidedBy ? <> by <bdi>{find.link.decidedBy}</bdi></> : null}{find.link.decidedAt ? ` · ${ago(Date.parse(find.link.decidedAt))}` : ""}. Ready to post.</>;
      break;
    case "invoice": extra = <><bdi>{find.deal.title}</bdi> · all delivered, nothing billed yet.</>; break;
    case "usage": extra = <>Usage: <bdi>{find.deal.terms.usage?.trim() || "as agreed"}</bdi>{find.deal.terms.usageEndsAt ? ` · until ${formatDate(find.deal.terms.usageEndsAt, locale, timezone, { day: "numeric", month: "short" })}` : ""}.</>; break;
    case "results":
      extra = <>{find.due.map((item) => deliverableName(item.label)).join(", ")} posted{find.due[0]?.postedAt ? ` ${agoText(Date.parse(find.due[0].postedAt), now, locale, timezone)}` : ""}. No results yet.</>;
      break;
  }
  return (
    <p lang={textLang(quote)} className="rounded-[10px] bg-inset px-3 py-2.5 text-[12.5px] leading-[19px] text-ink-2">
      {quote ? <>&ldquo;<bdi>{quote}</bdi>&rdquo;</> : extra}
    </p>
  );
}

/** The quieter answers: not this, done, or a look at the source. */
function Secondary({ find, title, usageText }: { find: ReadyFind; title: string; usageText?: string }) {
  switch (find.kind) {
    case "agreed":
      return <span className="flex flex-wrap gap-1.5"><Link href={`/thread/${encodeURIComponent(find.thread.id)}`} aria-label={`See the message from ${displayName(find.thread.participant, find.thread.handle)}`} className={buttonClasses({ variant: "ghost", size: "sm", className: "-ml-2" })}>See the message<ArrowRight aria-hidden size={14} /></Link></span>;
    case "payment": return <PaymentSecondary find={find} />;
    case "post": return <PostSecondary find={find} />;
    case "usage": return <UsageDone deal={find.deal} text={usageText ?? title} />;
    default: return null;
  }
}

function PaymentSecondary({ find }: { find: Extract<ReadyFind, { kind: "payment" }> }) {
  const { busy, dismiss } = useHintDismiss(find.hint);
  const brand = brandOf(find.deal);
  // Not this asks why (06 · D2), then teaches Docky and offers Undo for as long as the toast stays.
  const why = (reason: string) => {
    void dismiss().then(() => toast(`Not a payment from ${brand}. I'll remember that.`, { action: { label: "Undo", onClick: () => void appStore.restorePaymentHint(find.hint.id) } }));
    void reason;
  };
  const reasons = ["A different deal with " + brand, "Someone else paid this", "Not a payment to me"];
  return (
    <span className="flex flex-wrap gap-1.5">
      <Menu
        label={`Not this: why is it not a payment from ${brand}?`}
        header="Not this payment?"
        align="start"
        items={reasons.map((reason) => ({ label: reason, onSelect: () => why(reason) }))}
        trigger={(props) => <button type="button" {...props} disabled={busy} className={buttonClasses({ variant: "ghost", size: "sm", className: "-ml-2" })}>Not a payment</button>}
      />
      {find.hint.threadId && !find.hint.sameThread && <Link href={`/thread/${encodeURIComponent(find.hint.threadId)}`} aria-label={`See the message about ${brand}'s payment`} className={buttonClasses({ variant: "ghost", size: "sm" })}>See the message<ArrowRight aria-hidden size={14} /></Link>}
    </span>
  );
}

function PostSecondary({ find }: { find: Extract<ReadyFind, { kind: "post" }> }) {
  const { busy, answer } = usePostAnswer(find.suggestion, find.item);
  const name = deliverableName(find.item.label);
  const brand = brandOf(find.deal);
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Button size="sm" variant="ghost" loading={busy === "no"} disabled={busy !== null} onClick={() => void answer(false)} aria-label={`Not this post: ${name}, ${brand}`} className="-ml-2">Not this</Button>
      <a href={find.suggestion.permalink} target="_blank" rel="noreferrer" aria-label={`View post on Instagram: ${name}, ${brand}`} className={buttonClasses({ variant: "ghost", size: "sm" })}>View post<ExternalLink aria-hidden size={13} /></a>
    </span>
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
  return <span><Button size="sm" variant="ghost" loading={busy} loadingLabel="Saving…" onClick={() => void handle(true)} aria-label={`Done: ${text}`} className="-ml-2">Done</Button></span>;
}

/** Before → after, exactly what applying changes; green when this month's money moves. */
function ChangeBox({ find, text, now }: { find: ReadyFind; text: FindText; now: number }) {
  const box = changeBox(find, text, now);
  return (
    <div className={cx("min-w-0 self-start rounded-[10px] px-3 py-2", box.money ? "bg-[color-mix(in_oklab,var(--dd-money-tint)_55%,var(--dd-surface))] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-money)_16%,transparent)]" : "bg-inset")}>
      <p className={cx("flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.05em]", box.money ? "text-recovered" : "text-ink-3")}><CheckCheck aria-hidden size={12} />{box.title}</p>
      <dl className="mt-1">
        {box.rows.map((row) => (
          <div key={row.label} className="grid grid-cols-[minmax(72px,auto)_minmax(0,1fr)] items-center gap-2 py-[3px] text-[12.5px] leading-[18px] [&+&]:border-t [&+&]:border-dashed [&+&]:border-hairline">
            <dt className="truncate text-ink-3">{row.label}</dt>
            <dd className="flex min-w-0 flex-wrap items-center gap-1">
              {row.before && <><s className="text-ink-3"><span className="sr-only">from </span>{row.before}</s><ArrowRight aria-hidden size={12} className="shrink-0 text-ink-3" /><span className="sr-only">to </span></>}
              <b className={cx("font-[650]", row.money ? "text-recovered" : "text-ink")}><bdi>{row.after}</bdi></b>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** A plain row in the Drafted and Teach me groups: an icon, a line, a quieter line, one button. */
function SimpleRow({ tile, icon, title, detail, action, faces }: { tile?: string; icon?: ReactNode; title: ReactNode; detail: ReactNode; action: ReactNode; faces?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 md:px-[18px]">
      {faces ?? <span aria-hidden className={cx("flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px]", tile)}>{icon}</span>}
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-[14px] font-semibold leading-5 text-ink">{title}</p>
        <p className="text-[12.5px] leading-[18px] text-ink-3">{detail}</p>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">{action}</div>
    </li>
  );
}

/** Comment replies drafted for each comment: their review is in Inbox › Comments, where each is sent by a person. */
function CommentRepliesRow({ leads }: { leads: readonly CommentLeadDto[] }) {
  const title = commentRepliesTitle(leads) ?? "";
  const faces = (
    <span aria-hidden className="flex w-[34px] shrink-0">
      {leads.slice(0, 2).map((lead, index) => <Avatar key={lead.id} handle={lead.commenterHandle} size={24} className={cx("rounded-full shadow-[0_0_0_2px_var(--dd-surface)]", index > 0 && "-ml-3.5 mt-2.5")} />)}
    </span>
  );
  return (
    <SimpleRow faces={faces} title={title} detail="A private reply is drafted for each. Each waits for your send."
      action={<Link href="/inbox?view=comments" aria-label={`Review ${title}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>Review</Link>} />
  );
}

/** A brand worth pitching again: the pitch is drafted in their conversation (or as text to copy), never sent from here. */
function RenewalFindRow({ renewal, onCopy }: { renewal: RenewalDto; onCopy: () => void }) {
  const { deal } = renewal;
  const who = dealWith(deal);
  const { busy, notNow } = useRenewalNotNow(deal);
  return (
    <SimpleRow
      faces={<span aria-hidden className="flex w-[34px] shrink-0 justify-center"><Avatar handle={deal.counterpartyHandle} name={deal.counterpartyName} size={32} /></span>}
      title={<>Pitch <bdi>{who}</bdi> again</>}
      detail={<RenewalDetail renewal={renewal} />}
      action={
        <>
          {deal.threadId
            ? <Link href={pitchHref(deal)} aria-label={`Review pitch for ${who}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>Review pitch</Link>
            : <Button size="sm" variant="secondary" aria-label={`Review pitch for ${who}`} onClick={onCopy}>Review pitch</Button>}
          <Button size="sm" variant="ghost" loading={busy} loadingLabel="Saving…" aria-label={`Not now: ${who}`} onClick={() => void notNow()}>Not now</Button>
        </>
      }
    />
  );
}
