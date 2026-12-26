"use client";

import { useState } from "react";
import { CalendarDays, Check, ChevronDown, ChevronUp, ChevronRight, CircleX, EyeOff, Info, TriangleAlert } from "lucide-react";
import { estimateSourceText, formatMoneyExact, type DealReadDto, type ReadCheck } from "@dealdock/core";
import type { DealBrief } from "../../lib/deal-brief";
import { labelText } from "../../lib/format";
import { addOnsShort, addOnsFull, quoteInstruction } from "../../lib/quote-text";
import { readState, READ_COLUMN_CAP } from "../../lib/read-state";
import { useMoneyContext, type DemoThread } from "../../lib/use-demo";
import { DockyMark } from "../docky";
import { FIGURE_LABEL } from "../ui/card-head";
import { cx } from "../ui/cx";
import { formatMoney, MoneyValue } from "../ui/money-value";

const MOOD = { excited: "excited", curious: "curious", concerned: "concerned" } as const;
/** Docky's private note: his tint fading into the card, as wide as a message can be. */
const SHELL = "max-w-[820px] rounded-card border border-[color-mix(in_oklab,var(--dd-docky)_18%,var(--dd-hairline))] bg-[linear-gradient(100deg,color-mix(in_oklab,var(--dd-docky-tint)_70%,var(--dd-surface)),var(--dd-surface)_55%)]";

const WORD: Record<ReadCheck["state"], string> = { ok: "", miss: "Missing: ", bad: "Red flag: ", note: "Ask about: " };

function Icon({ state, date = false }: { state: ReadCheck["state"]; date?: boolean }) {
  if (date) return <CalendarDays aria-hidden size={14} className="shrink-0 text-ink-3" />;
  if (state === "ok") return <Check aria-hidden size={14} strokeWidth={2.2} className="shrink-0 text-success" />;
  if (state === "bad") return <CircleX aria-hidden size={14} className="shrink-0 text-danger" />;
  if (state === "note") return <Info aria-hidden size={14} className="shrink-0 text-waiting" />;
  return <span aria-hidden className="mx-px h-3 w-3 shrink-0 rounded-full border-[1.4px] border-ink-3" />;
}

type Item = ReadCheck & { date?: boolean };

/** "By 15 January"; a word that says nothing alone keeps what it's for: "Brief: today". */
export function dateWords(date: { label: string; text: string }): string {
  const text = date.text.trim();
  return /^(?:today|tonight|tomorrow|now|asap|soon)$/i.test(text) && date.label.trim() ? `${date.label.trim()}: ${text.toLowerCase()}` : text.charAt(0).toUpperCase() + text.slice(1);
}

/** One column, its items one line each, with "N more" under it when the read holds more than three. */
function Column({ title, items, more = 0, onMore, empty }: { title: string; items: readonly Item[]; more?: number; onMore?: () => void; empty?: string }) {
  if (items.length === 0 && !empty) return null;
  return (
    <div className="min-w-0">
      <p className={FIGURE_LABEL}>{title}</p>
      <ul className="mt-1 flex flex-col gap-[3px] text-[13.5px] leading-5 text-ink">
        {items.length === 0 && <li className="flex items-center gap-2"><Check aria-hidden size={14} strokeWidth={2.2} className="shrink-0 text-ink-3" />{empty}</li>}
        {items.map((item) => (
          <li key={item.text} className="flex min-w-0 items-center gap-2" title={item.text}>
            <Icon state={item.state} date={item.date} /><span className="min-w-0 truncate"><span className="sr-only">{WORD[item.state]}</span>{item.text}</span>
          </li>
        ))}
      </ul>
      {more > 0 && onMore && <button type="button" onClick={onMore} className="dd-hit mt-0.5 inline-flex items-center gap-0.5 text-[12.5px] font-semibold leading-5 text-brand hover:text-brand-strong">{more} more<ChevronDown aria-hidden size={13} /></button>}
    </div>
  );
}

/**
 * Docky's read, in the timeline under the message it reads (design guide 06): it scrolls with the conversation and is
 * never pinned. Open it is one short card (three lines a column at most, "N more" for the rest); once a reply goes after
 * the message it folds to one line saying what the reply covered. Only the creator sees it.
 */
export function ReadCard({ thread, brief, readAt, replies, agreed, onUseQuote }: {
  thread: DemoThread;
  brief: DealBrief | null;
  /** When the message it reads was sent. */
  readAt: number;
  replies: ReadonlyArray<{ at: number; text: string }>;
  /** They said yes, or the deal is recorded: the price is settled, so the card stops offering one. */
  agreed: boolean;
  onUseQuote: ((instruction: string) => void) | null;
}) {
  const { money: ctx } = useMoneyContext();
  const [manual, setManual] = useState<{ id: string; open: boolean } | null>(null);
  const [expanded, setExpanded] = useState(false);
  if (!brief) return null;
  const read: DealReadDto | null = brief.read;
  const estimate = brief.estimate && (brief.estimate.minMinor ?? brief.estimate.maxMinor) !== null ? brief.estimate : null;
  const worth = estimate ? <MoneyValue minor={(estimate.minMinor ?? estimate.maxMinor)!} maxMinor={estimate.maxMinor} source={estimate.source} kind="neutral" /> : null;
  const from = estimateSourceText(estimate?.source);

  // Flag off: the brief is one line (what it could be worth, and the clock), with nothing to unfold.
  if (!read) {
    // A recorded deal speaks for the conversation (the strip under the header), so the brief steps back.
    if (thread.deals.length > 0 || !estimate) return null;
    return (
      <section aria-label="Docky's read, only you see this" data-read="line" className={cx(SHELL, "dd-read my-2 flex min-h-10 items-center gap-2.5 px-3 py-1.5")}>
        <DockyMark mood={brief.windowUrgent ? "focused" : "thinking"} size={22} />
        <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink-2"><b className="font-semibold text-docky-ink">Docky&apos;s read</b><span className={worth ? "max-sm:hidden" : undefined}> · {labelText(brief.label)}</span>{worth && <> · could be worth <b className="font-semibold text-ink">{worth}</b>{from && <span className="text-ink-3 max-sm:hidden"> ({from})</span>}</>}</span>
      </section>
    );
  }

  const view = readState(read, replies, readAt);
  const folded = manual && manual.id === thread.id ? !manual.open : view.state === "folded";
  const toggle = () => setManual({ id: thread.id, open: folded });

  const label = labelText(brief.label);
  // They named a budget: that is the figure, not Docky's estimate (06 · B6).
  const budget = read.budgetMinor != null ? formatMoneyExact(read.budgetMinor, ctx) : null;

  if (folded) {
    const still = view.state === "folded" ? view.stillToAsk.length : 0;
    return (
      <button type="button" aria-expanded={false} data-read="folded" onClick={toggle} className={cx(SHELL, "dd-read dd-press my-2 flex min-h-[41px] w-full items-center gap-2.5 px-3 text-left")}>
        <DockyMark mood={MOOD[read.mood]} size={20} />
        <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink-2">
          <b className="font-semibold text-docky-ink">Docky&apos;s read</b><span className="max-sm:hidden"> · {label}</span>{(budget || worth) && <> · <b className="font-semibold text-ink">{budget ?? worth}</b></>}
          {view.state === "folded" && <> · <span className={still > 0 && view.asked > 0 ? "text-docky-ink" : view.asked > 0 ? "text-success" : undefined}>{view.asked > 0 && (still > 0
            ? <span aria-hidden className="mr-1 inline-block h-[11px] w-[11px] rounded-full border-[1.4px] border-current align-[-1px]" />
            : <Check aria-hidden size={13} strokeWidth={2.4} className="mr-1 inline align-[-2px]" />)}{view.text}</span></>}
        </span>
        <span aria-hidden className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-docky-ink">Show<ChevronDown size={14} /></span><span className="sr-only">Show it</span>
      </button>
    );
  }

  const cap = (items: readonly Item[]) => ({ shown: expanded ? items : items.slice(0, READ_COLUMN_CAP), more: expanded ? 0 : Math.max(0, items.length - READ_COLUMN_CAP) });
  const wants = cap([...read.asks, ...read.dates.map((date) => ({ text: dateWords(date), state: "ok" as const, date: true }))]);
  const missing = cap(read.missing);
  const flags = expanded ? read.flags : read.flags.slice(0, 1);
  const moreFlags = read.flags.length - flags.length;
  const quote = agreed ? null : read.quote;
  const price = quote ? formatMoney(quote.minMinor, quote.maxMinor, "range", ctx) : null;
  const addOns = quote ? addOnsShort(quote.addOns, ctx) : null;
  const steer = quote && price ? quoteInstruction(quote, price, ctx) : "";
  const open = () => setExpanded(true);

  return (
    <section aria-label="Docky's read, only you see this" data-read="open" className={cx(SHELL, "dd-read relative my-2 px-4 py-3")}>
      <div className="flex items-center gap-2 pr-7">
        <DockyMark mood={MOOD[read.mood]} size={20} />
        <p className="min-w-0 flex-1 truncate text-[13.5px] leading-5 text-ink-2">
          <b className="font-semibold text-docky-ink">Docky&apos;s read</b><span className="max-sm:hidden"> · {label}</span>{budget ? <> · budget <b className="font-semibold text-ink">{budget}</b></> : worth && <> · could be worth <b className="font-semibold text-ink">{worth}</b>{from && <span className="text-ink-3 max-sm:hidden"> ({from})</span>}</>}
        </p>
        <span className="inline-flex shrink-0 items-center gap-1 text-[12.5px] text-ink-3 max-lg:hidden"><EyeOff aria-hidden size={13} />Only you see this</span>
      </div>
      <button type="button" aria-expanded aria-label="Fold Docky's read" onClick={toggle} className="dd-press dd-hit absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-ink-3 hover:bg-inset hover:text-ink"><ChevronUp aria-hidden size={16} /></button>
      {/* A phone keeps it short (11 · B1): one line for what they want and one for what the reply still asks. */}
      <div className="sm:hidden">
        {wants.shown.length > 0 && <p className="mt-1.5 truncate text-[13.5px] leading-5 text-ink-2"><span className="font-semibold text-ink">They want</span> · {wants.shown.map((item) => item.text).join(" · ")}</p>}
        {missing.shown.length > 0 && <p className="truncate text-[13.5px] leading-5 text-ink-2"><span className="font-semibold text-ink">Still to ask</span> · {missing.shown.map((item) => item.text).join(" · ")}</p>}
        {quote && price && (
          <p className="mt-0.5 flex min-w-0 items-center gap-2 text-[13.5px] leading-5 text-ink-2">
            <span className="min-w-0 truncate"><span className="font-semibold text-ink">{quote.exact ? "Your price" : "Closest"}</span> · {quote.offerName} {price}</span>
            <UsePrice quote={quote} steer={steer} onUse={onUseQuote} />
          </p>
        )}
      </div>
      <div className={cx("mt-2 grid gap-x-5 gap-y-2 max-sm:hidden", quote ? "grid-cols-[minmax(0,1.1fr)_minmax(0,1.15fr)_minmax(0,1fr)]" : "grid-cols-2")}>
        <Column title="They want" items={wants.shown} more={wants.more} onMore={open} />
        <Column title="Still to ask" items={missing.shown} more={missing.more} onMore={open} empty={agreed ? "Nothing missing: they said yes" : "Nothing missing: you can quote"} />
        {quote && price && (
          <div className="min-w-0">
            <p className={FIGURE_LABEL}>{quote.exact ? "Your price" : "Closest on your rate card"}</p>
            <div className="mt-1 rounded-[10px] bg-surface px-2.5 py-1.5 shadow-[inset_0_0_0_1px_var(--dd-hairline)]">
              <p className="truncate text-[13.5px] font-semibold leading-[19px] text-ink" title={quote.offerName}>{quote.offerName}</p>
              <p className="line-clamp-2 text-[12.5px] leading-[17px] text-ink-2" title={addOns ? `${price}, plus ${addOnsFull(quote.addOns, ctx)}` : undefined}>{price}{addOns ? ` · ${addOns}` : quote.exact && " · an exact match"}</p>
              <UsePrice quote={quote} steer={steer} onUse={onUseQuote} />
            </div>
          </div>
        )}
      </div>
      {flags.length > 0 && (
        <ul aria-label="Watch out" className="mt-2 flex flex-col gap-1.5">
          {flags.map((item, index) => (
            <li key={item.text} className="flex items-center gap-2 rounded-[10px] bg-waiting-tint px-2.5 py-1.5 text-[13px] leading-5 text-ink" title={item.text}>
              <TriangleAlert aria-hidden size={14} className="shrink-0 text-waiting" />
              <span className={cx("min-w-0 flex-1", !expanded && "truncate")}>{index === 0 && <b className="font-semibold">Watch out: </b>}<span className="sr-only">{WORD[item.state]}</span>{item.text}</span>
              {index === 0 && moreFlags > 0 && <button type="button" onClick={open} className="dd-hit shrink-0 text-[12.5px] font-semibold text-brand hover:text-brand-strong">+{moreFlags} more</button>}
            </li>
          ))}
        </ul>
      )}
      {expanded && <button type="button" onClick={() => setExpanded(false)} className="dd-hit mt-1.5 inline-flex items-center gap-0.5 text-[12.5px] font-semibold leading-5 text-brand hover:text-brand-strong">Show less<ChevronUp aria-hidden size={13} /></button>}
    </section>
  );
}

/** Put the creator's own price into the draft. It changes the draft and nothing else (06 · C). */
function UsePrice({ quote, steer, onUse }: { quote: NonNullable<DealReadDto["quote"]>; steer: string; onUse: ((instruction: string) => void) | null }) {
  if (!onUse) return quote.holdBack ? <span className="block shrink-0 text-[12.5px] leading-[18px] text-ink-3">Your rule holds it back</span> : null;
  return <button type="button" onClick={() => onUse(steer)} className="dd-hit inline-flex shrink-0 items-center gap-0.5 text-[12.5px] font-semibold leading-[18px] text-brand hover:text-brand-strong">{quote.holdBack ? "Quote anyway" : "Use in reply"}<ChevronRight aria-hidden size={13} /></button>;
}
