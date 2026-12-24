import { featureFlags, type FeatureFlags, type FeatureName } from "@dealdock/core";

/**
 * Demo previews: in demo mode only, a person can switch any of these features
 * on or off (registry defaults are what the demo uses otherwise), to try them
 * on fictional data or see a workspace where one is off. The API store never
 * reads this, so a live workspace only ever gets what the server decides
 * (AGENTS.md "Feature flags").
 */
export const DEMO_PREVIEWS = [
  { name: "dealRead", label: "Docky's read", description: "What a brand asked, what your reply needs and what to watch, with your own price." },
  { name: "dealsWorkspace", label: "Deals and deliverables", description: "A Deals tab with each deliverable's status and dates, the brief checklist and Due this week on Today." },
  { name: "creatorKnowledge", label: "About you", description: "Your niche, audience, usual terms and FAQs, so drafts know you." },
  { name: "leaveToMe", label: "Leave to me", description: "Topics only you answer, like contracts and payment disputes: the draft is just your holding line, and the conversation is marked for you." },
  { name: "creatorPages", label: "Creators", description: "A page for every creator: what to do next, money, work, what only they can answer, and who on the team looks after them. Solo and Studio get Your page." },
  { name: "brandPage", label: "What brands see", description: "Pick the posts, free dates and brands your rate card link shows. Amounts never show." },
  { name: "brandShortlist", label: "Shortlist for a brand", description: "One private link with the creators you pick, their prices and when they're free. You approve the reply it goes into." },
  { name: "dockyPage", label: "Docky's page", description: "Everything Docky found, drafted and isn't sure of, with what he's watching and what he writes from. Docky in the sidebar opens it." },
  { name: "invoiceLinks", label: "Invoice links", description: "Copy a private link to an invoice: how to pay you, the invoice and its PDF, without signing in. You paste it; DealDock doesn't send it." },
  { name: "brandReview", label: "Brand approvals", description: "Send a brand a private link to your draft; they approve it or ask for changes without signing in." },
  { name: "instagramProfileSync", label: "Instagram profile", description: "Followers, engagement, bio and website read from your profile, answers from your deals, and your numbers on your rate card." },
  { name: "postDetection", label: "Posts from Instagram", description: "When you post a deal's reel or post, DealDock asks if it's the one. Yes sets it live and ticks what the caption shows." },
  { name: "paymentDetection", label: "Payments from messages", description: "A \"payment done\" message or a bank's credit alert matched to the deal it pays, with Mark paid one tap away." },
  { name: "draftQueue", label: "Review ready drafts", description: "Today opens every ready draft one after another: their message, Docky's draft to edit, then Approve & send or Skip." },
  { name: "revenueReports", label: "Year and tax", description: "Revenue for a financial year, a quarter or any months: by brand with days to pay, the GST and TDS figures, and an export for your accountant." },
] as const satisfies ReadonlyArray<{ name: FeatureName; label: string; description: string }>;
export type DemoPreviewName = (typeof DEMO_PREVIEWS)[number]["name"];

const KEY = "dealdock-demo-previews";

/** The previews switched on or off in this browser (demo mode only); the rest keep the registry default. */
export function demoPreviews(): Partial<Record<DemoPreviewName, boolean>> {
  if (typeof window === "undefined") return {};
  try {
    const stored = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(DEMO_PREVIEWS.filter(({ name }) => typeof stored[name] === "boolean").map(({ name }) => [name, stored[name] as boolean]));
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

/**
 * The demo shows comment leads though Meta hasn't approved them, so they aren't
 * a preview in Settings. `commentLeads: false` under the previews' key shows a
 * workspace without them, as the API answers while the flag is off.
 */
export function demoCommentLeads(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return (JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>).commentLeads !== false;
  } catch {
    return true;
  }
}

export const DEMO_PLANS = ["solo", "studio", "roster"] as const;
export type DemoPlan = (typeof DEMO_PLANS)[number];
const PLAN_KEY = "dealdock-demo-plan";

/** The plan this demo shows (Settings → Previews). Roster, with three creators, unless another was picked. */
export function demoPlan(): DemoPlan {
  if (typeof window === "undefined") return "roster";
  try {
    const stored = window.localStorage.getItem(PLAN_KEY);
    return DEMO_PLANS.find((plan) => plan === stored) ?? "roster";
  } catch {
    return "roster";
  }
}
export function setDemoPlan(plan: DemoPlan): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PLAN_KEY, plan);
  } catch {
    // Private mode without storage: the choice simply doesn't stick.
  }
}

/** What the demo opens with: a busy month, or a new account with Instagram not connected yet (Settings → Previews). */
export const DEMO_STARTS = ["busy", "new"] as const;
export type DemoStart = (typeof DEMO_STARTS)[number];
const START_KEY = "dealdock-demo-start";

export function demoStart(): DemoStart {
  if (typeof window === "undefined") return "busy";
  try {
    return window.localStorage.getItem(START_KEY) === "new" ? "new" : "busy";
  } catch {
    return "busy";
  }
}
export function setDemoStart(start: DemoStart): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(START_KEY, start);
  } catch {
    // Private mode without storage: the choice simply doesn't stick.
  }
}

/** The demo's flags: the registry defaults, with the previews switched here on top. */
export function demoFeatures(): FeatureFlags {
  return { ...featureFlags({}), ...demoPreviews() };
}
