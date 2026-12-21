import { Check, CircleDashed, Clapperboard, Eye, Image as ImageIcon, Layers, Mic, Radio, Send, Smartphone, Video, type LucideIcon } from "lucide-react";
import type { DealDeliverable } from "@dealdock/core";
import { cx } from "../ui/cx";

/** Drawn covers, never photos: the piece's format on a hue chosen by its deal and its place in it. */
const HUES = [
  ["#FFA24C", "#F0527A", "#9B3FA0"], // sunset
  ["#38BDF8", "#4F46E5", "#312E81"], // sky to indigo
  ["#8A8A93", "#4A4A52", "#2A2A30"], // graphite
  ["#E8B46A", "#B5763F", "#8A4B22"], // tea
  ["#F9A8D4", "#FB7A66", "#E0562F"], // rose to coral
  ["#5B6B82", "#2C3A4E", "#111827"], // slate
  ["#B5B58C", "#7E7C62", "#57534E"], // olive
  ["#5FD0C0", "#16857B", "#0B4F4A"], // teal
] as const;

const ICON: Record<string, LucideIcon> = { reel: Clapperboard, short: Clapperboard, video: Video, story: Smartphone, post: ImageIcon, carousel: Layers, live: Radio, ugc: Video };

export type CoverBadge = "done" | "brand" | "live" | "ready" | "make" | null;

const BADGE: Record<Exclude<CoverBadge, null>, { icon: LucideIcon; box: string }> = {
  done: { icon: Check, box: "bg-[#2E2E36] text-white" },
  live: { icon: Check, box: "bg-[#2E2E36] text-white" },
  brand: { icon: Eye, box: "bg-[#5B4FD6] text-white" },
  ready: { icon: Send, box: "bg-[#2563EB] text-white" },
  make: { icon: CircleDashed, box: "bg-surface text-ink-3 shadow-[0_0_0_2px_var(--dd-surface),inset_0_0_0_1px_var(--dd-border)]" },
};

type Piece = Pick<DealDeliverable, "format" | "label">;

/** Where a deal's hues start: the same deal always gets the same ones, and two deals side by side rarely do. */
function start(seed: string | null | undefined): number {
  let hash = 0;
  for (const char of seed ?? "") hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % HUES.length;
}

/** A piece's icon and hue, for covers of any shape (the Creators pages draw wide ones). */
export function coverArt(item: Piece, index: number, seed?: string | null): { icon: LucideIcon; background: string } {
  const [from, middle, to] = HUES[(index + start(seed)) % HUES.length]!;
  const format = item.format ?? (/\bstor/i.test(item.label) ? "story" : /\breel/i.test(item.label) ? "reel" : /session|event|talk|stage/i.test(item.label) ? "session" : "other");
  return { icon: ICON[format] ?? Mic, background: `linear-gradient(155deg, ${from} 0%, ${middle} 58%, ${to} 100%)` };
}

/**
 * The piece's cover (Deals guide 08): a small phone-shaped frame in its hue with the format's icon, the way the reel or
 * story itself looks. `size` is its width; it is 9:16 unless `height` says otherwise. A corner badge says done, live,
 * ready or with the brand. `title` prints the piece's name across the foot of a large one.
 */
export function CoverTile({ item, index, seed, size = 30, height, badge = null, muted = false, title, corner, className }: {
  item: Piece;
  index: number;
  /** The deal's id, so each deal has its own hues. */
  seed?: string | null;
  size?: number;
  height?: number;
  badge?: CoverBadge;
  muted?: boolean;
  title?: string | null;
  /** A short mark at the top left, such as the round ("v2"). */
  corner?: string | null;
  className?: string;
}) {
  const { icon: Icon, background } = coverArt(item, index, seed);
  const mark = badge ? BADGE[badge] : null;
  const tall = height ?? Math.round((size * 16) / 9);
  const dot = size >= 30 ? 18 : 16;
  return (
    <span aria-hidden className={cx("relative inline-block shrink-0 align-top text-white", muted && "opacity-55", className)} style={{ width: size, height: tall }}>
      <span className="dd-cover absolute inset-0 overflow-hidden" style={{ background, borderRadius: size >= 40 ? 11 : size >= 30 ? 9 : 6 }}>
        <Icon size={Math.round(size * 0.48)} strokeWidth={1.5} className={cx("absolute left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-[0.55]", title ? "top-[40%]" : "top-1/2")} />
        {title && size >= 54 && <span className="absolute inset-x-[9%] bottom-[8%] line-clamp-3 break-words font-extrabold uppercase leading-none tracking-[-0.02em] [text-shadow:0_1px_6px_rgba(0,0,0,0.35)]" style={{ fontSize: Math.max(8.5, size * 0.135) }}>{title}</span>}
        {corner && <span className="absolute left-1.5 top-1.5 flex h-[18px] items-center rounded-md bg-black/55 px-1.5 text-[10.5px] font-bold">{corner}</span>}
      </span>
      {mark && (
        <span className={cx("absolute -bottom-[5px] -right-[6px] flex items-center justify-center rounded-full", badge !== "make" && "shadow-[0_0_0_2px_var(--dd-surface)]", mark.box)} style={{ width: dot, height: dot }}>
          <mark.icon size={10} strokeWidth={2.5} />
        </span>
      )}
    </span>
  );
}
