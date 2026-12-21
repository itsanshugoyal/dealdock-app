"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import type { Channel, LeadStage } from "@dealdock/core";
import { isLeadStage, LEAD_STAGES, pipelineStage, stageCounts } from "@dealdock/core";
import { ScanSearch, Search, X } from "lucide-react";
import { accountBigOneThreshold, byValueDesc, followUpDue, isBigOne, isWaiting, needsYou, toCheck } from "../lib/format";
import { formatWorthSum, holdNewRows, inboxGroups, searchThreads } from "../lib/inbox-rules";
import { useMediaQuery, useMinuteClock, useShortcut } from "../lib/keyboard";
import { conversationHref, inboxSearch, inboxView, type InboxView } from "../lib/inbox-navigation";
import { useSorting } from "../lib/sorting";
import { isUnread, useInboxSeen } from "../lib/inbox-seen";
import { accountActiveFor, rowNextStep } from "../lib/next-step";
import { useApp, useClosedThreads, useCommentLeads, useEmailAccounts, useFeature, useLazy, useMoneyContext, useOffers, useSettings, type DemoThread } from "../lib/use-demo";
import { dealChip } from "../lib/deal-work";
import { isOpenLead, leadsInScope, showsComments } from "../lib/comment-leads";
import { CommentLeadsPanel, LeadRow } from "./comment-leads";
import { leadHref } from "./comment-pane";
import { InboxListRow } from "./inbox-row";
import { FilterButton, StageBar } from "./inbox/list-toolbar";
import { CaughtUp, FirstRun, FirstSync, NewRowsPill, NoMatches, ReconnectBanner } from "./inbox/list-states";
import { STAGE_TEXT } from "./pipeline";
import { buttonClasses } from "./ui/button-classes";
import { cx } from "./ui/cx";
import { ChannelMark } from "./ui/channel-mark";
import { CreatorPicker } from "./ui/creator-picker";
import { EmptyState, ErrorState, Skeleton } from "./ui/feedback";
import { appStore } from "../lib/use-demo";

type View = InboxView;
/** The four views you act on, as tabs; Waiting and Closed only show status, so they live in the filter. */
const TABS: Array<{ id: View; label: string }> = [
  { id: "needs", label: "Needs you" },
  { id: "followups", label: "Follow-ups" },
  { id: "check", label: "Check" },
  { id: "comments", label: "Comments" },
];
const VIEW_LABEL: Record<View, string> = { needs: "Needs you", followups: "Follow-ups", check: "Check", comments: "Comments", waiting: "Waiting", closed: "Closed" };

/**
 * What each view lists. Its count, its list, the nav badge and Today's hero all
 * come from these same predicates, so a number always matches what it opens.
 * Closed conversations load on demand and are listed as they arrive; Comments lists comment leads, not conversations.
 */
const VIEW_FILTER: Record<Exclude<View, "closed" | "comments">, (thread: DemoThread) => boolean> = {
  needs: needsYou,
  followups: (thread) => thread.routedTo === "inbox" && followUpDue(thread),
  waiting: isWaiting,
  check: toCheck,
};
const newestFirst = (a: DemoThread, b: DemoThread) => b.lastMessageAt - a.lastMessageAt;
const isChannel = (value: string | null | undefined): value is Channel => value === "instagram" || value === "email";

/**
 * The conversation list: full screen on phones, the left pane of the desk on
 * large screens (Inbox redesign, 16 December). One header row (title, what
 * needs you, the creator picker, a filter for the channel and the status
 * views), four view tabs, then rows biggest first, each with Docky's next step.
 */
export function InboxPane({ selectedId, headingLevel = "h1", className }: { selectedId?: string | null; headingLevel?: "h1" | "h2"; className?: string }) {
  const router = useRouter();
  const pathname = usePathname() ?? "/inbox";
  const params = useSearchParams();
  // Sorting (/review) keeps the Check list beside it, with the card on screen selected (09 · B1).
  const reviewing = pathname === "/review";
  const sorting = useSorting(reviewing);
  const requestedView = reviewing ? "check" : inboxView(params?.get("view"));
  // The filter's Coaching and courses opens the inbox at one stage of the coach pipeline: that list replaces the views.
  const stageParam = params?.get("stage");
  const stage = isLeadStage(stageParam) ? stageParam : null;
  const account = params?.get("account") ?? null;
  const channelParam = params?.get("channel");
  const channel: Channel | null = isChannel(channelParam) ? channelParam : null;
  // Comments shows where keywords are set or leads came in; elsewhere its address opens Needs you.
  const commentLeads = useCommentLeads();
  const commentsShown = showsComments(commentLeads.data, account);
  const view: View = requestedView === "comments" && commentLeads.data && !commentsShown ? "needs" : requestedView;
  const tabs = TABS.filter((item) => item.id !== "comments" || commentsShown);
  const { threads, money, state, loadedAt } = useApp();
  const settings = useSettings();
  const offers = useOffers();
  const query = params?.get("q") ?? "";
  // A search covers every view, Closed included (02 · C); on a coaching stage it stays inside the stage.
  const searchAll = query.trim() !== "" && !stage;
  const closed = useClosedThreads(view === "closed" || searchAll);
  const now = useMinuteClock();
  const seen = useInboxSeen();
  // Deals workspace: a row whose conversation has an agreed deal shows what's due on it ("Reel due Fri").
  const dealsWorkspace = useFeature("dealsWorkspace");
  const openAccess = useFeature("instagramOpenAccess");
  const allDeals = useLazy("deals", () => appStore.loadDeals({ status: "all" }), ["all", undefined], dealsWorkspace);
  const { locale, timezone } = useMoneyContext();
  const chips = useMemo(() => {
    const byThread = new Map<string, NonNullable<typeof allDeals.data>>();
    if (!dealsWorkspace) return new Map<string, ReturnType<typeof dealChip>>();
    for (const deal of allDeals.data ?? []) if (deal.threadId) byThread.set(deal.threadId, [...(byThread.get(deal.threadId) ?? []), deal]);
    return new Map([...byThread].map(([threadId, deals]) => [threadId, dealChip(deals, now || Date.now(), locale, timezone)]));
  }, [dealsWorkspace, allDeals.data, now, locale, timezone]);
  const Heading = headingLevel;
  const firstLoad = loadedAt === null;
  const accounts = settings.data?.accounts ?? [];
  const roster = settings.data?.tier === "roster" && accounts.length > 1;
  // "Reconnect first" on an email row depends on its Gmail inbox, not its creator's Instagram.
  const anyEmail = threads.some((thread) => thread.channel === "email");
  const inboxes = useEmailAccounts(anyEmail);

  const setParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params?.toString() ?? "");
    for (const [key, value] of Object.entries(patch)) if (value) next.set(key, value); else next.delete(key);
    const search = next.toString();
    router.replace(`${reviewing ? "/inbox" : pathname}${search ? `?${search}` : ""}`, { scroll: false });
  };
  const setParam = (key: string, value: string | null) => setParams({ [key]: value });
  const setView = (next: View) => setParams({ view: next === "needs" ? null : next, ...(reviewing ? { item: null } : {}) });

  // Tabs pattern: arrow keys (and Home/End) move the selection along the views.
  const moveTab = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = event.key === "ArrowRight" ? index + 1 : event.key === "ArrowLeft" ? index - 1 : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    const target = tabs[(next + tabs.length) % tabs.length]!;
    setView(target.id);
    const tab = document.getElementById(`inbox-view-${target.id}`);
    tab?.focus();
    tab?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  const reviewHref = account ? `/review?account=${encodeURIComponent(account)}` : "/review";

  // Both channels in this creator scope: only then is the channel filter worth its room.
  const bothChannels = useMemo(() => {
    const inScope = threads.filter((thread) => !account || thread.igAccountId === account);
    return inScope.some((thread) => thread.channel === "email") && inScope.some((thread) => thread.channel !== "email");
  }, [threads, account]);
  const inChannel = (thread: DemoThread) => !channel || !bothChannels || (thread.channel ?? "instagram") === channel;
  const scoped = useMemo(
    () => threads.filter((thread) => (!account || thread.igAccountId === account) && (!channel || !bothChannels || (thread.channel ?? "instagram") === channel)),
    [threads, account, channel, bothChannels],
  );
  const counts = useMemo(() => {
    const count = (id: Exclude<View, "closed" | "comments">) => scoped.filter(VIEW_FILTER[id]).length;
    return { needs: count("needs"), followups: count("followups"), waiting: count("waiting"), check: count("check"), closed: 0 };
  }, [scoped]);
  const commentCount = leadsInScope(commentLeads.data, account).filter((lead) => isOpenLead(lead, now || Date.now())).length;
  // The header's headline: what needs you in this scope and the least it could be worth, whatever the view ("16 need you · ₹7.4L+").
  const needsWorth = useMemo(() => formatWorthSum(scoped.filter(needsYou).map((thread) => thread.estValueMinMinor), money.currency), [scoped, money.currency]);

  // The pipeline counts conversations still open or waiting: recording the sale closes one, so it leaves.
  const pipeline = useMemo(() => scoped.filter((thread) => thread.routedTo === "inbox" && thread.state !== "closed" && pipelineStage(thread) !== null), [scoped]);
  const list = useMemo(() => {
    if (stage) {
      const atStage = pipeline.filter((thread) => pipelineStage(thread) === stage);
      return query.trim() ? searchThreads(atStage, query) : atStage.sort(newestFirst);
    }
    if (searchAll) return searchThreads([...scoped, ...(closed.data ?? []).filter((thread) => (!account || thread.igAccountId === account) && inChannel(thread))], query);
    const source = view === "closed"
      ? (closed.data ?? []).filter((t) => (!account || t.igAccountId === account) && inChannel(t))
      : view === "comments" ? [] : scoped.filter(VIEW_FILTER[view]);
    return [...source].sort(view === "closed" || view === "check" ? newestFirst : byValueDesc);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- inChannel reads channel and bothChannels, listed here
  }, [view, scoped, closed.data, account, query, searchAll, stage, pipeline, channel, bothChannels]);

  // The push's bar for each conversation's own account, so "Big ones" are the ones that notify.
  const bigOne = (thread: DemoThread) => isBigOne(thread, accountBigOneThreshold(money.currency, offers.data, thread.igAccountId));

  // New messages wait behind "N new · Show" so the list never moves under the pointer (rule 10). A conversation the creator
  // moved themselves (reopened, back from waiting) is not new: only one whose last message came after the list was shown waits.
  const scopeKey = `${view}|${account ?? ""}|${channel ?? ""}|${query}|${stage ?? ""}`;
  const [held, setHeld] = useState<{ key: string; ids: string[]; at: number; fresh: string[] } | null>(null);
  const current = held && held.key === scopeKey ? held : null;
  const placed = useMemo(() => {
    if (!current) return { rows: list, waiting: [] as DemoThread[] };
    const known = new Set(current.ids);
    const quiet = list.filter((thread) => !known.has(thread.id) && thread.lastMessageAt <= current.at).map((thread) => thread.id);
    const { shown, waiting } = holdNewRows([...current.ids, ...quiet], list);
    return { rows: shown, waiting };
  }, [current, list]);
  const closedPending = (view === "closed" || searchAll) && !closed.data && closed.status !== "error";
  const ready = !firstLoad && !closedPending && (view !== "comments" || searchAll);
  useEffect(() => {
    if (!ready) return;
    setHeld((prev) => (prev && prev.key === scopeKey ? prev : { key: scopeKey, ids: list.map((thread) => thread.id), at: Date.now(), fresh: [] }));
    // The key alone decides when a new scope is first shown; later changes go through placed/waiting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, scopeKey]);
  const showWaiting = () => setHeld({ key: scopeKey, ids: list.map((thread) => thread.id), at: Date.now(), fresh: placed.waiting.map((thread) => thread.id) });
  useEffect(() => {
    if (!current?.fresh.length) return;
    const timer = window.setTimeout(() => setHeld((prev) => (prev ? { ...prev, fresh: [] } : prev)), 2_200);
    return () => window.clearTimeout(timer);
  }, [current?.fresh]);
  const shownRows = placed.rows;
  const needle = query.trim().replace(/^@/, "").toLowerCase();
  const foundComments = searchAll && commentsShown ? leadsInScope(commentLeads.data, account).filter((lead) => isOpenLead(lead, now || Date.now()) && [lead.commenterHandle, lead.text].some((field) => field.toLowerCase().includes(needle))) : [];
  const resultCount = list.length + foundComments.length;
  const scopeHandle = roster && account ? accounts.find((item) => item.id === account)?.handle ?? null : null;

  const groups: Array<{ id: string; title: string; items: DemoThread[]; worth: string | null }> = view === "needs" && !stage && !searchAll
    ? inboxGroups(shownRows, bigOne, money.currency).map((group) => ({ id: group.id, title: group.title, items: group.threads, worth: group.worthText }))
    : [{ id: view, title: "", items: shownRows, worth: null }];

  const href = (thread: DemoThread) => thread.routedTo === "review_queue"
    ? `/review?item=${encodeURIComponent(thread.id)}${account ? `&account=${encodeURIComponent(account)}` : ""}`
    : conversationHref(thread.id, params ?? new URLSearchParams());

  // j / k move through the list and open the conversation (desk) or focus it (phone).
  const flat = groups.flatMap((group) => group.items);
  useShortcut(["j", "k"], (event) => {
    if (!flat.length) return;
    const index = flat.findIndex((thread) => thread.id === (sorting?.id ?? selectedId));
    const next = event.key === "j" ? Math.min(flat.length - 1, index + 1) : Math.max(0, index - 1);
    const target = flat[index < 0 ? 0 : next];
    if (target) router.push(href(target));
  });
  // "/" focuses whichever search shows: the top bar's from md up, the list's own on phones.
  // Phones search behind an icon (11 · A2): the field replaces the title row while it is open or holds a search.
  const [searchOpen, setSearchOpen] = useState(false);
  const searching = searchOpen || query !== "";
  const closeSearch = () => { setSearchOpen(false); setParam("q", null); };
  useShortcut("/", (event) => {
    event.preventDefault();
    const field = [document.getElementById("inbox-search"), document.getElementById("inbox-search-phone")].find((item) => item?.offsetParent);
    if (field) field.focus();
    else setSearchOpen(true);
  });

  // The desk never shows an empty reading pane: on a wide screen /inbox opens the top conversation of the
  // current view (replace, so Back skips it). Phones keep the list; Comments and Check are answered elsewhere.
  const desk = useMediaQuery("(min-width: 1024px)");
  const top = flat.find((thread) => thread.routedTo !== "review_queue");
  const topId = !firstLoad && desk && !selectedId && pathname === "/inbox" && !searchAll && view !== "comments" && view !== "check" ? top?.id ?? null : null;
  useEffect(() => {
    if (topId) router.replace(conversationHref(topId, params ?? new URLSearchParams()), { scroll: false });
  }, [topId, router, params]);

  const statusView = view === "waiting" || view === "closed" ? view : null;
  const filtered = Boolean(statusView || (channel && bothChannels));
  // Coaching and courses opens at the first stage that has anyone.
  const pipelineCounts = stageCounts(pipeline);
  const firstStage = LEAD_STAGES.find((item) => pipelineCounts[item] > 0) ?? "lead";

  return (
    <div className={cx("flex min-h-0 flex-col bg-list", className)}>
      <div className="px-4 pt-1 md:pt-3.5">
        {/* Desks: one row, what needs you, whose inbox and the filter; the top bar already says "Inbox" (the heading stays
            for screen readers) and its "Search this inbox…" (#inbox-search) filters this list through the same ?q=.
            Phones (11 · A1, A2): the title with a search button and the filter, then what needs you and whose inbox.
            Search swaps the title row for the field and Cancel. */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 md:min-h-10 md:flex-nowrap">
          {searching && (
            <div className="order-1 flex min-h-11 basis-full items-center gap-2 md:hidden">
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">Search conversations</span>
                <Search aria-hidden size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
                <input
                  id="inbox-search-phone"
                  type="search"
                  autoFocus={searchOpen}
                  value={query}
                  onChange={(event) => setParam("q", event.target.value || null)}
                  onKeyDown={(event) => { if (event.key === "Escape") closeSearch(); }}
                  placeholder="Search names, handles, messages"
                  className="dd-input h-10 pl-10 pr-10 [&::-webkit-search-cancel-button]:appearance-none"
                />
                {query && (
                  <button type="button" onClick={() => setParam("q", null)} aria-label="Clear search" className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center after:absolute after:-inset-2 justify-center rounded-full text-ink-3 hover:bg-fill">
                    <X aria-hidden size={15} />
                  </button>
                )}
              </label>
              <button type="button" onClick={closeSearch} className="dd-press inline-flex h-11 shrink-0 items-center px-1 text-label font-semibold text-brand">Cancel</button>
            </div>
          )}
          <Heading className={cx("flex min-h-11 min-w-0 flex-1 items-center text-[26px] font-bold leading-8 tracking-[-0.02em] text-ink max-md:order-1 md:sr-only", searching && "max-md:hidden")}>Inbox</Heading>
          {!searching && (
            <button type="button" aria-label="Search conversations" aria-keyshortcuts="/" onClick={() => setSearchOpen(true)} className="dd-press order-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-inset hover:text-ink md:hidden">
              <Search aria-hidden size={19} />
            </button>
          )}
          <span className={cx("flex shrink-0 max-md:order-3 md:order-last", searching && "max-md:hidden", searchAll && "md:hidden")}>
            <FilterButton
              active={filtered || stage !== null}
              channel={bothChannels ? channel ?? "all" : null}
              onChannel={(next) => setParam("channel", next === "all" ? null : next)}
              view={statusView}
              waitingCount={counts.waiting}
              closedCount={closed.data ? closed.data.filter((thread) => (!account || thread.igAccountId === account) && inChannel(thread)).length : null}
              resultCount={list.length}
              onView={(next) => setParams({ view: next, stage: null })}
              onReset={() => setParams({ view: null, stage: null, channel: null })}
              stages={pipeline.length > 0 || stage ? { count: pipeline.length, on: stage !== null, onToggle: () => setParams(stage ? { stage: null } : { stage: firstStage, view: null }) } : null}
            />
          </span>
          <span aria-hidden className="order-4 h-0 basis-full md:hidden" />
          <p className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink max-md:order-5 md:text-[15px] md:tracking-[-0.01em]">
            {firstLoad || (searchAll && closedPending) ? null : searchAll ? (
              <span role="status">
                {resultCount === 0 ? "No results" : `${resultCount} ${resultCount === 1 ? "result" : "results"}`}
                <span className="font-medium text-ink-3"> for &ldquo;{query.trim()}&rdquo;{scopeHandle && ` in @${scopeHandle}`}</span>
              </span>
            ) : (
              <>
                {counts.needs} need{counts.needs === 1 ? "s" : ""} you
                {needsWorth && <span className="font-medium text-ink-3"> · <span className="text-ink-2">{needsWorth}</span></span>}
              </>
            )}
          </p>
          {searchAll ? (
            <button type="button" onClick={() => setParam("q", null)} className="dd-press dd-hit order-6 hidden h-9 shrink-0 items-center text-label font-semibold text-brand md:inline-flex">Clear<span className="sr-only"> search</span></button>
          ) : roster && (
            <span className="flex shrink-0 max-md:order-6">
              <CreatorPicker
                compact
                label="Creator"
                creators={accounts.map((item) => ({ id: item.id, handle: item.handle, note: threads.filter((thread) => thread.igAccountId === item.id && needsYou(thread)).length || null, reconnect: item.status !== "active" }))}
                allNote={`${threads.filter(needsYou).length} need you`}
                value={account}
                onPick={(id) => setParam("account", id)}
              />
            </span>
          )}
        </div>
        {searchAll ? <div className="mt-1.5 border-b border-hairline" /> : stage ? <StageBar stage={stage} counts={pipelineCounts} onPick={(next) => setParam("stage", next)} /> : (
        <div role="tablist" aria-label="Inbox views" className="dd-scroll-x -mx-4 mt-0.5 flex gap-4 border-b border-hairline px-4 md:mt-1.5">
          {tabs.map((item, index) => {
            const active = view === item.id;
            const count = item.id === "comments" ? commentCount : counts[item.id];
            // With Waiting or Closed open no tab is selected; the first still takes focus.
            const focusable = active || (!tabs.some((tab) => tab.id === view) && index === 0);
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={`inbox-view-${item.id}`}
                aria-selected={active}
                tabIndex={focusable ? 0 : -1}
                onClick={() => setView(item.id)}
                onKeyDown={(event) => moveTab(event, index)}
                className={cx(
                  "dd-press relative inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 text-label font-semibold transition-colors md:h-10 md:text-[13px]",
                  active ? "text-ink" : "text-ink-2 hover:text-ink",
                )}
              >
                {item.label}
                {/* A real space, so the accessible name reads "Check 5", not "Check5". */}
                {count > 0 && <>{" "}<span className={cx("tabular-nums", item.id === "check" ? "text-review" : active ? "text-ink-2" : "text-ink-3")}>{count}</span></>}
                <span aria-hidden className={cx("absolute inset-x-0 bottom-0 h-0.5 rounded-full transition-opacity", active ? "bg-ink opacity-100" : "opacity-0")} />
              </button>
            );
          })}
        </div>
        )}
        {/* An active status view or channel shows as a chip that takes it off. */}
        {!stage && !searchAll && filtered && (
          <div className="flex flex-wrap gap-1.5 pt-2.5" aria-label="Filters on" role="group">
            {statusView && (
              <button type="button" onClick={() => setView("needs")} className="dd-press dd-hit inline-flex h-7 items-center gap-1 rounded-full bg-ink pl-3 pr-2 text-[12.5px] font-semibold text-on-primary" aria-label={`Showing ${VIEW_LABEL[statusView]}. Show Needs you instead`}>
                {VIEW_LABEL[statusView]}{(statusView === "waiting" ? counts.waiting : list.length) > 0 && <span className="tabular-nums opacity-70">{statusView === "waiting" ? counts.waiting : list.length}</span>}<X aria-hidden size={14} />
              </button>
            )}
            {channel && bothChannels && (
              <button type="button" onClick={() => setParam("channel", null)} className="dd-press dd-hit inline-flex h-7 items-center gap-1.5 rounded-full border border-edge bg-surface pl-2.5 pr-2 text-[12.5px] font-semibold text-ink" aria-label={`Only ${channel === "email" ? "Email" : "Instagram"}. Show all channels`}>
                <ChannelMark channel={channel} size={13} />{channel === "email" ? "Email" : "Instagram"}<X aria-hidden size={14} className="text-ink-3" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pb-6">
        {view === "comments" && !stage && !searchAll ? (
          <CommentLeadsPanel account={account} />
        ) : (state === "error" && loadedAt === null) || (view === "closed" && closed.status === "error" && !closed.data) ? (
          <ErrorState thing="your inbox" reason="Check your connection, then try again. Nothing you've drafted is lost." onRetry={() => void (view === "closed" ? appStore.loadClosed() : appStore.refresh())} />
        ) : firstLoad || (closedPending && list.length === 0) ? (
          <div className="space-y-1 px-4 pt-2">
            {[0, 1, 2, 3, 4].map((key) => (
              <div key={key} className="flex items-center gap-3 py-3"><Skeleton className="h-10 w-10 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-3/4" /></div></div>
            ))}
          </div>
        ) : shownRows.length === 0 && placed.waiting.length === 0 && foundComments.length === 0 ? (
          query ? <NoMatches query={query} onClear={() => setParam("q", null)} />
            : threads.length === 0 && !stage ? (accounts.length === 0 && !(inboxes.data?.accounts.length) ? <FirstRun openAccess={openAccess} /> : <FirstSync />)
            : view === "needs" && !stage ? <CaughtUp followUps={counts.followups} check={counts.check} onFollowUps={() => setView("followups")} onCheck={() => setView("check")} />
            : <EmptyList view={view} stage={stage} />
        ) : (
          <>
          {!searchAll && <ReconnectBanner handles={accounts.filter((item) => item.status !== "active").map((item) => item.handle)} />}
          <NewRowsPill count={placed.waiting.length} onShow={showWaiting} />
          {view === "check" && !stage && !searchAll && (
            <div className="mx-2 mt-2 flex items-center gap-3 rounded-xl bg-review-tint px-3 py-2.5">
              <ScanSearch aria-hidden size={18} className="shrink-0 text-review" />
              <p className="min-w-0 flex-1 text-[12.5px] leading-[18px] text-ink-2">
                <b className="block text-[13.5px] font-semibold text-ink">{sorting ? "Sorting one at a time" : "Sort them one at a time"}</b>
                {sorting ? `${sorting.position} of ${sorting.total} · the list follows along` : "A tap each. Nothing is sent."}
              </p>
              {!sorting && <Link href={reviewHref} className={buttonClasses({ variant: "secondary", size: "sm" })}>Start</Link>}
            </div>
          )}
          {groups.map((group) => (
            <section key={group.id} aria-label={group.title || (searchAll ? "Results" : stage ? STAGE_TEXT[stage] : VIEW_LABEL[view])}>
              {group.title ? (
                <h3 className="sticky top-0 z-10 flex items-baseline justify-between bg-list/95 px-4 pb-0.5 pt-2 text-micro uppercase text-ink-3 backdrop-blur md:pb-1 md:pt-3">
                  {group.title}
                  <span className="normal-case tracking-normal tabular-nums">{group.items.length}{group.worth && <> · {group.worth}</>}</span>
                </h3>
              ) : <div className="h-2" />}
              <ul className="flex flex-col gap-0.5">
                {group.items.map((thread) => (
                  <li key={thread.id} className={cx("dd-cv", current?.fresh.includes(thread.id) && "dd-row-new")}>
                    <InboxListRow
                      thread={thread}
                      href={href(thread)}
                      now={now}
                      step={rowNextStep(thread, { accountActive: accountActiveFor(thread, accounts, inboxes.data?.accounts), now })}
                      selected={thread.id === (sorting?.id ?? selectedId)}
                      unread={isUnread(thread, seen)}
                      creator={roster && !account ? accounts.find((item) => item.id === thread.igAccountId)?.handle : null}
                      deal={chips.get(thread.id)?.text ?? null}
                      dealLate={chips.get(thread.id)?.late ?? false}
                      query={query.trim()}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {foundComments.length > 0 && (
            <ul aria-label="Comments" className="mt-0.5 flex flex-col gap-0.5">
              {foundComments.map((lead) => (
                <li key={lead.id}>
                  <LeadRow lead={lead} now={now || Date.now()} creator={roster && !account ? accounts.find((item) => item.id === lead.igAccountId)?.handle ?? null : null} selected={false} href={leadHref(`/inbox${inboxSearch(new URLSearchParams([["view", "comments"], ...(account ? [["account", account]] : [])]))}`, lead.id)} query={query.trim()} />
                </li>
              ))}
            </ul>
          )}
          </>
        )}
      </div>
    </div>
  );
}

function EmptyList({ view, stage = null }: { view: View; stage?: LeadStage | null }) {
  const copy: Record<View, [string, string]> = {
    needs: ["All caught up", "New money DMs land here first, biggest on top."],
    followups: ["No follow-ups due", "When a deal goes quiet for a few days, DealDock drafts a nudge here."],
    waiting: ["Nothing waiting on them", "Move a conversation here after you reply. If it goes quiet for a few days, it moves to Follow-ups."],
    check: ["Nothing to check", "Messages DealDock isn't sure about show up here."],
    comments: ["No keyword comments yet", "People who comment your keywords show up here with a private reply drafted."],
    closed: ["No closed conversations yet", "Record a deal from a conversation and it moves here."],
  };
  const [title, body] = stage ? [`No one at ${STAGE_TEXT[stage]} right now`, "Set a stage in a coaching or course conversation, or connect a booking or payment link in Settings."] : copy[view];
  return <EmptyState as="h2" docky="wink" className="mx-auto max-w-xs py-14" title={title} description={body} />;
}
