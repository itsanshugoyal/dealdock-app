"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CalendarDays, ChartNoAxesColumn, Check, List, ListFilter, Search, SlidersHorizontal, X } from "lucide-react";
import { DEAL_PILL_TEXT, dealMoneyFact, type DealPill, type DealType, type DealViewFlags, type DealDto } from "@dealdock/core";
import { DEAL_SORT_TEXT, filterDeals, groupDeals, matchesDealSearch, sortDeals, type DealFilters, type DealSort } from "../../lib/deals-list";
import type { DealEvent } from "../../lib/deals-home";
import type { MoneyWordsContext } from "../../lib/deal-words";
import { dealTypeText } from "../../lib/format";
import { Menu } from "../ui/menu";
import { usePopover } from "../ui/popover";
import { cx } from "../ui/cx";
import { DealsBoard } from "./deals-board";
import { DealsCalendar, type CalendarMode } from "./deals-calendar";
import { DealsListTable } from "./deals-list-table";

export type DealsView = "list" | "board" | "calendar";
export const DEALS_VIEWS: ReadonlyArray<{ id: DealsView; label: string; icon: typeof List }> = [
  { id: "list", label: "List", icon: List },
  { id: "board", label: "Board", icon: ChartNoAxesColumn },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
];

const STAGE_FILTERS: DealPill[] = ["to_make", "with_brand", "ready_to_post", "live", "waiting_payment", "payment_late", "paid"];
const TYPE_FILTERS: DealType[] = ["brand", "coaching", "course", "other"];

function ViewSwitch({ value, onChange }: { value: DealsView; onChange: (view: DealsView) => void }) {
  return (
    <div role="group" aria-label="Show deals as" className="inline-flex rounded-xl bg-inset p-1">
      {DEALS_VIEWS.map(({ id, label, icon: Icon }) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={cx("dd-press inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[14px] font-semibold", value === id ? "bg-surface text-ink shadow-raised" : "text-ink-2 hover:text-ink")}>
          <Icon aria-hidden size={15} />{label}
        </button>
      ))}
    </div>
  );
}

function FilterPopover({ filters, onChange }: { filters: DealFilters; onChange: (next: DealFilters) => void }) {
  const popover = usePopover("end");
  const active = Number(Boolean(filters.stage)) + Number(Boolean(filters.type));
  const radio = (label: string, selected: boolean, onSelect: () => void) => (
    <button key={label} type="button" role="radio" aria-checked={selected} onClick={onSelect} className={cx("dd-press flex h-9 w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-[14px]", selected ? "bg-inset font-semibold text-ink" : "text-ink-2 hover:bg-inset")}>
      {label}{selected && <Check aria-hidden size={15} />}
    </button>
  );
  return (
    <div>
      <button type="button" {...popover.triggerProps} aria-haspopup="dialog" className="dd-press inline-flex h-9 items-center gap-2 rounded-xl bg-surface px-3 text-[14px] font-semibold text-ink shadow-raised ring-1 ring-hairline hover:bg-inset">
        <SlidersHorizontal aria-hidden size={15} />Filter{active > 0 && <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-caption text-on-primary">{active}</span>}
      </button>
      <div {...popover.popoverProps} role="dialog" aria-label="Filter deals" className="dd-popover w-[min(300px,calc(100vw-16px))] p-3">
        <p className="px-3 pb-1 pt-1 text-eyebrow uppercase tracking-[0.08em] text-ink-3">Stage</p>
        <div role="radiogroup" aria-label="Stage">
          {radio("Any stage", !filters.stage, () => onChange({ ...filters, stage: "" }))}
          {STAGE_FILTERS.map((stage) => radio(DEAL_PILL_TEXT[stage], filters.stage === stage, () => onChange({ ...filters, stage })))}
        </div>
        <p className="px-3 pb-1 pt-3 text-eyebrow uppercase tracking-[0.08em] text-ink-3">Type</p>
        <div role="radiogroup" aria-label="Type">
          {radio("Any type", !filters.type, () => onChange({ ...filters, type: "" }))}
          {TYPE_FILTERS.map((type) => radio(dealTypeText(type), filters.type === type, () => onChange({ ...filters, type })))}
        </div>
      </div>
    </div>
  );
}

/**
 * All deals (01 to 04): one card that shows the creator's deals as a list, a board of pieces or a calendar. The view
 * lives in the address (`?view=`) so it can be linked and survives a reload; search, sort and filter belong to the list.
 */
export function AllDeals({ deals, view, onView, ctx, taxPercent, flags, events, nextEventOf, creatorOf, dockyDeals, earnedThisYearMinor, talkingCount, now }: {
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
    const kept = filterDeals(deals.filter((deal) => matchesDealSearch(deal, query)), filters, now);
    return sortDeals(kept, sort, (deal) => { const next = nextEventOf(deal); return next ? Date.parse(next.at) : null; });
  }, [deals, query, filters, sort, now, nextEventOf]);
  const groups = useMemo(() => groupDeals(shown, now), [shown, now]);
  const activeMoney = useMemo(() => groups.active.reduce((sum, deal) => {
    const fact = dealMoneyFact(deal, now, taxPercent);
    return { owed: sum.owed + fact.owedMinor, late: sum.late + fact.lateMinor };
  }, { owed: 0, late: 0 }), [groups.active, now, taxPercent]);

  return (
    <section aria-labelledby="all-deals-heading" className="rounded-card bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 md:px-5">
        <h2 id="all-deals-heading" className="flex items-center gap-2 text-[17px] font-semibold text-ink">All deals <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-inset px-1.5 text-label font-semibold text-ink-2">{deals.length}</span></h2>
        <ViewSwitch value={view} onChange={onView} />
        {view === "board" && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <span className="text-[14px] text-ink-2">Cards are</span>
            <div role="group" aria-label="Cards are" className="inline-flex rounded-xl bg-inset p-1">
              {(["pieces", "deals"] as const).map((id) => <button key={id} type="button" aria-pressed={cards === id} onClick={() => setCards(id)} className={cx("dd-press h-8 rounded-lg px-3 text-[14px] font-semibold", cards === id ? "bg-surface text-ink shadow-raised" : "text-ink-2 hover:text-ink")}>{id === "pieces" ? "Pieces" : "Deals"}</button>)}
            </div>
            <button type="button" aria-pressed={hidePaid} onClick={() => setHidePaid((value) => !value)} className={cx("dd-press inline-flex h-9 items-center gap-2 rounded-xl px-3 text-[14px] font-semibold", hidePaid ? "bg-primary text-on-primary" : "bg-surface text-ink shadow-raised ring-1 ring-hairline hover:bg-inset")}>
              {hidePaid && <Check aria-hidden size={14} />}{hidePaid ? "Hide paid" : "Show paid"}
            </button>
          </div>
        )}
        {view === "calendar" && (
          <div className="ml-auto inline-flex rounded-xl bg-inset p-1" role="group" aria-label="Calendar range">
            {(["month", "week"] as const).map((id) => <button key={id} type="button" aria-pressed={calendarMode === id} onClick={() => setCalendarMode(id)} className={cx("dd-press h-8 rounded-lg px-3 text-[14px] font-semibold", calendarMode === id ? "bg-surface text-ink shadow-raised" : "text-ink-2 hover:text-ink")}>{id === "month" ? "Month" : "Week"}</button>)}
          </div>
        )}
        {view === "list" && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="relative block w-full sm:w-auto">
              <span className="sr-only">Find a deal</span>
              <Search aria-hidden size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a deal" className="dd-input h-9 w-full pl-9 pr-8 text-[14px] sm:w-[172px] sm:focus:w-[240px]" />
              {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 hover:bg-fill"><X aria-hidden size={13} /></button>}
            </label>
            <Menu label={`Sort: ${DEAL_SORT_TEXT[sort]}`} align="end" icon={ListFilter}
              trigger={(props) => <button type="button" {...props} className="dd-press inline-flex h-9 items-center gap-2 rounded-xl bg-surface px-3 text-[14px] font-semibold text-ink shadow-raised ring-1 ring-hairline hover:bg-inset"><ListFilter aria-hidden size={15} />{DEAL_SORT_TEXT[sort]}</button>}
              items={(Object.keys(DEAL_SORT_TEXT) as DealSort[]).map((id) => ({ label: DEAL_SORT_TEXT[id], checked: sort === id, onSelect: () => setSort(id) }))} />
            <FilterPopover filters={filters} onChange={setFilters} />
          </div>
        )}
      </div>
      {view === "list" && filtered && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3 md:px-5">
          {filters.stage && <button type="button" onClick={() => setFilters({ ...filters, stage: "" })} className="dd-press inline-flex h-7 items-center gap-1.5 rounded-full bg-inset px-3 text-label font-semibold text-ink">{DEAL_PILL_TEXT[filters.stage]}<X aria-hidden size={12} /><span className="sr-only">Clear the stage filter</span></button>}
          {filters.type && <button type="button" onClick={() => setFilters({ ...filters, type: "" })} className="dd-press inline-flex h-7 items-center gap-1.5 rounded-full bg-inset px-3 text-label font-semibold text-ink">{dealTypeText(filters.type)}<X aria-hidden size={12} /><span className="sr-only">Clear the type filter</span></button>}
          <button type="button" onClick={() => setFilters({ stage: "", type: "" })} className="text-label font-semibold text-ink-2 hover:text-ink">Clear all</button>
        </div>
      )}
      {view === "list" && (
        shown.length === 0 ? (
          <p role="status" className="border-t border-hairline px-5 py-8 text-center text-body text-ink-2">
            {searching ? <>No deals match &ldquo;{query.trim()}&rdquo;. A brand that hasn&apos;t agreed yet is a conversation: search the <Link href="/inbox" className="font-semibold text-ink underline underline-offset-2">Inbox</Link>.</> : "No deals match those filters."}
          </p>
        ) : (
          <DealsListTable groups={groups} ctx={ctx} taxPercent={taxPercent} nextEventOf={nextEventOf} creatorOf={creatorOf} dockyDeals={dockyDeals} earnedThisYearMinor={earnedThisYearMinor} owedMinor={activeMoney.owed} lateMinor={activeMoney.late} searching={searching} />
        )
      )}
      {view === "board" && <DealsBoard deals={deals} ctx={ctx} flags={flags} now={now} cards={cards} hidePaid={hidePaid} onShowPaid={() => setHidePaid(false)} taxPercent={taxPercent} />}
      {view === "calendar" && <DealsCalendar events={events} deals={deals} ctx={ctx} now={now} mode={calendarMode} flags={flags} />}
      {view === "list" && talkingCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-5 py-3 text-[13.5px] text-ink-2">
          <span>{talkingCount} {talkingCount === 1 ? "conversation" : "conversations"} could become {talkingCount === 1 ? "a deal" : "deals"}.</span>
          <Link href="/inbox" className="font-semibold text-ink hover:underline">Open the Inbox</Link>
        </div>
      )}
    </section>
  );
}
