"use client";

import { useMemo } from "react";
import { creatorViews, type CreatorView, type WordsContext } from "../../lib/creators";
import { useMinuteClock } from "../../lib/keyboard";
import { useApp, useCan, useCreators, useDeals, useFeatures, useMoneyContext } from "../../lib/use-demo";

export interface CreatorsDesk {
  /** Null until both the creators and the deals are in. */
  views: CreatorView[] | null;
  /** Creators the plan includes. */
  limit: number;
  failed: boolean;
  error: string | null;
  ctx: WordsContext;
}

/** Everything the Creators pages read, worked out once: one view per creator and the words' context. */
export function useCreatorsDesk(enabled = true): CreatorsDesk {
  const features = useFeatures();
  const on = enabled && features.creatorPages;
  const creators = useCreators(on);
  const deals = useDeals("all");
  const { threads } = useApp();
  const { money, timezone, locale } = useMoneyContext();
  const minute = useMinuteClock();
  const canConnect = useCan("manage_settings") === true;
  const { invoices, dealsWorkspace } = features;
  const rows = on ? creators.data?.creators : undefined;
  const now = useMemo(() => minute || Date.now(), [minute]);
  const views = useMemo(
    () => (rows && deals.data ? creatorViews({ creators: rows, threads, deals: deals.data, now, timeZone: timezone, flags: { invoices, dealsWorkspace } }) : null),
    [rows, deals.data, threads, now, timezone, invoices, dealsWorkspace],
  );
  const ctx = useMemo<WordsContext>(() => ({ now, locale, timeZone: timezone, money, canConnect, dealsWorkspace }), [now, locale, timezone, money, canConnect, dealsWorkspace]);
  const failed = !views && (creators.status === "error" || deals.status === "error");
  return { views, limit: creators.data?.limit ?? 0, failed, error: creators.error ?? deals.error, ctx };
}
