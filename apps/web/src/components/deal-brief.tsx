"use client";

import { useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { CalendarDays, Check, ChevronDown, ChevronRight, ChevronUp, CircleX, Info, TriangleAlert } from "lucide-react";
import { dealProgress, formatMoneyExact, isDealOpen, type DealReadDto, type ReadCheck } from "@dealdock/core";
import type { DealBrief } from "../lib/deal-brief";
import { atHandle, formatDate, labelText } from "../lib/format";
import { useMediaQuery } from "../lib/keyboard";
import { useFeature, useMoneyContext } from "../lib/use-demo";
import { DealChecklist } from "./deal-work";
import type { DemoThread } from "../lib/types";
import { DockyMark } from "./docky";
import { cx } from "./ui/cx";
import { formatMoney, MoneyValue } from "./ui/money-value";

const CHECK_ICON: Record<ReadCheck["state"], ReactNode> = {
  ok: <Check aria-hidden size={14} strokeWidth={2.5} className="mt-[3px] shrink-0 text-brand" />,
  miss: <span aria-hidden className="mt-[4px] h-3 w-3 shrink-0 rounded-full border-[1.5px] border-ink-3" />,
  bad: <CircleX aria-hidden size={14} className="mt-[3px] shrink-0 text-danger" />,
  note: <Info aria-hidden size={14} className="mt-[3px] shrink-0 text-waiting" />,
};
const CHECK_WORD: Record<ReadCheck["state"], string> = { ok: "", miss: "Missing: ", bad: "Red flag: ", note: "Ask about: " };

/** One part of the card: a small heading and its lines. */
function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-micro uppercase text-ink-3">{title}</p>
      <ul className="mt-1.5 flex flex-col gap-1 text-[13.5px] leading-5 text-ink-2">{children}</ul>
    </div>
  );
}

function CheckLine({ item }: { item: ReadCheck }) {
  return (
    <li className={cx("flex items-start gap-2", item.state === "bad" && "text-ink")}>
      {CHECK_ICON[item.state]}<span className="min-w-0"><span className="sr-only">{CHECK_WORD[item.state]}</span>{item.text}</span>
    </li>
  );
}

/**
 * The creator's own price for this ask, from Offers & rates. "Use in reply"
 * (or, when their rule holds prices back, "Quote anyway") asks Docky to quote it.
 */
function QuotePart({ quote, onUse }: { quote: NonNullable<DealReadDto["quote"]>; onUse: ((instruction: string) => void) | null }) {
  const ctx = useMoneyContext().money;
  const price = formatMoney(quote.minMinor, quote.maxMinor, "range", ctx);
  const extras = quote.addOns.map((addOn) => `${addOn.label.toLowerCase()} ${formatMoneyExact(addOn.minor, ctx)}${addOn.unit ? ` ${addOn.unit}` : ""}`);
  const instruction = `Say my rate for ${quote.offerName} is ${price}${extras.length ? `, plus ${extras.join(" and ")}` : ""}.`;
  return (
    <div className="min-w-0 rounded-xl bg-surface px-3.5 py-2.5 ring-1 ring-hairline">
      <p className="text-caption text-ink-3">{quote.exact ? "Your rate card" : "Closest on your rate card"}</p>
      <p className="mt-0.5 truncate text-[14px] font-semibold leading-5 text-ink">{quote.offerName}</p>
      <MoneyValue minor={quote.minMinor} maxMinor={quote.maxMinor} mode="range" kind="neutral" className="block text-[14px] font-semibold" />
      {quote.addOns.map((addOn) => (
        <p key={addOn.label} className="text-caption text-ink-3">+ {addOn.label} <MoneyValue minor={addOn.minor} mode="exact" kind="neutral" className="text-ink-3" />{addOn.unit ? ` ${addOn.unit}` : ""}</p>
      ))}
      {/* With no draft to change, the rule that holds the price back says so here; with one, the composer names it. */}
      {quote.holdBack && !onUse && <p className="mt-1 text-caption text-ink-2"><b className="font-semibold text-ink">Your rule:</b> {quote.holdBack.replace(/[.!\s]+$/, "")}.</p>}
      {onUse && (
        <button type="button" onClick={() => onUse(instruction)} className="dd-hit mt-1 flex min-h-7 items-center gap-0.5 text-caption font-semibold text-brand hover:underline">
          {quote.holdBack ? "Quote anyway" : "Use in reply"}<ChevronRight aria-hidden size={13} />
        </button>
      )}
    </div>
  );
}

/** "the first week of next month" → "The first week of next month": each line of the card starts with a capital. */
const sentenceCase = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

const READ_MOOD = { excited: "excited", curious: "curious", concerned: "concerned" } as const;

/* The card's folded state, kept in this browser. v2: desks open it by default at every height (it had folded below
   1280×800, which hid the read on most laptops), so an earlier fold doesn't carry over. */
const CARD_KEY = "dealdock.dealCard.v2";
const CARD_EVENT = "dealdock:deal-card";
function subscribeCard(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CARD_EVENT, onChange);
  return () => { window.removeEventListener("storage", onChange); window.removeEventListener(CARD_EVENT, onChange); };
}
function readCard(): "open" | "closed" | null {
  try {
    const value = window.localStorage.getItem(CARD_KEY);
    return value === "open" || value === "closed" ? value : null;
  } catch {
    return null;
  }
}
function writeCard(value: "open" | "closed") {
  try { window.localStorage.setItem(CARD_KEY, value); } catch { /* private mode: it stays as it is for this visit */ }
  window.dispatchEvent(new Event(CARD_EVENT));
}

/**
 * The deal card (Inbox redesign, 16 December): pinned under the conversation
 * header, full width, folding to one line. Docky's read (label and worth),
 * what they want, what the reply still asks, and the closest price on the rate
 * card; only the parts with something to say. Their message is right below,
 * so the card doesn't quote it; how sure DealDock is lives in the sender card.
 * An agreed deal (Deals workspace) leads with its checklist. While Docky's
 * read is off it shows the brief: the estimate, the deal's asks and the
 * draft's missing facts. Desks start it open, phones folded; a fold or an
 * unfold on a desk is remembered in this browser.
 */
export function DealCard({ thread, brief, onUseQuote = null, className }: {
  thread: DemoThread;
  brief: DealBrief | null;
  /** Put the quoted price into the draft (null when there's no draft to change). */
  onUseQuote?: ((instruction: string) => void) | null;
  className?: string;
}) {
  const id = useId();
  const dealsWorkspace = useFeature("dealsWorkspace");
  const { locale, timezone: timeZone } = useMoneyContext();
  const stored = useSyncExternalStore(subscribeCard, readCard, () => null);
  const phone = useMediaQuery("(max-width: 767.98px)");
  const [phoneOpen, setPhoneOpen] = useState(false);
  const checklistDeal = dealsWorkspace ? (thread.deals ?? []).find(isDealOpen) ?? null : null;
  if (!brief && !checklistDeal) return null;

  const open = phone ? phoneOpen : stored !== "closed";
  const toggle = () => { if (phone) setPhoneOpen(!open); else writeCard(open ? "closed" : "open"); };
  const read = brief?.read ?? null;
  const estimate = brief?.estimate && (brief.estimate.minMinor ?? brief.estimate.maxMinor) !== null ? brief.estimate : null;
  const progress = checklistDeal ? dealProgress(checklistDeal) : null;
  const worth = estimate ? <MoneyValue minor={(estimate.minMinor ?? estimate.maxMinor)!} maxMinor={estimate.maxMinor} kind="neutral" /> : null;
  const asks = read ? read.asks : (brief?.asks ?? []).map((text): ReadCheck => ({ text, state: "ok" }));
  const missing = read ? read.missing : (brief?.missing ?? []).map((text): ReadCheck => ({ text, state: "miss" }));
  const watch = read ? [...read.flags] : [];
  const clashes = read?.clashes ?? [];
  const wants = asks.length > 0 || (read?.dates.length ?? 0) > 0 || read?.budgetMinor != null;

  const summaryLine = (
    <span className="min-w-0 flex-1 truncate text-[13.5px] leading-5 text-ink-2">
      <b className="font-semibold text-docky-ink">{brief ? "Docky's read" : "Deal agreed"}</b>
      {progress && progress.total > 0 && <> · {progress.delivered} of {progress.total} delivered</>}
      {brief && <span className="max-sm:hidden"> · {labelText(brief.label)}</span>}
      {worth && <> · could be worth <b className="font-semibold text-ink">{worth}</b></>}
    </span>
  );

  const shell = cx(
    "relative overflow-hidden rounded-card border border-[color-mix(in_oklab,var(--dd-docky)_16%,var(--dd-hairline))] bg-[linear-gradient(100deg,var(--dd-docky-tint),var(--dd-surface)_62%)] shadow-card",
    className,
  );
  // Nothing beyond the label and the worth (the brief, with Docky's read off): one line, nothing to unfold.
  const more = Boolean(checklistDeal) || wants || missing.length > 0 || Boolean(read) || watch.length > 0 || clashes.length > 0;
  if (!more) {
    return (
      <section aria-label="Docky's read, only you see this" className={shell}>
        <div className="flex min-h-11 items-center gap-2.5 px-3 py-1.5 md:min-h-10">
          <DockyMark mood={brief?.windowUrgent ? "focused" : "thinking"} size={22} />
          {summaryLine}
        </div>
      </section>
    );
  }

  return (
    <section aria-label={brief ? "Docky's read, only you see this" : "Deal agreed"} className={shell}>
      {!open ? (
        <button type="button" aria-expanded={false} onClick={toggle} className="dd-press flex min-h-11 w-full items-center gap-2.5 px-3 py-1.5 text-left md:min-h-10">
          <DockyMark mood={read ? READ_MOOD[read.mood] : "thinking"} size={22} />
          {summaryLine}
          <span className="sr-only">Show more</span>
          <ChevronDown aria-hidden size={16} className="shrink-0 text-ink-3" />
        </button>
      ) : (
        <>
          <button
            type="button"
            aria-expanded
            aria-controls={id}
            aria-label={brief ? "Fold Docky's read" : "Fold the deal"}
            onClick={toggle}
            className="dd-press dd-hit absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full text-ink-3 hover:bg-inset hover:text-ink"
          >
            <ChevronUp aria-hidden size={17} />
          </button>
          <div id={id} className="flex flex-col gap-3 p-3.5 pr-11 md:p-4 md:pr-12">
            {checklistDeal && <DealChecklist deal={checklistDeal} now={Date.now()} />}
            {brief && (
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11.5rem),1fr))] gap-x-6 gap-y-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-label font-semibold text-docky-ink"><DockyMark mood={read ? READ_MOOD[read.mood] : brief.windowUrgent ? "focused" : "thinking"} size={22} />Docky&apos;s read</p>
                  <p className="mt-1.5 text-caption text-ink-2">{labelText(brief.label)}{worth && " · could be worth"}</p>
                  {estimate && <MoneyValue minor={(estimate.minMinor ?? estimate.maxMinor)!} maxMinor={estimate.maxMinor} kind="neutral" className="block text-[20px] font-bold leading-7 tracking-[-0.02em]" />}
                </div>
                {wants && (
                  <Part title="They want">
                    {asks.map((item) => <CheckLine key={item.text} item={item} />)}
                    {read?.budgetMinor != null && <li className="flex items-start gap-2"><Check aria-hidden size={14} strokeWidth={2.5} className="mt-[3px] shrink-0 text-brand" /><span>Budget <MoneyValue minor={read.budgetMinor} mode="exact" kind="neutral" className="font-semibold" /></span></li>}
                    {read?.dates.map((date) => (
                      <li key={date.label} className="flex items-start gap-2"><CalendarDays aria-hidden size={14} className="mt-[3px] shrink-0 text-ink-3" /><span className="min-w-0"><span className="sr-only">{date.label}: </span>{sentenceCase(date.text)}</span></li>
                    ))}
                  </Part>
                )}
                {missing.length > 0 && <Part title="Your reply asks">{missing.map((item) => <CheckLine key={item.text} item={item} />)}</Part>}
                {read?.quote && <QuotePart quote={read.quote} onUse={onUseQuote} />}
              </div>
            )}
            {(watch.length > 0 || clashes.length > 0) && (
              <div className="flex items-start gap-2 rounded-xl bg-waiting-tint px-3 py-2 text-[13.5px] leading-5 text-ink">
                <TriangleAlert aria-hidden size={15} className="mt-[3px] shrink-0 text-waiting" />
                <ul className="min-w-0 flex-1">
                  <li className="sr-only">Watch out</li>
                  {watch.map((item) => <li key={item.text}><span className="sr-only">{CHECK_WORD[item.state]}</span>{item.text}</li>)}
                  {clashes.map((clash) => (
                    <li key={clash.dealId}>You agreed &ldquo;{clash.exclusivity}&rdquo; with {clash.threadId ? atHandle(clash.counterpartyHandle) : clash.counterpartyName ?? clash.counterpartyHandle} until {formatDate(clash.endsAt, locale, timeZone, { day: "numeric", month: "short" })}. Check they aren&apos;t in that category.</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
