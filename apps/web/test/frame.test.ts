import { describe, expect, it } from "vitest";
import { creatorsPlace, crumbsFor, FINDS_HREF, inboxSearchHref, railActive, railIdFor, railPlaces, searchesInbox, studioTab, studioTabs } from "../src/lib/frame";
import { looksAgreed } from "../src/lib/today-finds";

// The desk's frame (16 Dec): the dark rail, Studio's tabs and the top bar's breadcrumb and search.
describe("the rail", () => {
  it("lists Today, Inbox, Revenue and Studio, with Deals and Creators only when allowed", () => {
    expect(railPlaces({ deals: false, creators: false }).map((place) => place.label)).toEqual(["Today", "Inbox", "Revenue", "Studio"]);
    // Deals follows Inbox while dealsWorkspace is on; Creators closes the list on Roster with more than one account.
    expect(railPlaces({ deals: true, creators: true }).map((place) => place.label)).toEqual(["Today", "Inbox", "Deals", "Revenue", "Studio", "Creators"]);
    expect(railPlaces({ deals: false, creators: false }).map((place) => place.href)).toEqual(["/", "/inbox", "/ledger", "/voice"]);
  });

  it("shows the go-to shortcut only where one exists", () => {
    const shortcuts = Object.fromEntries(railPlaces({ deals: true, creators: true }).map((place) => [place.id, place.shortcut ?? null]));
    expect(shortcuts).toEqual({ today: "g t", inbox: "g i", deals: null, revenue: "g r", studio: "g v", creators: null });
  });

  it("lights one place per route", () => {
    expect(railActive("/")).toBe("today");
    expect(railActive("/drafts")).toBe("today");
    for (const path of ["/inbox", "/thread/t-monsoon", "/review"]) expect(railActive(path)).toBe("inbox");
    expect(railActive("/deals")).toBe("deals");
    expect(railActive("/deals/deal-expo")).toBe("deals");
    expect(railActive("/ledger")).toBe("revenue");
    // Studio is lit on all three of its tabs.
    for (const path of ["/voice", "/offers", "/about-you"]) expect(railActive(path)).toBe("studio");
    for (const path of ["/roster", "/roster/ig-1", "/shortlist"]) expect(railActive(path)).toBe("creators");
    for (const path of ["/settings", "/activity"]) expect(railActive(path)).toBe("settings");
    expect(railActive("/no-such-page")).toBeNull();
    // A look-alike prefix is not the place.
    expect(railActive("/offersx")).toBeNull();
  });

  it("gives Roster the Creators list, smaller plans Your page, and neither while the flag is off", () => {
    const on = { on: true, accounts: 3, canView: true };
    expect(creatorsPlace({ ...on, tier: "roster" })).toBe("list");
    expect(creatorsPlace({ ...on, tier: "roster", accounts: 1 })).toBe("list");
    for (const tier of ["solo", "studio"]) expect(creatorsPlace({ ...on, tier, accounts: 1 })).toBe("yours");
    // An assistant on Roster has no list; nothing shows until the plan is known.
    expect(creatorsPlace({ ...on, tier: "roster", canView: false })).toBeNull();
    expect(creatorsPlace({ ...on, tier: null })).toBeNull();
    expect(creatorsPlace({ on: false, tier: "roster", accounts: 3, canView: true })).toBe("menu");
    expect(creatorsPlace({ on: false, tier: "roster", accounts: 1, canView: true })).toBeNull();
    expect(creatorsPlace({ on: false, tier: "solo", accounts: 1, canView: true })).toBeNull();
  });

  it("lights a clicked address's place, query and hash aside", () => {
    expect(railIdFor("/inbox?account=ig-1")).toBe("inbox");
    expect(railIdFor(FINDS_HREF)).toBe("today");
    expect(railIdFor("/voice?account=ig-2")).toBe("studio");
  });
});

describe("Studio", () => {
  it("has Voice and Offers, and About you only while creatorKnowledge is on", () => {
    expect(studioTabs(false).map((tab) => tab.label)).toEqual(["Voice", "Offers"]);
    expect(studioTabs(true).map((tab) => [tab.label, tab.href])).toEqual([["Voice", "/voice"], ["Offers", "/offers"], ["About you", "/about-you"]]);
  });

  it("knows its tab from the address", () => {
    expect(studioTab("/voice")).toBe("voice");
    expect(studioTab("/offers")).toBe("offers");
    expect(studioTab("/about-you")).toBe("about");
    expect(studioTab("/inbox")).toBeNull();
  });
});

describe("the top bar", () => {
  const labels = (path: string, dealName?: string) => crumbsFor(path, { dealName }).map((crumb) => crumb.label).join(" › ");

  it("names the page, or where it sits", () => {
    expect(labels("/")).toBe("Today");
    expect(labels("/inbox")).toBe("Inbox");
    expect(labels("/thread/t-monsoon")).toBe("Inbox");
    expect(labels("/review")).toBe("Inbox");
    expect(labels("/ledger")).toBe("Revenue");
    expect(labels("/voice")).toBe("Studio › Voice");
    expect(labels("/offers")).toBe("Studio › Offers");
    expect(labels("/about-you")).toBe("Studio › About you");
    expect(labels("/settings")).toBe("Settings");
    expect(labels("/activity")).toBe("Settings › Activity");
    expect(labels("/roster")).toBe("All creators");
    expect(labels("/drafts")).toBe("Today › Ready drafts");
    expect(labels("/no-such-page")).toBe("");
  });

  it("names a creator's page, the new main page and Your page (flag creatorPages)", () => {
    const named = (path: string, context: Parameters<typeof crumbsFor>[1]) => crumbsFor(path, context).map((crumb) => crumb.label).join(" › ");
    expect(named("/roster", { creators: "list" })).toBe("Creators");
    expect(named("/roster/ig-1", { creators: "list" })).toBe("Creators › Creator");
    expect(named("/roster/ig-1", { creators: "list", creatorName: "@diya.moves" })).toBe("Creators › @diya.moves");
    expect(named("/shortlist", { creators: "list" })).toBe("Creators › Shortlist for a brand");
    expect(named("/roster", { creators: "yours" })).toBe("Your page");
    expect(crumbsFor("/shortlist")[0]).toEqual({ label: "Creators", href: "/roster" });
  });

  it("names a deal once it is known, and links back to Deals", () => {
    expect(labels("/deals")).toBe("Deals");
    expect(labels("/deals/deal-expo")).toBe("Deals › Deal");
    expect(labels("/deals/deal-expo", "Pune Run Expo")).toBe("Deals › Pune Run Expo");
    expect(crumbsFor("/deals/deal-expo")[0]).toEqual({ label: "Deals", href: "/deals" });
  });

  it("searches the inbox on the Inbox and its conversations only", () => {
    expect(searchesInbox("/inbox")).toBe(true);
    expect(searchesInbox("/thread/t-monsoon")).toBe(true);
    // Sorting Check keeps the list beside it.
    expect(searchesInbox("/review")).toBe(true);
    for (const path of ["/", "/ledger", "/offers", "/inboxes"]) expect(searchesInbox(path)).toBe(false);
  });

  it("filters through the list's own ?q=, keeping the creator and view", () => {
    expect(inboxSearchHref({ pathname: "/inbox", search: "account=ig-1&view=followups", query: "urban", listShown: true })).toBe("/inbox?account=ig-1&view=followups&q=urban");
    // Clearing drops q and nothing else.
    expect(inboxSearchHref({ pathname: "/inbox", search: "view=check&q=urban", query: "", listShown: true })).toBe("/inbox?view=check");
    expect(inboxSearchHref({ pathname: "/inbox", search: "q=urban", query: "", listShown: true })).toBe("/inbox");
    // Beside the list (large screens) a conversation stays open; narrower, typing goes back to the filtered list.
    expect(inboxSearchHref({ pathname: "/thread/t-monsoon", search: "account=ig-1", query: "sa", listShown: true })).toBe("/thread/t-monsoon?account=ig-1&q=sa");
    expect(inboxSearchHref({ pathname: "/thread/t-monsoon", search: "account=ig-1", query: "sa", listShown: false })).toBe("/inbox?account=ig-1&q=sa");
  });
});

describe("Docky's finds in the rail", () => {
  it("counts a conversation as agreed only while it is open, in the inbox and not a likely scam", () => {
    const thread = { routedTo: "inbox" as const, hasDealSignal: true, state: "open" as const, scamReason: null };
    expect(looksAgreed(thread)).toBe(true);
    expect(looksAgreed({ ...thread, hasDealSignal: false })).toBe(false);
    expect(looksAgreed({ ...thread, state: "closed" as const })).toBe(false);
    expect(looksAgreed({ ...thread, routedTo: "review_queue" as const })).toBe(false);
    expect(looksAgreed({ ...thread, scamReason: "Asks for a fee up front" })).toBe(false);
  });

  it("opens Today at the finds", () => {
    expect(FINDS_HREF).toBe("/#finds");
  });
});
