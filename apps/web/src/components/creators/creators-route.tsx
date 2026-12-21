"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useFeature, useFlagsReady, useSettings } from "../../lib/use-demo";
import { AllCreators } from "./all-creators";
import { CreatorPage, HeroSkeleton } from "./creator-page";
import { CreatorsPage } from "./creators-page";
import { YourPage } from "./your-page";

/** /roster: the Creators list on Roster, Your page on Solo and Studio; All creators while creatorPages is off. */
export function RosterRoute() {
  const on = useFeature("creatorPages");
  const settings = useSettings();
  if (!useFlagsReady()) return <HeroSkeleton />;
  if (!on) return <AllCreators />;
  // The plan decides which page this is; until it's known, neither.
  if (!settings.data && settings.status !== "error") return <HeroSkeleton />;
  return settings.data && settings.data.tier !== "roster" ? <YourPage /> : <CreatorsPage />;
}

/** One creator's page while creatorPages is on; without it the address goes to All creators. */
export function CreatorRoute({ id }: { id: string }) {
  const on = useFeature("creatorPages");
  const ready = useFlagsReady();
  const router = useRouter();
  useEffect(() => { if (ready && !on) router.replace("/roster"); }, [ready, on, router]);
  return on ? <CreatorPage id={id} /> : <HeroSkeleton />;
}
