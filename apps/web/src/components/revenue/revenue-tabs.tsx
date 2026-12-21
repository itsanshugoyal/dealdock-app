"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowDownWideNarrow, ListFilter, Search, X } from "lucide-react";
import { DEAL_TYPES, type DealType } from "@dealdock/core";
import { dealTypeText } from "../../lib/format";
import { cx } from "../ui/cx";
import { DEAL_TYPE_FILL } from "../ui/label-chip";
import { Menu } from "../ui/menu";
import { MoneyCounter } from "../ui/money-value";
import { Segmented } from "../ui/selection";

export type RevenueTab = "owed" | "sales" | "brands";

/**
 * The three tabs (04–06): Owed to you with its total, Sales and Brands and
 * clients with their counts; on the right the type filter and search, which
 * act on the open tab. Phones get a segmented control (11).
 */
export function RevenueTabs({ tab, onTab, owedMinor, owedShort, owedToday, salesCount, brandsCount, scope, type, onType, typeCounts, query, onQuery, children }: {
  tab: RevenueTab;
  onTab: (tab: RevenueTab) => void;
  owedMinor: number | null;
  /** "\u20b91.4L": the phone's tab has room for this. */
  owedShort: string;
  /** On a past month the tab reads "Owed to you today". */
  owedToday: boolean;
  salesCount: number | null;
  brandsCount: number | null;
  scope: string;
  type: DealType | null;
  onType: (type: DealType | null) => void;
  typeCounts: Partial<Record<DealType, number>>;
  query: string;
  onQuery: (query: string) => void;
  children: ReactNode;
}) {
  const tabs: Array<{ id: RevenueTab; label: string; extra: ReactNode }> = [
    { id: "owed", label: owedToday ? "Owed to you today" : "Owed to you", extra: owedMinor === null ? null : <MoneyCounter countId={`rev-owed-tab-${scope}`} minor={owedMinor} mode="exact" className="text-ink-3" /> },
    { id: "sales", label: "Sales", extra: salesCount ?? null },
    { id: "brands", label: "Brands and clients", extra: brandsCount ?? null },
  ];
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKey = (event: KeyboardEvent, index: number) => {
    const next = event.key === "ArrowRight" ? index + 1 : event.key === "ArrowLeft" ? index - 1 : -2;
    if (next === -2) return;
    event.preventDefault();
    const target = (next + tabs.length) % tabs.length;
    onTab(tabs[target]!.id);
    refs.current[target]?.focus();
  };
  const total = Object.values(typeCounts).reduce((sum, count) => sum + (count ?? 0), 0);
  return (
    <section aria-label="Owed, sales, brands and clients" className="min-w-0 rounded-card bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-hairline px-3 md:px-4">
        <div role="tablist" aria-label="Revenue lists" className="flex min-w-0 gap-1 max-md:hidden">
          {tabs.map((item, index) => {
            const on = item.id === tab;
            return (
              <button
                key={item.id}
                ref={(node) => { refs.current[index] = node; }}
                type="button"
                role="tab"
                id={`rev-tab-${item.id}`}
                aria-selected={on}
                aria-controls="rev-tab-panel"
                tabIndex={on ? 0 : -1}
                onClick={() => onTab(item.id)}
                onKeyDown={(event) => onKey(event, index)}
                className={cx("dd-press relative inline-flex h-[52px] items-center gap-2 whitespace-nowrap px-3 text-[14.5px] font-semibold", on ? "text-ink after:absolute after:inset-x-1.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-ink" : "text-ink-2 hover:text-ink")}
              >
                {item.label}{item.extra !== null && <span className="font-medium text-ink-3">{item.extra}</span>}
              </button>
            );
          })}
        </div>
        <Segmented label="Revenue lists" stretch className="mt-2.5 md:hidden" value={tab} onChange={onTab} options={[{ value: "owed", label: <>Owed{owedMinor !== null && <> <span className="font-medium text-ink-3">{owedShort}</span></>}</> }, { value: "sales", label: <>Sales <span className="font-medium text-ink-3">{salesCount}</span></> }, { value: "brands", label: <>Brands <span className="font-medium text-ink-3">{brandsCount}</span></> }]} />
        <div className="ml-auto flex items-center gap-2 py-2 max-md:ml-0 max-md:w-full max-md:pb-2.5 max-md:pt-0">
          <Menu
            label="Filter by type"
            items={[
              { label: `All types · ${total}`, checked: type === null, onSelect: () => onType(null) },
              ...DEAL_TYPES.map((item) => ({ label: `${dealTypeText(item)} · ${typeCounts[item] ?? 0}`, checked: type === item, disabled: !typeCounts[item], onSelect: () => onType(item) })),
            ]}
            trigger={(props) => (
              <button {...props} type="button" hidden={type !== null} className="dd-press inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-surface px-3 text-[13.5px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--dd-border),var(--dd-shadow-control)] hover:bg-inset [&[hidden]]:hidden">
                <ListFilter aria-hidden size={15} />All types
              </button>
            )}
          />
          {type && <TypeFilterChip type={type} onClear={() => onType(null)} />}
          <RevenueSearch query={query} onQuery={onQuery} label="Search names, handles, invoice numbers and deal titles" />
        </div>
      </div>
      <div id="rev-tab-panel" role="tabpanel" aria-labelledby={`rev-tab-${tab}`} key={`${tab}-${scope}`} className="dd-xfade min-w-0">
        {children}
      </div>
    </section>
  );
}

/** A type that's on is a dark chip, and pressing it takes it off (03 · F3). */
export function TypeFilterChip({ type, onClear }: { type: DealType; onClear: () => void }) {
  return (
    <button type="button" onClick={onClear} aria-label={`Only ${dealTypeText(type)}. Show all types`} className="dd-press inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-primary px-3 text-[13.5px] font-semibold text-on-primary">
      <span aria-hidden className={cx("h-2 w-2 rounded-full", DEAL_TYPE_FILL[type])} />{dealTypeText(type)}<X aria-hidden size={14} className="opacity-70" />
    </button>
  );
}

const TOOL = "dd-press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-[10px] bg-surface px-3 text-[13.5px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--dd-border),var(--dd-shadow-control)] hover:bg-inset";

/** The table's order, in words ("Earned, biggest first"). */
export function SortMenu<T extends string>({ value, options, onPick }: { value: T; options: ReadonlyArray<{ id: T; label: string }>; onPick: (id: T) => void }) {
  return (
    <Menu
      label="Sort the table"
      items={options.map((item) => ({ label: item.label, checked: item.id === value, onSelect: () => onPick(item.id) }))}
      trigger={(props) => <button {...props} type="button" aria-label={`Sort: ${options.find((item) => item.id === value)?.label ?? ""}`} className={TOOL}><ArrowDownWideNarrow aria-hidden size={15} />{options.find((item) => item.id === value)?.label}</button>}
    />
  );
}

/** Search opens into its field in place; Esc clears and closes it. */
export function RevenueSearch({ query, onQuery, label }: { query: string; onQuery: (query: string) => void; label: string }) {
  const [searching, setSearching] = useState(query.length > 0);
  if (!searching) return <button type="button" onClick={() => setSearching(true)} className={TOOL}><Search aria-hidden size={15} />Search</button>;
  return (
    <span className="relative inline-flex max-md:flex-1">
      <Search aria-hidden size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
      <input
        type="search"
        autoFocus
        aria-label={label}
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        onBlur={() => { if (!query) setSearching(false); }}
        onKeyDown={(event) => { if (event.key === "Escape") { onQuery(""); setSearching(false); } }}
        placeholder="Search"
        className="h-9 w-full rounded-[10px] bg-surface pl-8 pr-8 text-[13.5px] text-ink shadow-[inset_0_0_0_1px_var(--dd-border)] outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--dd-ink)] md:w-56"
      />
      {query && <button type="button" aria-label="Clear search" onMouseDown={(event) => event.preventDefault()} onClick={() => onQuery("")} className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 hover:bg-inset"><X aria-hidden size={14} /></button>}
    </span>
  );
}

/** A tab's foot: what's in it on the left, the order or a note on the right (04 · E). */
export function TabFoot({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-b-card border-t border-hairline bg-inset/45 px-4 py-3 text-[13px] text-ink-2">
      <span className="flex flex-wrap items-center gap-x-5 gap-y-1">{left}</span>
      {right && <span className="text-ink-3">{right}</span>}
    </div>
  );
}

/** Nothing matches the search or filter, with a way out (04 · F). */
export function NoMatch({ title, hint, action }: { title: string; hint: string; action?: ReactNode }) {
  return (
    <div className="px-6 py-10 text-center">
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-[13.5px] text-ink-3">{hint}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export const TH = "px-3 py-2.5 text-left text-[12.5px] font-semibold text-ink-3 first:pl-4 last:pr-4";
export const TD = "px-3 py-3 align-middle first:pl-4 last:pr-4";
