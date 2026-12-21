"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { InboxPane } from "../../components/inbox-pane";
import { cx } from "../../components/ui/cx";
import { useLiveRefresh } from "../../lib/live-refresh";

/**
 * The desk: one conversation list for every width. Large screens keep it
 * beside whatever is open; phones show the list on /inbox and only the
 * conversation on /thread/:id. Sorting Check (/review) takes the same pane.
 */
export default function DeskLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={null}><Desk>{children}</Desk></Suspense>;
}

function Desk({ children }: { children: ReactNode }) {
  // Every 60 s and on focus, while the page is visible and online; a failed refresh keeps what is on screen.
  useLiveRefresh(true);
  const pathname = usePathname() ?? "";
  const threadId = pathname.startsWith("/thread/") ? decodeURIComponent(pathname.split("/")[2] ?? "") : null;
  // A comment open in the reading pane (/inbox?view=comments&lead=…) takes the phone's screen like a conversation.
  const lead = useSearchParams()?.get("lead");
  const leadOpen = !threadId && pathname === "/inbox" && Boolean(lead);
  const sorting = pathname === "/review";
  const open = Boolean(threadId) || leadOpen || sorting;
  return (
    // The shell gives desk routes a viewport-tall column on large screens, so `h-full` here
    // leaves room for any banner above (demo, offline, errors) instead of overflowing by its height.
    // On a phone the list grows to fill the screen, so a short list has no bare band under it.
    <div className="max-lg:flex max-lg:min-w-0 max-lg:grow max-lg:flex-col lg:grid lg:h-full lg:grid-cols-[400px_minmax(0,1fr)] xl:grid-cols-[380px_minmax(0,1fr)] 2xl:grid-cols-[440px_minmax(0,1fr)]">
      <Suspense fallback={<div className="hidden lg:block" />}>
        <InboxPane className={cx("max-lg:grow lg:flex lg:h-full lg:border-r lg:border-hairline", open && "hidden")} selectedId={threadId} headingLevel={threadId || sorting ? "h2" : "h1"} />
      </Suspense>
      {/* A size container on large screens, so the deal panel can be exactly as tall as this pane (100cqh) under any banner. */}
      <div className={cx("min-w-0 lg:h-full lg:overflow-y-auto lg:[container-type:size]", !open && "hidden lg:block")} id="desk-detail">{children}</div>
    </div>
  );
}
