"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CircleCheck, Clock, HandCoins, MessageCircleQuestion, MessageSquareReply, PencilRuler, Unplug, type LucideIcon } from "lucide-react";
import type { DoNext } from "@dealdock/core";
import type { CoverPiece, NextAction, NextWords } from "../../lib/creators";
import { coverArt } from "../deal/cover-tile";
import { Button, buttonClasses, type ButtonSize, type ButtonVariant } from "../ui/button";
import { cx } from "../ui/cx";
import { avatarHue } from "../ui/sender";

/** A card whose title sits inside it, as on Today, Deals and Revenue. */
export function Panel({ id, title, note, action, children, className, tone = "surface" }: { id?: string; title: ReactNode; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; tone?: "surface" | "docky" }) {
  const titleId = id ? `${id}-title` : undefined;
  return (
    <section id={id} aria-labelledby={titleId} className={cx("min-w-0 scroll-mt-20 rounded-card p-4 shadow-card md:p-5", tone === "docky" ? "bg-docky-tint" : "bg-surface", className)}>
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2 id={titleId} className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-[16px] font-semibold leading-6 tracking-[-0.01em] text-ink">
          {title}
          {note && " "}{note && <span className="text-caption font-normal tracking-normal text-ink-3">{note}</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const NEXT_ICON: Record<DoNext["kind"], LucideIcon> = { reconnect: Unplug, reply_closing: Clock, payment_late: HandCoins, work_due: PencilRuler, reply: MessageSquareReply, ask_creator: MessageCircleQuestion, nothing: CircleCheck };

/** What kind of thing it is, before the words: amber when it's late or broken. */
export function NextIcon({ kind, late, size = 34 }: { kind: DoNext["kind"]; late: boolean; size?: number }) {
  const Icon = NEXT_ICON[kind];
  return (
    <span aria-hidden style={{ width: size, height: size }} className={cx("flex shrink-0 items-center justify-center rounded-lg", late ? "bg-waiting-tint text-waiting" : "bg-inset text-ink-2")}>
      <Icon size={Math.round(size * 0.48)} />
    </span>
  );
}

/** The one action on a "Do next": a link to the place, or the message sheet. */
export function NextButton({ action, words, onSheet, variant = "secondary", size = "sm", className }: { action: NextAction; words: Pick<NextWords, "title">; onSheet: (sheet: "ask" | "reconnect") => void; variant?: ButtonVariant; size?: ButtonSize; className?: string }) {
  const name = `${action.label}: ${words.title}`;
  return "href" in action
    ? <Link href={action.href} aria-label={name} className={buttonClasses({ variant, size, className })}>{action.label}</Link>
    : <Button variant={variant} size={size} aria-label={name} className={className} onClick={() => onSheet(action.sheet)}>{action.label}</Button>;
}

/** Six months as small bars: this one green when money arrived, the rest grey. */
export function MiniBars({ months, label, className }: { months: ReadonlyArray<{ month: string; minor: number }>; label: string; className?: string }) {
  const max = Math.max(1, ...months.map((item) => item.minor));
  return (
    <span role="img" aria-label={label} className={cx("flex h-9 items-end gap-[3px]", className)}>
      {months.map((item, index) => (
        <span key={item.month} className={cx("w-2 rounded-[3px]", index === months.length - 1 && item.minor > 0 ? "bg-recovered" : "bg-chart-muted")} style={{ height: `${Math.max(8, (item.minor / max) * 100)}%` }} />
      ))}
    </span>
  );
}

/** The month against its goal, as a ring with the share inside. `dark` sits on the money card. */
export function GoalRing({ pct, size, dark = false, label }: { pct: number; size: number; dark?: boolean; label: string }) {
  const stroke = Math.max(5, Math.round(size * 0.1));
  const radius = (size - stroke) / 2;
  const around = 2 * Math.PI * radius;
  return (
    <span role="img" aria-label={label} className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg aria-hidden width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className={dark ? "stroke-on-hero/12" : "stroke-inset"} />
        {pct > 0 && <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={around} strokeDashoffset={around * (1 - Math.min(100, pct) / 100)} className={dark ? "stroke-hero-money" : "stroke-recovered"} />}
      </svg>
      <span aria-hidden className={cx("absolute font-semibold tabular-nums tracking-[-0.02em]", dark ? "text-on-hero" : "text-ink")} style={{ fontSize: Math.round(size * 0.2) }}>{pct}%</span>
    </span>
  );
}

/** One drawn cover: the piece's format on its hue, with light from the top left. Never a photo. */
export function CoverArt({ piece, index, iconSize = 44, className, children }: { piece: Pick<CoverPiece, "label" | "format">; index: number; iconSize?: number; className?: string; children?: ReactNode }) {
  const { icon: Icon, background } = coverArt(piece, index);
  return (
    <span
      className={cx("relative flex min-w-0 items-center justify-center overflow-hidden text-white", className)}
      style={{ backgroundImage: `radial-gradient(120% 90% at 18% 0%, rgb(255 255 255 / .34), transparent 55%), linear-gradient(180deg, transparent 48%, rgb(0 0 0 / .38)), ${background}` }}
    >
      <Icon aria-hidden size={iconSize} strokeWidth={1.5} className="opacity-45" />
      {children}
    </span>
  );
}

/**
 * The band across the top of a creator's page: their pieces, or a tint of
 * their colour where there are none. Decorative; grey while Instagram is
 * disconnected.
 */
export function CoverBand({ handle, pieces, muted = false, count = 7, phoneCount = 4, className }: { handle: string; pieces: readonly CoverPiece[]; muted?: boolean; count?: number; phoneCount?: number; className?: string }) {
  const hue = avatarHue(handle);
  const tint = `linear-gradient(120deg, color-mix(in oklab, ${hue} 30%, var(--dd-surface)), color-mix(in oklab, ${hue} 12%, var(--dd-surface)))`;
  const shown = pieces.slice(0, count);
  return (
    <span aria-hidden className={cx("flex gap-[2px] overflow-hidden", muted && "opacity-60 grayscale", className)} style={shown.length ? undefined : { backgroundImage: tint }}>
      {shown.map((piece, index) => <CoverArt key={piece.key} piece={piece} index={index} className={cx("h-full flex-1", index >= phoneCount && "max-md:hidden")} />)}
      {shown.length > 0 && shown.length < count && <span className={cx("h-full", shown.length >= phoneCount && "max-md:hidden")} style={{ flexGrow: count - shown.length, flexBasis: 0, backgroundImage: tint }} />}
    </span>
  );
}
