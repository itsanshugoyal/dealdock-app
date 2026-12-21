"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpDown, ArrowUpRight, CalendarDays, Check, Kanban, List, MessagesSquare, Search, SearchX, SlidersHorizontal, X } from "lucide-react";
import { DEAL_PILL_TEXT, dealMoneyFact, type DealPill, type DealType, type DealViewFlags, type DealDto } from "@dealdock/core";
import { DEAL_SORT_TEXT, filterDeals, groupDeals, matchesDealSearch, sortDeals, talkingMatch, type DealFilters, type DealSort, type TalkingPerson } from "../../lib/deals-list";
import type { DealEvent } from "../../lib/deals-home";
import type { MoneyWordsContext } from "../../lib/deal-words";
import { dealTypeText } from "../../lib/format";
import { MoneyValue } from "../ui/money-value";
import { Count } from "../ui/card-head";
import { Avatar } from "../ui/sender";
import { Menu } from "../ui/menu";
import { usePopover } from "../ui/popover";
import { cx } from "../ui/cx";
import { DealsBoard } from "./deals-board";
import { DealsCalendar, type CalendarMode } from "./deals-calendar";
import { DealsListTable } from "./deals-list-table";

export type DealsView = "list" | "board" | "calendar";
export const DEALS_VIEWS: ReadonlyArray<{ id: DealsView; label: string; icon: typeof List }> = [
  { id: "list", label: "List", icon: List },
  { id: "board", label: "Board", icon: Kanban },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
];

const STAGE_FILTERS: DealPill[] = ["to_make", "with_brand", "ready_to_post", "live", "waiting_payment", "payment_late", "paid"];
const TYPE_FILTERS: DealType[] = ["brand", "coaching", "course", "other"];

function ViewSwitch({ value, onChange }: { value: DealsView; onChange: (view: DealsView) => void }) {
  return (
    <div role="group" aria-label="Show deals as" className="dd-seg">
      {DEALS_VIEWS.map(({ id, label, icon: Icon }) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className="dd-press">
          <Icon aria-hidden size={14} />{label}
        </button>
      ))}
    </div>
  );
}

/** Filter (04 · C3): one stage and one type; each choice says how many deals it would leave, counted live. */
function FilterPopover({ filters, onChange, deals, now }: { filters: DealFilters; onChange: (next: DealFilters) => void; deals: readonly DealDto[]; now: number }) {
  const popover = usePopover("end");
  const active = Number(Boolean(filters.stage)) + Number(Boolean(filters.type));
  const count = (next: DealFilters) => filterDeals(deals, next, now).length;
  const radio = (label: string, selected: boolean, onSelect: () => void, left: number) => (
    <button key={label} type="button" role="radio" aria-checked={selected} onClick={onSelect} className={cx("dd-press flex h-9 w-full items-center gap-3 rounded-lg px-3 text-left text-[14px]", selected ? "bg-inset font-semibold text-ink" : left === 0 ? "text-ink-3 hover:bg-inset" : "text-ink-2 hover:bg-inset")}>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-[12.5px] font-medium tabular-nums text-ink-3">{left}<span className="sr-only"> {left === 1 ? "deal" : "deals"}</span></span>
      <Check aria-hidden size={15} className={selected ? "" : "invisible"} />
    </button>
  );
  return (
    <div>
      <button type="button" {...popover.triggerProps} aria-haspopup="dialog" className="dd-press dd-tool">
        <SlidersHorizontal aria-hidden size={14} />Filter{active > 0 && <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-caption text-on-primary">{active}</span>}
      </button>
      <div {...popover.popoverProps} role="dialog" aria-label="Filter deals" className="dd-popover w-[min(300px,calc(100vw-16px))] p-3">
        <p className="px-3 pb-1 pt-1 text-eyebrow uppercase text-ink-3">Stage</p>
        <div role="radiogroup" aria-label="Stage">
          {radio("Any stage", !filters.stage, () => onChange({ ...filters, stage: "" }), count({ ...filters, stage: "" }))}
          {STAGE_FILTERS.map((stage) => radio(DEAL_PILL_TEXT[stage], filters.stage === stage, () => onChange({ ...filters, stage }), count({ ...filters, stage })))}
        </div>
        <p className="px-3 pb-1 pt-3 text-eyebrow uppercase text-ink-3">Type</p>
        <div role="radiogroup" aria-label="Type">
          {radio("Any type", !filters.type, () => onChange({ ...filters, type: "" }), count({ ...filters, type: "" }))}
          {TYPE_FILTERS.map((type) => radio(dealTypeText(type), filters.type === type, () => onChange({ ...filters, type }), count({ ...filters, type })))}
        </div>
      </div>
    </div>
  );
}

/**
 * All deals (01 to 04): one card that shows the creator's deals as a list, a board of pieces or a calendar. The view
 * lives in the address (`?view=`) so it can be linked and survives a reload; search, sort and filter belong to the list.
 */
export function AllDeals({ deals, view, onView, ctx, taxPercent, flags, events, nextEventOf, creatorOf, dockyDeals, earnedThisYearMinor, talkingCount, talking, couldBe, now }: {
  deals: readonly DealDto[];
  view: DealsView;
  onView: (view: DealsView) => void;
  ctx: MoneyWordsContext;
  taxPercent: number;
  flags: DealViewFlags;
  events: readonly DealEvent[];
  nextEventOf: (deal: DealDto) => DealEvent | null;
  creatorOf: (deal: DealDto) => string | null;
  dockyDeals: ReadonlySet<string>;
  earnedThisYearMinor: number;
  talkingCount: number;
  /** Who those conversations are with, for the faces on the last line. */
  talking: ReadonlyArray<TalkingPerson>;
  couldBe: { minMinor: number; maxMinor: number } | null;
  now: number;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<DealSort>("next");
  const [filters, setFilters] = useState<DealFilters>({ stage: "", type: "" });
  const [cards, setCards] = useState<"pieces" | "deals">("pieces");
  const [hidePaid, setHidePaid] = useState(true);
  const [calendarMode, setCalendarMode] = useState<CalendarMode>("month");
  const searching = query.trim().length > 0;
  const filtered = Boolean(filters.stage || filters.type);

  const shown = useMemo(() => {
    const found = filterDeals(deals.filter((deal) => matchesDealSearch(deal, query)), filters, now);
    return sortDeals(found, sort, (deal) => { const next = nextEventOf(deal); return next ? Date.parse(next.at) : null; });
  }, [deals, query, filters, sort, now, nextEventOf]);
  // The board and the calendar keep the filters, not the search or the order: they have their own.
  const kept = useMemo(() => (filtered ? filterDeals(deals, filters, now) : deals), [filtered, deals, filters, now]);
  const keptEvents = useMemo(() => { if (!filtered) return events; const ids = new Set(kept.map((deal) => deal.id)); return events.filter((event) => ids.has(event.dealId)); }, [filtered, events, kept]);
  const groups = useMemo(() => groupDeals(shown, now), [shown, now]);
  const activeMoney = useMemo(() => groups.active.reduce((sum, deal) => {
    const fact = dealMoneyFact(deal, now, taxPercent);
    return { owed: sum.owed + fact.owedMinor, late: sum.late + fact.lateMinor };
  }, { owed: 0, late: 0 }), [groups.active, now, taxPercent]);

  return (
    <section aria-labelledby="all-deals-heading" className="rounded-card bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5 md:pl-[18px]">
        <h2 id="all-deals-heading" className="flex items-center gap-2 text-[15px] font-[650] tracking-[-0.015em] text-ink">All deals <Count>{deals.length}</Count></h2>
        <ViewSwitch value={view} onChange={onView} />
        {view === "board" && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <span className="text-[12.8px] text-ink-3">Cards are</span>
            <div role="group" aria-label="Cards are" className="dd-seg">
              {(["pieces", "deals"] as const).map((id) => <button key={id} type="button" aria-pressed={cards === id} onClick={() => setCards(id)} className="dd-press">{id === "pieces" ? "Pieces" : "Deals"}</button>)}
            </div>
            <button type="button" aria-pressed={hidePaid} onClick={() => setHidePaid((value) => !value)} data-on={hidePaid} className="dd-press dd-tool">
              {hidePaid && <Check aria-hidden size={14} />}Hide paid
            </button>
            <FilterPopover filters={filters} onChange={setFilters} deals={deals} now={now} />
          </div>
        )}
        {view === "calendar" && (
          <div className="ml-auto flex flex-wrap items-center gap-2"><div className="dd-seg" role="group" aria-label="Calendar range">
            {(["month", "week"] as const).map((id) => <button key={id} type="button" aria-pressed={calendarMode === id} onClick={() => setCalendarMode(id)} className="dd-press">{id === "month" ? "Month" : "Week"}</button>)}
          </div><FilterPopover filters={filters} onChange={setFilters} deals={deals} now={now} /></div>
        )}
        {view === "list" && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="relative block w-full sm:w-auto">
              <span className="sr-only">Find a deal</span>
              <Search aria-hidden size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a deal" className="dd-tool dd-tool-input h-9 w-full cursor-text pl-8 pr-7 font-medium placeholder:font-semibold placeholder:text-ink-2 sm:h-8 sm:w-[148px] sm:focus:w-[220px] sm:[&:not(:placeholder-shown)]:w-[220px]" />
              {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 hover:bg-fill"><X aria-hidden size={13} /></button>}
            </label>
            <Menu label={`Sort: ${DEAL_SORT_TEXT[sort]}`} align="end" icon={ArrowUpDown}
              trigger={(props) => <button type="button" {...props} className="dd-press dd-tool"><ArrowUpDown aria-hidden size={14} />{DEAL_SORT_TEXT[sort]}</button>}
              items={(Object.keys(DEAL_SORT_TEXT) as DealSort[]).map((id) => ({ label: DEAL_SORT_TEXT[id], checked: sort === id, onSelect: () => setSort(id) }))} />
            <FilterPopover filters={filters} onChange={setFilters} deals={deals} now={now} />
          </div>
        )}
      </div>
      {filtered && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3 md:px-5">
          {filters.stage && <button type="button" onClick={() => setFilters({ ...filters, stage: "" })} className="dd-press dd-hit inline-flex h-7 items-center gap-1.5 rounded-full bg-inset px-2.5 text-[12.5px] font-semibold text-ink">{DEAL_PILL_TEXT[filters.stage]}<X aria-hidden size={12} /><span className="sr-only">Clear the stage filter</span></button>}
          {filters.type && <button type="button" onClick={() => setFilters({ ...filters, type: "" })} className="dd-press dd-hit inline-flex h-7 items-center gap-1.5 rounded-full bg-inset px-2.5 text-[12.5px] font-semibold text-ink">{dealTypeText(filters.type)}<X aria-hidden size={12} /><span className="sr-only">Clear the type filter</span></button>}
          <button type="button" onClick={() => setFilters({ stage: "", type: "" })} className="text-label font-semibold text-ink-2 hover:text-ink">Clear all</button>
        </div>
      )}
      {view === "list" && (
        shown.length === 0 ? (
          <NoDeals query={searching ? query.trim() : null} talking={talking} onClear={() => setQuery("")} />
        ) : (
          <DealsListTable groups={groups} ctx={ctx} taxPercent={taxPercent} nextEventOf={nextEventOf} creatorOf={creatorOf} dockyDeals={dockyDeals} earnedThisYearMinor={earnedThisYearMinor} owedMinor={activeMoney.owed} lateMinor={activeMoney.late} searching={searching} />
        )
      )}
      {view === "board" && <DealsBoard deals={kept} ctx={ctx} flags={flags} now={now} cards={cards} hidePaid={hidePaid} onShowPaid={() => setHidePaid(false)} taxPercent={taxPercent} />}
      {view === "calendar" && <DealsCalendar events={keptEvents} deals={kept} ctx={ctx} now={now} mode={calendarMode} flags={flags} />}
      {view === "list" && talkingCount > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-b-card border-t border-hairline bg-inset/45 px-4 py-3 text-[13px] leading-5 text-ink-2 md:px-[18px]">
          {talking.length > 0 && <span aria-hidden className="flex -space-x-[7px]">{talking.slice(0, 4).map((person) => <Avatar key={person.handle} handle={person.handle} name={person.name} size={26} className="rounded-full ring-2 ring-canvas" />)}</span>}
          <p className="min-w-0 flex-1 basis-64"><span className="font-semibold text-ink">{talkingCount} {talkingCount === 1 ? "conversation" : "conversations"} could become {talkingCount === 1 ? "a deal" : "deals"}</span>{couldBe && <> · could be <MoneyValue minor={couldBe.minMinor} maxMinor={couldBe.maxMinor} /></>} · record one when they say yes</p>
          <Link href="/inbox" className="dd-press dd-hit inline-flex items-center gap-1 text-[13px] font-semibold text-brand hover:text-brand-strong">Open the Inbox<ArrowUpRight aria-hidden size={13} /></Link>
        </div>
      )}
    </section>
  );
}

/**
 * No deal matched (Deals guide 04 · C2). A brand still in talks is a conversation, not a deal: the state names it
 * and opens it, rather than only pointing at the Inbox.
 */
function NoDeals({ query, talking, onClear }: { query: string | null; talking: ReadonlyArray<TalkingPerson>; onClear: () => void }) {
  if (query === null) return <p role="status" className="border-t border-hairline px-5 py-8 text-center text-body text-ink-2">No deals match those filters.</p>;
  const person = talkingMatch(query, talking);
  return (
    <div role="status" className="flex flex-col items-center gap-1.5 border-t border-hairline px-5 py-8 text-center">
      <SearchX aria-hidden size={20} className="mb-1 text-ink-3" />
      <p className="text-[14.5px] font-semibold text-ink">No deal matches &ldquo;{query}&rdquo;</p>
      <p className="max-w-[52ch] text-[13px] leading-5 text-ink-2">
        {person
          ? <>{person.name ?? `@${person.handle}`} is still a conversation, not a deal. Record the deal from there once it&apos;s agreed.</>
          : <>A brand that hasn&apos;t agreed yet is a conversation, so it&apos;s in the Inbox.</>}
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {person
          ? <Link href={`/thread/${encodeURIComponent(person.id)}`} className="dd-press dd-tool"><MessagesSquare aria-hidden size={14} />Open the conversation</Link>
          : <Link href={`/inbox?q=${encodeURIComponent(query)}`} className="dd-press dd-tool"><MessagesSquare aria-hidden size={14} />Search the Inbox</Link>}
        <button type="button" onClick={onClear} className="dd-press dd-tool"><X aria-hidden size={14} />Clear search</button>
      </div>
    </div>
  );
}
