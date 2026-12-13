import type { Channel } from "@dealdock/core";
import { Mail } from "lucide-react";
import { cx } from "./cx";

/*
 * Where a conversation lives (DESIGN §3, decision D2 in docs/redesign/2026-12-13-redesign-v2-plan.md).
 * Instagram: Meta's glyph, the official shape and gradient, never redrawn or recoloured. It is an image,
 * not inline SVG, because a gradient referenced by id breaks when the first copy on a page is hidden.
 * Email: a mail icon on its own blue tile. Google's logos need written approval, so no Gmail logo here;
 * the word "Gmail" stays in text.
 */
const IG_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><radialGradient id="g" cx="30%" cy="107%" r="150%"><stop offset="0" stop-color="#FD5"/><stop offset=".5" stop-color="#FF543E"/><stop offset="1" stop-color="#C837AB"/></radialGradient></defs><rect width="24" height="24" rx="6.5" fill="url(#g)"/><rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="16.3" cy="7.7" r="1" fill="#fff"/></svg>`;
const IG_SRC = `data:image/svg+xml,${encodeURIComponent(IG_SVG)}`;

export const CHANNEL_TEXT: Record<Channel, string> = { instagram: "Instagram", email: "Email" };

/** The channel's mark at `size` px. Decorative unless `label` is set (then it is an image with that name). */
export function ChannelMark({ channel, size = 16, label, className }: { channel: Channel; size?: number; label?: string; className?: string }) {
  const a11y = label ? { role: "img" as const, "aria-label": label } : { "aria-hidden": true as const };
  if (channel === "email") {
    return (
      <span {...a11y} className={cx("inline-flex shrink-0 items-center justify-center rounded-[28%] bg-[#2F6BEA] text-white", className)} style={{ width: size, height: size }}>
        <Mail aria-hidden size={Math.round(size * 0.64)} strokeWidth={2.4} />
      </span>
    );
  }
  return (
    <span {...a11y} className={cx("inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a 0.6KB inline glyph, nothing to optimise */}
      <img src={IG_SRC} alt="" width={size} height={size} className="h-full w-full" />
    </span>
  );
}
