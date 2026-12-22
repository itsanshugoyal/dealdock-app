"use client";

import Link from "next/link";
import { usePathname, useRouter, useSelectedLayoutSegment } from "next/navigation";
import { Suspense, useEffect, useRef, type ReactNode } from "react";
import { LucideProvider } from "lucide-react";
import { ChartNoAxesCombined, CircleUser, Handshake, House, MessagesSquare, TriangleAlert, type LucideIcon } from "lucide-react";
import { needsYou, toCheck } from "../lib/format";
import { shouldRedirectToSetup } from "../lib/onboarding-flow";
import { cancelPendingActions, flushPendingActions } from "../lib/undo";
import { DEMO_PREVIEWS, setAllDemoPreviews } from "../lib/demo-previews";
import { appStore, IS_DEMO_MODE, useApp, useFeature, useFeatures, type DemoThread } from "../lib/use-demo";
import { useCreatorsPlace } from "../lib/use-creators-place";
import { CommandPalette } from "./command-palette";
import { CountBadge, needsYouText, usePendingNav } from "./nav-parts";
import { Rail } from "./rail";
import { KeyboardShortcuts } from "./shortcuts";
import { TopBar } from "./top-bar";
import { Button, buttonClasses } from "./ui/button";
import { cx } from "./ui/cx";
import { EmptyState, OfflineBanner } from "./ui/feedback";
import { Toaster, toast } from "./ui/toast";

interface NavItem { href: string; label: string; icon: LucideIcon; match: (path: string) => boolean }

/** The phone's tab bar (Today · Inbox · Revenue · You; Deals after Inbox while dealsWorkspace is on). Desks use the rail. */
const TABS: NavItem[] = [
  { href: "/", label: "Today", icon: House, match: (path) => path === "/" || path.startsWith("/docky") },
  { href: "/inbox", label: "Inbox", icon: MessagesSquare, match: (path) => path.startsWith("/inbox") || path.startsWith("/thread") || path.startsWith("/review") },
  { href: "/ledger", label: "Revenue", icon: ChartNoAxesCombined, match: (path) => path.startsWith("/ledger") },
  { href: "/settings", label: "You", icon: CircleUser, match: (path) => ["/settings", "/voice", "/offers", "/about-you", "/activity", "/roster", "/shortlist"].some((prefix) => path.startsWith(prefix)) },
];
const DEALS_TAB: NavItem = { href: "/deals", label: "Deals", icon: Handshake, match: (path) => path.startsWith("/deals") };
const withDeals = (items: NavItem[], on: boolean) => (on ? [items[0]!, items[1]!, DEALS_TAB, ...items.slice(2)] : items);

/** Routes rendered without chrome. */
const CHROMELESS = ["/onboarding", "/sign-in", "/sign-up"];
/**
 * Public pages, open without a session: rendered bare (proxy.ts lists the same routes). Matched on the route that
 * rendered, not the address: signed-out visitors to / get /welcome through a rewrite, and the address stays /.
 * approve, s and invoice are a brand's review link, a brand's shortlist and an invoice's private link.
 */
const PUBLIC = ["rates", "pay", "welcome", "approve", "s", "invoice"];
/** Focused routes hide the phone tab bar (the conversation owns the bottom edge). */
const NO_TABS = ["/thread", "/review"];
/** The desk layout's routes: list and conversation panes that fill the window on large screens. */
const DESK = ["/inbox", "/thread", "/review"];

/** The Inbox badge: conversations that need a reply plus messages to check (the inbox's own view filters). */
function needsYouCount(threads: DemoThread[]): number {
  return threads.filter(needsYou).length + threads.filter(toCheck).length;
}

/**
 * App shell. Desks (md and up) get the frame: the dark rail on the left (Rail) and a slim top bar
 * with the page's name and search (TopBar). Phones keep the tab bar (Today · Inbox · Revenue · You).
 * Both keep the skip link to <main id="main-content">, the demo, offline and error banners, the ⌘K
 * palette, the keyboard layer and toasts. Screens render inside <main> and never render their own.
 * A public page (a creator's rate-card link, a brand's shortlist, the payment link) is no workspace: it renders bare,
 * with no navigation, palette or workspace data.
 */
export function Shell({ children }: { children: ReactNode }) {
  if (PUBLIC.includes(useSelectedLayoutSegment() ?? "")) {
    return <LucideProvider strokeWidth={1.9} size={20}>{children}<Toaster /></LucideProvider>;
  }
  return <AppShell>{children}</AppShell>;
}

function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const { threads, state, error, workspaceName } = useApp();
  const chromeless = CHROMELESS.some((prefix) => pathname.startsWith(prefix));
  const badge = needsYouCount(threads);
  const setupNeeded = !IS_DEMO_MODE && state === "error" && Boolean(error?.includes("needs setup"));
  const redirectToSetup = shouldRedirectToSetup({ demo: IS_DEMO_MODE, setupNeeded, pathname });

  useShellEffects(pathname, workspaceName);
  // No workspace yet: straight to onboarding. The setup card below stays as the fallback (and on Settings).
  useEffect(() => {
    if (redirectToSetup) router.replace("/onboarding");
  }, [redirectToSetup, router]);

  const skip = (
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-label focus:text-on-primary">
      Skip to content
    </a>
  );
  const globals = (
    <>
      <Toaster />
      <CommandPalette />
      <KeyboardShortcuts />
    </>
  );
  const demoNotice = IS_DEMO_MODE ? <DemoNotice /> : null;

  if (chromeless) {
    return (
      <LucideProvider strokeWidth={1.9} size={20}>
        {skip}
        {/* Full-screen flows fill what the demo notice leaves, so they never scroll by its height. */}
        <div className="flex min-h-dvh flex-col bg-canvas">
          {demoNotice}
          <main id="main-content" tabIndex={-1} className="flex flex-1 flex-col outline-none">{children}</main>
        </div>
        {globals}
      </LucideProvider>
    );
  }

  const showTabs = !NO_TABS.some((prefix) => pathname.startsWith(prefix));
  // The desk (list + conversation) scrolls inside its panes on large screens; everything else scrolls the page.
  const desk = DESK.some((prefix) => pathname.startsWith(prefix));
  return (
    <LucideProvider strokeWidth={1.9} size={20}>
      {skip}
      <div className="flex min-h-dvh bg-canvas">
        <Suspense fallback={<div className="sticky top-0 hidden h-dvh w-[var(--dd-rail-w)] shrink-0 border-r border-rail-edge bg-rail md:block" />}>
          <Rail pathname={pathname} badge={badge} />
        </Suspense>
        <div data-tab-room={showTabs || undefined} className={cx("flex min-w-0 flex-1 flex-col", desk && "lg:h-dvh", showTabs && "pb-[calc(var(--dd-tabbar-h)+env(safe-area-inset-bottom))] md:pb-0")}>
          {demoNotice}
          <TopBar pathname={pathname} />
          <OfflineBanner className="md:px-8" />
          {!IS_DEMO_MODE && state === "error" && !setupNeeded && (
            <div role="alert" className="mx-4 mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-danger-tint px-4 py-3 text-body text-ink md:mx-8">
              <TriangleAlert aria-hidden size={18} className="shrink-0 text-danger" />
              <span className="min-w-0 flex-1">{error}</span>
              {error?.includes("session") && !IS_DEMO_MODE
                ? <Link href="/sign-in" className={buttonClasses({ size: "sm", variant: "primary" })}>Sign in</Link>
                : <Button size="sm" variant="primary" onClick={() => void appStore.refresh()}>Try again</Button>}
            </div>
          )}
          <main id="main-content" tabIndex={-1} className={cx("min-w-0 flex-1 outline-none", desk && "max-lg:flex max-lg:flex-col lg:min-h-0")}>
            {setupNeeded ? (
              <EmptyState
                as="h1"
                docky="curious"
                title="Let's set up your workspace."
                description="Choose your currency and connect Instagram or Gmail. It takes about four minutes."
                action={<Link href="/onboarding" className={buttonClasses({ variant: "primary", size: "lg" })}>Start setup</Link>}
                className="min-h-[60dvh] justify-center"
              />
            ) : children}
          </main>
        </div>
        {showTabs && <TabBar pathname={pathname} badge={badge} />}
      </div>
      {globals}
    </LucideProvider>
  );
}

/**
 * The demo's banner. Previews are kept per browser (and per address), and a new one starts with the
 * registry defaults: while any preview is off, the banner says how many are on and turns them all on.
 */
function DemoNotice() {
  const features = useFeatures();
  const on = DEMO_PREVIEWS.filter((preview) => features[preview.name]).length;
  return (
    <div data-testid="demo-mode" role="note" className="border-b border-hairline bg-surface px-4 py-1.5 text-center text-caption text-ink-3">
      Demo workspace · Fictional data · No messages leave this app
      {/* On a phone the line stays one line; Settings → Previews turns them on there. */}
      {on < DEMO_PREVIEWS.length && (
        <span className="hidden sm:inline">
          {" · "}{on === 0 ? "Previews off" : `${on} of ${DEMO_PREVIEWS.length} previews on`}{" · "}
          <button type="button" onClick={() => { setAllDemoPreviews(true); void appStore.refresh(); }} className="dd-hit font-semibold text-brand hover:text-brand-strong">Turn all on</button>
        </span>
      )}
    </div>
  );
}

/** Route changes flush pending non-send undo actions; account switches cancel them and say so. */
function useShellEffects(pathname: string, workspaceName: string | null) {
  const previousPath = useRef(pathname);
  const previousWorkspace = useRef<string | null>(null);
  useEffect(() => {
    if (previousPath.current !== pathname) flushPendingActions();
    previousPath.current = pathname;
  }, [pathname]);
  const { epoch } = useApp();
  const previousEpoch = useRef(epoch);
  useEffect(() => {
    if (previousEpoch.current !== epoch) cancelPendingActions("account");
    previousEpoch.current = epoch;
  }, [epoch]);
  useEffect(() => {
    if (!workspaceName) return;
    if (previousWorkspace.current && previousWorkspace.current !== workspaceName) toast(`Switched to ${workspaceName}.`);
    previousWorkspace.current = workspaceName;
  }, [workspaceName]);
}

function TabBar({ pathname, badge }: { pathname: string; badge: number }) {
  const deals = useFeature("dealsWorkspace");
  // On Solo and Studio, You opens your own page; Settings is a link on it.
  const yours = useCreatorsPlace() === "yours";
  const pending = usePendingNav(pathname);
  return (
    <nav data-tab-bar aria-label="Main" className="dd-glass fixed inset-x-0 bottom-0 z-40 border-t border-hairline pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="mx-auto flex h-[var(--dd-tabbar-h)] max-w-lg items-stretch px-2">
        {withDeals(TABS, deals).map((item) => {
          const tab = yours && item.href === "/settings" ? { ...item, href: "/roster" } : item;
          const active = pending.href ? pending.href === tab.href : tab.match(pathname);
          const count = tab.href === "/inbox" ? badge : 0;
          return (
            <li key={tab.label} className="flex-1">
              <Link
                href={tab.href}
                onNavigate={() => pending.start(tab.href)}
                aria-current={active ? "page" : undefined}
                className={cx("dd-press relative flex h-full flex-col items-center justify-center gap-1 text-[11px] font-semibold tracking-[0.005em]", active ? "text-brand" : "text-ink-2")}
              >
                <span className="relative">
                  <tab.icon aria-hidden size={24} strokeWidth={active ? 2.2 : 1.9} />
                  <CountBadge count={count} className="absolute -right-3 -top-1.5" />
                </span>
                <span>{tab.label}<span className="sr-only">{needsYouText(count)}</span></span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
