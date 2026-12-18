"use client";

import { useState } from "react";
import { cx } from "./ui/cx";

/** A count on a nav item: red with white text (the theme's danger pair), "99+" past 99. */
export function CountBadge({ count, tone = "danger", className }: { count: number; tone?: "danger" | "brand"; className?: string }) {
  if (count <= 0) return null;
  return (
    <span aria-hidden className={cx(
      "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-none tabular-nums",
      tone === "brand" ? "bg-brand text-on-brand" : "bg-danger text-on-danger",
      className,
    )}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * The nav item just clicked, lit at once rather than when its page arrives: a page's first visit can take a
 * moment, and a nav that doesn't answer the click feels broken. It lapses as soon as the location changes.
 */
export function usePendingNav(location: string) {
  const [pending, setPending] = useState<{ href: string; from: string } | null>(null);
  return {
    href: pending && pending.from === location ? pending.href : null,
    /** Pass to a Link's onNavigate: called for in-app navigations only, never for new-tab clicks. */
    start: (href: string) => setPending({ href, from: location }),
  };
}

/** The count is part of the link's accessible name, never hidden behind aria-label. */
export function needsYouText(count: number) {
  return count > 0 ? `, ${count > 99 ? "99+" : count} need you` : "";
}
