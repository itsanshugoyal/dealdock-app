"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Download, Ellipsis, Plus, Target } from "lucide-react";
import { Button, IconButton } from "../ui/button";
import { cx } from "../ui/cx";
import { Menu } from "../ui/menu";
import { formatMoney } from "../ui/money-value";
import { Segmented } from "../ui/selection";
import { CreatorPicker } from "../ui/creator-picker";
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
  canRecord, noCreator = false, onRecord, canExport, onExport, exportWhy = null, onGoal, exportLabel, stepper = true, rangeControls,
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
  /** Nothing is connected, so there is nobody to record a deal for: the button is absent, not disabled. */
  noCreator?: boolean;
  onRecord: () => void;
  canExport: boolean;
  onExport: () => void;
  /** Why Export is off: "No sales from @ira.wanders in December". */
  exportWhy?: string | null;
  onGoal: (() => void) | null;
  exportLabel?: string;
  /** Year and tax brings its own range controls. */
  stepper?: boolean;
  /** Year and tax's presets and Months…, where the stepper sits. */
  rangeControls?: ReactNode;
}) {
  const label = exportLabel ?? `Export ${shortMonth} CSV`;
  return (
    <header className="flex flex-col gap-3 px-4 pt-4 md:px-8 md:pt-5">
      <div className="flex items-center justify-between gap-3 md:hidden">
        <h1 className="dd-page-title">Revenue</h1>
        <div className="flex items-center gap-1.5">
          {!noCreator && <Button size="sm" variant="secondary" icon={Plus} disabled={!canRecord} onClick={onRecord}>Record a deal</Button>}
          <Menu label="More Revenue actions" icon={Ellipsis} items={[
            { label, icon: Download, onSelect: onExport, disabled: !canExport },
            ...(onGoal ? [{ label: "Monthly goal", icon: Target, onSelect: onGoal }] : []),
          ]} />
        </div>
      </div>
      <h1 className="sr-only max-md:hidden">Revenue</h1>
      <div className="flex flex-wrap items-center gap-2.5">
        {reports && (
          <Segmented label="Revenue view" stretch value={view} onChange={onView} options={[{ value: "months", label: "By month" }, { value: "year", label: "Year and tax" }]} />
        )}
        {stepper && (
          <div className="inline-flex h-9 items-center rounded-[10px] bg-surface shadow-[inset_0_0_0_1px_var(--dd-border),var(--dd-shadow-control)] max-md:h-11">
            <IconButton label="Previous month" icon={ChevronLeft} size="sm" disabled={!canBack} onClick={onBack} tooltip={false} />
            <span aria-live="polite" className="min-w-[120px] px-1 text-center max-md:min-w-[104px] text-[14px] font-semibold text-ink">{monthLabel}</span>
            <IconButton label="Next month" icon={ChevronRight} size="sm" disabled={!canForward} onClick={onForward} tooltip={false} />
          </div>
        )}
        {!stepper && rangeControls}
        {creators.length > 1 && (
          <CreatorPicker
            label="Revenue for"
            short
            className="max-md:ml-auto"
            creators={creators.map((creator) => ({ id: creator.id, handle: creator.handle, note: creator.earnedMinor !== null ? formatMoney(creator.earnedMinor, null, "exact", money) : null }))}
            value={account}
            onPick={(id) => onAccount(id ?? undefined)}
          />
        )}
        <div className="ml-auto hidden items-center gap-2 md:flex">
          {!noCreator && <Button size="sm" variant="secondary" icon={Plus} disabled={!canRecord} onClick={onRecord}>Record a deal</Button>}
          <Button size="sm" variant="secondary" icon={Download} disabled={!canExport} title={exportWhy ?? undefined} aria-description={exportWhy ?? undefined} onClick={onExport} className={cx(!canExport && "opacity-60")}>{label}</Button>
        </div>
      </div>
    </header>
  );
}
