"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp, ChevronRight, CircleX, Info, TriangleAlert } from "lucide-react";
import { formatMoneyExact, type DealReadDto, type ReadCheck } from "@dealdock/core";
import type { DealBrief } from "../../lib/deal-brief";
import { labelText } from "../../lib/format";
import { readState, READ_COLUMN_CAP } from "../../lib/read-state";
import { useMoneyContext, type DemoThread } from "../../lib/use-demo";
import { DockyMark } from "../docky";
import { cx } from "../ui/cx";
import { formatMoney, MoneyValue } from "../ui/money-value";

const MOOD = { excited: "excited", curious: "curious", concerned: "concerned" } as const;
const WORD: Record<ReadCheck["state"], string> = { ok: "", miss: "Missing: ", bad: "Red flag: ", note: "Ask about: " };

function Icon({ state }: { state: ReadCheck["state"] }) {
  if (state === "ok") return <Check aria-hidden size={14} strokeWidth={2.5} className="shrink-0 text-brand" />;
  if (state === "bad") return <CircleX aria-hidden size={14} className="shrink-0 text-danger" />;
  if (state === "note") return <Info aria-hidden size={14} className="shrink-0 text-waiting" />;
  return <span aria-hidden className="h-3 w-3 shrink-0 rounded-full border-[1.5px] border-ink-3" />;
}

function Column({ title, items }: { title: string; items: ReadCheck[] }) {
  if (items.length === 0) return null;
  return (
    <div className="min-w-0">
      <p className="text-micro uppercase text-ink-3">{title}</p>
      <ul className="mt-1 flex flex-col gap-0.5 text-[13.5px] leading-5 text-ink-2">
        {items.map((item) => (
          <li key={item.text} className="flex min-w-0 items-center gap-2" title={item.text}>
            <Icon state={item.state} /><span className="min-w-0 truncate"><span className="sr-only">{WORD[item.state]}</span>{item.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Docky's read, in the timeline under the message it reads (design guide 06): it scrolls with the conversation and is
 * never pinned. Open it is one short card (three lines a column at most, "N more" for the rest); once a reply goes after
 * the message it folds to one line saying what the reply covered. Only the creator sees it.
 */
export function ReadCard({ thread, brief, readAt, replies, onUseQuote }: {
  thread: DemoThread;
  brief: DealBrief | null;
  /** When the message it reads was sent. */
  readAt: number;
  replies: ReadonlyArray<{ at: number; text: string }>;
  onUseQuote: ((instruction: string) => void) | null;
}) {
  const { money: ctx } = useMoneyContext();
  const [manual, setManual] = useState<{ id: string; open: boolean } | null>(null);
  const [expanded, setExpanded] = useState(false);
  if (!brief) return null;
  const read: DealReadDto | null = brief.read;
  const estimate = brief.estimate && (brief.estimate.minMinor ?? brief.estimate.maxMinor) !== null ? brief.estimate : null;
  const worth = estimate ? <MoneyValue minor={(estimate.minMinor ?? estimate.maxMinor)!} maxMinor={estimate.maxMinor} kind="neutral" /> : null;

  // Flag off: the brief is one line (what it could be worth, and the clock), with nothing to unfold.
  if (!read) {
    // A recorded deal speaks for the conversation (the strip under the header), so the brief steps back.
    if (thread.deals.length > 0 || !estimate) return null;
    return (
      <section aria-label="Docky's read, only you see this" data-read="line" className="dd-read my-2 flex min-h-10 items-center gap-2.5 rounded-card bg-docky-tint px-3 py-1.5">
        <DockyMark mood={brief.windowUrgent ? "focused" : "thinking"} size={22} />
        <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink-2"><b className="font-semibold text-docky-ink">Docky&apos;s brief</b> · {labelText(brief.label)}{worth && <> · could be worth <b className="font-semibold text-ink">{worth}</b></>}</span>
      </section>
    );
  }

  const view = readState(read, replies, readAt);
  const folded = manual && manual.id === thread.id ? !manual.open : view.state === "folded";
  const toggle = () => setManual({ id: thread.id, open: folded });

  if (folded) {
    const text = view.state === "folded" ? view.text : "Docky's read";
    return (
      <button type="button" aria-expanded={false} data-read="folded" onClick={toggle} className="dd-read dd-press my-2 flex min-h-[41px] w-full items-center gap-2.5 rounded-card bg-docky-tint px-3 text-left">
        <DockyMark mood={MOOD[read.mood]} size={22} />
        <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink-2"><b className="font-semibold text-docky-ink">Docky&apos;s read</b> · {text}</span>
        <span className="sr-only">Show it</span><ChevronDown aria-hidden size={16} className="shrink-0 text-ink-3" />
      </button>
    );
  }

  const open = view.state === "open" ? view.columns : { asks: read.asks.slice(0, READ_COLUMN_CAP), missing: read.missing.slice(0, READ_COLUMN_CAP), flags: read.flags.slice(0, READ_COLUMN_CAP) };
  const all = { asks: read.asks, missing: read.missing, flags: read.flags };
  const shown = expanded ? all : open;
  const more = view.state === "open" ? view.more : 0;
  const wants: ReadCheck[] = [
    ...shown.asks,
    ...(read.budgetMinor != null ? [{ text: `Budget ${formatMoneyExact(read.budgetMinor, ctx)}`, state: "ok" as const }] : []),
    ...read.dates.slice(0, 1).map((date) => ({ text: date.text.charAt(0).toUpperCase() + date.text.slice(1), state: "ok" as const })),
  ].slice(0, expanded ? 99 : READ_COLUMN_CAP);
  const flagLines = expanded ? shown.flags : shown.flags.slice(0, 2);
  const quote = read.quote;
  const quoteText = quote ? `${quote.exact ? "Your rate card" : "Closest on your rate card"}: ${quote.offerName} ${formatMoney(quote.minMinor, quote.maxMinor, "range", ctx)}` : null;

  return (
    <section aria-label="Docky's read, only you see this" data-read="open" className="dd-read relative my-2 rounded-card border border-[color-mix(in_oklab,var(--dd-docky)_16%,var(--dd-hairline))] bg-[linear-gradient(100deg,var(--dd-docky-tint),var(--dd-surface)_62%)] px-3.5 py-3 pr-11 shadow-card">
      <button type="button" aria-expanded aria-label="Fold Docky's read" onClick={toggle} className="dd-press dd-hit absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-ink-3 hover:bg-inset hover:text-ink"><ChevronUp aria-hidden size={17} /></button>
      {/* A phone keeps it short (11 · B1): the label and the worth, then one line for what they want and one for what the reply still asks. */}
      <div className="sm:hidden">
        <p className="flex min-w-0 items-center gap-1.5 text-label font-semibold text-docky-ink"><DockyMark mood={MOOD[read.mood]} size={20} /><span className="shrink-0">Docky&apos;s read</span><span className="min-w-0 truncate font-normal text-ink-2">· {labelText(brief.label)}{worth && <> · <b className="font-semibold text-ink">{worth}</b></>}</span></p>
        {wants.length > 0 && <p className="mt-1.5 truncate text-[13.5px] leading-5 text-ink-2"><span className="font-semibold text-ink">They want</span> · {wants.map((item) => item.text).join(" · ")}</p>}
        {shown.missing.length > 0 && <p className="truncate text-[13.5px] leading-5 text-ink-2"><span className="font-semibold text-ink">Your reply asks</span> · {shown.missing.map((item) => item.text).join(" · ")}</p>}
      </div>
      <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1.2fr)] gap-x-5 max-sm:hidden">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-label font-semibold text-docky-ink"><DockyMark mood={MOOD[read.mood]} size={20} />Docky&apos;s read</p>
          <p className="mt-1 truncate text-caption text-ink-2">{labelText(brief.label)}{worth && " · could be worth"}</p>
          {estimate && <MoneyValue minor={(estimate.minMinor ?? estimate.maxMinor)!} maxMinor={estimate.maxMinor} kind="neutral" className="block truncate text-[19px] font-bold leading-6 tracking-[-0.02em]" />}
        </div>
        <Column title="They want" items={wants} />
        <Column title="Your reply asks" items={shown.missing} />
      </div>
      {(quote && quoteText) && (
        <p className="mt-1.5 flex min-w-0 items-center gap-2 text-[13.5px] leading-5 text-ink-2">
          <span className="min-w-0 truncate">{quoteText}</span>
          {onUseQuote
            ? <button type="button" onClick={() => onUseQuote(`Say my rate for ${quote.offerName} is ${formatMoney(quote.minMinor, quote.maxMinor, "range", ctx)}.`)} className="dd-hit inline-flex shrink-0 items-center gap-0.5 font-semibold text-brand hover:underline">{quote.holdBack ? "Quote anyway" : "Use in reply"}<ChevronRight aria-hidden size={13} /></button>
            : quote.holdBack ? <span className="shrink-0 text-ink-3">Your rule holds it back</span> : null}
        </p>
      )}
      {flagLines.length > 0 && (
        <div className="mt-2 flex items-start gap-2 rounded-xl bg-waiting-tint px-3 py-1.5 text-[13.5px] leading-5 text-ink">
          <TriangleAlert aria-hidden size={15} className="mt-[3px] shrink-0 text-waiting" />
          <ul className="min-w-0 flex-1"><li className="sr-only">Watch out</li>{flagLines.map((item) => <li key={item.text} className="truncate" title={item.text}><span className="sr-only">{WORD[item.state]}</span>{item.text}</li>)}</ul>
        </div>
      )}
      {more > 0 && !expanded && <button type="button" onClick={() => setExpanded(true)} className={cx("dd-hit mt-1 text-caption font-semibold text-brand hover:underline")}>{more} more</button>}
    </section>
  );
}
