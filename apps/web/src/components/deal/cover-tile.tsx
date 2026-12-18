import { Check, Clapperboard, Eye, Image as ImageIcon, Layers, Mic, Radio, Send, Smartphone, Video, type LucideIcon } from "lucide-react";
import type { DealDeliverable } from "@dealdock/core";
import { cx } from "../ui/cx";

/** Drawn covers, never photos: the piece's format on a hue chosen by its place in the deal. */
const HUES = [
  ["#f97316", "#be123c"], // orange to crimson
  ["#3b82f6", "#4338ca"], // blue to indigo
  ["#64748b", "#1e293b"], // slate
  ["#14b8a6", "#0f766e"], // teal
  ["#a855f7", "#6d28d9"], // violet
] as const;

const ICON: Record<string, LucideIcon> = { reel: Clapperboard, short: Clapperboard, video: Video, story: Smartphone, post: ImageIcon, carousel: Layers, live: Radio, ugc: Video };

export type CoverBadge = "done" | "brand" | "live" | "ready" | null;

const BADGE: Record<Exclude<CoverBadge, null>, { icon: LucideIcon; box: string }> = {
  done: { icon: Check, box: "bg-primary text-on-primary" },
  live: { icon: Check, box: "bg-primary text-on-primary" },
  brand: { icon: Eye, box: "bg-review text-white" },
  ready: { icon: Send, box: "bg-info text-white" },
};

/** The piece's cover: a rounded tile in its hue with the format's icon; a corner badge says done, live or with the brand. */
export function CoverTile({ item, index, size = 40, badge = null, muted = false, className }: { item: Pick<DealDeliverable, "format" | "label">; index: number; size?: 28 | 36 | 40 | 56 | 72; badge?: CoverBadge; muted?: boolean; className?: string }) {
  const [from, to] = HUES[index % HUES.length]!;
  const format = item.format ?? (/\bstor/i.test(item.label) ? "story" : /\breel/i.test(item.label) ? "reel" : /session|event|talk|stage/i.test(item.label) ? "session" : "other");
  const Icon = ICON[format] ?? Mic;
  const mark = badge ? BADGE[badge] : null;
  return (
    <span aria-hidden className={cx("relative inline-flex shrink-0 items-center justify-center rounded-[28%] text-white", muted && "opacity-45", className)} style={{ width: size, height: size, background: `linear-gradient(155deg, ${from}, ${to})` }}>
      <Icon size={Math.round(size * 0.42)} strokeWidth={1.75} className="opacity-85" />
      {mark && (
        <span className={cx("absolute -bottom-1 -right-1 flex items-center justify-center rounded-full shadow-[0_0_0_2px_var(--dd-surface)]", mark.box)} style={{ width: Math.max(14, size * 0.38), height: Math.max(14, size * 0.38) }}>
          <mark.icon size={Math.max(9, size * 0.22)} strokeWidth={2.5} />
        </span>
      )}
    </span>
  );
}
