"use client";

import { creatorsPlace, type CreatorsPlace } from "./frame";
import { useCan, useFeature, useSettings } from "./use-demo";

/** What /roster is for this person: the Creators list, Your page, the old short menu, or nothing (see creatorsPlace). */
export function useCreatorsPlace(): CreatorsPlace {
  const settings = useSettings();
  const on = useFeature("creatorPages");
  const canView = useCan("view_roster");
  return creatorsPlace({ on, tier: settings.data?.tier, accounts: settings.data?.accounts.length ?? 0, canView });
}
