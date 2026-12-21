"use client";

import { useState } from "react";
import type { Channel, MessageSource } from "@dealdock/core";
import { ChannelMark } from "./channel-mark";
import { cx } from "./cx";

export type AvatarSize = 18 | 20 | 22 | 24 | 26 | 28 | 32 | 36 | 40 | 44 | 48 | 52 | 56 | 64 | 72 | 84 | 88 | 104;
export type AvatarRing = "urgent" | "soon" | "money" | "none";

/** Hue pairs keyed to a handle; v4 draws monograms as a soft tint of the second with its ink, not a saturated gradient. */
const GRADIENTS: Array<[string, string]> = [
  ["#FF9A62", "#FF4E7A"],
  ["#7F8CFF", "#5B4FD6"],
  ["#3CD7A4", "#0F8FD6"],
  ["#FFC145", "#FF6A3D"],
  ["#B58BFF", "#E2489B"],
  ["#2CC8E0", "#4F63E8"],
  ["#FF7FB0", "#FF9248"],
  ["#5BDB8A", "#12936A"],
  ["#F7A35C", "#C2416B"],
  ["#68B5FF", "#2B4FD8"],
];

function hash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return Math.abs(h);
}

/** The hue a handle's monogram is tinted with, for a surface that should match it (a creator's plain cover). */
export const avatarHue = (handle: string): string => GRADIENTS[hash(handle.toLowerCase()) % GRADIENTS.length]![1];

function initials(handle: string, name?: string | null): string {
  const source = (name?.trim() || handle.replace(/^@/, "")).replace(/[._-]+/g, " ").trim();
  // "Kesar & Clay" is KC: a lone symbol isn't a word.
  const words = source.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  const first = words[0]?.charAt(0) ?? "?";
  const second = words.length > 1 ? words[1]!.charAt(0) : "";
  return (first + second).toUpperCase();
}

const RING: Record<Exclude<AvatarRing, "none">, string> = {
  urgent: "var(--dd-danger)",
  soon: "var(--dd-waiting)",
  money: "var(--dd-money)",
};

/**
 * Avatar: the sender's Instagram photo when we have it, otherwise a tinted
 * monogram keyed to the handle (stable across sessions). `ring` draws the
 * story-style ring that marks a conversation waiting on the creator.
 * `channel` puts the channel's mark on the bottom-right corner (then a
 * verified tick belongs beside the name instead). Decorative: the name
 * always sits beside it.
 */
export function Avatar({ handle, name, src, size = 40, ring = "none", verified = false, channel = null, className }: {
  handle: string;
  name?: string | null;
  src?: string | null;
  size?: AvatarSize;
  ring?: AvatarRing;
  verified?: boolean;
  channel?: Channel | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const hue = avatarHue(handle);
  const text = initials(handle, name);
  const ringColor = ring === "none" ? null : RING[ring];
  const badge = Math.max(14, Math.round(size * 0.34));
  return (
    <span aria-hidden className={cx("relative inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      <span
        className="inline-flex h-full w-full select-none items-center justify-center overflow-hidden rounded-full font-semibold"
        style={{
          // A soft tint of the hue with its ink: quiet in lists, still telling people apart, in both themes.
          // 55% hue keeps every hue's initials at 5.8:1 or better on the tint (WCAG AA, even at 9px).
          background: `color-mix(in oklab, ${hue} 15%, var(--dd-surface))`,
          color: `color-mix(in oklab, ${hue} 55%, var(--dd-text-1))`,
          fontSize: Math.max(9, Math.round(size * (text.length > 1 ? 0.36 : 0.42))),
          letterSpacing: "-0.02em",
          boxShadow: ringColor ? `0 0 0 2px var(--dd-surface), 0 0 0 4px ${ringColor}` : `inset 0 0 0 1px color-mix(in oklab, ${hue} 14%, transparent)`,
        }}
      >
        {src && !failed
          // eslint-disable-next-line @next/next/no-img-element -- remote IG avatars; fixed size, lazy, no referrer
          ? <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="h-full w-full object-cover" />
          : text}
      </span>
      {channel
        ? <ChannelMark channel={channel} size={size >= 84 ? 26 : Math.max(16, Math.round(size * 0.4))} className={cx("absolute rounded-[30%] shadow-[0_0_0_2px_var(--dd-surface)]", size >= 84 ? "bottom-0.5 right-0.5" : "-bottom-1 -right-1")} />
        : verified && <VerifiedBadge size={badge} className="absolute -bottom-0.5 -right-0.5" />}
    </span>
  );
}

/** The blue scalloped check, drawn so it never depends on an icon font. */
export function VerifiedBadge({ size = 14, className, title }: { size?: number; className?: string; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path fill="#2E8BFF" stroke="var(--dd-surface)" strokeWidth="1.6" d="M12 1.8l2.4 1.7 2.9-.2 1 2.7 2.4 1.6-.6 2.9 1.2 2.6-1.9 2.2-.1 2.9-2.8.8-1.7 2.4-2.8-.8-2.8.8-1.7-2.4-2.8-.8-.1-2.9L2.7 12.2l1.2-2.6-.6-2.9 2.4-1.6 1-2.7 2.9.2z" />
      <path d="M8 12.3l2.6 2.6L16.2 9.3" fill="none" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const SOURCE_TEXT: Record<MessageSource, string> = { dm: "Direct message", story: "Story reply", reel: "Reel share", ad: "Ad reply", link: "Link in bio" };
export function sourceText(source: MessageSource | null | undefined): string | null {
  return source ? SOURCE_TEXT[source] ?? null : null;
}
