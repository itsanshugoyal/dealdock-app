/**
 * The one feature-flag registry (see AGENTS.md "Feature flags"). The server
 * reads it from its env; the web reads the API's `features` snapshot (GET
 * /dashboard), never env. Each flag: its env var, a safe default, one line on
 * what it gates. Remove a flag once its feature is fully rolled out. A flag that
 * defaults to on is a kill switch: set its env var to "false" to turn it off.
 */
export const FEATURE_FLAGS = {
  invoices: {
    env: "FEATURE_INVOICES_ENABLED",
    default: true,
    description: "GST/VAT invoices: billing details, issuing, PDFs and invoice cover notes. Off in production until a chartered accountant signs off.",
  },
  humanAgent: {
    env: "META_HUMAN_AGENT_ENABLED",
    default: false,
    description: "Instagram's 7-day HUMAN_AGENT reply window. Meta must approve the tag for this app first.",
  },
  insights: {
    env: "META_INSIGHTS_ENABLED",
    default: false,
    description: "\"Fetch from Instagram\" for post results; needs instagram_business_manage_insights through Meta App Review.",
  },
  commentLeads: {
    env: "META_COMMENTS_ENABLED",
    default: false,
    description: "Comment leads: the comments OAuth scope, webhook subscription and processing; needs instagram_business_manage_comments approved.",
  },
  unifiedLogin: {
    env: "META_UNIFIED_LOGIN_ENABLED",
    default: false,
    description: "Instagram API with Unified Login (Facebook Login for Business config, system-user token, graph.facebook.com) for Meta apps created after Oct 2026; needs META_LOGIN_CONFIG_ID.",
  },
  instagramOpenAccess: {
    env: "META_ADVANCED_ACCESS_ENABLED",
    default: false,
    description: "Onboarding drops the private-pilot Instagram Tester steps. On from the Meta review submission (reviewers read onboarding); it changes wording only, so until Advanced Access an account still needs a role on the Meta app.",
  },
  dealRead: {
    env: "FEATURE_DEAL_READ_ENABLED",
    default: true,
    description: "Docky's read of a money message (what they asked, what's missing, what to watch), extracted during classification; the price and exclusivity checks are computed in core.",
  },
  dealsWorkspace: {
    env: "FEATURE_DEALS_WORKSPACE_ENABLED",
    default: true,
    description: "The Deals tab and deal pages: deliverables with status and dates, the brief checklist, and Due this week on Today.",
  },
  creatorKnowledge: {
    env: "FEATURE_CREATOR_KNOWLEDGE_ENABLED",
    default: true,
    description: "About you: niche, audience, default terms, what you won't promote and FAQs that drafts use, plus its optional setup item.",
  },
  instagramProfileSync: {
    env: "FEATURE_INSTAGRAM_PROFILE_SYNC_ENABLED",
    default: true,
    description: "Reads the creator's own Instagram profile (bio, website, followers, recent posts' likes and comments) with instagram_business_basic, so About you and the rate card fill themselves.",
  },
  brandReview: {
    env: "FEATURE_BRAND_REVIEW_ENABLED",
    default: true,
    description: "A private link a creator puts in their reply so a brand can approve a draft or ask for changes without signing in; approvals move the deliverable on.",
  },
  postDetection: {
    env: "FEATURE_POST_DETECTION_ENABLED",
    default: true,
    description: "Reads the creator's recent reels and posts (instagram_business_basic, in the API) and asks whether one is a deal's deliverable; a yes sets it live and ticks what the caption shows.",
  },
  paymentDetection: {
    env: "FEATURE_PAYMENT_DETECTION_ENABLED",
    default: true,
    description: "Reads recent messages for a payment (\"payment done, UTR…\", a bank's credit alert) matched to the deal it pays, and offers Mark paid; nothing is recorded until the creator confirms.",
  },
  draftQueue: {
    env: "FEATURE_DRAFT_QUEUE_ENABLED",
    default: true,
    description: "Today's \"Review ready drafts\": one money message and its draft after another, with Approve & send, Skip or Open conversation. Each send is still approved one by one through the send route.",
  },
  revenueReports: {
    env: "FEATURE_REVENUE_REPORTS_ENABLED",
    default: false,
    description: "Revenue › Year and tax: a financial year, a quarter or any months, revenue by brand with days to pay, GST charged and TDS withheld, and an export for a chartered accountant. Off until an accountant reviews the figures.",
  },
  leaveToMe: {
    env: "FEATURE_LEAVE_TO_ME_ENABLED",
    default: true,
    description: "Leave to me in Studio: on topics the creator keeps (contracts, payment disputes, legal, health, their own), the draft is only their holding line and the conversation is marked for them.",
  },
  creatorPages: {
    env: "FEATURE_CREATOR_PAGES_ENABLED",
    default: true,
    description: "Creators redesign: the desk of creators, a page per creator with the manager's tools, and Your page on Solo and Studio. Off keeps the older All creators page.",
  },
  brandPage: {
    env: "FEATURE_BRAND_PAGE_ENABLED",
    default: true,
    description: "More on the public rate card link: live posts, the next free date and brands worked with, each picked by the creator.",
  },
  brandShortlist: {
    env: "FEATURE_BRAND_SHORTLIST_ENABLED",
    default: true,
    description: "A shortlist of creators for one brand: a private page with their prices and free dates, made by a manager.",
  },
  invoiceLinks: {
    env: "FEATURE_INVOICE_LINKS_ENABLED",
    default: false,
    description: "Copy invoice link: a private page with one invoice, how to pay it and its PDF, that the creator pastes to the brand. Needs invoices. Off until what it shows is reviewed.",
  },
  dockyPage: {
    env: "FEATURE_DOCKY_PAGE_ENABLED",
    default: true,
    description: "Docky's own page: everything he found, drafted and isn't sure of, what he's watching and what he writes from. Off keeps his finds on Today. Reads what other screens already load; no routes of its own.",
  },
} as const satisfies Record<string, { env: string; default: boolean; description: string }>;

export type FeatureName = keyof typeof FEATURE_FLAGS;
export type FeatureFlags = Record<FeatureName, boolean>;
type Env = Record<string, string | undefined>;

export const FEATURE_NAMES = Object.keys(FEATURE_FLAGS) as FeatureName[];

/** Exactly "true" or "false" switches a flag; anything else (unset, "1", "TRUE") keeps its default. */
export function isFeatureEnabled(name: FeatureName, env: Env = process.env): boolean {
  const value = env[FEATURE_FLAGS[name].env];
  return value === "true" ? true : value === "false" ? false : FEATURE_FLAGS[name].default;
}

/** Every flag at once: what the API sends the web as `features`. `{}` gives the defaults. */
export function featureFlags(env: Env = process.env): FeatureFlags {
  return Object.fromEntries(FEATURE_NAMES.map((name) => [name, isFeatureEnabled(name, env)])) as FeatureFlags;
}
