"use client";

import type { ReactNode } from "react";
import { CalendarDays, Check, CheckCheck, ChevronDown, ChevronRight, CircleX, Clock, Handshake, Info, Quote, TriangleAlert } from "lucide-react";
import { formatMoneyExact, isDealOpen, type DealReadDto, type ReadCheck } from "@dealdock/core";
import type { DealBrief } from "../lib/deal-brief";
import { atHandle, compactCount, displayName, formatDate, labelText } from "../lib/format";
import { useFeature, useMoneyContext } from "../lib/use-demo";
import { DealChecklist } from "./deal-work";
import type { DemoThread } from "../lib/types";
import { DockyMark } from "./docky";
import { LabelDot } from "./kit";
import { Button } from "./ui/button";
import { cx } from "./ui/cx";
import { formatMoney, MoneyValue } from "./ui/money-value";
import { Avatar, VerifiedBadge } from "./ui/sender";

function Worth({ brief }: { brief: DealBrief }) {
  const { estimate } = brief;
  if (!estimate || (estimate.minMinor ?? estimate.maxMinor) === null) return null;
  return <> · could be worth <MoneyValue minor={(estimate.minMinor ?? estimate.maxMinor)!} maxMinor={estimate.maxMinor} className="font-semibold text-ink" /></>;
}

function BriefDetails({ brief }: { brief: DealBrief }) {
  return (
    <>
      {brief.asks.length > 0 && (
        <div>
          <p className="text-caption font-semibold text-ink-3">The deal asks for</p>
          <p className="mt-1.5 flex flex-wrap gap-1.5">
            {brief.asks.map((ask) => <span key={ask} className="rounded-full bg-inset px-2.5 py-1 text-caption font-medium text-ink">{ask}</span>)}
          </p>
        </div>
      )}
      {brief.missing.length > 0 && (
        <div>
          <p className="text-caption font-semibold text-ink-3">Before you send, find out</p>
          <ul className="mt-1 list-disc pl-4 text-[14px] leading-5 text-ink-2 marker:text-ink-3">
            {brief.missing.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      )}
    </>
  );
}

const CHECK_ICON: Record<ReadCheck["state"], ReactNode> = {
  ok: <Check aria-hidden size={14} strokeWidth={2.5} className="mt-[3px] shrink-0 text-brand" />,
  miss: <span aria-hidden className="mt-[4px] h-3 w-3 shrink-0 rounded-full border-[1.5px] border-dashed border-ink-3" />,
  bad: <CircleX aria-hidden size={14} className="mt-[3px] shrink-0 text-danger" />,
  note: <Info aria-hidden size={14} className="mt-[3px] shrink-0 text-waiting" />,
};
const CHECK_WORD: Record<ReadCheck["state"], string> = { ok: "", miss: "Missing: ", bad: "Red flag: ", note: "Ask about: " };

function Checks({ title, items, extra = [] }: { title: string; items: ReadCheck[]; extra?: ReactNode[] }) {
  if (items.length === 0 && extra.length === 0) return null;
  return (
    <div>
      <p className="text-caption font-semibold text-ink-3">{title}</p>
      <ul className="mt-1 flex flex-col gap-1 text-[14px] leading-5">
        {items.map((item) => (
          <li key={item.text} className={cx("flex items-start gap-2", item.state === "bad" ? "text-ink" : "text-ink-2")}>
            {CHECK_ICON[item.state]}<span className="min-w-0"><span className="sr-only">{CHECK_WORD[item.state]}</span>{item.text}</span>
          </li>
        ))}
        {extra}
      </ul>
    </div>
  );
}

/** The creator's own price for this ask, from Offers & rates; "Use in reply" asks Docky to quote it. */
function QuoteBox({ quote, onUse }: { quote: NonNullable<DealReadDto["quote"]>; onUse: ((instruction: string) => void) | null }) {
  const ctx = useMoneyContext().money;
  const price = formatMoney(quote.minMinor, quote.maxMinor, "range", ctx);
  const extras = quote.addOns.map((addOn) => `${addOn.label.toLowerCase()} ${formatMoneyExact(addOn.minor, ctx)}${addOn.unit ? ` ${addOn.unit}` : ""}`);
  const instruction = `Say my rate for ${quote.offerName} is ${price}${extras.length ? `, plus ${extras.join(" and ")}` : ""}.`;
  return (
    <div className="rounded-xl bg-inset px-3 py-2.5">
      <p className="text-caption font-semibold text-ink-3">{quote.exact ? "Your rate card" : "Closest on your rate card"}</p>
      <p className="mt-0.5 text-[14px] leading-5 text-ink-2"><b className="font-semibold text-ink">{quote.offerName}</b> · <MoneyValue minor={quote.minMinor} maxMinor={quote.maxMinor} mode="range" kind="neutral" className="font-semibold" /></p>
      {quote.addOns.map((addOn) => (
        <p key={addOn.label} className="text-caption text-ink-3">+ {addOn.label} <MoneyValue minor={addOn.minor} mode="exact" kind="neutral" />{addOn.unit ? ` ${addOn.unit}` : ""}</p>
      ))}
      {quote.holdBack ? (
        <>
          <p className="mt-2 text-caption text-ink-2"><b className="font-semibold text-ink">Your rule:</b> {quote.holdBack.replace(/[.!\s]+$/, "")}. The draft asks first.</p>
          {onUse && <Button variant="ghost" size="sm" icon={Quote} className="mt-1 -ml-2" onClick={() => onUse(instruction)}>Quote anyway</Button>}
        </>
      ) : onUse && <Button variant="secondary" size="sm" icon={Quote} className="mt-2" onClick={() => onUse(instruction)}>Use in reply</Button>}
    </div>
  );
}

/** Docky's read (flag dealRead): their ask, your price, what's missing, what to watch and the dates they named. */
function ReadDetails({ read, onUseQuote }: { read: DealReadDto; onUseQuote: ((instruction: string) => void) | null }) {
  const { locale, timezone: timeZone } = useMoneyContext();
  return (
    <>
      {read.quote && <QuoteBox quote={read.quote} onUse={onUseQuote} />}
      {read.budgetMinor !== null && <p className="text-[14px] text-ink-2">Their budget <MoneyValue minor={read.budgetMinor} mode="exact" kind="neutral" className="font-semibold" /></p>}
      <Checks title="What they want" items={read.asks} />
      <Checks title="Missing, so your reply asks" items={read.missing} />
      <Checks title="Watch out" items={read.flags} extra={read.clashes.map((clash) => (
          <li key={clash.dealId} className="flex items-start gap-2 text-ink-2">
            <TriangleAlert aria-hidden size={14} className="mt-[3px] shrink-0 text-waiting" />
            <span className="min-w-0">You agreed “{clash.exclusivity}” with {clash.threadId ? atHandle(clash.counterpartyHandle) : clash.counterpartyName ?? clash.counterpartyHandle} until {formatDate(clash.endsAt, locale, timeZone, { day: "numeric", month: "short" })}. Check they aren't in that category.</span>
          </li>
        ))} />
      {read.dates.length > 0 && (
        <div>
          <p className="text-caption font-semibold text-ink-3">Dates they named</p>
          <ul className="mt-1 flex flex-col gap-1 text-[14px] leading-5 text-ink-2">
            {read.dates.map((date) => (
              <li key={date.label} className="flex items-start gap-2"><CalendarDays aria-hidden size={14} className="mt-[3px] shrink-0 text-ink-3" /><span className="min-w-0"><b className="font-semibold text-ink">{date.label}</b> · {date.text}</span></li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

const READ_MOOD = { excited: "excited", curious: "curious", concerned: "concerned" } as const;

/**
 * Docky's read of a money conversation, inline under the sender's intro
 * (phones and narrower desks): one line, the reply window, and what to
 * check before sending folded away.
 */
export function DealBriefNote({ brief, onUseQuote = null, className }: { brief: DealBrief; onUseQuote?: ((instruction: string) => void) | null; className?: string }) {
  const read = brief.read;
  const more = Boolean(read) || brief.asks.length > 0 || brief.missing.length > 0;
  const head = (
    <span className="flex min-w-0 flex-1 items-start gap-2.5 text-left">
      <DockyMark mood={read ? READ_MOOD[read.mood] : brief.windowUrgent ? "focused" : "thinking"} size={32} />
      <span className="min-w-0 flex-1 pt-px">
        <span className="block text-[14px] leading-5 text-ink-2"><b className="font-semibold text-ink">{labelText(brief.label)}</b><Worth brief={brief} /></span>
        {read && <span className="mt-0.5 line-clamp-2 block text-[13px] leading-[18px] text-ink-3">“{read.summary}”</span>}
        {brief.windowText && <span className={cx("mt-0.5 flex items-center gap-1 text-caption", brief.windowUrgent ? "font-semibold text-danger" : "text-ink-3")}><Clock aria-hidden size={13} />{brief.windowText}</span>}
      </span>
    </span>
  );
  return (
    <aside aria-label="Docky's read, only you see this" className={cx("rounded-2xl bg-surface px-3 py-2.5 shadow-card", className)}>
      {more ? (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-start gap-2 rounded-xl focus-visible:outline-2 focus-visible:outline-info [&::-webkit-details-marker]:hidden">
            {head}
            <span className="mt-1.5 inline-flex shrink-0 items-center gap-0.5 text-caption font-semibold text-docky-ink">Details<ChevronDown aria-hidden size={14} className="transition-transform group-open:rotate-180" /></span>
          </summary>
          <div className="mt-3 flex flex-col gap-3 border-t border-hairline pl-[42px] pt-3">{read ? <ReadDetails read={read} onUseQuote={onUseQuote} /> : <BriefDetails brief={brief} />}</div>
        </details>
      ) : head}
    </aside>
  );
}

/**
 * The deal panel beside a conversation on wide desks: who this is, Docky's
 * read, where a coaching lead stands, and the one money action. Phones and
 * narrower desks get the same facts in the sender intro instead.
 */
export function DealPanel({ thread, brief, confidence, stage, locale, onSender, onRecord, onUseQuote = null, className }: {
  thread: DemoThread;
  brief: DealBrief | null;
  /** Docky's read: put the quoted price into the draft (null when there's no draft to change). */
  onUseQuote?: ((instruction: string) => void) | null;
  /** "Looks like a brand deal", opening why; null once settled. */
  confidence: string | null;
  stage?: ReactNode;
  locale: string;
  onSender: () => void;
  onRecord: (() => void) | null;
  className?: string;
}) {
  const p = thread.participant;
  const named = Boolean(p.name?.trim());
  // Deals workspace: once a deal is agreed here, its checklist leads the panel.
  const dealsWorkspace = useFeature("dealsWorkspace");
  const checklistDeal = dealsWorkspace ? (thread.deals ?? []).find(isDealOpen) ?? null : null;
  const facts = [named ? atHandle(thread.handle) : null, p.followerCount !== null ? `${compactCount(p.followerCount, locale)} followers` : null, p.followsYou ? "Follows you" : null].filter(Boolean);
  return (
    <aside aria-label="Deal details" className={cx("flex flex-col gap-4 p-5", className)}>
      <button type="button" onClick={onSender} className="dd-press -m-2 flex flex-col items-start rounded-2xl p-2 text-left hover:bg-inset focus-visible:outline-2 focus-visible:outline-info">
        <Avatar handle={thread.handle} name={p.name} src={p.avatarUrl} size={56} channel={thread.channel} />
        <span className="mt-3 flex items-center gap-1.5 text-[17px] font-semibold leading-6 tracking-[-0.01em] text-ink"><bdi>{displayName(p, thread.handle)}</bdi>{p.verified && <VerifiedBadge size={15} title="Verified" />}</span>
        {facts.length > 0 && <span className="text-[13px] text-ink-3">{facts.join(" · ")}</span>}
        <span className="mt-1 inline-flex items-center gap-0.5 text-caption font-semibold text-ink-2">About this sender<ChevronRight aria-hidden size={14} /></span>
      </button>

      {(thread.topLabel || p.closedDeals > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {thread.topLabel && <span className="inline-flex items-center rounded-full bg-inset px-2.5 py-1"><LabelDot label={thread.topLabel} /></span>}
          {p.closedDeals > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-money-tint px-2.5 py-1 text-caption font-semibold text-recovered"><CheckCheck aria-hidden size={13} />Closed <MoneyValue minor={p.closedTotalMinor} /> with you</span>}
        </div>
      )}

      {checklistDeal && <DealChecklist deal={checklistDeal} now={Date.now()} />}

      {brief && (
        <section aria-label="Docky's read, only you see this" className="rounded-[18px] bg-surface p-4 shadow-card">
          <div className="flex items-center gap-2.5">
            <DockyMark mood={brief.read ? READ_MOOD[brief.read.mood] : brief.windowUrgent ? "focused" : "thinking"} size={36} />
            <p className="text-caption leading-4"><b className="font-semibold text-docky-ink">Docky&apos;s read</b><span className="block text-ink-3">Only you see this</span></p>
          </div>
          <p className="mt-3 text-[15px] leading-5 text-ink-2"><b className="font-semibold text-ink">{labelText(brief.label)}</b><Worth brief={brief} /></p>
          {brief.read && <p className="mt-1.5 text-[14px] leading-5 text-ink-2">“{brief.read.summary}”</p>}
          {brief.windowText && <p className={cx("mt-1.5 flex items-center gap-1.5 text-[13px]", brief.windowUrgent ? "font-semibold text-danger" : "text-ink-3")}><Clock aria-hidden size={14} />{brief.windowText}</p>}
          {brief.read ? <div className="mt-3 flex flex-col gap-3 border-t border-hairline pt-3"><ReadDetails read={brief.read} onUseQuote={onUseQuote} /></div>
            : (brief.asks.length > 0 || brief.missing.length > 0) && <div className="mt-3 flex flex-col gap-3 border-t border-hairline pt-3"><BriefDetails brief={brief} /></div>}
          {confidence && <button type="button" onClick={onSender} className="dd-hit mt-3 inline-flex items-center gap-0.5 text-caption text-ink-3 hover:text-ink-2">{confidence}<ChevronRight aria-hidden size={13} /></button>}
        </section>
      )}

      {stage && <div>{stage}</div>}

      {/* Quiet until the conversation itself looks closed; then it is the one money action here. */}
      {onRecord && <Button variant={thread.hasDealSignal ? "money" : "secondary"} icon={Handshake} fullWidth onClick={onRecord}>Record a deal</Button>}
    </aside>
  );
}
