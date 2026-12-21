"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import {
  AudioLines, ChartNoAxesCombined, CircleUser, Handshake, House, Keyboard, LogOut, MessagesSquare, Monitor, Moon, Settings, Sun, UsersRound, type LucideIcon,
} from "lucide-react";
import { dispatchCommand } from "../lib/commands";
import { DOCKY_HREF, dockyHref, railActive, railIdFor, railPlaces, SETTINGS_PLACE, type RailId, type RailPlace } from "../lib/frame";
import { needsYou, roleText, tierText, toCheck } from "../lib/format";
import { useMediaQuery, useMinuteClock } from "../lib/keyboard";
import { isOpenLead } from "../lib/comment-leads";
import { splitPutOff, usePutOff } from "../lib/put-off";
import { findsTotal, looksAgreed, readyFinds } from "../lib/today-finds";
import { setUiPref, useUiPrefs } from "../lib/ui-prefs";
import { appStore, useApp, useFeature, useLazy, useMe, usePaymentHints, usePostSuggestions, useSettings, type DemoThread } from "../lib/use-demo";
import { useCreatorsPlace } from "../lib/use-creators-place";
import { useAuthActions } from "./auth-session";
import { Docky } from "./docky";
import { Logo } from "./kit";
import { CountBadge, needsYouText, usePendingNav } from "./nav-parts";
import { cx } from "./ui/cx";
import { Kbd } from "./ui/kbd";
import { Menu } from "./ui/menu";
import { usePopover } from "./ui/popover";
import { Avatar } from "./ui/sender";

const ICONS: Record<Exclude<RailId, "docky">, LucideIcon> = {
  today: House,
  inbox: MessagesSquare,
  deals: Handshake,
  revenue: ChartNoAxesCombined,
  studio: AudioLines,
  creators: UsersRound,
  settings: Settings,
};

/** One rail item: an icon over a short label, a lighter tile and the brand orange when it's the current place. */
const itemClass = (active: boolean) => cx(
  "dd-press relative flex h-14 w-full flex-col items-center justify-center gap-1 rounded-xl text-[10.5px] font-semibold leading-[13px] tracking-[0.01em]",
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-rail-focus",
  active ? "bg-rail-active text-on-rail" : "text-rail-idle hover:bg-rail-hover hover:text-on-rail",
);

/**
 * The desk's rail (frame, 16 Dec; md and up): a dark column, 78px wide, an icon over a short label
 * for each place. It never expands; a hover or focus tooltip says the place and its shortcut.
 * Top to bottom: the D mark, Today, Inbox (needs-you count), Deals (flag dealsWorkspace), Revenue,
 * Studio, Creators (Roster; a short menu while creatorPages is off); then Docky with the finds ready
 * to apply, Settings and the person signed in. Phones keep the tab bar.
 */
export function Rail({ pathname, badge }: { pathname: string; badge: number }) {
  const settings = useSettings();
  const { threads } = useApp();
  const search = useSearchParams();
  const accounts = settings.data?.accounts ?? [];
  const creatorsAs = useCreatorsPlace();
  const deals = useFeature("dealsWorkspace");
  const pending = usePendingNav(`${pathname}?${search?.toString() ?? ""}`);
  const finds = useFindsCount();
  const dockyPage = useFeature("dockyPage");
  // The item just clicked lights at once; otherwise the route decides.
  const lit = pending.href ? railIdFor(pending.href) : railActive(pathname);

  const place = (item: RailPlace) => {
    if (item.id === "creators" && creatorsAs === "menu") {
      return <CreatorsItem key={item.id} active={lit === "creators"} accounts={accounts} threads={threads} pathname={pathname} activeAccount={search?.get("account") ?? null} onNavigate={pending.start} />;
    }
    const count = item.id === "inbox" ? badge : 0;
    return (
      <li key={item.id}>
        <RailLink href={item.href} label={item.label} shortcut={item.shortcut} icon={ICONS[item.id as keyof typeof ICONS]} active={lit === item.id} onNavigate={() => pending.start(item.href)}
          badge={<CountBadge count={count} className="absolute -right-[13px] -top-[5px] ring-2 ring-rail" />} srExtra={needsYouText(count)} />
      </li>
    );
  };

  return (
    <aside className="sticky top-0 z-40 hidden h-dvh w-[var(--dd-rail-w)] shrink-0 flex-col border-r border-rail-edge bg-rail pb-3 pt-3 md:flex">
      {/* The product's mark alone at the top: it opens Today. */}
      <Link href="/" onNavigate={() => pending.start("/")} aria-label="DealDock, Today" className="dd-press mx-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-xl outline-none hover:bg-rail-hover focus-visible:outline-2 focus-visible:outline-rail-focus">
        <Logo size={28} />
      </Link>
      <nav aria-label="Main" className="mt-3 flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden [scrollbar-width:none]">
        <ul className="flex flex-col gap-1 px-[7px]">
          {railPlaces({ deals, creators: creatorsAs === "menu" || creatorsAs === "list" }).map(place)}
        </ul>
        <ul className="mt-auto flex flex-col gap-1 px-[7px] pt-4">
          <li><DockyItem count={finds} page={dockyPage} active={dockyPage && lit === "docky"} onToday={pathname === "/"} onNavigate={() => pending.start(dockyPage ? DOCKY_HREF : "/")} /></li>
          <li>
            <RailLink href={SETTINGS_PLACE.href} label={SETTINGS_PLACE.label} shortcut={SETTINGS_PLACE.shortcut} icon={ICONS.settings} active={lit === "settings"} onNavigate={() => pending.start(SETTINGS_PLACE.href)} />
          </li>
        </ul>
      </nav>
      <div className="mt-2 flex shrink-0 justify-center">
        <AccountMenu yourPage={creatorsAs === "yours"} active={creatorsAs === "yours" && lit === "creators"} onNavigate={pending.start} />
      </div>
    </aside>
  );
}

/* ── Tooltips ──────────────────────────────────────────────────────── */

/**
 * The rail's tooltip: the place and its shortcut, to the right of the item, after a short hover or at
 * once on keyboard focus. Fixed, so the rail's own scrolling never clips it. The label under the icon
 * already names the place, so the tooltip is decorative; Escape hides it.
 */
function useRailTip() {
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const timer = useRef<number | null>(null);
  const clear = () => { if (timer.current !== null) window.clearTimeout(timer.current); timer.current = null; };
  const show = (element: HTMLElement, delay: number) => {
    clear();
    timer.current = window.setTimeout(() => {
      const box = element.getBoundingClientRect();
      setAt({ top: box.top + box.height / 2, left: box.right + 10 });
    }, delay);
  };
  const hide = () => { clear(); setAt(null); };
  useEffect(() => clear, []);
  return {
    at,
    hide,
    handlers: {
      onPointerEnter: (event: PointerEvent<HTMLElement>) => { if (event.pointerType === "mouse") show(event.currentTarget, 350); },
      onPointerLeave: hide,
      onFocus: (event: FocusEvent<HTMLElement>) => { if (event.currentTarget.matches(":focus-visible")) show(event.currentTarget, 0); },
      onBlur: hide,
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => { if (event.key === "Escape") hide(); },
    },
  };
}

function RailTip({ at, label, shortcut }: { at: { top: number; left: number } | null; label: string; shortcut?: string }) {
  if (!at) return null;
  return (
    <span aria-hidden data-rail-tip="" style={{ top: at.top, left: at.left }} className="pointer-events-none fixed z-[65] flex -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-md bg-primary px-2.5 py-1.5 text-caption font-semibold text-on-primary shadow-raised">
      {label}
      {shortcut && <Kbd keys={shortcut} />}
    </span>
  );
}

function RailLink({ href, label, icon: Icon, shortcut, active, onNavigate, badge, srExtra }: {
  href: string;
  label: string;
  icon: LucideIcon;
  shortcut?: string;
  active: boolean;
  onNavigate: () => void;
  badge?: ReactNode;
  /** Words for screen readers after the label (", 21 need you"). */
  srExtra?: string;
}) {
  const tip = useRailTip();
  return (
    <>
      <Link href={href} onNavigate={onNavigate} onClick={tip.hide} aria-current={active ? "page" : undefined} {...tip.handlers} className={itemClass(active)}>
        <span className="relative flex">
          <Icon aria-hidden size={20} strokeWidth={active ? 2.1 : 1.85} className={active ? "text-rail-accent" : undefined} />
          {badge}
        </span>
        <span>{label}{srExtra && <span className="sr-only">{srExtra}</span>}</span>
      </Link>
      <RailTip at={tip.at} label={label} shortcut={shortcut} />
    </>
  );
}

/* ── Creators ──────────────────────────────────────────────────────── */

/**
 * Creators (Roster): a short menu beside the rail. All creators, then each account with how many
 * conversations wait on it, or "Reconnect" when its connection broke. Arrow keys move through it,
 * Escape closes it and focus goes back to the button.
 */
function CreatorsItem({ active, accounts, threads, pathname, activeAccount, onNavigate }: {
  active: boolean;
  accounts: Array<{ id: string; handle: string; status: string }>;
  threads: readonly DemoThread[];
  pathname: string;
  activeAccount: string | null;
  onNavigate: (href: string) => void;
}) {
  const popover = usePopover("start", "right");
  const panel = useRef<HTMLDivElement | null>(null);
  const tip = useRailTip();
  const items = () => [...(panel.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
  useEffect(() => {
    if (popover.open) { tip.hide(); items()[0]?.focus(); }
    // tip and items read refs; only opening matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [popover.open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const move = (next: number) => { event.preventDefault(); list[(next + list.length) % list.length]?.focus(); };
    if (event.key === "ArrowDown") move(index + 1);
    else if (event.key === "ArrowUp") move(index - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(list.length - 1);
    else if (event.key === "Tab") popover.close();
  };
  const go = (href: string) => () => { onNavigate(href); };
  const row = "flex min-h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-body text-ink outline-offset-[-2px] hover:bg-inset focus-visible:bg-inset [@media(pointer:coarse)]:min-h-11";

  return (
    <li>
      <button
        type="button"
        {...popover.triggerProps}
        aria-haspopup="menu"
        {...tip.handlers}
        onClick={tip.hide}
        className={itemClass(active || popover.open)}
      >
        <span className="relative flex"><UsersRound aria-hidden size={20} strokeWidth={active ? 2.1 : 1.85} className={active ? "text-rail-accent" : undefined} /></span>
        <span>Creators</span>
      </button>
      <RailTip at={tip.at} label="Creators" />
      <div
        {...popover.popoverProps}
        ref={(element) => { popover.popoverProps.ref(element); panel.current = element as HTMLDivElement | null; }}
        role="menu"
        aria-label="Creators"
        className="dd-popover w-64"
        onKeyDown={onKeyDown}
      >
        {popover.open && (
          <>
            <Link href="/roster" role="menuitem" tabIndex={-1} onNavigate={go("/roster")} onClick={() => popover.close()} aria-current={pathname.startsWith("/roster") ? "page" : undefined} className={cx(row, "font-semibold")}>
              <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-inset text-ink-2"><UsersRound size={14} /></span>
              <span className="min-w-0 flex-1 truncate">All creators</span>
            </Link>
            <div role="separator" className="my-1 h-px bg-hairline" />
            {accounts.map((account) => {
              const waiting = threads.filter((thread) => thread.igAccountId === account.id && needsYou(thread)).length;
              const href = `/inbox?account=${encodeURIComponent(account.id)}`;
              const here = (pathname.startsWith("/inbox") || pathname.startsWith("/thread")) && activeAccount === account.id;
              return (
                <Link key={account.id} href={href} role="menuitem" tabIndex={-1} onNavigate={go(href)} onClick={() => popover.close()} aria-current={here ? "page" : undefined} className={cx(row, here && "bg-inset")}>
                  <Avatar handle={account.handle} size={24} />
                  <span className="min-w-0 flex-1 truncate">@{account.handle}{account.status === "active" && <span className="sr-only">{needsYouText(waiting)}</span>}</span>
                  {account.status !== "active"
                    ? <span className="shrink-0 text-caption font-semibold text-waiting">Reconnect</span>
                    : waiting > 0 && <span aria-hidden className="shrink-0 text-caption font-semibold text-ink-3 tabular-nums">{waiting}</span>}
                </Link>
              );
            })}
          </>
        )}
      </div>
    </li>
  );
}

/* ── Docky ─────────────────────────────────────────────────────────── */

/**
 * Docky, pinned near the foot of the rail: his head, with the number of things he found in the brand
 * orange, the same number as the heading of his finds on Today (none when he found nothing). He opens
 * his own page (flag dockyPage); while that's off, Today at his finds, all of them shown.
 */
function DockyItem({ count, page, active, onToday, onNavigate }: { count: number; page: boolean; active: boolean; onToday: boolean; onNavigate: () => void }) {
  const tip = useRailTip();
  const words = count > 0 ? `, ${count > 99 ? "99+" : count} ${count === 1 ? "find" : "finds"}` : "";
  return (
    <>
      <Link
        href={dockyHref(page)}
        onNavigate={onNavigate}
        // Already on Today with no page of his own: ask the finds to open and come into view.
        onClick={() => { tip.hide(); if (onToday && !page) dispatchCommand("open-finds"); }}
        aria-current={active ? "page" : undefined}
        {...tip.handlers}
        className={itemClass(active)}
      >
        <span className="relative flex">
          {/* His head in a round, softly orange disc: the art is never redrawn, only framed (as DockyMark does). */}
          <span className="flex h-[30px] w-[30px] items-center justify-center overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--dd-rail-accent)_18%,transparent)]">
            <Docky mood="happy" size={27} variant="head" />
          </span>
          <CountBadge count={count} tone="brand" className="absolute -right-2.5 -top-1.5 ring-2 ring-rail" />
        </span>
        <span>Docky<span className="sr-only">{words}</span></span>
      </Link>
      <RailTip at={tip.at} label={count > 0 ? `Docky's finds · ${count}` : "Docky's finds"} shortcut={page ? "g d" : undefined} />
    </>
  );
}

/**
 * Everything Docky found, counted as the heading of his finds on Today counts it (lib/today-finds
 * findsTotal): ready to apply, drafted for you and to teach him. Every deal is needed (usage
 * rights and results are on paid ones); the count it last had stays while a page reloads them.
 */
function useFindsCount(): number {
  const wide = useMediaQuery("(min-width: 768px)");
  const { threads } = useApp();
  const deals = useLazy("deals", () => appStore.loadDeals({ status: "all" }), ["all", undefined], wide);
  const paymentOn = useFeature("paymentDetection");
  const postOn = useFeature("postDetection");
  const brandReview = useFeature("brandReview");
  const dealsWorkspace = useFeature("dealsWorkspace");
  const invoicesOn = useFeature("invoices");
  const hints = usePaymentHints(wide && paymentOn);
  const suggestions = usePostSuggestions(wide && postOn);
  // Drafted for you and to teach him count too, as the heading of his finds on Today does.
  const leads = useLazy("commentLeads", () => appStore.loadCommentLeads(), [], wide);
  const renewals = useLazy("renewals", () => appStore.loadRenewals(), [], wide);
  const now = useMinuteClock() || Date.now();
  const off = usePutOff();
  const live = deals.data
    ? findsTotal({
        ready: splitPutOff(readyFinds({
          now,
          closed: threads.filter(looksAgreed),
          deals: deals.data,
          hints: paymentOn ? hints.data ?? [] : null,
          suggestions: postOn ? suggestions.data ?? [] : null,
          brandReview,
          readyToInvoice: dealsWorkspace && invoicesOn,
        }), off, now).ready.length,
        leads: leads.data?.available ? leads.data.leads.filter((lead) => isOpenLead(lead, now)).length : 0,
        renewals: renewals.data?.length ?? 0,
        review: threads.filter(toCheck).length,
      })
    : null;
  const [kept, setKept] = useState(0);
  useEffect(() => { if (live !== null) setKept(live); }, [live]);
  return live ?? kept;
}

/* ── The person signed in ──────────────────────────────────────────── */

/**
 * The person signed in, at the foot of the rail: their avatar opens the workspace, plan and role,
 * Your page (Solo and Studio), appearance, keyboard shortcuts (also on "?") and signing out.
 */
function AccountMenu({ yourPage, active, onNavigate }: { yourPage: boolean; active: boolean; onNavigate: (href: string) => void }) {
  const router = useRouter();
  const { workspaceName } = useApp();
  const me = useMe();
  const settings = useSettings();
  const prefs = useUiPrefs();
  const { signOut } = useAuthActions();
  const tip = useRailTip();
  const name = workspaceName ?? "Your workspace";
  const person = me.data?.name ?? name;
  const role = me.data?.role ? roleText(me.data.role) : null;
  const tier = settings.data?.tier ? `${tierText(settings.data.tier)} plan` : null;
  return (
    <>
      <Menu
        label="Workspace, account and appearance"
        align="end"
        side="right"
        header={<><span className="block text-label font-semibold text-ink">{person}</span>{[name !== person ? name : null, role, tier].filter(Boolean).join(" · ")}</>}
        items={[
          ...(yourPage ? [{ label: "Your page", icon: CircleUser, onSelect: () => { onNavigate("/roster"); router.push("/roster"); } }] : []),
          { label: "Keyboard shortcuts", icon: Keyboard, kbd: "?", onSelect: () => dispatchCommand("open-shortcuts") },
          { label: "Light", icon: Sun, checked: prefs.theme === "light", onSelect: () => setUiPref("theme", "light") },
          { label: "Dark", icon: Moon, checked: prefs.theme === "dark", onSelect: () => setUiPref("theme", "dark") },
          { label: "Match system", icon: Monitor, checked: prefs.theme === "system", onSelect: () => setUiPref("theme", "system") },
          ...(signOut ? [{ label: "Sign out", icon: LogOut, destructive: true, onSelect: signOut }] : []),
        ]}
        trigger={(props) => (
          <button type="button" {...props} {...tip.handlers} onClick={tip.hide} className={cx("dd-press flex h-11 w-11 items-center justify-center rounded-full outline-none hover:bg-rail-hover focus-visible:outline-2 focus-visible:outline-rail-focus", active && "ring-2 ring-inset ring-rail-accent")}>
            <Avatar handle={person} name={person} size={32} />
          </button>
        )}
      />
      <RailTip at={tip.at} label={person} />
    </>
  );
}
