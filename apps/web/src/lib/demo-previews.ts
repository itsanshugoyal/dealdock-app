import { featureFlags, type FeatureFlags, type FeatureName } from "@dealdock/core";

/**
 * Demo previews: in demo mode only, a person can switch on features that are
 * still off by default (registry defaults are what the demo uses otherwise),
 * to try them on fictional data. The API store never reads this, so a live
 * workspace only ever gets what the server decides (AGENTS.md "Feature flags").
 */
export const DEMO_PREVIEWS = [
  { name: "dealRead", label: "Docky's read", description: "What a brand asked, what your reply needs and what to watch, with your own price." },
  { name: "dealsWorkspace", label: "Deals and deliverables", description: "A Deals tab with each deliverable's status and dates, the brief checklist and Due this week on Today." },
  { name: "creatorKnowledge", label: "About you", description: "Your niche, audience, usual terms and FAQs, so drafts know you." },
  { name: "brandReview", label: "Brand approvals", description: "Send a brand a private link to your draft; they approve it or ask for changes without signing in." },
  { name: "instagramProfileSync", label: "Instagram profile", description: "Followers, engagement, bio and website read from your profile, answers from your deals, and your numbers on your rate card." },
  { name: "postDetection", label: "Posts from Instagram", description: "When you post a deal's reel or post, DealDock asks if it's the one. Yes sets it live and ticks what the caption shows." },
  { name: "paymentDetection", label: "Payments from messages", description: "A \"payment done\" message or a bank's credit alert matched to the deal it pays, with Mark paid one tap away." },
  { name: "draftQueue", label: "Review ready drafts", description: "Today opens every ready draft one after another: their message, Docky's draft to edit, then Approve & send or Skip." },
  { name: "revenueReports", label: "Year and tax", description: "Revenue for a financial year, a quarter or any months: by brand with days to pay, the GST and TDS figures, and an export for your accountant." },
] as const satisfies ReadonlyArray<{ name: FeatureName; label: string; description: string }>;
export type DemoPreviewName = (typeof DEMO_PREVIEWS)[number]["name"];

const KEY = "dealdock-demo-previews";

/** The previews switched on in this browser (demo mode only). */
export function demoPreviews(): Partial<Record<DemoPreviewName, boolean>> {
  if (typeof window === "undefined") return {};
  try {
    const stored = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(DEMO_PREVIEWS.filter(({ name }) => stored[name] === true).map(({ name }) => [name, true]));
  } catch {
    return {};
  }
}

export function setDemoPreview(name: DemoPreviewName, on: boolean): void {
  if (typeof window === "undefined") return;
  const next = { ...demoPreviews(), [name]: on };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode without storage: the switch simply doesn't stick.
  }
}

/** Every preview on or off at once (Settings → Previews, and the demo banner when some are off). */
export function setAllDemoPreviews(on: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(DEMO_PREVIEWS.map(({ name }) => [name, on]))));
  } catch {
    // Private mode without storage: the switches simply don't stick.
  }
}

/** The demo's flags: the registry defaults plus the previews switched on here. */
export function demoFeatures(): FeatureFlags {
  return { ...featureFlags({}), ...demoPreviews() };
}
