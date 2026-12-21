/**
 * The app frame on desks (decided 16 Dec 2026, docs/redesign/2026-12-16-frame-rail-and-top-bar.md),
 * no React: the dark rail's places, which one is lit for a route, Studio's
 * tabs, and the top bar's breadcrumb and search scope. Phones keep the tab
 * bar; this is for `md` and up. Every flag keeps gating its own place.
 */

export type RailId = "today" | "inbox" | "deals" | "revenue" | "studio" | "creators" | "docky" | "settings";

export interface RailPlace {
  id: RailId;
  label: string;
  /** Where a click goes. Creators opens a short menu instead. */
  href: string;
  /** The "g" then a letter shortcut, shown in the tooltip ("g t"). */
  shortcut?: string;
}

const PLACES: Record<RailId, RailPlace> = {
  today: { id: "today", label: "Today", href: "/", shortcut: "g t" },
  inbox: { id: "inbox", label: "Inbox", href: "/inbox", shortcut: "g i" },
  deals: { id: "deals", label: "Deals", href: "/deals" },
  revenue: { id: "revenue", label: "Revenue", href: "/ledger", shortcut: "g r" },
  // Studio opens on its first tab, Voice.
  studio: { id: "studio", label: "Studio", href: "/voice", shortcut: "g v" },
  creators: { id: "creators", label: "Creators", href: "/roster" },
  docky: { id: "docky", label: "Docky", href: "/docky", shortcut: "g d" },
  settings: { id: "settings", label: "Settings", href: "/settings", shortcut: "g s" },
};

/**
 * What /roster is for this person. Flag creatorPages off: "menu", the short
 * menu of creators, on Roster with more than one. On: "list", the Creators
 * page, on Roster from the first creator and only for seats that see the
 * roster; "yours", the creator's own page, on Solo and Studio.
 */
export type CreatorsPlace = "menu" | "list" | "yours" | null;
export function creatorsPlace(input: { on: boolean; tier: string | null | undefined; accounts: number; canView: boolean | null | undefined }): CreatorsPlace {
  if (!input.tier) return null;
  if (!input.on) return input.tier === "roster" && input.accounts > 1 ? "menu" : null;
  if (input.tier !== "roster") return "yours";
  return input.canView === false ? null : "list";
}

/**
 * The rail's places, top to bottom (Docky and Settings are pinned below them).
 * Deals only while `dealsWorkspace` is on; Creators as `creatorsPlace` says.
 */
export function railPlaces(input: { deals: boolean; creators: boolean }): RailPlace[] {
  return [
    PLACES.today,
    PLACES.inbox,
    ...(input.deals ? [PLACES.deals] : []),
    PLACES.revenue,
    PLACES.studio,
    ...(input.creators ? [PLACES.creators] : []),
  ];
}

export const SETTINGS_PLACE = PLACES.settings;

const startsWithAny = (path: string, prefixes: readonly string[]) => prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`));

/** The rail item a route lights, or null (a public page, the missing-page screen). */
export function railActive(pathname: string): RailId | null {
  const path = pathname || "/";
  if (path === "/" || startsWithAny(path, ["/drafts"])) return "today";
  if (startsWithAny(path, ["/docky"])) return "docky";
  if (startsWithAny(path, ["/inbox", "/thread", "/review"])) return "inbox";
  if (startsWithAny(path, ["/deals"])) return "deals";
  if (startsWithAny(path, ["/ledger"])) return "revenue";
  if (startsWithAny(path, ["/voice", "/offers", "/about-you"])) return "studio";
  if (startsWithAny(path, ["/roster", "/shortlist"])) return "creators";
  if (startsWithAny(path, ["/settings", "/activity"])) return "settings";
  return null;
}

/** The rail item a pending click lights, from the address it goes to. */
export function railIdFor(href: string): RailId | null {
  return railActive(href.split(/[?#]/)[0] ?? "/");
}

export type StudioTab = "voice" | "offers" | "about";

export interface StudioTabLink { id: StudioTab; label: string; href: string }

/** Studio's tabs: Voice · Offers · About you, the last only while `creatorKnowledge` is on. */
export function studioTabs(aboutYou: boolean): StudioTabLink[] {
  return [
    { id: "voice", label: "Voice", href: "/voice" },
    { id: "offers", label: "Offers", href: "/offers" },
    ...(aboutYou ? [{ id: "about" as const, label: "About you", href: "/about-you" }] : []),
  ];
}

export function studioTab(pathname: string): StudioTab | null {
  if (startsWithAny(pathname, ["/voice"])) return "voice";
  if (startsWithAny(pathname, ["/offers"])) return "offers";
  if (startsWithAny(pathname, ["/about-you"])) return "about";
  return null;
}

export interface Crumb { label: string; href?: string }

/**
 * The top bar's left side: the page's name, or where it sits ("Studio ›
 * Offers"). `dealName` and `creatorName` name a deal's or a creator's page
 * once it's loaded; `creators` says what /roster is here.
 */
export function crumbsFor(pathname: string, context: { dealName?: string | null; creatorName?: string | null; creators?: CreatorsPlace } = {}): Crumb[] {
  const path = pathname || "/";
  if (path === "/") return [{ label: "Today" }];
  if (startsWithAny(path, ["/drafts"])) return [{ label: "Today", href: "/" }, { label: "Ready drafts" }];
  if (startsWithAny(path, ["/docky"])) return [{ label: "Docky" }];
  if (startsWithAny(path, ["/inbox", "/thread", "/review"])) return [{ label: "Inbox" }];
  if (path.startsWith("/deals/")) return [{ label: "Deals", href: "/deals" }, { label: context.dealName?.trim() || "Deal" }];
  if (startsWithAny(path, ["/deals"])) return [{ label: "Deals" }];
  if (startsWithAny(path, ["/ledger"])) return [{ label: "Revenue" }];
  const tab = studioTab(path);
  if (tab) return [{ label: "Studio" }, { label: tab === "voice" ? "Voice" : tab === "offers" ? "Offers" : "About you" }];
  if (startsWithAny(path, ["/roster"]) && context.creators === "yours") return [{ label: "Your page" }];
  if (path.startsWith("/roster/")) return [{ label: "Creators", href: "/roster" }, { label: context.creatorName?.trim() || "Creator" }];
  if (startsWithAny(path, ["/roster"])) return [{ label: context.creators === "list" ? "Creators" : "All creators" }];
  if (startsWithAny(path, ["/shortlist"])) return [{ label: "Creators", href: "/roster" }, { label: "Shortlist for a brand" }];
  if (startsWithAny(path, ["/activity"])) return [{ label: "Settings", href: "/settings" }, { label: "Activity" }];
  if (startsWithAny(path, ["/settings"])) return [{ label: "Settings" }];
  return [];
}

/** The Inbox, its conversations and sorting Check: the top bar's search filters the list there ("Search this inbox…", `?q=`). */
export function searchesInbox(pathname: string): boolean {
  return startsWithAny(pathname, ["/inbox", "/thread", "/review"]);
}

/**
 * The address that shows the list filtered by `query`. The list sits beside a
 * conversation on large screens only, so narrower ones go back to /inbox,
 * keeping the creator, view and channel.
 */
export function inboxSearchHref(input: { pathname: string; search: string; query: string; listShown: boolean }): string {
  const next = new URLSearchParams(input.search);
  if (input.query) next.set("q", input.query); else next.delete("q");
  const path = input.listShown ? input.pathname : "/inbox";
  const search = next.toString();
  return `${path}${search ? `?${search}` : ""}`;
}

/** Today's address that opens Docky's finds, scrolled to and expanded. */
export const FINDS_HREF = "/#finds";

/** Docky's own page (flag dockyPage). */
export const DOCKY_HREF = "/docky";

/** Where Docky in the rail, the palette and "See all his finds" go: his page, or his finds on Today while it's off. */
export function dockyHref(page: boolean): string {
  return page ? DOCKY_HREF : FINDS_HREF;
}
