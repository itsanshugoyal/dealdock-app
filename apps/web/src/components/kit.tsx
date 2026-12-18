"use client";

import Link from "next/link";
import { memo, useEffect, useId, useMemo, useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import { pipelineStage, VOICE_CLIP_LIMITS, type ClassificationLabel } from "@dealdock/core";
import { ArrowRight, AudioLines, CheckCheck, ChevronRight, Clock, Handshake, Hourglass, Mic, Pause, PenLine, Play, ShieldAlert, Volume2 } from "lucide-react";
import { atHandle, byValueDesc, clockDuration, displayName, followUpDue, pluralize, relativeAge, replyWindowInfo, textLang, valueBreakdown } from "../lib/format";
import { useMediaQuery, useReducedMotion } from "../lib/keyboard";
import { errorMessage } from "../lib/snapshot";
import { appStore, useMoneyContext, type DemoThread } from "../lib/use-demo";
import { StageChip } from "./pipeline";
import { Button } from "./ui/button";
import { Docky } from "./docky";
import { cx } from "./ui/cx";
import { LABEL_META_FALLBACK, labelMeta } from "./ui/label-chip";
import { MoneyValue } from "./ui/money-value";
import { Avatar, VerifiedBadge, type AvatarRing } from "./ui/sender";
import { toast } from "./ui/toast";

/* ── Brand ─────────────────────────────────────────────────────────────── */

/** The D mark from dealdock.io (site repo public/brand/d-mark.svg), in its 537×408 space. */
const D_MARK = "M238 167L233 165L108 165L98 169L92 174L86 184L76 209L73 213L70 222L57 249L55 256L43 281L40 290L36 297L33 306L28 315L20 336L15 345L4 371L2 378L2 384L4 392L9 399L18 404L124 404L133 400L139 394L207 258L207 256L211 250L211 248L242 188L243 174ZM123 14L114 28L114 30L90 80L87 89L73 117L72 124L73 128L78 132L344 132L345 133L351 133L371 141L389 157L400 176L405 194L404 219L398 238L385 258L367 273L359 277L344 281L239 281L231 283L221 288L211 298L168 385L160 404L353 404L354 403L363 403L364 402L376 401L401 394L426 383L454 365L473 348L488 331L502 311L517 282L518 277L520 274L526 255L531 232L532 214L533 213L533 181L532 180L532 171L531 170L529 153L518 117L500 84L488 68L470 49L452 35L426 20L403 11L371 4L362 4L361 3L143 3L132 7Z";

/**
 * The DealDock D mark, the same one as dealdock.io. `mark` (default) is the
 * orange D on its own, `size` wide, for beside the wordmark. `tile` is the
 * white D on the orange tile (the app icon), `size` square, for a logo that
 * stands alone.
 */
export function Logo({ size = 28, variant = "mark", className }: { size?: number; variant?: "mark" | "tile"; className?: string }) {
  // Unique per instance: several marks can share a page, and ids must not collide.
  const gradient = `dd-logo-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  if (variant === "tile") {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={className}>
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FFA233" />
            <stop offset="0.55" stopColor="#FF7414" />
            <stop offset="1" stopColor="#F2500A" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="8" fill={`url(#${gradient})`} />
        <svg x="6.5" y="8.8" width="19" height="14.4" viewBox="0 0 537 408"><path d={D_MARK} fill="#fff" fillRule="evenodd" /></svg>
      </svg>
    );
  }
  return (
    <svg width={size} height={Math.round((size * 408) / 537)} viewBox="0 0 537 408" aria-hidden className={className}>
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFAA32" />
          <stop offset="0.52" stopColor="#FF790F" />
          <stop offset="1" stopColor="#F45B0B" />
        </linearGradient>
      </defs>
      <path d={D_MARK} fill={`url(#${gradient})`} fillRule="evenodd" />
    </svg>
  );
}

/* ── Layout pieces ─────────────────────────────────────────────────────── */

/**
 * The page title, iOS large-title style on phones and a quiet header on desktop.
 * `eyebrow` sits above the title (a date, an account); `accessory` on the right.
 */
export function LargeTitle({ title, eyebrow, subtitle, accessory, nav, as: Tag = "h1", className }: {
  title: ReactNode;
  eyebrow?: ReactNode;
  subtitle?: ReactNode;
  accessory?: ReactNode;
  /** Section tabs above the title, such as Studio's Voice · Offers · About you. */
  nav?: ReactNode;
  as?: "h1" | "h2";
  className?: string;
}) {
  return (
    <header className={cx("px-4 pb-5 md:px-8 md:pb-7", nav ? "pt-2 md:pt-4" : "pt-5 md:pt-9", className)}>
      {nav && <div className="mb-5 md:mb-7">{nav}</div>}
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-label font-medium text-ink-3">{eyebrow}</p>}
          <Tag className="break-words text-display-xl text-ink">{title}</Tag>
        </div>
        {accessory && <div className="flex shrink-0 items-center gap-2">{accessory}</div>}
      </div>
      {subtitle && <p className="mt-2 max-w-[62ch] text-body leading-relaxed text-ink-2">{subtitle}</p>}
    </header>
  );
}

/**
 * An inset grouped card (the platform's list group) under a heading. `id`
 * names the section, so /page#id links land on it. `bare` keeps the heading
 * but drops the card, for a list of separate cards.
 */
export function Group({ title, description, action, children, className, padded = false, bare = false, id }: {
  title?: ReactNode;
  /** One quiet line under the heading. */
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
  bare?: boolean;
  id?: string;
}) {
  const titleId = title && id ? `${id}-title` : undefined;
  return (
    <section id={id} aria-labelledby={titleId} className={cx("min-w-0 scroll-mt-6", className)}>
      {(title || action) && (
        <div className={cx("mb-2 flex justify-between gap-3 px-1", description ? "items-end" : "items-baseline")}>
          {title && (
            <div className="min-w-0">
              <h2 id={titleId} className="text-heading text-ink">{title}</h2>
              {description && <p className="mt-0.5 text-caption text-ink-3">{description}</p>}
            </div>
          )}
          {action}
        </div>
      )}
      {bare ? children : <div className={cx("overflow-hidden rounded-card bg-surface shadow-card", padded && "p-4 md:p-5")}>{children}</div>}
    </section>
  );
}

/** A "See all" style link for group headers. */
export function GroupLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="dd-press inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full text-label font-semibold text-brand hover:text-brand-strong">
      {children}
      <ChevronRight aria-hidden size={16} />
    </Link>
  );
}

/**
 * One number on a dashboard (Today, All creators): a label, the value, one
 * quiet line and an optional visual (a ring, a strip). A link when `href`
 * is set; then the whole tile opens it.
 */
export function MetricTile({ label, value, sub, visual, footer, href, id, className }: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  visual?: ReactNode;
  footer?: ReactNode;
  href?: string;
  id?: string;
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p id={id ? `${id}-label` : undefined} className="text-label font-semibold text-ink-3">{label}</p>
          <div className="mt-1.5 text-money-lg text-ink">{value}</div>
          {sub && <p className="mt-1 text-caption text-ink-2">{sub}</p>}
        </div>
        {visual && <div className="shrink-0">{visual}</div>}
      </div>
      {footer && <div className="mt-auto pt-4">{footer}</div>}
    </>
  );
  const shell = cx("flex min-w-0 flex-col rounded-card bg-surface p-4 shadow-card md:p-5", className);
  return href
    ? <Link href={href} id={id} className={cx(shell, "dd-press hover:bg-[color-mix(in_oklab,var(--dd-surface)_94%,var(--dd-ink))] focus-visible:outline-2 focus-visible:outline-info")}>{body}</Link>
    : <section id={id} aria-labelledby={id ? `${id}-label` : undefined} className={shell}>{body}</section>;
}

/**
 * The dark hero card (Today, Revenue, Your voice, sign-in, the roster total):
 * the same near-black in both themes, with an emerald glow in the top corner
 * for money; `glow="brand"` makes it orange for heroes that aren't money (Your
 * voice, sign-in); `cool` adds a blue one at the bottom left. Inside it use the hero
 * tokens: text-on-hero (with an opacity for captions), text-hero-money, and
 * buttonClasses "hero" and "on-hero".
 */
export function HeroCard({ as: Tag = "section", glow = "money", cool = false, glowSize = "md", flat = false, className, children, ...rest }: Omit<HTMLAttributes<HTMLElement>, "children"> & {
  as?: "section" | "div";
  glow?: "money" | "brand" | "none";
  /** A second, blue glow at the bottom left. */
  cool?: boolean;
  /** "lg" for a full-height panel (sign-in). */
  glowSize?: "md" | "lg";
  /** No corners, shadow or ring: a band inside another card, a page panel or a tile. */
  flat?: boolean;
  children: ReactNode;
}) {
  const large = glowSize === "lg";
  return (
    // `isolate` keeps the glows (z-index -10) above the card's own background and under every child.
    <Tag className={cx("relative isolate overflow-hidden bg-hero text-on-hero", !flat && "rounded-card shadow-raised ring-1 ring-on-hero/[0.08]", className)} {...rest}>
      {glow !== "none" && <span aria-hidden className={cx(glow === "brand" ? "dd-hero-glow-brand" : "dd-hero-glow", "pointer-events-none absolute -z-10 rounded-full", large ? "-right-32 -top-32 h-[420px] w-[420px]" : "-right-24 -top-28 h-72 w-72")} />}
      {cool && <span aria-hidden className={cx("dd-hero-glow-cool pointer-events-none absolute -z-10 rounded-full", large ? "-bottom-40 -left-24 h-[360px] w-[360px]" : "-bottom-32 -left-20 h-64 w-64")} />}
      {children}
    </Tag>
  );
}

/* ── Conversation row: the most-seen component in the app ─────────────── */

export function urgencyRing(thread: DemoThread, now: number): AvatarRing {
  if (thread.routedTo === "review_queue") return "none";
  if (!thread.unreplied || thread.state !== "open") return "none";
  const info = replyWindowInfo(thread.replyWindow, now, "row");
  if (info.visible && !info.closed && (info.tone === "danger" || info.tone === "strong")) return "urgent";
  return "none";
}

/**
 * One conversation, messaging-app anatomy with money where the time usually
 * sits. Three lines, one job each: who (avatar with its channel's mark, name,
 * verified tick, value), what they said (an email's subject first, a DM's
 * message), and where it stands (label, state, the reply window, and the
 * creator on agency views). An urgent row carries a red bar on its left edge.
 * Memoised: long lists re-render a row only when its own props change.
 */
export const ConversationRow = memo(function ConversationRow({ thread, href, now, selected = false, onSelect, className, showValue = true, creator = null, deal = null, dealLate = false }: {
  thread: DemoThread;
  href: string;
  now: number;
  selected?: boolean;
  onSelect?: () => void;
  className?: string;
  showValue?: boolean;
  /** Agency views: which creator's inbox this conversation is in. */
  creator?: string | null;
  /** Deals workspace: what's due on this conversation's deal ("Reel due Fri", "2/4 delivered"). */
  deal?: string | null;
  dealLate?: boolean;
}) {
  const { timezone, locale } = useMoneyContext();
  const window = replyWindowInfo(thread.replyWindow, now, "row");
  const name = displayName(thread.participant, thread.handle);
  const unread = thread.unreplied && thread.state === "open" && thread.routedTo === "inbox";
  const review = thread.routedTo === "review_queue";
  // A message that looks like a scam never shows money.
  const hasValue = showValue && thread.estValueMaxMinor !== null && !review && !thread.scamReason;
  const preview = thread.hasAudio && !thread.preview
    ? null
    : thread.preview;
  const email = thread.channel === "email";
  const urgent = urgencyRing(thread, now) === "urgent";
  return (
    <Link
      href={href}
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
      data-thread-row={thread.id}
      data-channel={thread.channel ?? "instagram"}
      className={cx(
        "dd-row-press group relative flex min-w-0 items-start gap-3 px-4 py-3 outline-none md:px-4",
        selected ? "bg-inset" : "hover:bg-[color-mix(in_oklab,var(--dd-inset)_60%,transparent)]",
        "focus-visible:bg-inset focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus",
        className,
      )}
    >
      {urgent && <span aria-hidden className="absolute inset-y-2.5 left-0 w-[3px] rounded-r-full bg-danger" />}
      <Avatar handle={thread.handle} name={thread.participant.name} src={thread.participant.avatarUrl} size={44} channel={thread.channel} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <p className={cx("flex min-w-0 flex-1 items-center gap-1 text-[15px] leading-5 tracking-[-0.01em] text-ink", unread ? "font-semibold" : "font-medium")}>
            <bdi className="truncate">{name}</bdi>
            {thread.participant.verified && <VerifiedBadge size={14} title="Verified" className="shrink-0" />}
            <span className="sr-only">, {atHandle(thread.handle)}, {email ? "email" : "Instagram"}</span>
          </p>
          {thread.scamReason
            ? <Tag tone="danger" icon={<ShieldAlert aria-hidden size={12} />}>Possible scam</Tag>
            : hasValue
              ? <MoneyValue minor={thread.estValueMinMinor ?? thread.estValueMaxMinor!} maxMinor={thread.estValueMaxMinor} kind="estimate" estimatePrefix={false} className="shrink-0 text-[14px] font-semibold text-ink" />
              : <span className="shrink-0 text-caption text-ink-3">{relativeAge(thread.lastMessageAt, now, locale, timezone)}</span>}
        </div>
        {/* An email reads like email (its subject first), a DM like chat. */}
        <p lang={textLang(preview)} className={cx("mt-0.5 line-clamp-1 text-[14px] leading-5", unread ? "text-ink-2" : "text-ink-3")}>
          {email && thread.subject && <><bdi className={cx("text-ink", unread ? "font-semibold" : "font-medium")}>{thread.subject}</bdi><span className="text-ink-3"> · </span></>}
          {thread.hasAudio && !preview
            ? <span className="inline-flex items-center gap-1"><Mic aria-hidden size={14} />Voice note</span>
            : <>{thread.previewOutbound && <span className="text-ink-3">You: </span>}<bdi>{preview}</bdi></>}
        </p>
        {/* Icons and spacing separate the facts, so the line fits a desk pane without wrapping. */}
        <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-caption">
          {thread.topLabel && <LabelDot label={thread.topLabel} />}
          {/* Coaching and course rows show where the person stands (lead → qualified → booked → paid). */}
          {!review && pipelineStage(thread) && <StageChip stage={pipelineStage(thread)!} />}
          <RowState thread={thread} window={window} />
          {deal && <span className={cx("inline-flex min-w-0 items-center gap-1", dealLate ? "font-semibold text-waiting" : "text-ink-2")}><Handshake aria-hidden size={13} className="shrink-0" /><span className="truncate">{deal}</span></span>}
          {creator && <span className="ml-auto inline-flex min-w-0 max-w-full items-center gap-1 text-ink-3"><Avatar handle={creator} size={20} /><span className="truncate">@{creator}</span></span>}
        </div>
      </div>
    </Link>
  );
});

/** Label as a coloured dot and word ("● Brand deal"). Colour is never the only carrier. */
export function LabelDot({ label, className }: { label: ClassificationLabel; className?: string }) {
  const meta = labelMeta(label);
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5 font-medium text-ink-2", className)}>
      <span aria-hidden className={cx("h-1.5 w-1.5 rounded-full", meta.dot)} />
      {meta.text}
    </span>
  );
}

function RowState({ thread, window }: { thread: DemoThread; window: ReturnType<typeof replyWindowInfo> }) {
  const items: ReactNode[] = [];
  if (thread.routedTo === "review_queue") items.push(<span key="check" className="font-medium text-review">Check this</span>);
  if (thread.hasDealSignal) items.push(<span key="signal" className="inline-flex items-center gap-1 font-medium text-recovered"><CheckCheck aria-hidden size={13} />Looks closed</span>);
  if (followUpDue(thread)) items.push(<span key="nudge" className="inline-flex items-center gap-1 font-medium text-waiting"><Hourglass aria-hidden size={12} />Follow-up due</span>);
  else if (thread.state === "waiting") items.push(<span key="waiting" className="text-ink-3">Waiting on them</span>);
  if (thread.draftReady && thread.state === "open") items.push(<span key="draft" className="inline-flex items-center gap-1 font-semibold text-brand"><PenLine aria-hidden size={12} />Draft ready</span>);
  if (window.visible && !window.closed && thread.unreplied) {
    items.push(
      <span key="window" className={cx("inline-flex items-center gap-1 font-semibold", window.tone === "danger" ? "text-danger" : window.tone === "strong" ? "text-danger" : "text-ink-3")}>
        <Clock aria-hidden size={12} />{window.text}
      </span>,
    );
  } else if (window.closed && thread.unreplied) {
    items.push(<span key="closed" className="text-ink-3">Reply in Instagram</span>);
  }
  return <>{items.map((item, index) => <span key={index} className="flex items-center whitespace-nowrap">{item}</span>)}</>;
}

/* ── Money on the table ────────────────────────────────────────────────── */

/** One segment per conversation, sized by its estimate: where the money in the inbox is. */
export function ValueStrip({ threads, onPick, className, height = 12 }: {
  threads: DemoThread[];
  onPick?: (thread: DemoThread) => void;
  className?: string;
  height?: number;
}) {
  const items = threads.filter((thread) => (thread.estValueMaxMinor ?? 0) > 0).sort(byValueDesc);
  const total = items.reduce((sum, thread) => sum + (thread.estValueMaxMinor ?? 0), 0);
  if (!total) return <div className={cx("rounded-full bg-inset", className)} style={{ height }} />;
  return (
    <div className={cx("flex w-full gap-[3px]", className)} style={{ height }} role="img" aria-label={`${items.length} conversations with an estimated value, largest first`}>
      {items.map((thread) => {
        const share = (thread.estValueMaxMinor ?? 0) / total;
        return (
          // A pointer shortcut only: the same conversations are listed (and keyboard-reachable) right below.
          <span
            key={thread.id}
            onClick={onPick ? () => onPick(thread) : undefined}
            title={atHandle(thread.handle)}
            className={cx("h-full min-w-[6px] rounded-full transition-[filter,transform] duration-150", onPick && "cursor-pointer hover:brightness-110 active:scale-y-90")}
            style={{ flexGrow: share, flexBasis: 0, background: labelMeta(thread.topLabel).fill }}
          />
        );
      })}
    </div>
  );
}

/**
 * Today's "In your DMs": what kind of conversations the money sits in, as a stacked bar with a
 * legend that names each part, its lower estimate and its count (valueBreakdown in lib/format).
 */
export function ValueBreakdown({ threads, className }: { threads: readonly DemoThread[]; className?: string }) {
  const rows = valueBreakdown(threads);
  const total = rows.reduce((sum, row) => sum + row.minor, 0);
  if (!total) return null;
  const fill = (label: (typeof rows)[number]["label"]) => (label ? labelMeta(label) : LABEL_META_FALLBACK).fill;
  return (
    <div className={cx("flex flex-col gap-2.5", className)}>
      <div aria-hidden className="flex h-2 w-full gap-[3px]">
        {rows.map((row) => <span key={row.text} className="h-full min-w-[6px] rounded-full" style={{ flexGrow: row.minor / total, flexBasis: 0, background: fill(row.label) }} />)}
      </div>
      <ul className="flex flex-col gap-1 text-caption">
        {rows.map((row) => (
          <li key={row.text} className="flex items-center gap-2">
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: fill(row.label) }} />
            <span className="min-w-0 flex-1 truncate text-ink-2">{row.text}<span className="text-ink-3"> · {row.count}<span className="sr-only"> {pluralize(row.count, "conversation")}</span></span></span>
            <MoneyValue minor={row.minor} mode="compact" kind="neutral" className="font-semibold text-ink" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Voice note ────────────────────────────────────────────────────────── */

function bars(seed: string, count: number): number[] {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return Array.from({ length: count }, (_, i) => {
    h = (h * 1103515245 + 12345) >>> 0;
    const envelope = 0.45 + 0.55 * Math.sin((Math.PI * (i + 0.5)) / count);
    return Math.max(0.16, ((h % 1000) / 1000) * envelope);
  });
}

/** Voice-note player: real <audio> when a URL exists, otherwise a still waveform with its length. */
export function VoiceNote({ id, url, durationMs, tone = "in", className }: {
  id: string;
  url: string | null;
  durationMs: number | null;
  tone?: "in" | "out";
  className?: string;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const shape = useMemo(() => bars(id, 34), [id]);
  useEffect(() => {
    const node = audio.current;
    if (!node) return;
    const tick = () => setProgress(node.duration ? node.currentTime / node.duration : 0);
    const end = () => { setPlaying(false); setProgress(0); };
    node.addEventListener("timeupdate", tick);
    node.addEventListener("ended", end);
    return () => { node.removeEventListener("timeupdate", tick); node.removeEventListener("ended", end); };
  }, [url]);
  const toggle = () => {
    const node = audio.current;
    if (!node) return;
    if (playing) { node.pause(); setPlaying(false); } else { void node.play().then(() => setPlaying(true)).catch(() => setPlaying(false)); }
  };
  const out = tone === "out";
  return (
    <div className={cx("flex items-center gap-3", className)}>
      {url && <audio ref={audio} src={url} preload="none" />}
      <button
        type="button"
        onClick={toggle}
        disabled={!url}
        aria-label={playing ? "Pause voice note" : `Play voice note, ${clockDuration(durationMs)}`}
        className={cx("dd-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full disabled:opacity-50", out ? "bg-on-primary text-primary" : "bg-ink text-on-primary")}
      >
        {playing ? <Pause aria-hidden size={16} fill="currentColor" /> : <Play aria-hidden size={16} fill="currentColor" className="ml-0.5" />}
      </button>
      <div aria-hidden className="flex h-8 min-w-0 flex-1 items-center gap-[2px]">
        {shape.map((value, index) => (
          <span
            key={index}
            className="w-[3px] shrink-0 rounded-full transition-colors"
            style={{
              height: `${Math.round(value * 100)}%`,
              background: index / shape.length <= progress && playing
                ? (out ? "var(--dd-on-ink)" : "var(--dd-brand)")
                : (out ? "color-mix(in oklab, var(--dd-on-ink) 45%, transparent)" : "var(--dd-chart-muted)"),
            }}
          />
        ))}
      </div>
      <span className={cx("shrink-0 text-caption tabular-nums", out ? "text-on-primary/70" : "text-ink-3")}>{clockDuration(durationMs)}</span>
    </div>
  );
}

/**
 * Plays `text` in the creator's speaking voice (the first characters a preview
 * allows); pressing again stops it. Leaving the screen stops playback, even a
 * preview that is still loading.
 */
export function ListenButton({ text, igAccountId, label = "Listen", className }: { text: string; igAccountId?: string; label?: string; className?: string }) {
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  const audio = useRef<HTMLAudioElement | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      audio.current?.pause();
      audio.current = null;
    };
  }, []);
  const play = async () => {
    if (state === "playing") { audio.current?.pause(); setState("idle"); return; }
    const clip = text.trim().slice(0, VOICE_CLIP_LIMITS.previewMaxChars);
    if (!clip) return;
    setState("loading");
    try {
      const preview = await appStore.previewSpeaking(clip, igAccountId);
      if (!mounted.current) return;
      audio.current?.pause();
      const player = new Audio(preview.url);
      audio.current = player;
      player.onended = () => setState("idle");
      await player.play();
      if (mounted.current) setState("playing");
    } catch (failure) {
      if (!mounted.current) return;
      setState("idle");
      toast(errorMessage(failure, "Couldn't play a preview right now."), { tone: "error" });
    }
  };
  return (
    <Button size="sm" variant="secondary" icon={state === "playing" ? Pause : Volume2} loading={state === "loading"} loadingLabel="Loading…" className={className} onClick={() => void play()}>
      {state === "playing" ? "Stop" : label}
    </Button>
  );
}

/* ── Slide to send: the human approval gate, made physical ─────────────── */

/**
 * On touch screens the creator slides a knob across the track to approve a
 * send (the gesture India already trusts from UPI apps). With a mouse or
 * keyboard it is a plain "Approve & send" button with ⌘↵. Either way the
 * accessible name is "Approve & send" and `onConfirm` runs exactly once.
 * The composer swaps it for the sending banner, so a fresh one mounts for the next send.
 */
export function SlideToSend({ onConfirm, disabled = false, label = "Slide to send", action = "Approve & send", recipient, className }: {
  onConfirm: () => void;
  disabled?: boolean;
  label?: string;
  /** The button's words and accessible name ("Approve & send email" for email). */
  action?: string;
  /** Who it goes to, as people read it: "@handle" or an email address. */
  recipient: string;
  className?: string;
}) {
  const coarsePointer = useMediaQuery("(pointer: coarse)");
  const narrow = useMediaQuery("(max-width: 1023.98px)");
  const [touch, setTouch] = useState(false);
  useEffect(() => { setTouch(typeof navigator !== "undefined" && navigator.maxTouchPoints > 0); }, []);
  const coarse = coarsePointer || (touch && narrow);
  const reduced = useReducedMotion();
  const track = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [max, setMax] = useState(1);
  const drag = useRef<{ start: number; from: number } | null>(null);
  const [done, setDone] = useState(false);
  const hintId = useId();
  const nudge = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (nudge.current) clearTimeout(nudge.current); }, []);

  useEffect(() => {
    const node = track.current;
    if (!node) return;
    const measure = () => setMax(Math.max(1, node.clientWidth - 60));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [coarse]);

  if (!coarse) {
    return (
      <Button
        variant="primary"
        disabled={disabled}
        kbd="mod+enter"
        aria-keyshortcuts="Meta+Enter Control+Enter"
        onClick={onConfirm}
        iconRight={ArrowRight}
        className={className}
      >
        {action}
      </Button>
    );
  }

  const finish = () => {
    if (x >= max * 0.86) {
      setX(max);
      setDone(true);
      if (navigator.vibrate) navigator.vibrate(12);
      onConfirm();
    } else if (x < 4 && !disabled && !reduced) {
      // A tap, not a slide: nudge the arrow so it's clear it moves.
      setX(Math.min(40, max * 0.2));
      if (nudge.current) clearTimeout(nudge.current);
      nudge.current = setTimeout(() => setX(0), 240);
    } else {
      setX(0);
    }
    drag.current = null;
  };
  const progress = Math.min(1, x / max);
  return (
    <>
    <span id={hintId} className="sr-only">Sends your reply to {recipient}. You get a few seconds to undo.</span>
    <div
      ref={track}
      className={cx("dd-slide-track", disabled && "opacity-45", className)}
      onPointerMove={(event) => {
        if (!drag.current || disabled) return;
        setX(Math.max(0, Math.min(max, drag.current.from + event.clientX - drag.current.start)));
      }}
      onPointerUp={finish}
      onPointerCancel={() => { drag.current = null; setX(0); }}
    >
      <span className="dd-slide-fill" style={{ width: x + 60, opacity: progress, transition: drag.current ? "none" : reduced ? "none" : "width 260ms var(--ease-dd-out), opacity 260ms" }} />
      {/* Two lines so a long handle truncates instead of running off the track. */}
      <span aria-hidden className="pointer-events-none absolute inset-0 flex min-w-0 flex-col items-center justify-center pl-16 pr-6 text-center" style={{ opacity: done ? 1 : 1 - progress * 1.4 }}>
        {done ? <span className="text-[16px] font-semibold tracking-[-0.01em] text-on-brand">Sending…</span> : (
          <>
            <span className="dd-slide-hint text-[16px] font-semibold leading-5 tracking-[-0.01em]">{label}</span>
            <span className="max-w-full truncate text-[12px] font-medium leading-4 text-on-primary/60">to {recipient}</span>
          </>
        )}
      </span>
      <button
        type="button"
        aria-label={action}
        aria-describedby={hintId}
        disabled={disabled}
        className="dd-slide-knob"
        style={{ transform: `translateX(${x}px)`, transition: drag.current ? "none" : reduced ? "none" : "transform 300ms var(--ease-dd-spring)" }}
        onPointerDown={(event) => {
          if (disabled) return;
          (event.currentTarget.parentElement as HTMLElement).setPointerCapture(event.pointerId);
          drag.current = { start: event.clientX, from: x };
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setDone(true); onConfirm(); }
        }}
        onClick={(event) => { if (event.detail === 0) { setDone(true); onConfirm(); } }}
      >
        {done ? <CheckCheck aria-hidden size={22} /> : <ArrowRight aria-hidden size={22} strokeWidth={2.25} />}
      </button>
    </div>
    </>
  );
}

/* ── Small pieces ──────────────────────────────────────────────────────── */

/** The scam warning on a message that asks the creator to pay, log in or open a locked file (checkScam in @dealdock/core). */
export function ScamWarning({ reason, className }: { reason: string; className?: string }) {
  return (
    <p role="note" className={cx("flex items-start gap-2.5 rounded-2xl bg-danger-tint px-3.5 py-2.5 text-[14px] leading-5 text-ink", className)}>
      <Docky mood="focused" size={28} variant="head" className="-mt-0.5 shrink-0" />
      <span><b className="font-semibold text-danger">Possible scam</b> — {reason} Don&apos;t pay, share logins or open files they send.</span>
    </p>
  );
}

/** "In your voice" provenance line for drafts — a waveform glyph, never a sparkle. */
export function VoiceProvenance({ matchPct, className }: { matchPct?: number | null; className?: string }) {
  return (
    <span title={typeof matchPct === "number" ? `${Math.round(matchPct)}% of this creator's sent drafts needed light edits or none. This is not a score for the current reply.` : undefined} className={cx("inline-flex items-center gap-1.5 text-caption font-medium text-ink-3", className)}>
      <AudioLines aria-hidden size={14} className="text-brand" />
      In your voice
    </span>
  );
}

/** A stat with a label underneath, for metric strips. */
export function Stat({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx("min-w-0", className)}>
      <div className="truncate text-[20px] font-semibold leading-7 tracking-[-0.02em] text-ink tabular-nums">{children}</div>
      <div className="text-caption leading-4 text-ink-3">{label}</div>
    </div>
  );
}

/** Pill used for small state tags ("Draft ready", "Follow-up due"). */
export function Tag({ tone = "neutral", icon, children, className }: { tone?: "neutral" | "money" | "danger" | "waiting" | "review" | "info"; icon?: ReactNode; children: ReactNode; className?: string }) {
  const tones = {
    neutral: "bg-inset text-ink-2",
    money: "bg-money-tint text-recovered",
    danger: "bg-danger-tint text-danger",
    waiting: "bg-waiting-tint text-waiting",
    review: "bg-review-tint text-review",
    info: "bg-info-tint text-info",
  } as const;
  return <span className={cx("inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-caption font-semibold", tones[tone], className)}>{icon}{children}</span>;
}
