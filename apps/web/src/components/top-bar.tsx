"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { dealWith } from "../lib/deals";
import { crumbsFor, inboxSearchHref, searchesInbox, type Crumb } from "../lib/frame";
import { useMediaQuery } from "../lib/keyboard";
import { useApp } from "../lib/use-demo";
import { useCreatorsPlace } from "../lib/use-creators-place";
import { openCommandPalette } from "./command-palette";
import { cx } from "./ui/cx";
import { Kbd } from "./ui/kbd";

/**
 * The desk's top bar (frame, 16 Dec; md and up): sticky at the top of the content column, under the
 * demo notice. The page's name or where it sits ("Studio › Offers") on the left, search on the
 * right. On the Inbox and its conversations the field filters the list ("Search this inbox…", the
 * list's `?q=`); everywhere else it opens the command palette. Nothing else: no "+", no avatar.
 */
export function TopBar({ pathname }: { pathname: string }) {
  const { deals, settings } = useApp();
  const creators = useCreatorsPlace();
  // A deal page names its deal once the deals are loaded (the page loads them).
  const dealId = pathname.startsWith("/deals/") ? decodeURIComponent(pathname.split("/")[2] ?? "") : null;
  const deal = dealId ? deals.data?.find((item) => item.id === dealId) : undefined;
  const creatorId = pathname.startsWith("/roster/") ? decodeURIComponent(pathname.split("/")[2] ?? "") : null;
  const creator = creatorId ? settings.data?.accounts.find((item) => item.id === creatorId) : undefined;
  const crumbs = crumbsFor(pathname, { dealName: deal ? dealWith(deal) : null, creatorName: creator ? `@${creator.handle}` : null, creators });
  return (
    <header className="dd-glass-canvas sticky top-0 z-30 hidden h-[var(--dd-topbar-h)] shrink-0 border-b border-hairline md:block">
      {/* The bar's words start where the page below them starts; the Inbox fills the window, so there it does too. */}
      <div className={cx("mx-auto flex h-full w-full items-center gap-6 px-8", !searchesInbox(pathname) && "max-w-[var(--dd-page-w)]")}>
      <Crumbs crumbs={crumbs} />
      <div className="ml-auto w-full max-w-[380px] min-w-[220px] flex-1">
        {searchesInbox(pathname)
          ? <Suspense fallback={<PaletteField />}><InboxSearch pathname={pathname} /></Suspense>
          : <PaletteField />}
      </div>
      </div>
    </header>
  );
}

function Crumbs({ crumbs }: { crumbs: Crumb[] }) {
  if (!crumbs.length) return <span className="min-w-0 flex-1" />;
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-1.5 text-[15px] font-semibold leading-5 tracking-[-0.01em]">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li key={`${crumb.label}-${index}`} className={cx("flex items-center gap-1.5", last ? "min-w-0" : "shrink-0")}>
              {index > 0 && <ChevronRight aria-hidden size={15} className="shrink-0 text-ink-3" />}
              {crumb.href
                ? <Link href={crumb.href} className="rounded-sm text-ink-3 hover:text-ink">{crumb.label}</Link>
                : <span aria-current={last ? "page" : undefined} className={cx("block", last ? "truncate text-ink" : "text-ink-3")}>{crumb.label}</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** One printable key, no modifiers: typing on the field starts the palette's search with it. */
const printable = (event: KeyboardEvent) => event.key.length === 1 && /\S/.test(event.key) && !event.metaKey && !event.ctrlKey && !event.altKey;

/**
 * The search field on most screens: it looks like a field and opens the existing command palette
 * (a click, Enter, or typing, which carries the first letter over). No second search engine.
 */
function PaletteField() {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K"
      onClick={() => openCommandPalette()}
      onKeyDown={(event) => { if (printable(event)) { event.preventDefault(); openCommandPalette(event.key); } }}
      className="flex h-[38px] w-full items-center gap-2.5 rounded-lg border border-edge bg-surface px-3 text-left text-[14px] text-ink-3 shadow-control transition-colors hover:border-control hover:text-ink-2"
    >
      <Search aria-hidden size={17} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate">Search conversations, deals, brands…</span>
      <Kbd keys="mod+k" />
    </button>
  );
}

/**
 * The Inbox's search: it filters the conversation list through the list's `?q=`, Escape clears it,
 * and "/" focuses it (the list's shortcut). Ctrl K still opens the palette. Beside a conversation on a
 * screen too narrow for the list, typing goes back to the filtered list.
 */
function InboxSearch({ pathname }: { pathname: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const input = useRef<HTMLInputElement>(null);
  const wide = useMediaQuery("(min-width: 1024px)");
  const listShown = wide || pathname.startsWith("/inbox");
  const fromAddress = params?.get("q") ?? "";
  const [text, setText] = useState(fromAddress);
  // The address changed some other way (Back, a link, a creator picked): show what it says, unless
  // someone is typing here, whose words are ahead of the address.
  useEffect(() => {
    if (document.activeElement !== input.current) setText(fromAddress);
  }, [fromAddress]);

  const update = (value: string) => {
    setText(value);
    const href = inboxSearchHref({ pathname, search: params?.toString() ?? "", query: value, listShown });
    if (listShown) router.replace(href, { scroll: false });
    else router.push(href, { scroll: false });
  };

  return (
    <label className="relative block w-full">
      <span className="sr-only">Search this inbox</span>
      <Search aria-hidden size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
      <input
        ref={input}
        id="inbox-search"
        type="search"
        value={text}
        onChange={(event) => update(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Escape" && text) { event.preventDefault(); event.stopPropagation(); update(""); } }}
        placeholder="Search this inbox…"
        autoComplete="off"
        spellCheck={false}
        aria-keyshortcuts="/"
        className="dd-input h-[38px] min-h-[38px] py-0 pl-10 pr-16 [&::-webkit-search-cancel-button]:appearance-none"
      />
      {text ? (
        <button type="button" onClick={() => { update(""); input.current?.focus(); }} aria-label="Clear search" className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-ink-3 hover:bg-inset hover:text-ink">
          <X aria-hidden size={15} />
        </button>
      ) : (
        <Kbd keys="mod+k" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
      )}
    </label>
  );
}
