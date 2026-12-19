"use client";

import type { ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Download, Ellipsis, Plus, Target } from "lucide-react";
import { Button, IconButton } from "../ui/button";
import { cx } from "../ui/cx";
import { Menu } from "../ui/menu";
import { formatMoney } from "../ui/money-value";
import { Segmented } from "../ui/selection";
import { Avatar } from "../ui/sender";
import type { MoneyContext } from "@dealdock/core";

export interface CreatorOption {
  id: string;
  handle: string;
  /** What they earned in the month on screen, when known. */
  earnedMinor: number | null;
}

/**
 * Revenue's header (02 · B): the view switch (only while revenueReports is on),
 * the month stepper, the creator picker (hidden with one creator), Record a
 * deal (outline) and Export, named for the month. The phone keeps the title
 * and folds Export and the goal into ⋯ (11).
 */
export function RevenueHeader({
  reports, view, onView, monthLabel, shortMonth, canBack, canForward, onBack, onForward, creators, account, onAccount, money,
  canRecord, onRecord, canExport, onExport, onGoal, exportLabel, stepper = true, rangeControls,
}: {
  reports: boolean;
  view: "months" | "year";
  onView: (view: "months" | "year") => void;
  monthLabel: string;
  shortMonth: string;
  canBack: boolean;
  canForward: boolean;
  onBack: () => void;
  onForward: () => void;
  creators: CreatorOption[];
  account: string | undefined;
  onAccount: (id: string | undefined) => void;
  money: MoneyContext;
  canRecord: boolean;
  onRecord: () => void;
  canExport: boolean;
  onExport: () => void;
  onGoal: (() => void) | null;
  exportLabel?: string;
  /** Year and tax brings its own range controls. */
  stepper?: boolean;
  /** Year and tax's presets and Months…, where the stepper sits. */
  rangeControls?: ReactNode;
}) {
  const picked = creators.find((creator) => creator.id === account);
  const label = exportLabel ?? `Export ${shortMonth} CSV`;
  return (
    <header className="flex flex-col gap-3 px-4 pt-4 md:px-8 md:pt-5">
      <div className="flex items-center justify-between gap-3 md:hidden">
        <h1 className="text-title text-ink">Revenue</h1>
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="secondary" icon={Plus} disabled={!canRecord} onClick={onRecord}>Record a deal</Button>
          <Menu label="More Revenue actions" icon={Ellipsis} items={[
            { label, icon: Download, onSelect: onExport, disabled: !canExport },
            ...(onGoal ? [{ label: "Monthly goal", icon: Target, onSelect: onGoal }] : []),
          ]} />
        </div>
      </div>
      <h1 className="sr-only max-md:hidden">Revenue</h1>
      <div className="flex flex-wrap items-center gap-2.5">
        {reports && (
          <Segmented label="Revenue view" value={view} onChange={onView} options={[{ value: "months", label: "By month" }, { value: "year", label: "Year and tax" }]} />
        )}
        {stepper && (
          <div className="inline-flex h-10 items-center rounded-lg bg-surface shadow-[inset_0_0_0_1px_var(--dd-border)]">
            <IconButton label="Previous month" icon={ChevronLeft} size="sm" disabled={!canBack} onClick={onBack} tooltip={false} />
            <span aria-live="polite" className="min-w-[128px] px-1 text-center text-[15px] font-semibold text-ink">{monthLabel}</span>
            <IconButton label="Next month" icon={ChevronRight} size="sm" disabled={!canForward} onClick={onForward} tooltip={false} />
          </div>
        )}
        {!stepper && rangeControls}
        {creators.length > 1 && (
          <Menu
            label="Revenue for"
            align="start"
            items={[
              { label: "All creators", checked: !account, onSelect: () => onAccount(undefined) },
              ...creators.map((creator) => ({
                label: `@${creator.handle}${creator.earnedMinor !== null ? ` · ${formatMoney(creator.earnedMinor, null, "exact", money)}` : ""}`,
                checked: creator.id === account,
                onSelect: () => onAccount(creator.id),
              })),
            ]}
            trigger={(props) => (
              <button {...props} aria-label={`Revenue for: ${picked ? `@${picked.handle}` : "All creators"}`} type="button" className="dd-press inline-flex h-10 items-center gap-2 rounded-lg bg-surface pl-2 pr-3 text-[15px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--dd-border)] hover:bg-inset">
                <span className="flex -space-x-1.5" aria-hidden>
                  {(picked ? [picked] : creators.slice(0, 3)).map((creator) => <Avatar key={creator.id} handle={creator.handle} size={24} className="ring-2 ring-surface" />)}
                </span>
                {picked ? `@${picked.handle}` : "All creators"}
                <ChevronDown aria-hidden size={16} className="text-ink-3" />
              </button>
            )}
          />
        )}
        <div className="ml-auto hidden items-center gap-2 md:flex">
          {view === "months" && <Button size="sm" variant="secondary" icon={Plus} disabled={!canRecord} onClick={onRecord}>Record a deal</Button>}
          <Button size="sm" variant="secondary" icon={Download} disabled={!canExport} onClick={onExport} className={cx(!canExport && "opacity-60")}>{label}</Button>
        </div>
      </div>
    </header>
  );
}
