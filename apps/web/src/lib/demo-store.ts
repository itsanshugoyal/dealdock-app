"use client";

import {
  BillingProfileInputSchema,
  buildDealRead,
  nextStep as stepFor,
  CreatorKnowledgeSchema,
  EMPTY_KNOWLEDGE,
  relevantFaqs,
  wontDoHits,
  type CreatorKnowledge,
  type KnowledgeResponse,
  withStatus,
  DELIVERABLE_STATUSES,
  REVIEW_LINK_DAYS,
  ReviewDecisionSchema,
  ReviewLinkRequestSchema,
  deliverableStatus,
  isDelivered,
  reviewAnswerable,
  revisionAfterChanges,
  type PublicReviewDto,
  type ReviewDecision,
  type ReviewLinkDto,
  type ReviewLinkRequest,
  PAYMENT_HINT_DAYS,
  SUGGESTION_CAPTION_CHARS,
  captionChecks,
  buildRevenueReport,
  fiscalYearStartMonth,
  minorToDecimal,
  monthCsvHeader,
  monthCsvName,
  rangeCsvHeader,
  rangeCsvName,
  type ReportGiftRow,
  type ReportInvoiceRow,
  daysBetween,
  isValidRange,
  matchPayment,
  monthsIn,
  offersForCreator,
  matchPost,
  type PaymentHintDto,
  type ReportEntryRow,
  type ReportRange,
  type RevenueReportDto,
  type PostSuggestionDto,
  canReplyPrivately,
  checkScam,
  computeInvoice,
  computeReplyWindow,
  defaultReceivedMinor,
  dueFromPaymentDays,
  editDistance,
  exclusivitiesAgainst,
  formatInvoiceNumber,
  forwardStage,
  GST_INVOICE_NUMBER_MAX,
  draftMarks,
  invoiceDeclaration,
  invoiceProof,
  publicInvoice,
  invoiceLineDescription,
  invoiceNumberYear,
  InvoicePartySchema,
  invoiceShareMinor,
  planInvoicePayment,
  APPROVED_BY_HAND,
  BRIEF_ITEM_IDS,
  type DealHistoryEntry,
  type InvoicePaidRequest as InvoicePaidInput,
  type InvoiceVoidRequest,
  type InvoicePaymentDto,
  invoiceTitle,
  dealPaymentsMinor,
  isDealOpen,
  isMoneyOpen,
  isDomainError,
  isNudgeDue,
  isStoryDeliverable,
  missingAddOnPrices,
  LABEL_FOR_DEAL_TYPE,
  noReplyWindow,
  normalizeCommentKeywords,
  normalizeDealTerms,
  normalizeOfferAddOns,
  renewalsDue,
  tagLinks,
  threadRef,
  voiceDisclosureRequired,
  type AudioPreviewResponse,
  type AuditAction,
  type AuditRow,
  type BillingProfileDto,
  type BillingProfileInput,
  type BillingProfileResponse,
  type ChooseAlternativeRequest,
  type ClassificationLabel,
  type CommentLeadDto,
  type CreateSpeakingVoiceRequest,
  type CurrencyCode,
  type DealCreateRequest,
  type DealDto,
  type DealPaidInput,
  type DealPaidRequest,
  type DealTerms,
  type DealType,
  type DealUpdateRequest,
  type DealBriefTerms,
  type DraftContextSummary,
  type DraftDto,
  type DraftRequest,
  type Insights,
  type InvoiceCreateRequest,
  type InvoiceDto,
  type InvoicePaidRequest,
  type InvoicePaidResponse,
  type LeadSourceCreated,
  type LeadSourceCreateRequest,
  type LeadSourceDto,
  type LeadSourcesResponse,
  type RenewalDto,
  type LeadStage,
  type MoneyContext,
  type OfferAddOns,
  type OfferDto,
  type OfferInput,
  type PublicRateCard,
  type SpeakingVoiceDto,
  type StyleCard,
  type ThreadState,
  type VoicePreviewRequest,
  type VoicePreviewResponse,
  type VoiceRuleDto,
  type VoiceRuleScope,
  type VoiceRuleStatus,
  type VoiceSampleDto,
  type VoiceStudio,
  knowledgeSuggestions,
  summarizeInstagramProfile,
  type InstagramProfile,
  DEFAULT_LEAVE_TO_ME,
  leaveTopicOf,
  LeaveToMeSchema,
  BrandPageSchema,
  CreatorNoteRequestSchema,
  CreatorPatchSchema,
  EMPTY_BRAND_PAGE,
  ShortlistRequestSchema,
  type BrandPage,
  type CreatorPatch,
  type CreatorsResponse,
  type ShortlistDto,
  type ShortlistRequest,
  type LeaveToMe,
  type LeaveToMeResponse,
  type LeaveTopic,
  regionAuditAction,
} from "@dealdock/core";
import {
  applyChip, applyInstruction, asEmail, baseDraft, SIGNOFF, DAY, dealDraft, DEMO_ACCOUNT_ID, DEMO_ACCOUNTS, DEMO_BILL_TO, DEMO_BILLING, DEMO_CREATOR, DEMO_EMAIL_INBOX, DEMO_GOAL_MINOR, DEMO_LEAK_BASELINE_MINOR, demoPdf,
  DEMO_MONEY, DEMO_SCANNED, DEMO_TIMEZONE, HOUR, learnedSignals, measureStyle, MINUTE, offerFor, SAMPLE_INBOUND,
  saleConversation, SEED_SALES, SEED_THREADS, seedOffers, seedRules, seedSamples, styleCardFrom, suggestDealFrom, toneWav, wavDataUrl, wavDurationMs,
  WEEKLY_MATCH, WEEKLY_SENT, DEMO_INSTAGRAM_PROFILE, demoPaymentMessages, demoRecentPosts, type DraftSubject, type SeedThread,
  expandDemoDates,
} from "./demo-data";
import { invoiceDueDefault, liveInvoices, usagePriceFor } from "./deals";
import { leadPaymentsOf, leadSourcesView, seedPipeline, type DemoLeadEvent } from "./demo-pipeline";
import { commentReplyDraft, seedCommentKeywords, seedCommentLeads } from "./demo-comment-leads";
import { isCommerceLabel, labelNoun } from "./format";
import { emptySnapshot, failed, IDLE, ready } from "./snapshot";
import {
  demoBrandPage, demoCreatorOffers, demoCreatorProfile, demoCreators, DEMO_EXCLUSIVITY, demoExclusivityEnds, DEMO_KNOWLEDGE, DEMO_POST_LINKS, DEMO_POST_RESULTS, demoLabels, demoNotes, demoPublicShortlist, newDemoShortlist, seedCreatorNotes, type DemoCreatorLabels, type DemoCreatorNote,
} from "./demo-creators";
import { demoCommentLeads, demoFeatures, demoPlan, demoStart, type DemoPlan, type DemoStart } from "./demo-previews";
import { SEED_READS } from "./demo-reads";
import { demoDealHistory, type DemoDealNote } from "./deal-history";
import type {
  AppSnapshot, AppStoreApi, DeliverablePatch, BillingView, CommentLeadsView, DashboardView, DataSummary, DemoLedgerEntry, DemoMessage, DemoThread, EmailAccountView, EmailInboxes,
  LeakScanSummary, LedgerView, MeView, NotificationPrefs, OnboardingInput, OnboardingView, RegionInput, RosterRow, RuleInput,
  SeatView, SendOptions, SendResult, SettingsView, SliceKey,
} from "./types";

/**
 * Demo mode: the whole product loop in the browser on fictional data — no
 * API, no keys. It publishes the same AppSnapshot shape as the API store
 * (rows are row-shaped, details come from `details`), so a screen verified
 * here behaves the same live. Build-time only; never a fallback.
 */

/** A stored demo conversation: the view-model plus the follow-up clock the API keeps server-side. */
type DemoRecord = DemoThread & { nudgeDismissedAt: number | null };
/** Billing details as the API stores them: the workspace's (igAccountId null) or a creator's own, with its numbering. */
interface DemoBillingProfile { igAccountId: string | null; input: BillingProfileInput; numberYear: string; nextNumber: number; updatedAt: string }

type Listener = () => void;
/** The busy month and the new account are kept apart, so trying one never loses what was done in the other. */
const STORAGE_KEYS: Record<DemoStart, string> = { busy: "dealdock-demo-v2", new: "dealdock-demo-new-v1" };
const ACTOR = { seatId: "seat-diya", name: DEMO_CREATOR.name, role: "creator" };
const MANAGER = { seatId: "seat-kabir", name: "Kabir Rao", role: "manager" };
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** The stage moves the API allows (paid is only entered by marking paid, and left only by deleting its sale). */
const STAGE_MOVES: Record<DealDto["stage"], ReadonlyArray<DealDto["stage"]>> = { agreed: ["invoiced", "cancelled"], invoiced: ["agreed", "cancelled"], cancelled: ["agreed"], paid: [] };

interface DemoState {
  /** Bumped when stored rows change meaning (3: canonical audit action names; 4: invoices carry their payments), so older sessions re-seed. */
  version: 7;
  /** A new account (Settings → Previews): it starts empty, and only what's connected or added in it shows. */
  fresh?: boolean;
  threads: DemoRecord[];
  missingFacts: Record<string, string[]>;
  ledger: DemoLedgerEntry[];
  offers: OfferDto[];
  rules: VoiceRuleDto[];
  samples: VoiceSampleDto[];
  overrides: Partial<StyleCard>;
  /** Per Instagram account, as in the API. Sessions saved before this field existed lack it. */
  learningPausedBy?: Record<string, boolean>;
  /** Deals, newest first. Sessions saved before deals existed lack it; restore seeds them. */
  deals?: DealDto[];
  /** Save idempotency key → deal id, so a retried save resolves to the same deal. */
  dealKeys?: Record<string, string>;
  /** Dated notes in each deal's History. Absent until one is written. */
  dealNotes?: DemoDealNote[];
  /** Connected Gmail inboxes. Sessions saved before email existed lack it; restore adds the demo inbox and email threads. */
  emailAccounts?: EmailAccountView[];
  /** Billing details for invoices. Sessions saved before invoices lack it; restore adds the workspace's and the sample invoices. */
  billingProfiles?: DemoBillingProfile[];
  /** Booking and payment tools and what they reported (coach pipeline). Sessions saved before them lack these; restore seeds them. */
  leadSources?: LeadSourceDto[];
  leadEvents?: DemoLeadEvent[];
  /** Comment keywords by Instagram account, and the leads they caught. Sessions saved before comment leads lack both; restore seeds them. */
  commentKeywords?: Record<string, string[]>;
  commentLeads?: CommentLeadDto[];
  /** About you by creator account (preview creatorKnowledge); absent until one is saved. */
  knowledge?: Record<string, { knowledge: CreatorKnowledge; updatedAt: string }>;
  /** Leave to me, by account; an account without one uses the defaults. */
  leaveToMe?: Record<string, LeaveToMe>;
  /** Creators (previews creatorPages, brandPage, brandShortlist): what was changed here; absent until something was. */
  creatorLabels?: Record<string, DemoCreatorLabels>;
  creatorNotes?: DemoCreatorNote[];
  brandPages?: Record<string, BrandPage>;
  shortlists?: ShortlistDto[];
  /** Which creator an activity row without a conversation is about, by row id (the API reads it off the row's entity). */
  creatorRows?: Record<string, string>;
  /** Instagram profiles read so far (preview instagramProfileSync), by creator account; absent in older sessions. */
  instagramProfiles?: Record<string, InstagramProfile>;
  /** The creator's answer per demo post (preview postDetection), by media id; absent until one is answered. */
  postAnswers?: Record<string, "confirmed" | "dismissed">;
  /** Messages the creator said aren't payments (preview paymentDetection); absent until one is dismissed. */
  paymentHintsDismissed?: string[];
  refreshedAt: string;
  /** A style rebuild still running (Your voice). Sessions saved before it lack it. */
  rebuildingSince?: string | null;
  lastDistilledAt: string;
  consent: Record<string, { granted: boolean; consentedAt: string | null; revokedAt: string | null }>;
  speaking: SpeakingVoiceDto;
  sentThisSession: number;
  settings: SettingsView;
  audit: AuditRow[];
  prefs: NotificationPrefs;
  billing: BillingView;
  seats: SeatView[];
  ignoreList: string[];
  businessContext: Record<string, unknown>;
  onboarded: boolean;
  leakScanStartedAt: number | null;
  usedCloseKeys: string[];
  joinedAt: number;
  money: MoneyContext;
}

class DemoStore implements AppStoreApi {
  private state: DemoState | null = null;
  /** Which of the two demo workspaces `state` is. */
  private start: DemoStart = "busy";
  private listeners = new Set<Listener>();
  private snapshotCache: AppSnapshot | null = null;
  private requested = new Set<SliceKey>();
  private detailIds = new Set<string>();
  private historyIds = new Set<string>();
  private ledgerMonth: string | null = null;
  private ledgerAccount: string | null = null;
  private ledgerAccountInvalid = false;
  private dealsQuery: { status?: "open" | "all"; igAccountId?: string } = {};
  private billingAccount: string | null = null;
  private insightsMonths = 6;
  private auditLimit = 100;
  private voiceAccount = DEMO_ACCOUNT_ID;
  private knowledgeAccount = DEMO_ACCOUNT_ID;
  private leaveAccount = DEMO_ACCOUNT_ID;
  private creatorAccount = DEMO_ACCOUNT_ID;
  private brandPageAccount = DEMO_ACCOUNT_ID;
  /** Draft voice-note previews, as the API binds them: a send must carry the clip made for its draft and exact text. */
  private voiceClips = new Map<string, { draftId: string; text: string }>();
  private initializing: Promise<void> | null = null;

  init() {
    if (!this.initializing) {
      this.initializing = Promise.resolve().then(() => {
        this.open();
        this.previewSeeds();
        this.emit();
      });
    }
    return this.initializing;
  }
  async refresh() {
    await this.init();
    if (this.start !== demoStart()) this.open();
    this.previewSeeds();
    this.emit();
  }
  /** Opens the workspace this browser asked for: the one it left, or a newly made one. */
  private open(): DemoState {
    this.start = demoStart();
    this.state = this.restore() ?? (this.start === "new" ? seedNew(Date.now()) : seed(Date.now()));
    return this.state;
  }
  /** What shows what a preview does (a conversation, another creator's own price) is here only while that preview is on. */
  private previewSeeds() {
    // A new account has none of the busy month's extras.
    if (this.s.fresh) return;
    const on = demoFeatures();
    const now = Date.now();
    for (const offer of demoCreatorOffers(now)) {
      const here = this.s.offers.some((item) => item.id === offer.id);
      const wanted = on.creatorPages || on.brandShortlist;
      if (wanted && !here) this.s.offers.push(offer);
      else if (!wanted && here) this.s.offers = this.s.offers.filter((item) => item.id !== offer.id);
    }
    this.s.deals = this.s.deals?.map((deal) => {
      if (deal.id !== "deal-glowtonic" || (deal.terms.exclusivity ?? DEMO_EXCLUSIVITY) !== DEMO_EXCLUSIVITY) return deal;
      const exclusivity = on.creatorPages ? { exclusivity: DEMO_EXCLUSIVITY, exclusivityEndsAt: demoExclusivityEnds(now, DEMO_TIMEZONE) } : { exclusivity: null, exclusivityEndsAt: null };
      return { ...deal, terms: { ...deal.terms, ...exclusivity } };
    });
    // Two pieces that went out have their links, so there's something to pick for the brand page.
    this.s.deals = this.s.deals?.map((deal) => {
      const url = DEMO_POST_LINKS[deal.id];
      const first = deal.terms.deliverables[0];
      if (!url || !first || (first.postUrl ?? url) !== url) return deal;
      const post = on.brandPage ? { postUrl: url, postedAt: first.postedAt ?? first.dueAt, metrics: first.metrics ?? DEMO_POST_RESULTS } : { postUrl: null, postedAt: null, metrics: null };
      return { ...deal, terms: { ...deal.terms, deliverables: [{ ...first, ...post }, ...deal.terms.deliverables.slice(1)] } };
    });
    for (const item of SEED_THREADS) {
      if (!item.preview) continue;
      const here = this.s.threads.some((thread) => thread.id === item.id);
      if (on[item.preview] && !here) this.s.threads.push(this.leaveTheSeed(seedThread(item, now)));
      else if (!on[item.preview] && here) this.s.threads = this.s.threads.filter((thread) => thread.id !== item.id);
    }
  }
  private leaveTheSeed(thread: DemoRecord): DemoRecord {
    const topic = this.leftTopic(thread);
    if (topic && thread.draft) thread.draft = this.holdingDraft(thread, topic, thread.draft);
    return thread;
  }
  /**
   * The demo has no server to ask, so a live refresh only picks up messages a test or a demo script left in
   * sessionStorage under `dealdock-demo-incoming` (a JSON list of { threadId, text, draft }), as if Instagram had sent them; `draft` is the reply Docky then wrote.
   */
  async refreshLive() {
    let incoming: Array<{ threadId?: string; text?: string; draft?: string }> = [];
    try {
      const raw = sessionStorage.getItem("dealdock-demo-incoming");
      if (raw) { sessionStorage.removeItem("dealdock-demo-incoming"); incoming = JSON.parse(raw) as typeof incoming; }
    } catch { return; }
    let changed = false;
    for (const item of Array.isArray(incoming) ? incoming : []) {
      const thread = typeof item.threadId === "string" ? this.thread(item.threadId) : undefined;
      if (!thread || typeof item.text !== "string" || !item.text.trim()) continue;
      const at = Date.now();
      const answered = thread.messages.filter((message) => message.direction === "inbound").at(-1)?.id ?? null;
      thread.messages.push({ id: `${thread.id}-in-${at}`, direction: "inbound", text: item.text, sentAt: at, contentType: "text", origin: null, audio: null });
      thread.state = "open";
      thread.waitingSince = null;
      thread.unreplied = true;
      thread.lastInboundAt = at;
      thread.lastMessageAt = at;
      thread.preview = item.text;
      thread.previewOutbound = false;
      thread.messageCount = thread.messages.length;
      if (item.draft && thread.draft) thread.draft = { ...thread.draft, id: `${thread.draft.id}-${at}`, body: item.draft, version: thread.draft.version + 1, alternatives: [], chosenAlternative: null, replyToMessageId: `${thread.id}-in-${at}` };
      // Until Docky writes the next one, the reply on screen still answers what they said before.
      else if (thread.draft && !thread.draft.replyToMessageId) thread.draft = { ...thread.draft, replyToMessageId: answered };
      changed = true;
    }
    if (changed) this.emit();
  }

  subscribe = (fn: Listener) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getSnapshot = (): AppSnapshot => {
    if (!this.snapshotCache) this.snapshotCache = this.state ? this.project(onPlan(this.state, demoPlan()), Date.now()) : { ...emptySnapshot("idle", 1), features: demoFeatures() };
    return this.snapshotCache;
  };

  private emit() {
    this.snapshotCache = null;
    this.persist();
    this.listeners.forEach((fn) => fn());
  }
  private get s(): DemoState {
    return this.state ?? this.open();
  }
  private thread(id: string): DemoRecord | undefined {
    return this.s.threads.find((thread) => thread.id === id || thread.classificationId === id);
  }
  /** Audit rows carry the API's own action names (AUDIT_ACTIONS), so Activity reads the same in both modes. */
  private audit(action: AuditAction, extra: Partial<AuditRow> = {}, actor: AuditRow["actor"] = ACTOR) {
    this.s.audit.unshift({ id: `audit-${Date.now()}-${this.s.audit.length}`, at: new Date().toISOString(), action, actor, threadId: null, handle: null, editDistance: null, originalDraft: null, finalText: null, asVoice: false, ...extra });
  }
  /** The API's follow-up rule (isNudgeDue in @dealdock/core) on this conversation's clock and the org's delay. */
  private nudgeDue(thread: DemoRecord, now: number): boolean {
    const lastOutbound = [...thread.messages].reverse().find((message) => message.direction === "outbound");
    return isNudgeDue({ state: thread.state, waitingSince: thread.waitingSince, lastOutboundAt: lastOutbound?.sentAt ?? null, nudgeDismissedAt: thread.nudgeDismissedAt }, this.s.settings.nudgeDelayDays, now);
  }

  // ── Projection: the same shapes the API store publishes ────────────────

  private project(state: DemoState, now: number): AppSnapshot {
    const decorated = state.threads.map((thread) => this.decorate(thread, now));
    const rows = decorated
      .filter((thread) => (thread.routedTo === "inbox" ? thread.state !== "closed" && isCommerceLabel(thread.topLabel) : !thread.reviewed))
      .map(rowOf);
    const currentMonth = monthKey(now);
    // As GET /ledger: every row says whose money it is.
    const ledger = state.ledger.filter((entry) => monthKey(entry.closedAt) === currentMonth).map((entry) => ({ ...entry, igAccountId: entryAccount(state, entry) ?? DEMO_ACCOUNT_ID }));
    const details: AppSnapshot["details"] = {};
    for (const id of this.detailIds) {
      const thread = decorated.find((item) => item.id === id);
      details[id] = thread ? ready(thread) : failed(IDLE, "This isn't available. It may belong to another account or have been removed.", 404);
    }
    const has = (key: SliceKey) => this.requested.has(key);
    const dealHistory: AppSnapshot["dealHistory"] = {};
    for (const id of this.historyIds) {
      const deal = (state.deals ?? []).find((item) => item.id === id);
      // As the API: a route that doesn't exist while the deals workspace is off.
      dealHistory[id] = !demoFeatures().dealsWorkspace ? failed(IDLE, "This isn't available.", 404)
        : deal ? ready(demoDealHistory({ deal: withPaid(deal, state.ledger), notes: state.dealNotes ?? [], hints: paymentHintsOf(state, now), suggestions: postSuggestionsOf(state, now), features: demoFeatures() }))
        : failed(IDLE, "This deal isn't in DealDock any more.", 404);
    }
    return {
      ...emptySnapshot("ready", 1),
      // Registry defaults, plus any preview switched on for this demo (never in a live workspace).
      features: demoFeatures(),
      threads: rows,
      ledger,
      money: state.money,
      timezone: state.settings.timezone,
      workspaceName: DEMO_CREATOR.workspace,
      dashboard: dashboardOf(ledger),
      onboarded: state.onboarded,
      state: "ready",
      loadedAt: now,
      details,
      dealHistory,
      closed: has("closed") ? ready(decorated.filter((thread) => thread.state === "closed").map(rowOf).sort((a, b) => b.lastMessageAt - a.lastMessageAt)) : IDLE,
      ledgerView: this.ledgerAccountInvalid ? failed(IDLE, "Creator not found.", 404) : ready(ledgerViewOf(state, this.ledgerMonth ?? currentMonth, this.ledgerAccount)),
      emailAccounts: has("emailAccounts") ? ready({ accounts: state.emailAccounts ?? [], available: true }) : IDLE,
      commentLeads: has("commentLeads") ? ready(commentLeadsOf(state)) : IDLE,
      // As the API: a route that doesn't exist while its preview is off.
      postSuggestions: !has("postSuggestions") ? IDLE : demoFeatures().postDetection ? ready(postSuggestionsOf(state, now)) : failed(IDLE, "This isn't available.", 404),
      paymentHints: !has("paymentHints") ? IDLE : demoFeatures().paymentDetection ? ready(paymentHintsOf(state, now)) : failed(IDLE, "This isn't available.", 404),
      deals: has("deals") ? ready((state.deals ?? []).filter((deal) => (this.dealsQuery.status === "all" || isMoneyOpen(deal)) && (!this.dealsQuery.igAccountId || deal.igAccountId === this.dealsQuery.igAccountId)).map((deal) => withPaid(deal, state.ledger))) : IDLE,
      // The API's rule (core renewalsDue) on the org's calendar.
      renewals: has("renewals") ? ready(renewalsDue((state.deals ?? []).map((deal) => withPaid(deal, state.ledger)), now, state.settings.timezone).map(({ deal, festive }) => ({ deal, festive }))) : IDLE,
      leadSources: has("leadSources") ? ready(leadSourcesView(state.leadSources ?? [], state.leadEvents ?? [])) : IDLE,
      billingProfile: has("billingProfile") ? ready(billingOf(state, this.billingAccount, now)) : IDLE,
      insights: has("insights") ? ready(insightsOf(state, decorated, now, this.insightsMonths)) : IDLE,
      offers: has("offers") ? ready([...state.offers].sort((a, b) => a.sortOrder - b.sortOrder)) : IDLE,
      // As the API: a voice belongs to a connected account.
      voice: !has("voice") ? IDLE : state.settings.accounts.length ? ready(this.studio(state, now)) : failed(IDLE, "Connect an Instagram account first.", 409),
      knowledge: has("knowledge") ? ready(this.knowledgeOf(this.knowledgeAccount)) : IDLE,
      leaveToMe: has("leaveToMe") ? ready(this.leaveToMeOf(this.leaveAccount)) : IDLE,
      // As the API: routes that don't exist while their preview is off.
      creators: !has("creators") ? IDLE : demoFeatures().creatorPages ? ready(this.creatorsOf(state, decorated, now)) : failed(IDLE, "This isn't available.", 404),
      creatorNotes: !has("creatorNotes") ? IDLE : demoFeatures().creatorPages ? ready({ igAccountId: this.creatorAccount, notes: demoNotes(this.notes(), this.creatorAccount, state.seats, ACTOR.seatId) }) : failed(IDLE, "This isn't available.", 404),
      creatorActivity: !has("creatorActivity") ? IDLE : demoFeatures().creatorPages ? ready(this.activityOf(state, this.creatorAccount)) : failed(IDLE, "This isn't available.", 404),
      brandPage: !has("brandPage") ? IDLE : demoFeatures().brandPage ? ready({ igAccountId: this.brandPageAccount, page: state.brandPages?.[this.brandPageAccount] ?? EMPTY_BRAND_PAGE }) : failed(IDLE, "This isn't available.", 404),
      shortlists: !has("shortlists") ? IDLE : demoFeatures().brandShortlist ? ready([...(state.shortlists ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) : failed(IDLE, "This isn't available.", 404),
      audit: has("audit") ? ready(state.audit.slice(0, this.auditLimit)) : IDLE,
      settings: has("settings") ? ready(state.settings) : IDLE,
      me: has("me") ? ready<MeView>({ clerkUserId: "user_demo", orgId: "org_demo", role: "creator", name: DEMO_CREATOR.name, email: DEMO_CREATOR.email, tier: state.settings.tier }) : IDLE,
      notificationPrefs: has("notificationPrefs") ? ready(state.prefs) : IDLE,
      billing: has("billing") ? ready(state.billing) : IDLE,
      seats: has("seats") ? ready(state.seats) : IDLE,
      roster: has("roster") ? ready(rosterOf(state, decorated, ledger)) : IDLE,
      onboarding: has("onboarding") ? ready(this.onboardingView(state)) : IDLE,
      ignoreList: has("ignoreList") ? ready(state.ignoreList) : IDLE,
      dataSummary: has("dataSummary") ? ready(dataSummaryOf(state)) : IDLE,
    };
  }

  /** Recomputes the time- and state-derived fields of one thread; the stored clock stays out of what screens see. */
  private decorate(record: DemoRecord, now: number): DemoThread {
    const state = this.s;
    const { nudgeDismissedAt: _clock, ...thread } = record;
    // Sessions saved before email existed have no channel: they were all Instagram.
    const channel = thread.channel ?? "instagram";
    const inboundAt = thread.lastInboundAt === null ? null : new Date(thread.lastInboundAt);
    const replyWindow = channel === "email" ? noReplyWindow(inboundAt) : computeReplyWindow(inboundAt, new Date(now), state.settings.humanAgentEnabled);
    const last = thread.messages[thread.messages.length - 1];
    const lastInbound = [...thread.messages].reverse().find((message) => message.direction === "inbound");
    const closed = state.ledger.filter((entry) => entry.handle === thread.handle);
    const deals = (state.deals ?? []).filter((deal) => deal.threadId === thread.id).map((deal) => withPaid(deal, state.ledger));
    // As the API: a sale or deal recorded at/after the closing message answers its "looks like a deal" prompt, and an open deal answers any.
    const signalAt = thread.dealSignal ? thread.messages.find((message) => message.id === thread.dealSignal!.messageId)?.sentAt ?? null : null;
    const recorded = [...state.ledger.filter((entry) => entry.threadId === thread.id).map((entry) => entry.closedAt), ...deals.map((deal) => Date.parse(deal.agreedAt))];
    const dealSignal = deals.some(isDealOpen) || (signalAt !== null && recorded.some((at) => at >= signalAt)) ? null : thread.dealSignal;
    const decorated: DemoThread = {
      ...thread,
      channel,
      subject: thread.subject ?? null,
      scamReason: checkScam(lastInbound ? lastInbound.text || lastInbound.audio?.transcript : null).reason,
      replyWindow,
      dealSignal,
      nudgeDue: this.nudgeDue(record, now),
      draftReady: thread.draft !== null,
      hasAudio: thread.messages.some((message) => message.contentType === "audio"),
      hasDealSignal: dealSignal !== null && thread.state !== "closed",
      preview: last ? (last.contentType === "audio" ? last.audio?.transcript ?? "" : last.text) : "",
      previewOutbound: last?.direction === "outbound",
      messageCount: thread.messages.length,
      lastMessageAt: last?.sentAt ?? thread.lastMessageAt,
      canSendVoice: channel === "instagram" && state.speaking.status === "ready" && replyWindow.status !== "closed",
      participant: { ...thread.participant, closedTotalMinor: closed.reduce((sum, entry) => sum + entry.amountMinor, 0), closedDeals: closed.length },
      closedDeals: state.ledger.filter((entry) => entry.threadId === thread.id).map((entry) => ({ id: entry.id, amountMinor: entry.amountMinor, currencyCode: state.money.currency, dealType: entry.dealType, note: entry.note ?? null, closedAt: new Date(entry.closedAt).toISOString() })),
      deals,
      leadStage: thread.leadStage ?? null,
      leadPayments: leadPaymentsOf(state.leadEvents ?? [], thread.id),
      // As the API: a brand conversation shows this creator's running exclusivities with other brands.
      exclusivities: thread.topLabel === "brand_deal" ? exclusivitiesAgainst(state.deals ?? [], { igAccountId: thread.igAccountId ?? DEMO_ACCOUNT_ID, counterpartyHandle: thread.handle }, now) : [],
      ...(demoFeatures().dealRead ? { dealRead: this.dealReadOf(thread, lastInbound?.id ?? null, now) } : {}),
    };
    // As GET /inbox: core nextStep on the row, Docky's read (while its preview is on) and the live draft's missing facts.
    return {
      ...decorated,
      nextStep: stepFor({
        state: decorated.state,
        scamReason: decorated.scamReason,
        dealSignal: decorated.hasDealSignal,
        inReview: decorated.routedTo === "review_queue",
        channel,
        windowClosed: replyWindow.status === "closed",
        unreplied: decorated.unreplied,
        draftReady: decorated.draftReady,
        nudgeDue: decorated.nudgeDue,
        read: decorated.scamReason ? null : decorated.dealRead ?? null,
        missingFacts: decorated.draft?.context?.missingFacts ?? [],
        leftToYou: demoFeatures().leaveToMe && Boolean(decorated.draft?.context?.leftToYou),
      }),
    };
  }

  /** As the API serves it: the seeded read (what the heuristic reader makes of the message) plus core's price and clash checks. */
  private dealReadOf(thread: DemoThread, messageId: string | null, now: number): DemoThread["dealRead"] {
    const extract = SEED_READS[thread.id];
    const lastInbound = [...thread.messages].reverse().find((message) => message.direction === "inbound");
    if (!extract || !messageId || !thread.topLabel || !isCommerceLabel(thread.topLabel) || checkScam(lastInbound ? lastInbound.text || lastInbound.audio?.transcript : null).likely) return null;
    const account = thread.igAccountId ?? DEMO_ACCOUNT_ID;
    return buildDealRead(extract, {
      messageId,
      modelVersion: "heuristic-fallback-1",
      generatedAt: new Date(lastInbound?.sentAt ?? now).toISOString(),
      label: thread.topLabel,
      offers: offersForCreator(this.s.offers.filter((offer) => offer.active), account).sort((a, b) => a.sortOrder - b.sortOrder),
      exclusivities: thread.topLabel === "brand_deal" ? exclusivitiesAgainst(this.s.deals ?? [], { igAccountId: account, counterpartyHandle: thread.handle }, now) : [],
      // As the API: the creator's rules in use, and whether they have replied yet.
      rules: account === DEMO_ACCOUNT_ID ? this.s.rules : [],
      firstReply: !thread.messages.some((message) => message.direction === "outbound"),
    });
  }

  private studio(state: DemoState, now: number): VoiceStudio {
    const accounts = DEMO_ACCOUNTS.filter((item) => state.settings.accounts.some((account) => account.id === item.id));
    const account = accounts.find((item) => item.id === this.voiceAccount) ?? accounts[0]!;
    const consent = state.consent[account.id] ?? { granted: false, consentedAt: null, revokedAt: null };
    // In a new account there's nothing learned or sent yet, so its numbers are blank like any other creator's.
    const primary = account.id === DEMO_ACCOUNT_ID && consent.granted && !state.fresh;
    const included = primary ? state.samples.filter((sample) => !sample.excluded).map((sample) => sample.text) : [];
    const scoped = (scope: VoiceRuleScope, pattern: RegExp) => measureStyle(included.filter((text) => pattern.test(text)), scope);
    const weekStart = mondayOf(now);
    const sentCount = primary ? 86 + state.sentThisSession : 0;
    return {
      igAccountId: account.id,
      handle: account.handle,
      accounts,
      consent,
      // The demo signs in as every creator's own person.
      canConsent: true,
      learningPaused: state.learningPausedBy?.[account.id] ?? false,
      refreshedAt: primary ? state.refreshedAt : null,
      lastDistilledAt: primary ? state.lastDistilledAt : null,
      // As the API: a rebuild clears the card until it is measured again.
      styleCard: included.length >= 3 && !state.rebuildingSince ? styleCardFrom(included) : null,
      overrides: primary ? state.overrides : {},
      measured: included.length ? [
        measureStyle(included, "all"),
        scoped("brand_deal", /rate|brief|collab|deliverables/i),
        scoped("coaching_lead", /slot|weeks|coaching|fees/i),
        scoped("course_inquiry", /batch|cohort|recorded|link/i),
        scoped("nudge", /circling|update/i),
      ] : [],
      rules: primary ? state.rules : [],
      samples: primary ? state.samples : [],
      metrics: primary ? {
        sentCount,
        voiceMatchPct: WEEKLY_MATCH[WEEKLY_MATCH.length - 1]!,
        sentAsIsPct: 41,
        avgEditRatio: 0.16,
        weekly: WEEKLY_MATCH.map((pct, index) => ({
          weekStart: new Date(weekStart - (WEEKLY_MATCH.length - 1 - index) * 7 * DAY).toISOString(),
          sent: WEEKLY_SENT[index]! + (index === WEEKLY_MATCH.length - 1 ? state.sentThisSession : 0),
          voiceMatchPct: pct,
        })),
        byLabel: [
          { label: "brand_deal", sent: 9, voiceMatchPct: 71 },
          { label: "coaching_lead", sent: 14, voiceMatchPct: 79 },
          { label: "course_inquiry", sent: 6, voiceMatchPct: 83 },
          { label: "other_commerce", sent: 3, voiceMatchPct: 67 },
          { label: "nudge", sent: 4, voiceMatchPct: 75 },
        ],
      } : { sentCount: 0, voiceMatchPct: null, sentAsIsPct: null, avgEditRatio: null, weekly: [], byLabel: [] },
      speaking: primary ? state.speaking : { status: "none", provider: null, consentedAt: null, sampleSeconds: 0, disclosureEnabled: true, lastError: null, createdAt: null },
      speechAvailable: state.settings.speechAvailable,
      rebuildingSince: primary ? state.rebuildingSince ?? null : null,
    };
  }

  private onboardingView(state: DemoState): OnboardingView {
    return {
      currencyCode: state.money.currency,
      locale: state.money.locale ?? "en-IN",
      timezone: state.settings.timezone,
      businessContext: state.businessContext,
      igAccounts: state.settings.accounts.map((account) => ({ id: account.id, handle: account.handle, platform: "instagram" as const, status: account.status, ownerAccountId: null, voice: { enabled: true, consentedAt: state.consent[account.id]?.consentedAt ?? null, revokedAt: state.consent[account.id]?.revokedAt ?? null } })),
      voiceConsent: state.settings.voiceConsent,
      complete: state.onboarded,
    };
  }

  // ── Persistence (demo only; sessionStorage, never tenant data) ─────────

  private persist() {
    if (!this.state) return;
    try { sessionStorage.setItem(STORAGE_KEYS[this.start], JSON.stringify(this.state)); } catch { /* storage full/unavailable — demo continues in memory */ }
  }
  private restore(): DemoState | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEYS[this.start]);
      if (!raw) return null;
      const data = JSON.parse(raw) as DemoState;
      // Validate before trusting persisted data; any drift re-seeds instead of rendering a poisoned row.
      const valid = data.version === 7 && Array.isArray(data.threads) && data.threads.every((thread) => typeof thread?.id === "string" && Array.isArray(thread.messages) && thread.participant && thread.replyWindow)
        && Array.isArray(data.ledger) && Array.isArray(data.offers) && Array.isArray(data.rules) && Array.isArray(data.samples) && Boolean(data.settings)
        && (data.deals === undefined || (Array.isArray(data.deals) && data.deals.every((deal) => typeof deal?.id === "string" && Boolean(deal.terms))));
      if (!valid) return null;
      // A session saved before deals existed keeps its data and gains the sample deals.
      data.deals ??= seedDeals(Date.now(), data.threads, data.ledger);
      // One saved before email gains the demo inbox and the seed conversations it lacks (the email threads, the scam DM).
      if (data.emailAccounts === undefined) {
        const now = Date.now();
        data.emailAccounts = seedEmailAccounts(now);
        for (const item of SEED_THREADS) if (!item.preview && !data.threads.some((thread) => thread.id === item.id)) data.threads.push(seedThread(item, now));
      }
      // One saved before invoices gains the billing details and the sample invoices.
      data.billingProfiles ??= [seedInvoices(Date.now(), data)];
      // One saved before the coach pipeline gains the sample tools, reports, stages and renewal.
      if (data.leadSources === undefined || data.leadEvents === undefined) {
        const pipeline = seedPipeline(Date.now(), data);
        data.leadSources = pipeline.sources;
        data.leadEvents = pipeline.events;
      }
      // One saved before comment leads gains the sample keywords and leads.
      data.commentKeywords ??= seedCommentKeywords();
      data.commentLeads ??= seedCommentLeads(Date.now(), data.offers, data.money);
      // A style rebuild cut off by the reload lost its timer: it ends here.
      data.rebuildingSince = null;
      return data;
    } catch {
      return null;
    }
  }

  // ── Threads ────────────────────────────────────────────────────────────

  /** The demo keeps every conversation current by itself. */
  watchThread() { return () => {}; }
  async loadThread(threadId: string) {
    await this.init();
    this.detailIds.add(threadId);
    this.emit();
    return this.getSnapshot().details[threadId]?.data ?? null;
  }
  async loadClosed() {
    await this.init();
    this.requested.add("closed");
    this.emit();
    return this.getSnapshot().closed.data;
  }

  async generateDraft(threadId: string, request: DraftRequest = {}) {
    await this.init();
    await wait(650);
    const thread = this.thread(threadId);
    if (!thread) throw demoError(404, "not_found", "This isn't available. It may belong to another account or have been removed.");
    const consent = this.s.consent[thread.igAccountId ?? DEMO_ACCOUNT_ID];
    if (!consent?.granted) throw demoError(409, "voice_consent_required", "Drafts need permission to learn from your sent replies. Turn it on in Your voice.");
    const purpose = request.purpose ?? null;
    const deal = purpose ? (this.s.deals ?? []).find((item) => item.id === request.dealId && item.threadId === thread.id) : undefined;
    if (purpose && !deal) throw demoError(404, "deal_not_found", "This deal isn't in this conversation any more.");
    // As the API: a cover note goes with an invoice that is still owed.
    const invoice = purpose === "invoice" ? deal?.invoices?.find((item) => item.id === request.invoiceId) : undefined;
    if (purpose === "invoice" && !invoice) throw demoError(404, "not_found", "This invoice isn't on this deal any more.");
    if (invoice && invoice.status !== "issued") throw demoError(409, "invoice_not_open", "This invoice was paid or voided. Draft a new note to send.");
    // As the API: a renewal pitches a brand that already paid.
    if (purpose === "renewal" && deal?.stage !== "paid") throw demoError(409, "deal_not_paid", "Only a paid deal can be pitched again.");
    // Usage rights outlast the payment: a usage note fits any deal that wasn't cancelled.
    if (purpose === "usage_renewal" && deal?.stage === "cancelled") throw demoError(409, "deal_not_open", "This deal was cancelled.");
    // A recap is a reply; a payment reminder, a renewal pitch or a usage note goes out as a follow-up.
    const subject = subjectOf(thread, purpose === "payment_reminder" || purpose === "renewal" || purpose === "usage_renewal" || (!purpose && this.nudgeDue(thread, Date.now())) ? "nudge" : "reply");
    // Revenue's Remind steers a payment reminder by tone ("Gentle: …", "Firm: …", "Final: …"): it picks the words, it isn't added to them.
    const tone = purpose === "payment_reminder" ? /^(gentle|firm|final)\b/i.exec(request.instruction ?? "")?.[1]?.toLowerCase() as "gentle" | "firm" | "final" | undefined : undefined;
    const instruction = tone ? undefined : request.instruction;
    const steering = Boolean(request.chips?.length || instruction);
    const email = thread.channel === "email";
    // Leave to me, as the API: a topic the creator keeps gets only their holding line, unless they typed what to say or asked for an answer anyway.
    const left = !purpose && subject.kind === "reply" && !instruction?.trim() && !request.answerAnyway ? this.leftTopic(thread) : null;
    if (left) {
      thread.draft = this.holdingDraft(thread, left, { id: `d-${thread.id}-${Date.now()}`, version: (thread.draft?.version ?? 0) + 1, chips: request.chips ?? [] });
      this.emit();
      return thread.draft;
    }
    const onTheLine = Boolean(thread.draft?.context?.leftToYou);
    let body = steering && thread.draft && !onTheLine ? thread.draft.body
      : purpose && deal ? dealDraft(purpose, withPaid(deal, this.s.ledger), this.s.money, this.s.settings.timezone, Date.now(), invoice, this.s.offers, tone)
      : baseDraft(subject, this.s.offers, this.s.money);
    if (email && !(steering && thread.draft && !onTheLine)) body = asEmail(body);
    // About you: a fresh reply answers what they asked with the creator's own FAQ answer, as the API's prompt does.
    const faq = !purpose && !(steering && thread.draft) ? this.faqsFor(thread)[0] : undefined;
    if (faq && !body.includes(faq.answer)) body = body.endsWith(SIGNOFF) ? `${body.slice(0, -SIGNOFF.length)}${faq.answer} ${SIGNOFF}` : `${body}\n\n${faq.answer}`;
    for (const chip of request.chips ?? []) body = applyChip(body, chip, subject, this.s.offers, this.s.money);
    if (instruction) body = applyInstruction(body, instruction.slice(0, 200));
    const variants = Math.min(3, Math.max(1, request.variants ?? 1));
    // As the API stores drafts: links to a connected booking or payment tool carry this conversation back.
    const tools = (this.s.leadSources ?? []).map((source) => source.provider);
    const tag = (text: string) => tagLinks(text, threadRef(thread.id), tools);
    body = tag(body);
    const alternatives = variants > 1
      ? [...new Set([body, applyChip(body, "shorter", subject, this.s.offers, this.s.money), applyChip(body, "warmer", subject, this.s.offers, this.s.money), applyChip(body, "longer", subject, this.s.offers, this.s.money)].map(tag))].slice(0, variants)
      : [];
    const draft: DraftDto = {
      id: `d-${thread.id}-${Date.now()}`,
      body,
      kind: subject.kind,
      status: "ready",
      version: (thread.draft?.version ?? 0) + 1,
      label: thread.topLabel,
      instruction: request.instruction ?? null,
      chips: request.chips ?? [],
      alternatives,
      chosenAlternative: alternatives.length ? 0 : null,
      // Offers and price gaps don't shape a recap or a reminder; the deal's own terms do. A usage note without a usage price flags it.
      context: purpose
        ? { ...this.contextFor(thread), offers: [], missingFacts: purpose === "usage_renewal" && deal && usagePriceFor(deal, this.s.offers) === null ? ["your usage-rights price per month"] : [] }
        : this.contextFor(thread),
      purpose,
      invoiceId: invoice?.id ?? null,
      dealId: deal?.id ?? null,
    };
    thread.draft = draft;
    this.emit();
    return draft;
  }
  async chooseAlternative(threadId: string, request: ChooseAlternativeRequest) {
    const thread = this.thread(threadId);
    const draft = thread?.draft;
    if (!thread || !draft || draft.id !== request.draftId || !draft.alternatives[request.alternative]) throw demoError(409, "draft_conflict", "That take is no longer available. Generate a new draft.");
    thread.draft = { ...draft, body: draft.alternatives[request.alternative]!, chosenAlternative: request.alternative };
    this.emit();
    return thread.draft;
  }
  async send(threadId: string, finalText: string, options: SendOptions = {}): Promise<SendResult> {
    await this.init();
    const thread = this.thread(threadId);
    const draft = thread?.draft;
    if (!thread || !draft) throw new Error("A fresh draft is required before you can approve a send.");
    if (typeof options.seenInboundAt === "number" && (thread.lastInboundAt ?? 0) > options.seenInboundAt) throw demoError(409, "newer_message", "They wrote again before this went, so nothing was sent. Read their message, then approve your reply.");
    if (options.draftId && options.draftId !== draft.id) throw demoError(404, "draft_not_found_or_already_sent", "This draft was replaced or already sent, so nothing went out just now. Check the conversation, then approve again.");
    if (!finalText.trim()) throw demoError(400, "send_text_required", "Write a reply before sending.");
    const now = Date.now();
    const window = computeReplyWindow(thread.lastInboundAt === null ? null : new Date(thread.lastInboundAt), new Date(now), this.s.settings.humanAgentEnabled);
    if (thread.channel !== "email" && window.status === "closed") throw demoError(409, "send_window_closed", "Instagram's reply window has closed. Reply from Instagram instead.");
    if (options.asVoice && this.s.speaking.status !== "ready") throw demoError(409, "speaking_voice_not_ready", "Set up your speaking voice before sending voice notes.");
    const invoice = draft.invoiceId ? (this.s.deals ?? []).flatMap((deal) => deal.invoices ?? []).find((item) => item.id === draft.invoiceId) : undefined;
    if (draft.invoiceId && invoice?.status !== "issued") throw demoError(409, "invoice_not_open", "This invoice was paid or voided. Draft a new note to send.");
    if (invoice && options.asVoice) throw demoError(409, "voice_not_supported", "An invoice goes as text with its PDF, not as a voice note.");
    if (options.asVoice) {
      if (!options.voiceClipId) throw demoError(409, "voice_preview_required", "Listen to the voice note first. You approve the exact clip that goes out.");
      const clip = this.voiceClips.get(options.voiceClipId);
      if (clip?.draftId !== draft.id || clip.text !== finalText) throw demoError(409, "voice_preview_stale", "The reply changed since you listened. Listen again, then send.");
    }
    await wait(400);
    const messageId = `m-out-${now}`;
    thread.messages.push({
      id: messageId,
      direction: "outbound",
      text: options.asVoice ? "" : finalText,
      sentAt: now,
      contentType: options.asVoice ? "audio" : "text",
      origin: "dealdock",
      audio: options.asVoice ? demoAudio(finalText, null) : null,
      ...(invoice ? { attachments: [{ partId: invoice.id, filename: `${invoice.number}.pdf`, mimeType: "application/pdf", size: 48_000 }] } : {}),
    });
    thread.draft = null;
    thread.unreplied = false;
    thread.lastMessageAt = now;
    if (thread.state === "waiting") { thread.waitingSince = now; thread.nudgeDismissedAt = null; }
    const distance = editDistance(draft.body, finalText);
    const activeKeys = new Set(this.s.rules.filter((rule) => rule.status !== "candidate").map((rule) => rule.key));
    const learned = learnedSignals(draft.body, finalText, thread.topLabel).filter((signal) => !activeKeys.has(signal.key)).slice(0, 2);
    this.s.sentThisSession += 1;
    this.audit("message.sent", { threadId: thread.id, handle: thread.handle, editDistance: distance, originalDraft: draft.body, finalText, asVoice: Boolean(options.asVoice) });
    // As the API: a renewal pitch that went out answers its prompt.
    const pitched = draft.purpose === "renewal" && draft.dealId ? this.s.deals?.find((deal) => deal.id === draft.dealId && !deal.renewalHandledAt) : undefined;
    if (pitched) this.saveDeal({ ...pitched, renewalHandledAt: new Date(now).toISOString() });
    // As the API records a send: an invoice's cover note marks it sent; a payment reminder counts on the deal's oldest open invoice.
    const sentAt = new Date(now).toISOString();
    if (invoice && !invoice.sentAt) {
      const owner = this.s.deals?.find((deal) => deal.invoices?.some((item) => item.id === invoice.id));
      if (owner) this.saveDeal({ ...owner, invoices: (owner.invoices ?? []).map((item) => (item.id === invoice.id ? { ...item, sentAt } : item)) });
    }
    const reminded = draft.purpose === "payment_reminder" && draft.dealId ? this.s.deals?.find((deal) => deal.id === draft.dealId) : undefined;
    const oldest = reminded?.invoices?.filter((item) => item.status === "issued").sort((a, b) => Date.parse(a.issuedAt) - Date.parse(b.issuedAt))[0];
    if (reminded && oldest) this.saveDeal({ ...reminded, invoices: (reminded.invoices ?? []).map((item) => (item.id === oldest.id ? { ...item, lastRemindedAt: sentAt, remindCount: (item.remindCount ?? 0) + 1, lastRemindedVia: "sent" as const } : item)) });
    this.emit();
    return { status: "accepted", sent: true, intentId: `intent-${now}`, messageId, editDistance: distance, learned, pending: false, ambiguous: false, ...(invoice ? { attachmentSent: true } : {}) };
  }
  async setState(threadId: string, state: ThreadState) {
    const thread = this.thread(threadId);
    if (!thread) return;
    thread.state = state;
    thread.waitingSince = state === "waiting" ? Date.now() : null;
    thread.nudgeDismissedAt = null;
    if (state !== "waiting" && thread.draft?.kind === "nudge") thread.draft = null;
    this.audit("thread.state_changed", { threadId: thread.id, handle: thread.handle, finalText: state });
    this.emit();
  }
  async markSentElsewhere(threadId: string) {
    const thread = this.thread(threadId);
    if (!thread) return;
    // As the API: the creator answered outside DealDock, so it counts as answered and waits; nothing is sent.
    const now = Date.now();
    thread.state = "waiting";
    thread.waitingSince = now;
    thread.unreplied = false;
    thread.nudgeDismissedAt = null;
    thread.draft = null;
    this.audit("thread.sent_elsewhere", { threadId: thread.id, handle: thread.handle });
    this.emit();
    return { state: "waiting" as const, waitingSince: now };
  }
  async dismissNudge(threadId: string) {
    const thread = this.thread(threadId);
    if (!thread) return;
    // Like the API: keep waiting with a fresh clock, so the next follow-up falls due a full delay from now.
    if (thread.state === "waiting") { thread.waitingSince = Date.now(); thread.nudgeDismissedAt = null; }
    if (thread.draft?.kind === "nudge") thread.draft = null;
    this.audit("nudge.dismissed", { threadId: thread.id, handle: thread.handle });
    this.emit();
  }
  async closeDeal(threadId: string, amountMinor: number, dealType: DealType, options: { note?: string; idempotencyKey?: string } = {}) {
    const thread = this.thread(threadId);
    if (!thread) throw demoError(404, "not_found", "This isn't available. It may belong to another account or have been removed.");
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw demoError(400, "invalid_body", "Enter an amount above zero.");
    const key = options.idempotencyKey ?? `close-${threadId}`;
    if (this.s.usedCloseKeys.includes(key)) return; // same sheet submit twice: recorded once
    this.s.usedCloseKeys.push(key);
    await wait(300);
    thread.state = "closed";
    thread.unreplied = false;
    thread.dealSignal = null;
    const entry: DemoLedgerEntry = { id: `sale-${Date.now()}`, threadId: thread.id, channel: thread.channel ?? "instagram", handle: thread.handle, dealType, amountMinor, closedAt: Date.now(), note: options.note || undefined };
    this.s.ledger.unshift(entry);
    this.audit("ledger.created", { threadId: thread.id, handle: thread.handle });
    this.emit();
  }
  async review(id: string, outcome: "confirmed" | "overridden", label?: ClassificationLabel) {
    const thread = this.thread(id);
    if (!thread) return;
    const classification = thread.messages[0]?.classification;
    const effective = outcome === "overridden" && label ? label : (classification?.label ?? "uncertain");
    thread.reviewed = true;
    thread.routedTo = "inbox";
    thread.topLabel = effective;
    if (classification) { classification.label = effective; classification.reviewedAt = new Date().toISOString(); }
    this.audit("classification.reviewed", { threadId: thread.id, handle: thread.handle, finalText: effective });
    this.emit();
  }

  // ── Ledger, insights, audit ────────────────────────────────────────────

  async loadLedger(month?: string, igAccountId?: string) {
    await this.init();
    this.ledgerAccountInvalid = Boolean(igAccountId && !this.s.settings.accounts.some((account) => account.id === igAccountId));
    this.ledgerMonth = month ?? null;
    this.ledgerAccount = igAccountId ?? null;
    this.emit();
    return this.getSnapshot().ledgerView.data;
  }
  async updateLedger(entryId: string, body: Partial<Pick<DemoLedgerEntry, "amountMinor" | "dealType" | "note">> & { closedOn?: string }) {
    const entry = this.s.ledger.find((item) => item.id === entryId);
    if (!entry) throw demoError(404, "not_found", "This sale isn't in the record any more.");
    if (body.amountMinor !== undefined && (!Number.isSafeInteger(body.amountMinor) || body.amountMinor <= 0)) throw demoError(400, "invalid_body", "Enter an amount above zero.");
    const { closedOn, ...fields } = body;
    // As the API: the day the money arrived, at 12:00 in the workspace's time zone, never in the future.
    if (closedOn !== undefined) {
      const closedAt = /^\d{4}-\d{2}-\d{2}$/.test(closedOn) ? zonedNoon(closedOn, this.s.settings.timezone) : NaN;
      if (!Number.isFinite(closedAt)) throw demoError(400, "invalid_body", "Pick a day.");
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: this.s.settings.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      if (closedOn > today) throw demoError(400, "future_date", "Pick a day that has already happened.");
      entry.closedAt = closedAt;
      this.s.ledger.sort((a, b) => b.closedAt - a.closedAt);
    }
    Object.assign(entry, Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)));
    this.audit("ledger.updated", { threadId: entry.threadId, handle: entry.handle });
    this.emit();
  }
  async deleteLedger(entryId: string) {
    const entry = this.s.ledger.find((item) => item.id === entryId);
    this.s.ledger = this.s.ledger.filter((item) => item.id !== entryId);
    // As the API: a deal's payment entry going reopens the deal (and the invoice it paid), since the money no longer stands.
    const owner = entry?.dealId ? this.s.deals?.find((item) => item.id === entry.dealId) : undefined;
    if (owner) {
      // The payment goes; the invoice's other payments stay, and it reopens unless they still cover its total.
      const invoices = owner.invoices?.map((item) => (item.id === entry?.invoiceId ? withoutPayment(item, entry.id) : item));
      this.saveDeal({ ...owner, invoices, ...(owner.stage === "paid" ? { stage: owner.invoicedAt ? "invoiced" as const : "agreed" as const, paidAt: null, receivedMinor: null, tdsMinor: null } : {}), updatedAt: new Date().toISOString() });
    }
    if (entry) this.audit("ledger.deleted", { threadId: entry.threadId, handle: entry.handle });
    this.emit();
  }
  async download(path: string, fallbackName: string) {
    if (typeof document === "undefined") return;
    const state = this.s;
    const request = new URL(path, "http://demo.local");
    const account = request.searchParams.get("igAccountId");
    const month = request.searchParams.get("month");
    if (request.pathname === "/ledger/export.csv" && account && !state.settings.accounts.some((item) => item.id === account)) throw demoError(404, "ig_account_not_in_org", "Creator not found.");
    if (request.pathname === "/ledger/report.csv") {
      const range = { from: request.searchParams.get("from") ?? "", to: request.searchParams.get("to") ?? "" };
      if (!demoFeatures().revenueReports) throw demoError(404, "feature_disabled", "This isn't available.");
      if (!isValidRange(range)) throw demoError(400, "invalid_query", "Pick a start before the end, two years at most.");
      const months = new Set(monthsIn(range));
      const lines = reportRowsOf(state, account).entries.filter((line) => months.has(line.month)).sort((a, b) => a.date.localeCompare(b.date));
      const money = (value: number | null) => (value === null ? "" : minorToDecimal(value));
      // As the API's report CSV (Pinned 5): fees in rupees, with the invoice's GST and total and the TDS kept.
      const csv = [rangeCsvHeader(state.money.currency),
        ...lines.map((line) => [line.date, line.name ?? line.handle, line.creatorHandle, line.dealType, line.dealTitle ?? line.note ?? "", line.invoiceNumber ?? "", minorToDecimal(line.amountMinor), money(line.invoiceTaxMinor), money(line.invoiceTotalMinor), money(line.tdsMinor)].map(csvCell).join(","))].join("\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = rangeCsvName(range, fiscalYearStartMonth(state.money.currency));
      link.click();
      URL.revokeObjectURL(url);
      return;
    }
    const selected = scopedLedger(state, account).filter((entry) => !month || monthKey(entry.closedAt) === month);
    // No PDF renderer in the browser: an invoice downloads as a clearly labelled placeholder, like an email attachment.
    const attachment = request.pathname.startsWith("/email/messages/") || /^\/invoices\/[^/]+\/pdf$/.test(request.pathname);
    const csvMonth = request.pathname === "/ledger/export.csv";
    const body = attachment ? demoPdf(fallbackName) : csvMonth
      ? [monthCsvHeader(state.money.currency), ...selected.map((entry) => ledgerRowOf(state, entry)).map((row) => [DAY_FORMAT.format(new Date(row.closedAt)), row.counterpartyName ?? row.handle, row.creatorHandle, row.dealType, row.dealTitle ?? row.note ?? "", row.invoiceNumber ?? "", minorToDecimal(row.amountMinor), row.tdsMinor == null ? "" : minorToDecimal(row.tdsMinor)].map(csvCell).join(","))].join("\n")
      : JSON.stringify({ exportedAt: new Date().toISOString(), demo: true, ledger: state.ledger, deals: state.deals ?? [], invoices: (state.deals ?? []).flatMap((deal) => deal.invoices ?? []), billingProfiles: (state.billingProfiles ?? []).map((profile) => profileDto(profile, state.settings.timezone, Date.now())), emailInboxes: dataSummaryOf(state).emailInboxes, threads: state.threads.map((thread) => ({ handle: thread.handle, messages: thread.messages.map((message) => ({ direction: message.direction, text: message.text, sentAt: message.sentAt })) })) }, null, 2);
    const url = URL.createObjectURL(new Blob([body], { type: attachment ? "application/pdf" : request.pathname.endsWith(".csv") ? "text/csv" : "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = csvMonth ? monthCsvName(month) : fallbackName;
    link.click();
    URL.revokeObjectURL(url);
  }
  async loadInsights(months = 6) {
    await this.init();
    this.insightsMonths = months;
    this.requested.add("insights");
    this.emit();
    return this.getSnapshot().insights.data;
  }
  async setGoal(monthlyGoalMinor: number | null) {
    if (monthlyGoalMinor !== null && (!Number.isSafeInteger(monthlyGoalMinor) || monthlyGoalMinor <= 0)) throw demoError(400, "invalid_body", "Enter a goal above zero.");
    this.s.settings = { ...this.s.settings, monthlyGoalMinor };
    this.audit("settings.goal_changed");
    this.emit();
  }
  async loadAudit(limit = 100) {
    await this.init();
    this.auditLimit = limit;
    this.requested.add("audit");
    this.emit();
    return this.getSnapshot().audit.data;
  }

  // ── Deals ──────────────────────────────────────────────────────────────

  async loadDeals(options: { status?: "open" | "all"; igAccountId?: string } = {}) {
    await this.init();
    this.dealsQuery = options;
    this.requested.add("deals");
    this.emit();
    return this.getSnapshot().deals.data;
  }
  private deal(dealId: string): DealDto {
    const deal = (this.s.deals ?? []).find((item) => item.id === dealId);
    if (!deal) throw demoError(404, "not_found", "This deal isn't in DealDock any more.");
    return deal;
  }
  /** The stored deal with what arrived straight to it, for the invoice rules. */
  private withPayments(deal: DealDto): DealDto {
    return { ...deal, payments: withPaid(deal, this.s.ledger).payments };
  }
  /** Deals are replaced, never edited in place, so an earlier snapshot keeps what it showed. */
  private saveDeal(deal: DealDto) {
    const deals = this.s.deals ?? [];
    this.s.deals = deals.some((item) => item.id === deal.id) ? deals.map((item) => (item.id === deal.id ? deal : item)) : [deal, ...deals];
  }
  private dealTerms(input: unknown, base?: DealTerms): DealTerms {
    try { return normalizeDealTerms(input, base); } catch { throw demoError(400, "invalid_body", "Check the deal terms: numbers and dates must be valid."); }
  }
  /**
   * A deal marked paid for what its paid invoices left (all of it without
   * invoices), or the API's 400 for amounts and dates it refuses. The deal's
   * totals include what its invoices brought in; revenueMinor is this payment.
   */
  private paidDeal(stored: DealDto, input: DealPaidInput & { close?: boolean }, at: string): { deal: DealDto; revenueMinor: number; paidAt: string; tdsMinor: number } {
    // Earlier payments come from the ledger, as the API reads them.
    const { payments = [], paidMinor: _paid, ...deal } = withPaid(stored, this.s.ledger);
    const earlier = dealPaymentsMinor({ payments });
    const earlierTds = payments.reduce((total, payment) => total + (payment.tdsMinor ?? 0), 0);
    const settled = (deal.invoices ?? []).filter((invoice) => invoice.status === "paid");
    const sum = (pick: (invoice: InvoiceDto) => number | null) => settled.reduce((total, invoice) => total + (pick(invoice) ?? 0), 0);
    const tdsMinor = input.tdsMinor ?? null;
    const remaining = Math.max(0, deal.amountMinor - sum((invoice) => invoice.subtotalMinor) - earlier);
    const receivedMinor = input.receivedMinor ?? defaultReceivedMinor(remaining, tdsMinor);
    const amount = (value: number | null) => value === null || (Number.isSafeInteger(value) && value >= 0);
    if (!amount(tdsMinor) || !amount(receivedMinor) || receivedMinor + (tdsMinor ?? 0) <= 0) throw demoError(400, "invalid_body", "Enter what you received.");
    const paidAt = input.paidAt ?? at;
    if (!Number.isFinite(Date.parse(paidAt)) || Date.parse(paidAt) > Date.now() + MINUTE) throw demoError(400, "invalid_body", "Choose the day it was paid: today or earlier.");
    const revenueMinor = receivedMinor + (tdsMinor ?? 0);
    const paid = { revenueMinor, paidAt, tdsMinor: tdsMinor ?? 0 };
    // Only part of it arrived (an advance): recorded, and the deal stays open for the rest.
    if (input.close === false && revenueMinor < remaining) return { ...paid, deal: { ...stored, updatedAt: at } };
    const tds = tdsMinor === null && earlierTds === 0 && !settled.some((invoice) => invoice.tdsMinor !== null) ? null : (tdsMinor ?? 0) + earlierTds + sum((invoice) => invoice.tdsMinor);
    return { ...paid, deal: { ...stored, stage: "paid", paidAt, receivedMinor: receivedMinor + earlier - earlierTds + sum((invoice) => invoice.receivedMinor), tdsMinor: tds, updatedAt: at } };
  }
  /** One Revenue entry per payment: the gross the payer paid, TDS included (less GST/VAT for an invoice). */
  private recordRevenue(deal: DealDto, amountMinor: number, paidAt: string, invoice?: InvoiceDto, payment?: InvoicePaymentDto, tdsMinor = 0) {
    const entry = revenueEntry(deal, amountMinor, paidAt, invoice, payment);
    // Two payments on one day are still two entries.
    const id = this.s.ledger.some((item) => item.id === entry.id) ? `${entry.id}-${Date.now()}` : entry.id;
    this.s.ledger.unshift({ ...entry, id, ...(invoice ? {} : { tdsMinor }) });
    if (!invoice && deal.stage !== "paid") this.audit("deal.part_paid", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    if (invoice) this.audit(payment && invoice.status !== "paid" ? "invoice.part_paid" : "invoice.paid", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    if (deal.stage === "paid") this.audit("deal.paid", { threadId: deal.threadId, handle: deal.counterpartyHandle });
  }
  async createDeal(request: DealCreateRequest) {
    await this.init();
    // A deal agreed outside DealDock has no conversation: it names its creator and who it's with.
    const thread = request.threadId ? this.thread(request.threadId) : undefined;
    if (request.threadId && !thread) throw demoError(404, "not_found", "This isn't available. It may belong to another account or have been removed.");
    if (!thread && !this.s.settings.accounts.some((account) => account.id === request.igAccountId)) throw demoError(404, "ig_account_not_in_org", "That creator isn't in this workspace.");
    if (!thread && !request.counterpartyHandle?.trim()) throw demoError(400, "invalid_body", "Say who the deal is with.");
    const retried = this.s.dealKeys?.[request.idempotencyKey];
    const existing = retried ? this.s.deals?.find((item) => item.id === retried) : undefined;
    if (existing) return withPaid(existing, this.s.ledger);
    if (!request.title.trim()) throw demoError(400, "invalid_body", "Say what the deal is for.");
    if (!Number.isSafeInteger(request.amountMinor) || request.amountMinor <= 0) throw demoError(400, "invalid_body", "Enter an amount above zero.");
    const at = new Date().toISOString();
    const agreed: DealDto = {
      id: `deal-${Date.now()}`, threadId: thread?.id ?? null, igAccountId: thread ? thread.igAccountId ?? DEMO_ACCOUNT_ID : request.igAccountId!,
      counterpartyHandle: thread?.handle ?? request.counterpartyHandle!.trim(), counterpartyName: thread ? thread.participant.name : request.counterpartyName?.trim() || null,
      channel: thread ? thread.channel ?? "instagram" : null, title: request.title.trim(), dealType: request.dealType, amountMinor: request.amountMinor, currencyCode: this.s.money.currency, stage: "agreed",
      terms: this.dealTerms(request.terms), agreedAt: at, dueAt: request.dueAt ?? null, invoicedAt: null, paidAt: null, receivedMinor: null, tdsMinor: null, createdAt: at, updatedAt: at, invoices: [],
    };
    const paid = request.paid ? this.paidDeal(agreed, request.paid, at) : null;
    const deal = paid?.deal ?? agreed;
    await wait(300);
    this.saveDeal(deal);
    this.s.dealKeys = { ...this.s.dealKeys, [request.idempotencyKey]: deal.id };
    if (thread) {
      // Recording a deal closes the conversation, as recording a sale does.
      thread.state = "closed";
      thread.unreplied = false;
      thread.waitingSince = null;
      thread.dealSignal = null;
    }
    this.audit("deal.created", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    // As the API: recording the sale a payment tool reported in this conversation handles that payment.
    const reported = request.leadEventId && thread ? this.s.leadEvents?.find((event) => event.id === request.leadEventId && event.threadId === thread.id && !event.handledAt) : undefined;
    if (reported) reported.handledAt = at;
    if (paid) this.recordRevenue(deal, paid.revenueMinor, paid.paidAt, undefined, undefined, paid.tdsMinor);
    this.emit();
    return withPaid(deal, this.s.ledger);
  }
  async updateDeal(dealId: string, patch: DealUpdateRequest) {
    await this.init();
    const deal = this.deal(dealId);
    if (patch.title !== undefined && !patch.title.trim()) throw demoError(400, "invalid_body", "Say what the deal is for.");
    if (patch.amountMinor !== undefined && (!Number.isSafeInteger(patch.amountMinor) || patch.amountMinor <= 0)) throw demoError(400, "invalid_body", "Enter an amount above zero.");
    const stage = patch.stage && patch.stage !== deal.stage ? patch.stage : undefined;
    // A private reason goes with cancelling and nothing else; reopening clears it.
    if (patch.cancelReason !== undefined && patch.stage !== "cancelled") throw demoError(400, "invalid_body", "A reason goes with cancelling the deal.");
    const cancelReason = patch.cancelReason === undefined ? undefined : cleanReason(patch.cancelReason);
    if (stage && !STAGE_MOVES[deal.stage].includes(stage)) throw demoError(409, "deal_stage_change_not_allowed", "This deal can't move to that stage from where it is.");
    const moneyChanged = (patch.amountMinor !== undefined && patch.amountMinor !== deal.amountMinor) || (patch.dealType !== undefined && patch.dealType !== deal.dealType);
    if (moneyChanged && !isDealOpen({ stage: stage ?? deal.stage })) throw demoError(409, "deal_not_open", "This deal is paid or cancelled, so its amount can't change.");
    // Invoices bill shares of this fee: void them before changing it.
    if (patch.keepInvoices !== undefined && patch.stage !== "cancelled") throw demoError(400, "invalid_body", "Keeping invoices goes with cancelling the deal.");
    if (stage === "cancelled" && !patch.keepInvoices && deal.invoices?.some((invoice) => invoice.status === "issued")) throw demoError(409, "void_invoices_first", "This deal has an unpaid invoice. Void it, or keep it open, when you cancel the deal.");
    if (patch.amountMinor !== undefined && patch.amountMinor < dealPaymentsMinor(this.withPayments(deal)) && patch.amountMinor !== deal.amountMinor) throw demoError(409, "deal_amount_below_paid", "More than that has already arrived on this deal. Take a payment back in Revenue first.");
    if (patch.amountMinor !== undefined && patch.amountMinor !== deal.amountMinor && liveInvoices(deal).length) throw demoError(409, "deal_has_invoices", "This deal has invoices. Void them before changing the amount.");
    const at = new Date().toISOString();
    const terms = patch.terms ? this.dealTerms(patch.terms, deal.terms) : deal.terms;
    const dueAt = patch.dueAt !== undefined ? patch.dueAt : deal.dueAt;
    const next: DealDto = {
      ...deal,
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.dealType ? { dealType: patch.dealType } : {}),
      ...(patch.amountMinor !== undefined ? { amountMinor: patch.amountMinor } : {}),
      terms,
      dueAt,
      // As the API: asking for payment stamps it and, with no due date, dates it from the agreed payment days; back to agreed clears the stamp.
      ...(stage === "invoiced" ? { stage, invoicedAt: at, dueAt: dueAt ?? (terms.paymentDays !== null ? dueFromPaymentDays(at, terms.paymentDays) : null) } : {}),
      ...(stage === "agreed" ? { stage, invoicedAt: null } : {}),
      ...(stage === "cancelled" ? { stage, cancelledAt: at, cancelReason: cancelReason ?? null } : {}),
      ...(deal.stage === "cancelled" && stage && stage !== "cancelled" ? { cancelledAt: null, cancelReason: null } : {}),
      ...(deal.stage === "cancelled" && !stage && cancelReason !== undefined ? { cancelReason } : {}),
      updatedAt: at,
    };
    this.saveDeal(next);
    this.audit(stage === "cancelled" ? "deal.cancelled" : "deal.updated", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
    return { ...next };
  }
  async markDealPaid(dealId: string, request: DealPaidRequest) {
    await this.init();
    const deal = this.deal(dealId);
    // One Revenue entry per deal: a retry of the same payment returns the deal, any other is refused.
    const key = `paid:${request.idempotencyKey}`;
    if (deal.stage === "paid") {
      if (this.s.dealKeys?.[key] === deal.id) return { ...deal };
      throw demoError(409, "deal_already_paid", "This deal is already marked paid.");
    }
    if (!isDealOpen(deal)) throw demoError(409, "deal_not_open", "This deal was cancelled, so it can't be paid.");
    // A part payment sent twice is still one payment.
    if (request.close === false && this.s.dealKeys?.[key] === deal.id) return withPaid(deal, this.s.ledger);
    if (deal.invoices?.some((invoice) => invoice.status === "issued")) throw demoError(409, "deal_has_open_invoices", "This deal has an unpaid invoice. Mark that invoice paid instead.");
    const paid = this.paidDeal(deal, request, new Date().toISOString());
    await wait(300);
    this.saveDeal(paid.deal);
    this.s.dealKeys = { ...this.s.dealKeys, [key]: deal.id };
    this.recordRevenue(paid.deal, paid.revenueMinor, paid.paidAt, undefined, undefined, paid.tdsMinor);
    this.emit();
    return withPaid(paid.deal, this.s.ledger);
  }
  async deleteDeal(dealId: string) {
    await this.init();
    const deal = this.deal(dealId);
    this.s.deals = (this.s.deals ?? []).filter((item) => item.id !== dealId);
    this.audit("deal.deleted", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    // As the API: the deal's Revenue entries (every paid invoice, or its one payment) go with it.
    for (const sale of this.s.ledger.filter((entry) => entry.dealId === dealId)) this.audit("ledger.deleted", { threadId: sale.threadId, handle: sale.handle });
    this.s.ledger = this.s.ledger.filter((entry) => entry.dealId !== dealId);
    this.emit();
  }
  // ── Invoices and billing details ───────────────────────────────────────

  async loadBillingProfile(igAccountId?: string) {
    await this.init();
    this.billingAccount = igAccountId ?? null;
    this.requested.add("billingProfile");
    this.emit();
    return this.getSnapshot().billingProfile.data;
  }
  async saveBillingProfile(input: BillingProfileInput, igAccountId?: string) {
    await this.init();
    const parsed = BillingProfileInputSchema.safeParse(input);
    if (!parsed.success) throw Object.assign(demoError(400, "invalid_body", "Check the highlighted fields."), { detail: parsed.error.flatten() });
    const scope = igAccountId ?? null;
    if (scope !== null && this.s.settings.tier !== "roster") throw demoError(403, "roster_plan_required", "Separate billing details for each creator need the Roster plan.");
    const profiles = this.s.billingProfiles ?? [];
    if (profiles.some((profile) => profile.igAccountId !== scope && profile.input.invoicePrefix === parsed.data.invoicePrefix)) throw demoError(409, "invoice_prefix_in_use", "Another billing profile uses this prefix. Pick a different one.");
    const existing = profiles.find((profile) => profile.igAccountId === scope);
    // The numbering carries on across edits.
    const saved: DemoBillingProfile = { igAccountId: scope, input: parsed.data, numberYear: existing?.numberYear ?? "", nextNumber: existing?.nextNumber ?? 1, updatedAt: new Date().toISOString() };
    await wait(300);
    this.s.billingProfiles = existing ? profiles.map((profile) => (profile === existing ? saved : profile)) : [...profiles, saved];
    this.audit("billing.updated");
    this.emit();
    return profileDto(saved, this.s.settings.timezone, Date.now());
  }
  /** As the API: every invoice route is gone while the invoices preview is off. */
  private requireInvoices() {
    if (!demoFeatures().invoices) throw demoError(404, "feature_disabled", "This isn't available.");
  }
  async createInvoice(dealId: string, request: InvoiceCreateRequest) {
    await this.init();
    this.requireInvoices();
    const deal = this.deal(dealId);
    const profiles = this.s.billingProfiles ?? [];
    const profile = profiles.find((item) => item.igAccountId === deal.igAccountId) ?? profiles.find((item) => item.igAccountId === null);
    if (!profile) throw demoError(409, "billing_profile_required", "Add your billing details in Settings before making an invoice.");
    const issued = makeInvoice(this.withPayments(deal), profile, request, Date.now(), { timezone: this.s.settings.timezone, locale: this.s.money.locale ?? "en-IN" });
    await wait(300);
    this.saveDeal(issued.deal);
    this.s.billingProfiles = profiles.map((item) => (item === profile ? issued.profile : item));
    this.audit(request.draft ? "invoice.drafted" : "invoice.created", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
    return issued.invoice;
  }
  /** As POST /invoices/:id/issue: a draft takes the next number now. */
  async issueInvoice(invoiceId: string) {
    await this.init();
    this.requireInvoices();
    const { deal, invoice } = this.invoice(invoiceId);
    if (invoice.status !== "draft") throw demoError(409, "not_draft", "This invoice already has a number.");
    if (!isDealOpen(deal)) throw demoError(409, "deal_not_open", "This deal is paid or cancelled, so it can't be invoiced.");
    const profiles = this.s.billingProfiles ?? [];
    const profile = profiles.find((item) => item.igAccountId === deal.igAccountId) ?? profiles.find((item) => item.igAccountId === null);
    if (!profile) throw demoError(409, "billing_profile_required", "Add your billing details in Settings before making an invoice.");
    const issued = issueDraft(deal, invoice, profile, Date.now(), { timezone: this.s.settings.timezone });
    await wait(300);
    this.saveDeal(issued.deal);
    this.s.billingProfiles = profiles.map((item) => (item === profile ? issued.profile : item));
    this.audit("invoice.issued", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
    return issued.invoice;
  }
  /** As DELETE /invoices/:id: only a draft, which never had a number. */
  async deleteDraftInvoice(invoiceId: string) {
    await this.init();
    this.requireInvoices();
    const { deal, invoice } = this.invoice(invoiceId);
    if (invoice.status !== "draft") throw demoError(409, "not_draft", "Only a draft can be deleted. Void an issued invoice instead.");
    this.saveDeal({ ...deal, invoices: (deal.invoices ?? []).filter((item) => item.id !== invoiceId), updatedAt: new Date().toISOString() });
    this.audit("invoice.draft_deleted", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
  }
  /** As POST /invoices/:id/sent: the creator sent it themselves. Recorded once. */
  async markInvoiceSent(invoiceId: string) {
    await this.init();
    this.requireInvoices();
    const { deal, invoice } = this.invoice(invoiceId);
    if (invoice.status !== "issued") throw demoError(409, "not_issued", "Only an issued invoice that's still open can be marked as sent.");
    if (invoice.sentAt) return invoice;
    const at = new Date().toISOString();
    const sent: InvoiceDto = { ...invoice, sentAt: at, updatedAt: at };
    this.saveDeal({ ...deal, invoices: (deal.invoices ?? []).map((item) => (item.id === invoiceId ? sent : item)), updatedAt: at });
    this.audit("invoice.sent", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
    return sent;
  }
  /** The invoice and the deal it is on, or the API's 404. */
  private invoice(invoiceId: string): { deal: DealDto; invoice: InvoiceDto } {
    const deal = (this.s.deals ?? []).find((item) => item.invoices?.some((invoice) => invoice.id === invoiceId));
    const invoice = deal?.invoices?.find((item) => item.id === invoiceId);
    if (!deal || !invoice) throw demoError(404, "not_found", "This invoice isn't in DealDock any more.");
    return { deal, invoice };
  }
  async voidInvoice(invoiceId: string, request: InvoiceVoidRequest = {}) {
    await this.init();
    this.requireInvoices();
    const { deal, invoice } = this.invoice(invoiceId);
    const reason = cleanReason(request.reason);
    if (invoice.status === "void") return invoice;
    if (invoice.status === "draft") throw demoError(409, "not_issued", "A draft has no number yet. Delete it instead.");
    // A paid invoice's money stands until its Revenue entry is deleted.
    if (invoice.status === "paid") throw demoError(409, "invoice_already_paid", "This invoice is paid. Delete its payment in Revenue first.");
    if (invoice.payments.length > 0) throw demoError(409, "invoice_has_payments", "Money has arrived on this invoice. Undo its payments before voiding it.");
    const at = new Date().toISOString();
    const voided: InvoiceDto = { ...invoice, status: "void", voidedAt: at, voidReason: reason, updatedAt: at };
    const invoices = (deal.invoices ?? []).map((item) => (item.id === invoiceId ? voided : item));
    this.saveDeal({ ...deal, invoices, dueAt: dueAfter(deal, invoice, invoices), updatedAt: at });
    this.audit("invoice.voided", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
    return voided;
  }
  async markInvoicePaid(invoiceId: string, request: InvoicePaidRequest): Promise<InvoicePaidResponse> {
    await this.init();
    this.requireInvoices();
    const { deal, invoice } = this.invoice(invoiceId);
    // One Revenue entry per payment: a retry of the same payment returns it.
    const key = `invoice:${request.idempotencyKey}`;
    const retried = this.s.dealKeys?.[key];
    if (retried?.startsWith(`${invoice.id}::`)) {
      const payment = invoice.payments.find((item) => item.id === retried.slice(invoice.id.length + 2));
      if (payment) return { invoice, deal: withPaid(deal, this.s.ledger), payment };
    }
    if (invoice.status === "paid") throw demoError(409, "invoice_already_paid", "This invoice is already paid.");
    if (invoice.status === "void") throw demoError(409, "invoice_void", "This invoice was voided, so it can't be paid.");
    if (invoice.status === "draft") throw demoError(409, "not_issued", "Issue this invoice before marking it paid.");
    // As the API: an invoice kept open on a cancelled deal can still be paid.
    if (!isDealOpen(deal) && deal.stage !== "cancelled") throw demoError(409, "deal_not_open", "This deal is already paid.");
    const paid = payInvoice(this.withPayments(deal), invoice, request, Date.now(), `pay-${Date.now().toString(36)}-${invoice.payments.length + 1}`);
    await wait(300);
    this.saveDeal(paid.deal);
    this.s.dealKeys = { ...this.s.dealKeys, [key]: `${invoice.id}::${paid.payment.id}` };
    this.recordRevenue(paid.deal, paid.revenueMinor, paid.payment.paidAt, paid.invoice, paid.payment);
    this.emit();
    return { invoice: paid.invoice, deal: withPaid(paid.deal, this.s.ledger), payment: paid.payment };
  }
  async setInvoiceLink(invoiceId: string, on: boolean) {
    await this.init();
    this.requireInvoices();
    if (!demoFeatures().invoiceLinks) throw demoError(404, "feature_disabled", "This isn't available.");
    const { deal, invoice } = this.invoice(invoiceId);
    if (on && invoice.status !== "issued" && invoice.status !== "paid") throw demoError(409, "not_issued", "Only an issued invoice can have a link.");
    if (on === Boolean(invoice.linkToken)) return invoice;
    const at = new Date().toISOString();
    const saved: InvoiceDto = { ...invoice, linkToken: on ? randomToken() : null, updatedAt: at };
    this.saveDeal({ ...deal, invoices: (deal.invoices ?? []).map((item) => (item.id === invoiceId ? saved : item)), updatedAt: at });
    this.audit(on ? "invoice.link_created" : "invoice.link_turned_off", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
    return saved;
  }
  async loadPublicInvoice(token: string) {
    await this.init();
    if (!demoFeatures().invoiceLinks || !demoFeatures().invoices) return null;
    const deal = (this.s.deals ?? []).find((item) => (item.invoices ?? []).some((invoice) => invoice.linkToken === token));
    const invoice = deal?.invoices?.find((item) => item.linkToken === token);
    return deal && invoice && invoice.status !== "draft" ? publicInvoice(invoice, invoiceProof(deal.terms)) : null;
  }
  async downloadPublicInvoice(token: string, fileName: string) {
    if (!(await this.loadPublicInvoice(token))) throw demoError(404, "not_found", "The PDF couldn't be downloaded. Try again.");
    const url = URL.createObjectURL(new Blob([demoPdf(fileName)], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }
  async markInvoiceReminded(invoiceId: string, via: "sent" | "copied" = "sent") {
    await this.init();
    this.requireInvoices();
    const { deal, invoice } = this.invoice(invoiceId);
    if (invoice.status !== "issued") throw demoError(409, "invoice_not_open", "This invoice is paid or void, so there is nothing to remind.");
    const at = new Date().toISOString();
    const reminded: InvoiceDto = { ...invoice, lastRemindedAt: at, remindCount: (invoice.remindCount ?? 0) + 1, lastRemindedVia: via, updatedAt: at };
    this.saveDeal({ ...deal, invoices: (deal.invoices ?? []).map((item) => (item.id === invoiceId ? reminded : item)), updatedAt: at });
    this.audit("invoice.reminded", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
    return reminded;
  }

  // ── A deal's History and its dated notes (previews dealsWorkspace) ─────

  private requireDealsWorkspace() {
    if (!demoFeatures().dealsWorkspace) throw demoError(404, "feature_disabled", "This isn't available.");
  }
  async loadDealHistory(dealId: string): Promise<DealHistoryEntry[] | null> {
    await this.init();
    this.historyIds.add(dealId);
    this.emit();
    return this.getSnapshot().dealHistory[dealId]?.data ?? null;
  }
  private cleanNote(body: string): string {
    const text = body.trim();
    if (!text) throw demoError(400, "invalid_body", "Write the note first.");
    if (text.length > 2000) throw demoError(400, "invalid_body", "A note can be 2,000 characters at most.");
    return text;
  }
  async addDealNote(dealId: string, body: string) {
    await this.init();
    this.requireDealsWorkspace();
    const deal = this.deal(dealId);
    const text = this.cleanNote(body);
    this.s.dealNotes = [...(this.s.dealNotes ?? []), { id: `note-${Date.now().toString(36)}-${(this.s.dealNotes ?? []).length}`, dealId, body: text, createdAt: new Date().toISOString() }];
    this.audit("deal.note_added", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
  }
  async updateDealNote(dealId: string, noteId: string, body: string) {
    await this.init();
    this.requireDealsWorkspace();
    const deal = this.deal(dealId);
    const text = this.cleanNote(body);
    if (!(this.s.dealNotes ?? []).some((note) => note.id === noteId && note.dealId === dealId)) throw demoError(404, "not_found", "This note isn't there any more.");
    this.s.dealNotes = (this.s.dealNotes ?? []).map((note) => (note.id === noteId ? { ...note, body: text } : note));
    this.audit("deal.note_edited", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
  }
  async deleteDealNote(dealId: string, noteId: string) {
    await this.init();
    this.requireDealsWorkspace();
    const deal = this.deal(dealId);
    if (!(this.s.dealNotes ?? []).some((note) => note.id === noteId && note.dealId === dealId)) throw demoError(404, "not_found", "This note isn't there any more.");
    this.s.dealNotes = (this.s.dealNotes ?? []).filter((note) => note.id !== noteId);
    this.audit("deal.note_deleted", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
  }

  // ── Renewals ───────────────────────────────────────────────────────────

  loadRenewals(): Promise<RenewalDto[] | null> { return this.load("renewals"); }
  async handleRenewal(dealId: string, how: "not_now" | "copied") {
    await this.init();
    const deal = this.deal(dealId);
    if (deal.stage !== "paid") throw demoError(409, "deal_not_paid", "Only a paid deal can be pitched again.");
    if (deal.renewalHandledAt) return;
    this.saveDeal({ ...deal, renewalHandledAt: new Date().toISOString() });
    this.audit(how === "copied" ? "deal.renewal_copied" : "deal.renewal_dismissed", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
  }
  async draftForDeal(dealId: string) {
    await this.init();
    const deal = this.deal(dealId);
    if (deal.threadId !== null) throw demoError(409, "deal_has_conversation", "This deal has a conversation. Open it to draft the pitch there.");
    if (deal.stage !== "paid") throw demoError(409, "deal_not_paid", "Only a paid deal can be pitched again.");
    if (!this.s.consent[deal.igAccountId]?.granted) throw demoError(409, "voice_consent_required", "Drafts need permission to learn from your sent replies. Turn it on in Your voice.");
    await wait(500);
    return dealDraft("renewal", withPaid(deal, this.s.ledger), this.s.money, this.s.settings.timezone, Date.now(), undefined, this.s.offers);
  }

  // ── Coach pipeline ─────────────────────────────────────────────────────

  async setLeadStage(threadId: string, stage: LeadStage) {
    await this.init();
    const thread = this.thread(threadId);
    if (!thread) throw demoError(404, "not_found", "This isn't available. It may belong to another account or have been removed.");
    if (thread.leadStage === stage) return;
    thread.leadStage = stage;
    this.audit("thread.lead_stage_changed", { threadId: thread.id, handle: thread.handle, finalText: stage });
    this.emit();
  }
  loadLeadSources(): Promise<LeadSourcesResponse | null> { return this.load("leadSources"); }
  async connectLeadSource(request: LeadSourceCreateRequest): Promise<LeadSourceCreated> {
    await this.init();
    // The API's rules: Calendly needs its access key, Razorpay and Stripe sign with a secret (now or later), and the plain address takes neither.
    const secret = request.secret?.trim() ?? "";
    if (secret && secret.length < 8) throw demoError(400, "invalid_body", "Paste the whole signing secret.");
    if (secret && (request.provider === "calendly" || request.provider === "other")) throw demoError(400, "invalid_body", "This tool takes no signing secret.");
    if (request.provider === "calendly" && (request.accessKey?.trim().length ?? 0) < 20) throw demoError(400, "invalid_body", "Paste the personal access key from Calendly.");
    await wait(400);
    const at = new Date().toISOString();
    const source: LeadSourceDto = { id: `src-${Date.now()}`, provider: request.provider, label: request.label?.trim() || null, lastEventAt: null, createdAt: at, needsSecret: (request.provider === "razorpay" || request.provider === "stripe") && !secret };
    this.s.leadSources = [...(this.s.leadSources ?? []), source];
    this.audit("lead_source.connected");
    this.emit();
    const token = Array.from({ length: 43 }, () => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"[Math.floor(Math.random() * 64)]).join("");
    // Fictional: no tool can reach the demo, so the address is a placeholder with the shape of a real one.
    return { source, address: request.provider === "calendly" ? null : `https://api.dealdock.example/webhooks/leads/${token}` };
  }
  async saveLeadSourceSecret(sourceId: string, secret: string) {
    await this.init();
    const source = (this.s.leadSources ?? []).find((item) => item.id === sourceId);
    if (!source) throw demoError(404, "not_found", "That tool isn't connected any more.");
    if (secret.trim().length < 8) throw demoError(400, "invalid_body", "Paste the whole signing secret.");
    this.s.leadSources = (this.s.leadSources ?? []).map((item) => (item.id === sourceId ? { ...item, needsSecret: false } : item));
    this.emit();
  }
  async removeLeadSource(sourceId: string) {
    await this.init();
    if (!(this.s.leadSources ?? []).some((source) => source.id === sourceId)) throw demoError(404, "not_found", "That tool isn't connected any more.");
    this.s.leadSources = (this.s.leadSources ?? []).filter((source) => source.id !== sourceId);
    // As the API: what the tool reported goes with it.
    this.s.leadEvents = (this.s.leadEvents ?? []).filter((event) => event.sourceId !== sourceId);
    this.audit("lead_source.removed");
    this.emit();
  }
  async matchLeadEvent(eventId: string, threadId: string) {
    await this.init();
    const event = (this.s.leadEvents ?? []).find((item) => item.id === eventId);
    const thread = this.thread(threadId);
    if (!event || !thread) throw demoError(404, "not_found", "This isn't available. It may belong to another account or have been removed.");
    if (event.handledAt) throw demoError(409, "lead_event_handled", "That payment was already recorded or dismissed.");
    if (event.threadId !== null && event.threadId !== thread.id) throw demoError(409, "lead_event_already_matched", "That payment is already matched to another conversation.");
    if (event.threadId === null) {
      event.threadId = thread.id;
      // A reported booking or payment only moves the stage forward.
      const next = forwardStage(thread.leadStage ?? null, event.kind);
      if (next) thread.leadStage = next;
      this.audit("lead_event.matched", { threadId: thread.id, handle: thread.handle });
    }
    this.emit();
  }
  async dismissLeadEvent(eventId: string) {
    await this.init();
    const event = (this.s.leadEvents ?? []).find((item) => item.id === eventId);
    if (!event) throw demoError(404, "not_found", "That payment isn't in DealDock any more.");
    if (event.handledAt) return;
    event.handledAt = new Date().toISOString();
    const thread = event.threadId ? this.thread(event.threadId) : undefined;
    this.audit("lead_event.dismissed", thread ? { threadId: thread.id, handle: thread.handle } : {});
    this.emit();
  }

  async suggestDeal(threadId: string) {
    await this.init();
    const thread = this.thread(threadId);
    if (!thread) throw demoError(404, "not_found", "This isn't available. It may belong to another account or have been removed.");
    await wait(500);
    return suggestDealFrom(thread.messages.map((message) => message.text || message.audio?.transcript || ""), thread.topLabel);
  }

  // ── Offers ─────────────────────────────────────────────────────────────

  async loadOffers(): Promise<OfferDto[] | null> { return this.load("offers"); }
  async createOffer(input: OfferInput) {
    const last = Math.max(-1, ...this.s.offers.map((item) => item.sortOrder));
    const offer: OfferDto = { ...input, sortOrder: input.sortOrder ?? last + 1, addOns: offerAddOns(input.addOns, input.dealType), id: `offer-${Date.now()}`, currencyCode: this.s.money.currency, updatedAt: new Date().toISOString() };
    this.s.offers.push(offer);
    this.audit("offer.created");
    this.emit();
    return offer;
  }
  async updateOffer(offerId: string, patch: Partial<OfferInput>) {
    const offer = this.s.offers.find((item) => item.id === offerId);
    if (!offer) throw demoError(404, "not_found", "This offer was removed.");
    const dealType = patch.dealType ?? offer.dealType;
    // As the API: add-ons are for brand offers, and a type change away from brand clears them.
    const addOns = patch.addOns !== undefined ? offerAddOns(patch.addOns, dealType) : dealType === "brand" ? offer.addOns ?? null : null;
    Object.assign(offer, patch, { addOns, updatedAt: new Date().toISOString() });
    this.audit("offer.updated");
    this.emit();
    return { ...offer };
  }
  async deleteOffer(offerId: string) {
    this.s.offers = this.s.offers.filter((item) => item.id !== offerId);
    this.audit("offer.deleted");
    this.emit();
  }
  async setRateCardLink(igAccountId: string, on: boolean) {
    await this.init();
    const account = this.s.settings.accounts.find((item) => item.id === igAccountId);
    if (!account) throw demoError(404, "not_found", "That creator isn't in this workspace.");
    // As the API: an unguessable token (192 bits, base64url); a new one ends the old link.
    const token = on ? randomToken() : null;
    this.s.settings = { ...this.s.settings, accounts: this.s.settings.accounts.map((item) => (item.id === igAccountId ? { ...item, rateCardToken: token } : item)) };
    this.audit(on ? "rate_card.link_created" : "rate_card.link_turned_off");
    this.emit();
    return token;
  }
  async loadPublicRateCard(token: string): Promise<PublicRateCard | null> {
    await this.init();
    const account = this.s.settings.accounts.find((item) => item.rateCardToken && item.rateCardToken === token);
    if (!account || account.status === "disconnected") return null;
    // Public data only: the creator's handle, the currency and the active offers that apply to them.
    const offers = offersForCreator(this.s.offers.filter((offer) => offer.active), account.id).sort((a, b) => a.sortOrder - b.sortOrder);
    return {
      handle: account.handle,
      currencyCode: this.s.money.currency,
      locale: this.s.money.locale ?? "en-IN",
      offers: offers.map((offer) => ({
        name: offer.name, dealType: offer.dealType, priceMinMinor: offer.priceMinMinor, priceMaxMinor: offer.priceMaxMinor,
        details: offer.details, link: offer.link, availability: offer.availability, addOns: offer.dealType === "brand" ? offer.addOns ?? null : null,
      })),
      // As the API: the media kit numbers only with the preview on and the creator's say-so.
      ...(demoFeatures().instagramProfileSync ? { stats: account.rateCardStats ? this.rateCardStats(account.id) : null } : {}),
      ...(demoFeatures().brandPage ? pageOrNone(demoBrandPage({ saved: this.s.brandPages?.[account.id], about: this.knowledgeOf(account.id), deals: (this.s.deals ?? []).map((deal) => withPaid(deal, this.s.ledger)), igAccountId: account.id, features: demoFeatures(), timeZone: this.s.settings.timezone, now: Date.now() })) : {}),
    };
  }
  private rateCardStats(igAccountId: string): PublicRateCard["stats"] {
    const profile = this.knowledgeOf(igAccountId).instagram;
    return profile ? { followers: profile.followers, engagementPercent: profile.engagementPercent, avgLikes: profile.avgLikes, avgComments: profile.avgComments, postsPerWeek: profile.postsPerWeek, mediaCount: profile.mediaCount, fetchedAt: profile.fetchedAt } : null;
  }

  // ── Usage rights and proof of results ──────────────────────────────────

  async setUsageHandled(dealId: string, handled: boolean) {
    await this.init();
    const deal = this.deal(dealId);
    const at = new Date().toISOString();
    const next: DealDto = { ...deal, usageHandledAt: handled ? at : null, updatedAt: at };
    this.saveDeal(next);
    this.audit("deal.updated", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
    return withPaid(next, this.s.ledger);
  }
  async fetchInsights(dealId: string, deliverableId: string) {
    await this.init();
    await wait(500);
    if (!this.s.settings.insightsAvailable) throw demoError(404, "insights_unavailable", "Instagram didn't share this post's results. Type them in from its insights.");
    const deal = this.deal(dealId);
    const item = deal.terms.deliverables.find((entry) => entry.id === deliverableId);
    if (!item) throw demoError(404, "not_found", "This deliverable isn't on the deal any more.");
    if (!item.postUrl) throw demoError(409, "post_link_required", "Add the post link first.");
    if (isStoryDeliverable(item.label)) throw demoError(409, "story_results_not_available", "Instagram keeps story results for a day only. Type them in from the story's insights.");
    const at = new Date().toISOString();
    // The API's mock Instagram numbers: fictional, the same for every post.
    const metrics = { views: 12_400, reach: 9_800, likes: 1_130, comments: 84, shares: 40, saves: 210 };
    const deliverables = deal.terms.deliverables.map((entry) => (entry.id === deliverableId ? { ...entry, metrics, metricsAt: at, postedAt: entry.postedAt ?? at } : entry));
    const next: DealDto = { ...deal, terms: this.dealTerms({ deliverables }, deal.terms), updatedAt: at };
    this.saveDeal(next);
    this.audit("deal.updated", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
    return withPaid(next, this.s.ledger);
  }

  async updateDeliverable(dealId: string, deliverableId: string, patch: DeliverablePatch) {
    await this.init();
    // As the API: a route that doesn't exist while the deals workspace is off.
    if (!demoFeatures().dealsWorkspace) throw demoError(404, "feature_disabled", "This isn't available.");
    const deal = this.deal(dealId);
    const item = deal.terms.deliverables.find((entry) => entry.id === deliverableId);
    if (!item) throw demoError(404, "not_found", "This deliverable isn't on the deal any more.");
    const at = new Date().toISOString();
    const { status, approvedVia, checked, ...dates } = patch;
    // As the API: marking approved by hand says how the approval arrived, and nothing else may carry it.
    if (status === "approved" && !approvedVia) throw demoError(400, "invalid_body", "Say how the approval arrived: chat, call or email.");
    if (approvedVia && (status !== "approved" || !(APPROVED_BY_HAND as readonly string[]).includes(approvedVia))) throw demoError(400, "invalid_body", "Say how the approval arrived: chat, call or email.");
    if (checked && checked.some((id) => !(BRIEF_ITEM_IDS as readonly string[]).includes(id))) throw demoError(400, "invalid_body", "That isn't something the brief asks for.");
    const approval = approvedVia ? { approvedVia, approvedAt: at } : status && DELIVERABLE_STATUSES.indexOf(status) < DELIVERABLE_STATUSES.indexOf("approved") ? { approvedVia: null, approvedAt: null } : {};
    const moved = { ...(status ? withStatus(item, status, Date.now()) : item), ...dates, ...approval, ...(checked ? { checked } : {}) };
    const next: DealDto = { ...deal, terms: this.dealTerms({ deliverables: deal.terms.deliverables.map((entry) => (entry.id === deliverableId ? moved : entry)) }, deal.terms), updatedAt: at };
    this.saveDeal(next);
    this.audit("deal.updated", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
    return withPaid(next, this.s.ledger);
  }
  async saveDealBrief(dealId: string, brief: DealBriefTerms) {
    await this.init();
    if (!demoFeatures().dealsWorkspace) throw demoError(404, "feature_disabled", "This isn't available.");
    const deal = this.deal(dealId);
    const next: DealDto = { ...deal, terms: this.dealTerms({ brief }, deal.terms), updatedAt: new Date().toISOString() };
    this.saveDeal(next);
    this.audit("deal.updated", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
    return withPaid(next, this.s.ledger);
  }

  // ── Posts and payments noticed (previews postDetection, paymentDetection), as the API ──

  loadPostSuggestions(): Promise<PostSuggestionDto[] | null> { return this.load("postSuggestions"); }
  async scanPosts(): Promise<PostSuggestionDto[]> {
    await this.init();
    if (!demoFeatures().postDetection) throw demoError(404, "feature_disabled", "This isn't available.");
    return (await this.loadPostSuggestions()) ?? [];
  }
  async confirmPostSuggestion(id: string) {
    await this.init();
    if (!demoFeatures().postDetection) throw demoError(404, "feature_disabled", "This isn't available.");
    const now = Date.now();
    const suggestion = postSuggestionsOf(this.s, now).find((item) => item.id === id);
    if (!suggestion) throw demoError(409, "suggestion_closed", "This post was already answered.");
    const deal = this.deal(suggestion.dealId);
    const item = deal.terms.deliverables.find((entry) => entry.id === suggestion.deliverableId);
    if (!item) throw demoError(404, "not_found", "This deliverable isn't on the deal any more.");
    const live = { ...withStatus(item, "posted", now), postUrl: suggestion.permalink, postedAt: suggestion.postedAt ?? new Date(now).toISOString() };
    const brief = deal.terms.brief ? { ...deal.terms.brief, checked: [...new Set([...deal.terms.brief.checked, ...suggestion.checks.brief])] } : deal.terms.brief;
    const disclosure = [...new Set([...deal.terms.disclosure, ...suggestion.checks.disclosure])];
    const next: DealDto = { ...deal, terms: this.dealTerms({ deliverables: deal.terms.deliverables.map((entry) => (entry.id === item.id ? live : entry)), brief, disclosure }, deal.terms), updatedAt: new Date(now).toISOString() };
    this.saveDeal(next);
    this.s.postAnswers = { ...(this.s.postAnswers ?? {}), [suggestion.id.replace(/^post-/, "")]: "confirmed" };
    this.audit("post.confirmed", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
    return withPaid(next, this.s.ledger);
  }
  async dismissPostSuggestion(id: string) {
    await this.init();
    if (!demoFeatures().postDetection) throw demoError(404, "feature_disabled", "This isn't available.");
    const suggestion = postSuggestionsOf(this.s, Date.now()).find((item) => item.id === id);
    if (!suggestion) return;
    this.s.postAnswers = { ...(this.s.postAnswers ?? {}), [suggestion.id.replace(/^post-/, "")]: "dismissed" };
    const deal = this.deal(suggestion.dealId);
    this.audit("post.dismissed", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
  }
  async restorePostSuggestion(id: string) {
    await this.init();
    if (!demoFeatures().postDetection) throw demoError(404, "feature_disabled", "This isn't available.");
    const key = id.replace(/^post-/, "");
    if (this.s.postAnswers?.[key] !== "dismissed") return;
    const { [key]: _removed, ...rest } = this.s.postAnswers;
    this.s.postAnswers = rest;
    this.audit("post.restored", {});
    this.emit();
  }
  loadPaymentHints(): Promise<PaymentHintDto[] | null> { return this.load("paymentHints"); }
  async loadRevenueReport(range: ReportRange, igAccountId?: string): Promise<RevenueReportDto> {
    await this.init();
    if (!demoFeatures().revenueReports) throw demoError(404, "feature_disabled", "This isn't available.");
    if (!isValidRange(range)) throw demoError(400, "invalid_query", "Pick a start before the end, two years at most.");
    if (igAccountId && !this.s.settings.accounts.some((item) => item.id === igAccountId)) throw demoError(404, "ig_account_not_in_org", "Creator not found.");
    return buildRevenueReport(reportRowsOf(this.s, igAccountId ?? null), range, this.s.money.currency);
  }
  async dismissPaymentHint(id: string) {
    await this.init();
    if (!demoFeatures().paymentDetection) throw demoError(404, "feature_disabled", "This isn't available.");
    const hint = paymentHintsOf(this.s, Date.now()).find((item) => item.id === id);
    this.s.paymentHintsDismissed = [...new Set([...(this.s.paymentHintsDismissed ?? []), id])];
    if (hint) {
      const deal = this.deal(hint.dealId);
      this.audit("payment_hint.dismissed", { threadId: hint.threadId, handle: deal.counterpartyHandle });
    }
    this.emit();
  }

  async restorePaymentHint(id: string) {
    await this.init();
    if (!demoFeatures().paymentDetection) throw demoError(404, "feature_disabled", "This isn't available.");
    if (!(this.s.paymentHintsDismissed ?? []).includes(id)) return;
    this.s.paymentHintsDismissed = (this.s.paymentHintsDismissed ?? []).filter((entry) => entry !== id);
    this.audit("payment_hint.restored", {});
    this.emit();
  }

  // ── Brand review (preview brandReview), as the API ─────────────────────

  async createReviewLink(dealId: string, deliverableId: string, body: ReviewLinkRequest) {
    await this.init();
    if (!demoFeatures().brandReview) throw demoError(404, "feature_disabled", "This isn't available.");
    const parsed = ReviewLinkRequestSchema.safeParse(body);
    if (!parsed.success) throw demoError(400, "invalid_body", parsed.error.issues[0]?.message ?? "Check the draft link.");
    const deal = this.deal(dealId);
    const item = deal.terms.deliverables.find((entry) => entry.id === deliverableId);
    if (!item) throw demoError(404, "not_found", "This deliverable isn't on the deal any more.");
    if (isDelivered(item)) throw demoError(409, "deliverable_posted", "This one is already posted.");
    const now = Date.now();
    // A new link ends the open one; the round counts the changes asked so far.
    const reviews = (deal.reviews ?? []).map((review) => (review.deliverableId === deliverableId && review.status === "open" ? { ...review, status: "revoked" as const } : review));
    const round = reviews.filter((review) => review.deliverableId === deliverableId && review.status === "changes").length + 1;
    const link: ReviewLinkDto = {
      id: `review-${now}`, dealId, deliverableId, token: randomToken(), draftUrl: parsed.data.draftUrl, round, status: "open", note: parsed.data.note || null,
      decisionNote: null, decidedBy: null, decidedAt: null, createdAt: new Date(now).toISOString(), expiresAt: new Date(now + REVIEW_LINK_DAYS * DAY).toISOString(),
    };
    const moved = deliverableStatus(item) === "approval" ? item : withStatus(item, "approval", now);
    const next: DealDto = { ...deal, reviews: [...reviews, link], terms: this.dealTerms({ deliverables: deal.terms.deliverables.map((entry) => (entry.id === deliverableId ? moved : entry)) }, deal.terms), updatedAt: link.createdAt };
    this.saveDeal(next);
    this.audit("review.link_created", { threadId: deal.threadId, handle: deal.counterpartyHandle });
    this.emit();
    return { link, deal: withPaid(next, this.s.ledger) };
  }
  async revokeReviewLink(dealId: string, linkId: string) {
    await this.init();
    if (!demoFeatures().brandReview) throw demoError(404, "feature_disabled", "This isn't available.");
    const deal = this.deal(dealId);
    const link = (deal.reviews ?? []).find((review) => review.id === linkId);
    if (!link) throw demoError(404, "not_found", "This link isn't on the deal any more.");
    if (link.status === "open") {
      this.saveDeal({ ...deal, reviews: (deal.reviews ?? []).map((review) => (review.id === linkId ? { ...review, status: "revoked" as const } : review)) });
      this.audit("review.link_revoked", { threadId: deal.threadId, handle: deal.counterpartyHandle });
      this.emit();
    }
    return withPaid(this.deal(dealId), this.s.ledger);
  }
  private reviewByToken(token: string): { deal: DealDto; link: ReviewLinkDto } | null {
    for (const deal of this.s.deals ?? []) {
      const link = (deal.reviews ?? []).find((review) => review.token === token);
      if (link) return link.status === "revoked" || deal.stage === "cancelled" ? null : { deal, link };
    }
    return null;
  }
  private publicReview(deal: DealDto, link: ReviewLinkDto): PublicReviewDto | null {
    const item = deal.terms.deliverables.find((entry) => entry.id === link.deliverableId);
    const account = this.s.settings.accounts.find((entry) => entry.id === deal.igAccountId);
    if (!item || !account) return null;
    const brief = deal.terms.brief ?? null;
    return {
      creatorHandle: account.handle, brand: deal.counterpartyName ?? deal.counterpartyHandle, deliverable: item.label, draftUrl: link.draftUrl, note: link.note, round: link.round,
      revisionsIncluded: deal.terms.revisionsIncluded, revisionsUsed: item.revisionsUsed ?? 0,
      brief: brief ? { mustInclude: brief.mustInclude, hashtags: brief.hashtags, mentions: brief.mentions, promoCode: brief.promoCode } : null,
      status: link.status, decisionNote: link.decisionNote, decidedAt: link.decidedAt, expiresAt: link.expiresAt,
    };
  }
  async loadPublicReview(token: string): Promise<PublicReviewDto | null> {
    await this.init();
    if (!demoFeatures().brandReview) return null;
    const found = this.reviewByToken(token);
    return found ? this.publicReview(found.deal, found.link) : null;
  }
  async decideReview(token: string, decision: ReviewDecision): Promise<PublicReviewDto> {
    await this.init();
    if (!demoFeatures().brandReview) throw demoError(404, "feature_disabled", "This link was turned off. Ask the creator for a new one.");
    const parsed = ReviewDecisionSchema.safeParse(decision);
    if (!parsed.success) throw demoError(400, "invalid_body", "Say what to change, so they can fix it.");
    const found = this.reviewByToken(token);
    if (!found) throw demoError(404, "not_found", "This link was turned off. Ask the creator for a new one.");
    const { deal, link } = found;
    const now = Date.now();
    if (!reviewAnswerable(link, now)) throw demoError(409, "review_closed", "This draft has already been answered, or the link has expired.");
    const item = deal.terms.deliverables.find((entry) => entry.id === link.deliverableId);
    if (!item) throw demoError(404, "not_found", "This link was turned off. Ask the creator for a new one.");
    const rank = (status: (typeof DELIVERABLE_STATUSES)[number]) => DELIVERABLE_STATUSES.indexOf(status);
    const status = deliverableStatus(item);
    const answer = parsed.data;
    const next = answer.decision === "approved"
      ? (rank(status) < rank("approved") ? withStatus(item, "approved", now) : item)
      : { ...(rank(status) <= rank("approval") ? withStatus(item, "drafting", now) : item), revisionsUsed: revisionAfterChanges(item.revisionsUsed, deal.terms.revisionsIncluded).used };
    const decided: ReviewLinkDto = { ...link, status: answer.decision, decisionNote: answer.note || null, decidedBy: answer.name || null, decidedAt: new Date(now).toISOString() };
    const saved: DealDto = {
      ...deal,
      reviews: (deal.reviews ?? []).map((review) => (review.id === link.id ? decided : review)),
      terms: this.dealTerms({ deliverables: deal.terms.deliverables.map((entry) => (entry.id === item.id ? next : entry)) }, deal.terms),
      updatedAt: decided.decidedAt!,
    };
    this.saveDeal(saved);
    this.audit(answer.decision === "approved" ? "review.approved" : "review.changes_requested", { threadId: deal.threadId, handle: deal.counterpartyHandle }, null);
    this.emit();
    return this.publicReview(saved, decided)!;
  }

  // ── Your voice ─────────────────────────────────────────────────────────

  async loadVoice(igAccountId?: string) {
    await this.init();
    this.voiceAccount = igAccountId ?? DEMO_ACCOUNT_ID;
    this.requested.add("voice");
    this.emit();
    return this.getSnapshot().voice.data;
  }
  async setStyleOverrides(overrides: Partial<StyleCard>) {
    this.s.overrides = { ...overrides };
    this.audit("voice.style_overridden");
    this.requested.add("voice");
    this.emit();
    return this.studio(this.s, Date.now());
  }
  async createRule(input: RuleInput) {
    const now = new Date().toISOString();
    const key = input.key ?? `user.${Date.now()}`;
    const scope = input.scope ?? "all";
    const existing = this.s.rules.find((rule) => rule.key === key && rule.scope === scope);
    const rule: VoiceRuleDto = existing
      ? { ...existing, text: input.text, status: input.status ?? "active", updatedAt: now }
      : { id: `rule-${Date.now()}`, key, text: input.text.slice(0, 120), scope, status: input.status ?? "active", source: input.key ? "edits" : "user", evidence: input.key ? 1 : 0, against: 0, examples: [], updatedAt: now };
    this.s.rules = [rule, ...this.s.rules.filter((item) => item.id !== rule.id)];
    this.audit("voice.rule_created");
    this.emit();
    return rule;
  }
  async updateRule(ruleId: string, patch: { text?: string; status?: VoiceRuleStatus; scope?: VoiceRuleScope }) {
    const rule = this.s.rules.find((item) => item.id === ruleId);
    if (!rule) throw demoError(404, "not_found", "This rule was removed.");
    Object.assign(rule, patch, { updatedAt: new Date().toISOString() });
    this.audit(patch.status === "pinned" ? "voice.rule_pinned" : patch.status === "muted" ? "voice.rule_muted" : "voice.rule_updated");
    this.emit();
    return { ...rule };
  }
  async deleteRule(ruleId: string) {
    const existed = this.s.rules.some((item) => item.id === ruleId);
    this.s.rules = this.s.rules.filter((item) => item.id !== ruleId);
    if (existed) this.audit("voice.rule_deleted");
    this.emit();
  }
  async setSampleExcluded(messageId: string, excluded: boolean) {
    const sample = this.s.samples.find((item) => item.messageId === messageId);
    if (sample) sample.excluded = excluded;
    this.audit(excluded ? "voice.sample_excluded" : "voice.sample_included");
    this.emit();
  }
  async refreshVoice() {
    await wait(900);
    if (this.s.samples.filter((sample) => !sample.excluded).length < 3) throw demoError(409, "not_enough_samples", "Not enough replies yet — send a few more first.");
    this.s.refreshedAt = new Date().toISOString();
    this.emit();
  }
  async rebuildVoice() {
    // As the API: a second click while one runs joins it.
    if (this.s.rebuildingSince) return;
    this.s.rebuildingSince = new Date().toISOString();
    // Learned rules go; the creator's own, pinned and muted ones stay.
    this.s.rules = this.s.rules.filter((rule) => rule.source === "user" || rule.status === "pinned" || rule.status === "muted");
    this.audit("voice.style_rebuilt");
    this.emit();
    // Demo stand-in for the worker's refresh: the habits measured from the kept replies come back a moment later.
    setTimeout(() => {
      if (!this.s.rebuildingSince) return;
      const kept = new Set(this.s.rules.map((rule) => `${rule.scope}:${rule.key}`));
      this.s.rules = [...this.s.rules, ...seedRules(Date.now()).filter((rule) => rule.source === "samples" && !kept.has(`${rule.scope}:${rule.key}`))];
      this.s.refreshedAt = new Date().toISOString();
      this.s.rebuildingSince = null;
      this.emit();
    }, 2_500);
  }
  async setLearningPaused(paused: boolean, igAccountId?: string) {
    this.s.learningPausedBy = { ...this.s.learningPausedBy, [igAccountId ?? this.voiceAccount]: paused };
    this.audit(paused ? "voice.learning_paused" : "voice.learning_resumed");
    this.emit();
  }
  async previewVoice(request: VoicePreviewRequest): Promise<VoicePreviewResponse> {
    await wait(500);
    const subject: DraftSubject = { label: request.label, kind: "reply", firstName: null, hinglish: /\b(hai|kya|aap|bhai|kitna|haan)\b/i.test(request.inboundText) };
    const left = !request.instruction?.trim() && demoFeatures().leaveToMe ? leaveTopicOf(request.inboundText, this.leaveToMeOf(request.igAccountId ?? this.voiceAccount).settings, request.label) : null;
    if (left) return { body: this.leaveToMeOf(request.igAccountId ?? this.voiceAccount).settings.holdingLine, context: { rules: [], exemplars: [], offers: [], lessons: [], missingFacts: [], leftToYou: left } };
    let body = baseDraft(subject, this.s.offers, this.s.money);
    for (const chip of request.chips ?? []) body = applyChip(body, chip, subject, this.s.offers, this.s.money);
    if (request.instruction) body = applyInstruction(body, request.instruction);
    const igAccountId = request.igAccountId ?? this.voiceAccount;
    const context = this.contextFor({ topLabel: request.label, id: "", igAccountId, messages: [{ direction: "inbound", text: request.inboundText }] as DemoThread["messages"] });
    const included = this.s.samples.filter((sample) => !sample.excluded).map((sample) => sample.text);
    const style = { ...(included.length >= 3 ? styleCardFrom(included) : { greeting: "", signoff: "" }), ...this.s.overrides };
    return {
      body, context,
      // As the API: the numbers in the preview are read off the draft itself.
      marks: draftMarks(body, {
        rules: context.rules, offers: this.s.offers.filter((offer) => context.offers.some((given) => given.id === offer.id)), faqs: this.knowledgeOf(igAccountId).knowledge.faqs.filter((faq) => context.knowledge?.includes(faq.question)),
        greetings: [style.greeting, "Heyy"].filter(Boolean), signoffs: [style.signoff].filter(Boolean), rateCardUrl: null, missingFacts: context.missingFacts.filter((fact) => !/^\s*check\b/i.test(fact)),
      }),
    };
  }

  // ── Speaking voice ─────────────────────────────────────────────────────

  async createSpeakingVoice(request: CreateSpeakingVoiceRequest) {
    if (!request.consentStatement.trim() || !request.consentClip.base64) throw demoError(400, "invalid_body", "Record the consent statement first.");
    await wait(600);
    const seconds = Math.round([request.consentClip, ...request.samples].reduce((sum, clip) => sum + clip.durationMs, 0) / 1000);
    const createdAt = new Date().toISOString();
    this.s.speaking = { status: "pending", provider: "demo", consentedAt: createdAt, sampleSeconds: seconds, disclosureEnabled: true, lastError: null, createdAt };
    this.emit();
    // Demo stand-in for the provider job: ready a moment later, recorded when it completes as the API does.
    setTimeout(() => {
      if (this.s.speaking.status !== "pending") return;
      this.s.speaking = { ...this.s.speaking, status: "ready" };
      this.audit("voice.clone_created");
      this.emit();
    }, 2_500);
    return this.s.speaking;
  }
  async deleteSpeakingVoice() {
    this.s.speaking = { ...this.s.speaking, status: "revoked", createdAt: this.s.speaking.createdAt };
    this.audit("voice.clone_revoked");
    this.emit();
  }
  async setSpeakingDisclosure(enabled: boolean) {
    if (!enabled && voiceDisclosureRequired(this.s.money.currency)) throw demoError(409, "disclosure_required", "In India, every voice note has to start by saying it's AI-generated.");
    this.s.speaking = { ...this.s.speaking, disclosureEnabled: enabled };
    this.audit(enabled ? "voice.disclosure_enabled" : "voice.disclosure_disabled");
    this.emit();
    return this.s.speaking;
  }
  async previewSpeaking(text: string, _igAccountId?: string, draftId?: string): Promise<AudioPreviewResponse> {
    if (this.s.speaking.status !== "ready") throw demoError(409, "speaking_voice_not_ready", "Set up your speaking voice first.");
    await wait(400);
    // Demo audio is a tone per word (clearly not a voice); the real API returns the cloned voice.
    const bytes = toneWav(text);
    const url = typeof URL.createObjectURL === "function" ? URL.createObjectURL(new Blob([bytes.slice().buffer], { type: "audio/wav" })) : wavDataUrl(bytes);
    const preview = { url, mimeType: "audio/wav", expiresAt: new Date(Date.now() + 15 * MINUTE).toISOString() };
    if (!draftId) return preview;
    const clipId = `demo-clip-${this.voiceClips.size + 1}`;
    this.voiceClips.set(clipId, { draftId, text });
    return { ...preview, clipId };
  }

  // ── Settings, account, team ────────────────────────────────────────────

  private async load<K extends SliceKey>(key: K) {
    await this.init();
    this.requested.add(key);
    this.emit();
    return this.getSnapshot()[key].data as never;
  }
  loadSettings(): Promise<SettingsView | null> { return this.load("settings"); }
  loadMe(): Promise<MeView | null> { return this.load("me"); }
  async updateRegion(body: RegionInput) {
    const settings = this.s.settings;
    this.s.settings = { ...settings, locale: body.locale ?? settings.locale, timezone: body.timezone ?? settings.timezone, nudgeDelayDays: body.nudgeDelayDays ?? settings.nudgeDelayDays };
    this.s.money = { ...this.s.money, locale: this.s.settings.locale };
    this.audit(regionAuditAction(body));
    this.emit();
  }
  async setVoiceConsent(igAccountId: string, consented: boolean) {
    const at = new Date().toISOString();
    this.s.consent[igAccountId] = consented ? { granted: true, consentedAt: at, revokedAt: null } : { granted: false, consentedAt: this.s.consent[igAccountId]?.consentedAt ?? null, revokedAt: at };
    this.s.settings = { ...this.s.settings, voiceConsent: [...this.s.settings.voiceConsent.filter((item) => item.igAccountId !== igAccountId), { igAccountId, consented }] };
    if (!consented && igAccountId === DEMO_ACCOUNT_ID) {
      // Revoking wipes what was learned and unsent drafts, like the API.
      this.s.rules = [];
      this.s.overrides = {};
      for (const thread of this.s.threads) if (thread.igAccountId === igAccountId) thread.draft = null;
    } else if (consented && this.s.fresh) {
      // Docky can write now: the conversations he read when Instagram was connected get their drafts.
      for (const thread of this.s.threads) thread.draft ??= this.leaveTheSeed(seedThread(SEED_THREADS.find((item) => item.id === thread.id) ?? SEED_THREADS[0]!, Date.now())).draft;
    } else if (consented && igAccountId === DEMO_ACCOUNT_ID && !this.s.rules.length) {
      this.s.rules = seedRules(Date.now());
    }
    this.audit(consented ? "voice.consent_granted" : "voice.consent_revoked");
    this.emit();
  }
  loadIgnoreList(): Promise<string[] | null> { return this.load("ignoreList"); }
  async setIgnoreList(handles: string[]) {
    this.s.ignoreList = handles.map((handle) => handle.replace(/^@/, "").trim()).filter(Boolean);
    this.audit("settings.ignore_list_changed");
    this.emit();
  }
  loadNotificationPrefs(): Promise<NotificationPrefs | null> { return this.load("notificationPrefs"); }
  async setNotificationPrefs(prefs: Partial<Omit<NotificationPrefs, "subscribed">>) {
    this.s.prefs = { ...this.s.prefs, ...prefs };
    this.emit();
  }
  loadBilling(): Promise<BillingView | null> { return this.load("billing"); }
  async cancelBilling() {
    const now = Date.now();
    this.s.billing = { ...this.s.billing, status: "cancelled", cancelledAt: new Date(now).toISOString(), currentPeriodEnd: new Date(now + 30 * DAY).toISOString() };
    this.audit("billing.cancel_requested");
    this.emit();
  }
  loadSeats(): Promise<SeatView[] | null> { return this.load("seats"); }
  async inviteSeat(body: { email: string; name?: string; role: "assistant" | "manager" }) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email)) throw demoError(400, "invalid_body", "Enter a valid email address.");
    this.s.seats.push({ id: `seat-${Date.now()}`, role: body.role, email: body.email, name: body.name ?? null, activated: false, createdAt: new Date().toISOString() });
    this.audit("seat.invited");
    this.emit();
  }
  async removeSeat(seatId: string) {
    const seat = this.s.seats.find((item) => item.id === seatId);
    if (seat?.role === "creator") throw demoError(409, "cannot_remove_creator", "The creator's own seat can't be removed.");
    this.s.seats = this.s.seats.filter((item) => item.id !== seatId);
    this.audit("seat.removed");
    this.emit();
  }
  loadRoster(): Promise<RosterRow[] | null> { return this.load("roster"); }
  loadDataSummary(): Promise<DataSummary | null> { return this.load("dataSummary"); }
  async scheduleDeletion() {
    this.s.settings = { ...this.s.settings, deletionRequestedAt: new Date().toISOString() };
    this.audit("account.deletion_requested");
    this.emit();
  }
  async cancelDeletion() {
    this.s.settings = { ...this.s.settings, deletionRequestedAt: null };
    this.audit("account.deletion_cancelled");
    this.emit();
  }

  // ── Email (Gmail) ──────────────────────────────────────────────────────

  loadEmailAccounts(): Promise<EmailInboxes | null> { return this.load("emailAccounts"); }
  async connectEmail(igAccountId?: string, returnTo?: "onboarding") {
    await this.init();
    const creators = this.s.settings.accounts;
    // Onboarding sets up the first creator (the sample workspace is a roster, but a new one is not), so it has no one to choose.
    if (!igAccountId && returnTo !== "onboarding" && this.s.settings.tier === "roster" && creators.length > 1) throw demoError(400, "ig_account_required", "Choose which creator this inbox belongs to.");
    const owner = creators.find((account) => account.id === (igAccountId ?? creators[0]?.id));
    if (!owner) throw demoError(404, "not_found", "That creator isn't in this workspace.");
    const at = new Date().toISOString();
    const inboxes = this.s.emailAccounts ?? [];
    const existing = inboxes.find((inbox) => inbox.ownerAccountId === owner.id);
    // No Google here: the creator's inbox is (re)connected now, and the "consent screen" returns straight to where it started, as the real callback does.
    this.s.emailAccounts = existing
      ? inboxes.map((inbox) => (inbox === existing ? { ...inbox, status: "active", lastSyncedAt: at } : inbox))
      : [...inboxes, { id: `email-${owner.id}`, address: `collabs@${owner.handle.replace(/[^a-z0-9]/gi, "")}.example`, status: "active", connectedAt: at, lastSyncedAt: at, ownerAccountId: owner.id }];
    this.emit();
    // Onboarding names the Instagram account only once it is connected there: the return keeps showing it.
    const instagram = igAccountId ? `&connected=${encodeURIComponent(owner.handle)}` : "";
    return { authorizeUrl: returnTo === "onboarding" ? `/onboarding?step=connect&email=connected${instagram}` : "/settings?email=connected#email" };
  }
  async disconnectEmail(accountId: string) {
    await this.init();
    if (!(this.s.emailAccounts ?? []).some((inbox) => inbox.id === accountId)) throw demoError(404, "not_found", "That inbox isn't connected any more.");
    this.s.emailAccounts = (this.s.emailAccounts ?? []).filter((inbox) => inbox.id !== accountId);
    this.audit("email.disconnected");
    this.emit();
  }

  // ── Comment leads (the API's rules: one reply per comment, 7 days, a person sends) ──

  loadCommentLeads(): Promise<CommentLeadsView | null> { return this.load("commentLeads"); }
  private commentLead(leadId: string): CommentLeadDto {
    const lead = (this.s.commentLeads ?? []).find((item) => item.id === leadId);
    if (!lead) throw demoError(404, "not_found", "This isn't available. It may belong to another account or have been removed.");
    return lead;
  }
  private patchCommentLead(leadId: string, patch: Partial<CommentLeadDto>) {
    this.s.commentLeads = (this.s.commentLeads ?? []).map((lead) => (lead.id === leadId ? { ...lead, ...patch } : lead));
  }
  /** Only a lead still waiting for its reply, inside its 7 days, can be answered, skipped or drafted again. */
  private openCommentLead(leadId: string): CommentLeadDto {
    const lead = this.commentLead(leadId);
    if (lead.status === "sent") throw demoError(409, "comment_lead_already_sent", "This comment already has its private reply.");
    if (lead.status !== "new") throw demoError(409, "comment_lead_not_open", "This comment was already answered or skipped.");
    if (!canReplyPrivately(lead.commentedAt)) throw demoError(409, "comment_lead_too_late", "Too late to reply privately: Instagram allows it for 7 days after the comment.");
    return lead;
  }
  async setCommentKeywords(keywords: string[], igAccountId?: string) {
    await this.init();
    const result = normalizeCommentKeywords(keywords);
    if (!result.ok) throw demoError(400, result.error, KEYWORD_ERRORS[result.error]);
    const account = this.s.settings.accounts.find((item) => item.id === (igAccountId ?? this.s.settings.accounts[0]?.id));
    if (!account) throw demoError(404, "not_found", "That creator isn't in this workspace.");
    this.s.commentKeywords = { ...(this.s.commentKeywords ?? {}), [account.id]: result.keywords };
    this.audit("settings.comment_keywords_changed");
    this.emit();
    return result.keywords;
  }
  async sendCommentLead(leadId: string, text: string) {
    await this.init();
    await wait(400);
    const lead = this.openCommentLead(leadId);
    const finalText = text.trim();
    if (!finalText) throw demoError(400, "send_text_required", "Write the reply before sending it.");
    this.patchCommentLead(leadId, { status: "sent", sentAt: new Date().toISOString(), draftBody: finalText, missingFacts: [] });
    // As the API names it: an Instagram handle, with no conversation until they answer.
    this.audit("comment_lead.sent", { handle: `@${lead.commenterHandle}` });
    this.emit();
  }
  async skipCommentLead(leadId: string) {
    await this.init();
    const lead = this.commentLead(leadId);
    if (lead.status !== "new") throw demoError(409, "comment_lead_not_open", "This comment was already answered or skipped.");
    this.patchCommentLead(leadId, { status: "skipped" });
    this.audit("comment_lead.skipped", { handle: `@${lead.commenterHandle}` });
    this.emit();
  }
  async redraftCommentLead(leadId: string) {
    await this.init();
    await wait(650);
    const lead = this.openCommentLead(leadId);
    if (!this.s.consent[lead.igAccountId]?.granted) throw demoError(409, "voice_consent_required", "Drafts need permission to learn from your sent replies. Turn it on in Your voice.");
    // The stand-in model has two takes: drafting again switches between them.
    const full = commentReplyDraft(lead.text, this.s.offers, this.s.money);
    this.patchCommentLead(leadId, { draftBody: lead.draftBody === full ? commentReplyDraft(lead.text, this.s.offers, this.s.money, true) : full });
    this.emit();
  }
  async clearExpiredCommentLeads(igAccountId?: string) {
    await this.init();
    const now = Date.now();
    const gone = (lead: CommentLeadDto) => (lead.status === "new" || lead.status === "skipped") && !canReplyPrivately(lead.commentedAt, now) && (!igAccountId || lead.igAccountId === igAccountId);
    const cleared = (this.s.commentLeads ?? []).filter(gone).length;
    this.s.commentLeads = (this.s.commentLeads ?? []).filter((lead) => !gone(lead));
    if (cleared) this.audit("comment_lead.cleared");
    this.emit();
    return cleared;
  }

  // ── Instagram + onboarding ─────────────────────────────────────────────

  async connectInstagram() {
    await this.init();
    if (this.s.fresh) this.connectFresh();
    // The demo "OAuth" returns straight to onboarding, as the real callback does.
    return { authorizeUrl: `/onboarding?step=connect&connected=${encodeURIComponent(DEMO_ACCOUNTS[0]!.handle)}` };
  }
  /** In a new account, connecting brings the creator's account and the DMs Docky reads in it; drafts wait for their voice permission. */
  private connectFresh() {
    const now = Date.now();
    const [account] = DEMO_ACCOUNTS;
    const { accounts, voiceConsent } = this.s.settings;
    const here = accounts.some((item) => item.id === account!.id);
    this.s.settings = {
      ...this.s.settings,
      accounts: here ? accounts.map((item) => (item.id === account!.id ? { ...item, status: "active" } : item)) : [{ id: account!.id, handle: account!.handle, status: "active", provider: "mock" }, ...accounts],
      voiceConsent: here ? voiceConsent : [...voiceConsent, { igAccountId: account!.id, consented: false }],
    };
    if (!here) {
      this.s.threads = SEED_THREADS.filter((item) => !item.preview && !item.account && (item.channel ?? "instagram") === "instagram").map((item) => ({ ...seedThread(item, now), draft: null }));
      this.s.missingFacts = Object.fromEntries(SEED_THREADS.filter((item) => item.missingFacts).map((item) => [item.id, item.missingFacts!]));
    }
    this.emit();
  }
  async disconnectInstagram(igAccountId?: string) {
    // As the API: an account that isn't this workspace's is a 404, never a silent no-op.
    if (igAccountId !== undefined && !this.s.settings.accounts.some((account) => account.id === igAccountId)) {
      throw demoError(404, "not_found", "That account isn't connected to this workspace.");
    }
    const id = igAccountId ?? DEMO_ACCOUNT_ID;
    this.s.settings = { ...this.s.settings, accounts: this.s.settings.accounts.map((account) => (account.id === id ? { ...account, status: "disconnected" } : account)) };
    this.audit("ig.disconnected");
    this.emit();
  }
  loadOnboarding(): Promise<OnboardingView | null> { return this.load("onboarding"); }
  async saveOnboarding(input: OnboardingInput) {
    // The same rows, in the same order, as the API's onboarding save.
    this.s.businessContext = input.businessContext;
    this.audit("onboarding.profile_saved");
    if (input.ignoreHandles) {
      this.s.ignoreList = input.ignoreHandles;
      this.audit("settings.ignore_list_changed");
    }
    if (input.voiceConsent !== undefined) await this.setVoiceConsent(input.igAccountId ?? DEMO_ACCOUNT_ID, input.voiceConsent);
    this.s.settings = { ...this.s.settings, locale: input.locale, timezone: input.timezone };
    this.s.onboarded = true;
    this.emit();
  }
  async bootstrapWorkspace(body: { currencyCode: CurrencyCode; locale: string; timezone: string }) {
    this.s.money = { currency: body.currencyCode, locale: body.locale };
    this.s.settings = { ...this.s.settings, currencyCode: body.currencyCode, locale: body.locale, timezone: body.timezone };
    this.emit();
  }
  async startLeakScan() {
    this.s.leakScanStartedAt = Date.now();
    this.emit();
    return { enqueued: 0 };
  }
  async getLeakScan(): Promise<LeakScanSummary> {
    const summary = this.leakScan();
    // The seeded workspace was scanned before this session ("done"); a new scan "reads" for six seconds so the live counters have something to count.
    const progress = this.s.leakScanStartedAt === null ? 1 : Math.min(1, (Date.now() - this.s.leakScanStartedAt) / 6_000);
    return {
      status: progress < 1 ? "running" : "done",
      scannedCount: Math.round(DEMO_SCANNED * progress),
      commerceCount: Math.round(summary.commerceCount * progress),
      totalMinMinor: Math.round((summary.totalMinMinor * progress) / 100) * 100,
      topThreads: progress < 1 ? [] : summary.topThreads.map((thread) => ({ threadId: thread.id, handle: thread.handle, label: thread.topLabel, estValueMaxMinor: thread.estValueMaxMinor })),
      // The breakdown shows once the numbers are final, so its lines add up to the total shown.
      byLabel: progress < 1 ? [] : summary.byLabel,
    };
  }

  /** Unanswered open commerce: what the demo Leak Scan reveals. */
  private leakScan() {
    const now = Date.now();
    const commerce = this.s.threads
      .map((thread) => this.decorate(thread, now))
      .filter((thread) => thread.routedTo === "inbox" && isCommerceLabel(thread.topLabel) && thread.unreplied && thread.state === "open" && thread.estValueMinMinor !== null);
    // One line per label, as the API groups them: biggest total first.
    const lines = new Map<ClassificationLabel, { label: ClassificationLabel; count: number; totalMinMinor: number }>();
    for (const thread of commerce) {
      const label = thread.topLabel as ClassificationLabel;
      const line = lines.get(label) ?? { label, count: 0, totalMinMinor: 0 };
      line.count += 1;
      line.totalMinMinor += thread.estValueMinMinor ?? 0;
      lines.set(label, line);
    }
    return {
      scannedCount: DEMO_SCANNED,
      commerceCount: commerce.length,
      totalMinMinor: commerce.reduce((sum, thread) => sum + (thread.estValueMinMinor ?? 0), 0),
      topThreads: [...commerce].sort((a, b) => (b.estValueMaxMinor ?? 0) - (a.estValueMaxMinor ?? 0)).slice(0, 3).map(rowOf),
      byLabel: [...lines.values()].sort((a, b) => b.totalMinMinor - a.totalMinMinor || b.count - a.count),
    };
  }

  private contextFor(thread: Pick<DemoThread, "topLabel" | "id"> & Partial<Pick<DemoThread, "messages" | "igAccountId" | "handle">>): DraftContextSummary {
    const label = thread.topLabel;
    const rules = this.s.rules.filter((rule) => (rule.status === "active" || rule.status === "pinned") && (rule.scope === "all" || rule.scope === label));
    const offer = offerFor(label, this.s.offers);
    const exemplars = this.s.samples.filter((sample) => !sample.excluded && SAMPLE_INBOUND[sample.messageId]).slice(0, 2)
      .map((sample) => ({ messageId: sample.messageId, text: sample.text, inboundText: SAMPLE_INBOUND[sample.messageId] ?? null }));
    const lessons = label === "brand_deal" ? ["You shorten brand replies by about 30%.", "You ask for the brief before you quote."]
      : label === "coaching_lead" ? ["You put the price and the link in the first reply to coaching leads."] : [];
    const missingFacts = [...this.brandFlags(thread), ...(this.s.missingFacts[thread.id] ?? (label && isCommerceLabel(label) && !offer ? [`your price for ${labelNoun(label).replace(/^an? /, "")}`] : []))];
    const faqs = demoFeatures().creatorKnowledge ? this.faqsFor(thread) : null;
    return { rules: rules.map((rule) => ({ id: rule.id, text: rule.text })), exemplars, offers: offer ? [{ id: offer.id, name: offer.name }] : [], lessons, missingFacts, ...(faqs ? { knowledge: faqs.map((item) => item.question) } : {}) };
  }

  // ── About you (preview creatorKnowledge) ───────────────────────────────

  private latestInbound(thread: Partial<Pick<DemoThread, "messages">>): string {
    const latest = [...(thread.messages ?? [])].reverse().find((message) => message.direction === "inbound");
    return latest ? latest.text || latest.audio?.transcript || "" : "";
  }
  /** The FAQs a conversation's latest message asks about, while the preview is on. */
  private faqsFor(thread: Partial<Pick<DemoThread, "messages" | "igAccountId">>): CreatorKnowledge["faqs"] {
    if (!demoFeatures().creatorKnowledge) return [];
    return relevantFaqs(this.knowledgeOf(thread.igAccountId ?? DEMO_ACCOUNT_ID).knowledge, this.latestInbound(thread), 2);
  }
  private knowledgeOf(igAccountId: string): KnowledgeResponse {
    const saved = this.s.knowledge?.[igAccountId];
    const paid = (this.s.deals ?? []).filter((deal) => deal.igAccountId === igAccountId && deal.stage === "paid" && deal.dealType === "brand");
    const pastBrands = [...new Map(paid.map((deal) => (deal.counterpartyName ?? deal.counterpartyHandle).trim()).map((name) => [name.toLowerCase(), name])).values()].slice(0, 8);
    const knowledge = saved?.knowledge ?? (this.s.fresh ? undefined : DEMO_KNOWLEDGE[igAccountId]) ?? EMPTY_KNOWLEDGE;
    const base = { igAccountId, knowledge, pastBrands, updatedAt: saved?.updatedAt ?? null };
    if (!demoFeatures().instagramProfileSync) return base;
    // As the API: the profile read so far (Diya's when they connected; the others' while the Creators preview is on), and answers from this creator's deals.
    const seeded = !this.s.settings.accounts.some((item) => item.id === igAccountId) ? null : igAccountId === DEMO_ACCOUNT_ID ? DEMO_INSTAGRAM_PROFILE : demoFeatures().creatorPages ? demoCreatorProfile(igAccountId) : null;
    const instagram = this.s.instagramProfiles?.[igAccountId] ?? (seeded ? summarizeInstagramProfile(seeded, new Date(Date.parse(this.s.refreshedAt))) : null);
    const deals = (this.s.deals ?? []).filter((deal) => deal.igAccountId === igAccountId);
    return { ...base, instagram, suggestions: knowledgeSuggestions(knowledge, deals, Date.now(), this.s.settings.timezone) };
  }
  async refreshInstagramProfile(igAccountId?: string) {
    await this.init();
    if (!demoFeatures().instagramProfileSync) throw demoError(404, "feature_disabled", "This isn't available.");
    const id = igAccountId ?? DEMO_ACCOUNT_ID;
    const account = this.s.settings.accounts.find((item) => item.id === id);
    if (!account) throw demoError(404, "not_found", "That creator isn't in this workspace.");
    // Fictional numbers: Diya's own, or a smaller account's for the other creators.
    const raw = id === DEMO_ACCOUNT_ID ? DEMO_INSTAGRAM_PROFILE : (demoFeatures().creatorPages ? demoCreatorProfile(id) : null) ?? { ...DEMO_INSTAGRAM_PROFILE, username: account.handle, name: null, biography: null, website: null, followersCount: 38_600, mediaCount: 204 };
    this.s.instagramProfiles = { ...this.s.instagramProfiles, [id]: summarizeInstagramProfile(raw, new Date()) };
    this.knowledgeAccount = id;
    this.requested.add("knowledge");
    this.emit();
    return this.knowledgeOf(id);
  }
  async setRateCardStats(igAccountId: string, show: boolean) {
    await this.init();
    if (!demoFeatures().instagramProfileSync) throw demoError(404, "feature_disabled", "This isn't available.");
    if (!this.s.settings.accounts.some((item) => item.id === igAccountId)) throw demoError(404, "not_found", "That creator isn't in this workspace.");
    this.s.settings = { ...this.s.settings, accounts: this.s.settings.accounts.map((item) => (item.id === igAccountId ? { ...item, rateCardStats: show } : item)) };
    this.audit(show ? "rate_card.stats_shown" : "rate_card.stats_hidden");
    this.emit();
  }
  async loadKnowledge(igAccountId?: string): Promise<KnowledgeResponse | null> {
    await this.init();
    // As the API: a route that doesn't exist while About you is off.
    if (!demoFeatures().creatorKnowledge) throw demoError(404, "feature_disabled", "This isn't available.");
    this.knowledgeAccount = igAccountId ?? DEMO_ACCOUNT_ID;
    return this.load("knowledge");
  }
  async saveKnowledge(igAccountId: string, knowledge: CreatorKnowledge) {
    await this.init();
    if (!demoFeatures().creatorKnowledge) throw demoError(404, "feature_disabled", "This isn't available.");
    const parsed = CreatorKnowledgeSchema.safeParse(knowledge);
    if (!parsed.success) throw demoError(400, "invalid_body", "Check the highlighted answers.");
    this.s.knowledge = { ...this.s.knowledge, [igAccountId]: { knowledge: parsed.data, updatedAt: new Date().toISOString() } };
    this.knowledgeAccount = igAccountId;
    this.audit("knowledge.updated");
    this.requested.add("knowledge");
    this.emit();
    return this.knowledgeOf(igAccountId);
  }

  // ── Leave to me (preview leaveToMe) ────────────────────────────────────

  private leaveToMeOf(igAccountId: string): LeaveToMeResponse {
    const saved = this.s.leaveToMe?.[igAccountId];
    return { igAccountId, settings: saved ?? DEFAULT_LEAVE_TO_ME, saved: Boolean(saved) };
  }
  /** The kept topic their unanswered messages are about, by the API's own rule in core. */
  private leftTopic(thread: Pick<DemoRecord, "messages" | "igAccountId" | "topLabel">): LeaveTopic | null {
    if (!demoFeatures().leaveToMe) return null;
    const lastOut = thread.messages.map((message) => message.direction).lastIndexOf("outbound");
    const said = thread.messages.slice(lastOut + 1).map((message) => message.text || message.audio?.transcript || "").join("\n");
    return leaveTopicOf(said, this.leaveToMeOf(thread.igAccountId ?? DEMO_ACCOUNT_ID).settings, thread.topLabel);
  }
  private holdingDraft(thread: DemoRecord, topic: LeaveTopic, draft: Pick<DraftDto, "id" | "version"> & { chips?: DraftDto["chips"] }): DraftDto {
    const line = this.leaveToMeOf(thread.igAccountId ?? DEMO_ACCOUNT_ID).settings.holdingLine;
    return {
      id: draft.id, body: thread.channel === "email" ? `Hi,\n\n${line}\n\n${DEMO_CREATOR.firstName}` : line, kind: "reply", status: "ready", version: draft.version,
      label: thread.topLabel, instruction: null, chips: draft.chips ?? [], alternatives: [], chosenAlternative: null,
      context: { rules: [], exemplars: [], offers: [], lessons: [], missingFacts: [], leftToYou: topic }, purpose: null,
    };
  }
  async loadLeaveToMe(igAccountId?: string): Promise<LeaveToMeResponse | null> {
    await this.init();
    // As the API: a route that doesn't exist while Leave to me is off.
    if (!demoFeatures().leaveToMe) throw demoError(404, "feature_disabled", "This isn't available.");
    this.leaveAccount = igAccountId ?? DEMO_ACCOUNT_ID;
    return this.load("leaveToMe");
  }
  async saveLeaveToMe(igAccountId: string, settings: LeaveToMe) {
    await this.init();
    if (!demoFeatures().leaveToMe) throw demoError(404, "feature_disabled", "This isn't available.");
    const parsed = LeaveToMeSchema.safeParse(settings);
    if (!parsed.success) throw demoError(400, "invalid_body", "Check your topics and the holding line.");
    this.s.leaveToMe = { ...this.s.leaveToMe, [igAccountId]: parsed.data };
    this.leaveAccount = igAccountId;
    this.audit("leave_to_me.updated");
    this.requested.add("leaveToMe");
    this.emit();
    return this.leaveToMeOf(igAccountId);
  }

  // ── Creators, what brands see and shortlists ───────────────────────────

  private requirePreview(name: "creatorPages" | "brandPage" | "brandShortlist") {
    if (!demoFeatures()[name]) throw demoError(404, "feature_disabled", "This isn't available.");
  }
  private requireCreator(igAccountId: string) {
    if (!this.s.settings.accounts.some((account) => account.id === igAccountId)) throw demoError(404, "ig_account_not_in_org", "That creator isn't in this workspace.");
  }
  private notes(): DemoCreatorNote[] { return this.s.creatorNotes ?? seedCreatorNotes(this.s.joinedAt + 180 * DAY); }
  private creatorsOf(state: DemoState, threads: DemoThread[], now: number): CreatorsResponse {
    return demoCreators({
      settings: state.settings, seats: state.seats, threads, missingFacts: state.missingFacts, reads: SEED_READS, deals: state.deals ?? [], offers: state.offers,
      ledger: state.ledger.map((entry) => ({ igAccountId: entryAccount(state, entry) ?? DEMO_ACCOUNT_ID, amountMinor: entry.amountMinor, month: monthKey(entry.closedAt) })),
      months: lastMonths(now, 6), knowledge: (id) => this.knowledgeOf(id), payment: (id) => billingOf(state, id, now).profile?.payment ?? null,
      emailOwners: new Set((state.emailAccounts ?? []).filter((inbox) => inbox.status === "active").flatMap((inbox) => (inbox.ownerAccountId ? [inbox.ownerAccountId] : []))),
      voiceOn: (id) => Boolean(state.consent[id]?.granted), labels: state.creatorLabels, features: demoFeatures(), joinedAt: state.joinedAt, now,
    });
  }
  /** The rows about one creator, as the API picks them: their conversations, deals and account. */
  private activityOf(state: DemoState, igAccountId: string): AuditRow[] {
    const handles = new Set([...state.threads.filter((thread) => (thread.igAccountId ?? DEMO_ACCOUNT_ID) === igAccountId).map((thread) => thread.handle), ...(state.deals ?? []).filter((deal) => deal.igAccountId === igAccountId).map((deal) => deal.counterpartyHandle)]);
    return state.audit.filter((row) => (row.handle ? handles.has(row.handle) : state.creatorRows?.[row.id] === igAccountId)).slice(0, 100);
  }
  private auditCreator(action: AuditAction, igAccountId: string) {
    this.audit(action);
    this.s.creatorRows = { ...this.s.creatorRows, [this.s.audit[0]!.id]: igAccountId };
  }
  async loadCreators() {
    await this.init();
    return this.load("creators");
  }
  async updateCreator(igAccountId: string, patch: CreatorPatch) {
    await this.init();
    this.requirePreview("creatorPages");
    this.requireCreator(igAccountId);
    const parsed = CreatorPatchSchema.safeParse(patch);
    if (!parsed.success) throw demoError(400, "invalid_body", "Check the person and the dates.");
    const { goalMinor, lookedAfterBySeatId, cover } = parsed.data;
    for (const id of [lookedAfterBySeatId, cover?.seatId]) if (id && !this.s.seats.some((seat) => seat.id === id)) throw demoError(404, "seat_not_in_org", "That person isn't on your team any more.");
    const labels = demoLabels(this.s.creatorLabels, igAccountId);
    this.s.creatorLabels = {
      ...this.s.creatorLabels,
      [igAccountId]: { goalMinor: goalMinor === undefined ? labels.goalMinor : goalMinor, lookedAfterBySeatId: lookedAfterBySeatId === undefined ? labels.lookedAfterBySeatId : lookedAfterBySeatId, cover: cover === undefined ? labels.cover : cover },
    };
    if (goalMinor !== undefined) this.auditCreator("creator.goal_changed", igAccountId);
    if (lookedAfterBySeatId !== undefined) this.auditCreator("creator.looked_after_changed", igAccountId);
    if (cover !== undefined) this.auditCreator("creator.cover_changed", igAccountId);
    this.requested.add("creators");
    this.emit();
    return this.getSnapshot().creators.data!;
  }
  async loadCreatorNotes(igAccountId: string) {
    await this.init();
    this.creatorAccount = igAccountId;
    return this.load("creatorNotes");
  }
  async addCreatorNote(igAccountId: string, body: string, idempotencyKey: string) {
    await this.init();
    this.requirePreview("creatorPages");
    this.requireCreator(igAccountId);
    const parsed = CreatorNoteRequestSchema.safeParse({ body, idempotencyKey });
    if (!parsed.success) throw demoError(400, "invalid_body", "Write a note of up to 1,000 characters.");
    const id = `cnote-${idempotencyKey}`;
    if (!this.notes().some((note) => note.id === id)) {
      this.s.creatorNotes = [...this.notes(), { id, igAccountId, body: parsed.data.body, createdAt: new Date().toISOString(), seatId: ACTOR.seatId }];
      this.auditCreator("creator.note_added", igAccountId);
      this.emit();
    }
    return demoNotes(this.notes(), igAccountId, this.s.seats, ACTOR.seatId).find((note) => note.id === id)!;
  }
  async deleteCreatorNote(igAccountId: string, noteId: string) {
    await this.init();
    this.requirePreview("creatorPages");
    this.s.creatorNotes = this.notes().filter((note) => note.id !== noteId || note.igAccountId !== igAccountId);
    this.auditCreator("creator.note_deleted", igAccountId);
    this.emit();
  }
  async loadCreatorActivity(igAccountId: string) {
    await this.init();
    this.creatorAccount = igAccountId;
    return this.load("creatorActivity");
  }
  async loadBrandPage(igAccountId: string) {
    await this.init();
    this.brandPageAccount = igAccountId;
    return this.load("brandPage");
  }
  async saveBrandPage(igAccountId: string, page: BrandPage) {
    await this.init();
    this.requirePreview("brandPage");
    this.requireCreator(igAccountId);
    const parsed = BrandPageSchema.safeParse(page);
    if (!parsed.success) throw demoError(400, "invalid_body", "Pick up to 6 posts and 12 brands.");
    this.s.brandPages = { ...this.s.brandPages, [igAccountId]: parsed.data };
    this.brandPageAccount = igAccountId;
    this.auditCreator("brand_page.updated", igAccountId);
    this.requested.add("brandPage");
    this.emit();
    return { igAccountId, page: parsed.data };
  }
  async loadShortlists() { return this.load("shortlists"); }
  async createShortlist(request: ShortlistRequest) {
    await this.init();
    this.requirePreview("brandShortlist");
    const parsed = ShortlistRequestSchema.safeParse(request);
    if (!parsed.success) throw demoError(400, "invalid_body", "Name the brand and pick one to five creators.");
    parsed.data.creators.forEach((creator) => this.requireCreator(creator.igAccountId));
    const now = Date.now();
    const made = newDemoShortlist(parsed.data, `shortlist-${now.toString(36)}`, randomToken(), now);
    this.s.shortlists = [made, ...(this.s.shortlists ?? [])];
    this.audit("shortlist.created");
    this.emit();
    return made;
  }
  async revokeShortlist(id: string) {
    await this.init();
    this.requirePreview("brandShortlist");
    const current = (this.s.shortlists ?? []).find((item) => item.id === id);
    if (!current) throw demoError(404, "shortlist_not_found", "This shortlist isn't here any more.");
    const off = { ...current, revokedAt: current.revokedAt ?? new Date().toISOString() };
    this.s.shortlists = (this.s.shortlists ?? []).map((item) => (item.id === id ? off : item));
    this.audit("shortlist.turned_off");
    this.emit();
    return off;
  }
  async loadPublicShortlist(token: string) {
    await this.init();
    if (!demoFeatures().brandShortlist) return null;
    return demoPublicShortlist({
      row: (this.s.shortlists ?? []).find((item) => item.token === token), settings: this.s.settings, offers: [...this.s.offers].sort((a, b) => a.sortOrder - b.sortOrder), knowledge: (id) => this.knowledgeOf(id),
      features: demoFeatures(), workspace: DEMO_CREATOR.workspace, currencyCode: this.s.money.currency, locale: this.s.money.locale ?? "en-IN", now: Date.now(),
    });
  }

  /** As the API flags a brand reply: add-ons they asked about with no price set, and exclusivities with other brands still running. */
  private brandFlags(thread: Partial<Pick<DemoThread, "topLabel" | "messages" | "igAccountId" | "handle">>): string[] {
    if (thread.topLabel !== "brand_deal" || !thread.messages) return [];
    const account = thread.igAccountId ?? DEMO_ACCOUNT_ID;
    const latest = [...thread.messages].reverse().find((message) => message.direction === "inbound");
    const offers = offersForCreator(this.s.offers.filter((item) => item.active), account).sort((a, b) => a.sortOrder - b.sortOrder);
    const until = new Intl.DateTimeFormat(this.s.money.locale ?? "en-IN", { day: "numeric", month: "short", timeZone: this.s.settings.timezone });
    const exclusive = exclusivitiesAgainst(this.s.deals ?? [], { igAccountId: account, counterpartyHandle: thread.handle ?? "" }, Date.now());
    const declined = demoFeatures().creatorKnowledge ? wontDoHits(this.knowledgeOf(account).knowledge, this.latestInbound(thread)) : [];
    return [
      ...declined.map((item) => `check this isn't ${item}, which you said you don't promote`),
      ...missingAddOnPrices(latest ? latest.text || latest.audio?.transcript || "" : "", offers),
      ...exclusive.map((note) => `check this brand doesn't compete with your exclusivity with ${note.threadId ? `@${note.counterpartyHandle}` : note.counterpartyName ?? note.counterpartyHandle} (until ${until.format(new Date(note.endsAt))})`),
    ];
  }
}

/** The page's key only when something was picked, as the API leaves it out. */
const pageOrNone = (page: ReturnType<typeof demoBrandPage>) => (page ? { page } : {});

/**
 * The sample workspace on a smaller plan (Settings → Previews): Diya alone on Solo, with an assistant on Studio.
 * Only what's shown changes; nothing stored is removed, so Roster brings everyone back.
 */
function onPlan(state: DemoState, plan: DemoPlan): DemoState {
  if (plan === "roster") return state;
  const mine = (igAccountId: string | null | undefined) => (igAccountId ?? DEMO_ACCOUNT_ID) === DEMO_ACCOUNT_ID;
  const owner = state.seats.filter((seat) => seat.role === "creator");
  return {
    ...state,
    threads: state.threads.filter((thread) => mine(thread.igAccountId)),
    ledger: state.ledger.filter((entry) => mine(entryAccount(state, entry))),
    deals: (state.deals ?? []).filter((deal) => mine(deal.igAccountId)),
    offers: state.offers.filter((offer) => mine(offer.igAccountId)),
    // Studio's second seat is an assistant: the same person, so their notes and sales keep a name.
    seats: plan === "solo" ? owner : [...owner, ...state.seats.filter((seat) => seat.id === MANAGER.seatId).map((seat) => ({ ...seat, role: "assistant" as const }))],
    settings: { ...state.settings, tier: plan, accounts: state.settings.accounts.filter((account) => mine(account.id)), voiceConsent: state.settings.voiceConsent.filter((item) => mine(item.igAccountId)) },
    billing: { ...state.billing, tier: plan },
  };
}

// ── Seeding ──────────────────────────────────────────────────────────────

function seed(now: number): DemoState {
  const offers = seedOffers(now);
  // Conversations made for a preview join when it is on (previewThreads).
  const threads: DemoRecord[] = SEED_THREADS.filter((item) => !item.preview).map((item) => seedThread(item, now));
  const ledger: DemoLedgerEntry[] = [];
  SEED_SALES.forEach((sale, index) => {
    const closedAt = saleTime(now, sale.monthsAgo, sale.day, index);
    const entry = { id: `sale-${index + 1}`, threadId: `t-sale-${index + 1}`, channel: "instagram" as const, handle: sale.handle, dealType: sale.dealType, amountMinor: sale.rupees * 100, closedAt, note: sale.note } satisfies DemoLedgerEntry;
    ledger.push(entry);
    threads.push({ ...closedThread(entry, sale.name, closedAt), igAccountId: sale.account ?? DEMO_ACCOUNT_ID });
  });
  ledger.sort((a, b) => b.closedAt - a.closedAt);
  const state: DemoState = {
    version: 7,
    threads,
    missingFacts: Object.fromEntries(SEED_THREADS.filter((item) => item.missingFacts).map((item) => [item.id, item.missingFacts!])),
    ledger,
    offers,
    rules: seedRules(now),
    samples: seedSamples(now),
    overrides: {},
    learningPausedBy: {},
    refreshedAt: new Date(now - 2 * DAY).toISOString(),
    lastDistilledAt: new Date(now - DAY).toISOString(),
    consent: {
      [DEMO_ACCOUNTS[0]!.id]: { granted: true, consentedAt: new Date(now - 40 * DAY).toISOString(), revokedAt: null },
      [DEMO_ACCOUNTS[1]!.id]: { granted: false, consentedAt: null, revokedAt: null },
      [DEMO_ACCOUNTS[2]!.id]: { granted: false, consentedAt: null, revokedAt: null },
    },
    speaking: { status: "none", provider: null, consentedAt: null, sampleSeconds: 0, disclosureEnabled: true, lastError: null, createdAt: null },
    sentThisSession: 0,
    settings: {
      currencyCode: "INR",
      locale: "en-IN",
      timezone: DEMO_TIMEZONE,
      nudgeDelayDays: 3,
      accounts: [
        { id: DEMO_ACCOUNTS[0]!.id, handle: DEMO_ACCOUNTS[0]!.handle, status: "active", provider: "mock" },
        { id: DEMO_ACCOUNTS[1]!.id, handle: DEMO_ACCOUNTS[1]!.handle, status: "active", provider: "mock" },
        { id: DEMO_ACCOUNTS[2]!.id, handle: DEMO_ACCOUNTS[2]!.handle, status: "token_expired", provider: "mock" },
      ],
      voiceConsent: DEMO_ACCOUNTS.map((account, index) => ({ igAccountId: account.id, consented: index === 0 })),
      deletionRequestedAt: null,
      monthlyGoalMinor: DEMO_GOAL_MINOR,
      humanAgentEnabled: true,
      speechAvailable: true,
      // The demo's mock Instagram reports fixed post results, as the API's mock adapter does.
      insightsAvailable: true,
      tier: "roster",
    },
    audit: [],
    prefs: { notifyHighValue: true, notifyNudge: true, notifyWeeklySummary: true, subscribed: false },
    billing: { status: "pending_first_invoice", rail: "razorpay", tier: "roster", checkoutUrl: null, activeUseStartedAt: new Date(now - 3 * DAY).toISOString(), currentPeriodEnd: null, cancelledAt: null },
    seats: [
      { id: "seat-diya", role: "creator", email: DEMO_CREATOR.email, name: DEMO_CREATOR.name, activated: true, createdAt: new Date(now - 180 * DAY).toISOString() },
      { id: "seat-kabir", role: "manager", email: "kabir@example.com", name: "Kabir Rao", activated: true, createdAt: new Date(now - 60 * DAY).toISOString() },
      { id: "seat-invite", role: "manager", email: "ops@example.com", name: null, activated: false, createdAt: new Date(now - 2 * DAY).toISOString() },
    ],
    ignoreList: ["masi.ji", "cousin.aarav"],
    // The same shape and option names onboarding saves (fictional prices in paise).
    businessContext: {
      sells: ["Brand collaborations", "1:1 coaching", "Courses or cohorts"],
      businessSummary: "Fitness coach, Hindi + English, 120K followers",
      typicalBrandDealMinor: { min: 5_000_000, max: 15_000_000 },
      typicalCoachingMinor: { min: 2_400_000, max: 2_400_000 },
      typicalCourseMinor: { min: 799_900, max: 799_900 },
    },
    onboarded: true,
    leakScanStartedAt: null,
    usedCloseKeys: [],
    joinedAt: now - 180 * DAY,
    money: { ...DEMO_MONEY },
  };
  state.deals = seedDeals(now, threads, ledger);
  state.billingProfiles = [seedInvoices(now, state)];
  seedOtherDeals(now, state);
  const pipeline = seedPipeline(now, state);
  state.leadSources = pipeline.sources;
  state.leadEvents = pipeline.events;
  state.commentKeywords = seedCommentKeywords();
  state.commentLeads = seedCommentLeads(now, state.offers, state.money);
  state.emailAccounts = seedEmailAccounts(now);
  state.audit = seedAudit(state, now);
  // Contracts start off for everyone; Diya turned them on, so Tidal Swim's contract shows Leave to me.
  state.leaveToMe = { [DEMO_ACCOUNT_ID]: { ...DEFAULT_LEAVE_TO_ME, topics: { ...DEFAULT_LEAVE_TO_ME.topics, contract: true } } };
  return state;
}

/** A workspace on its first day: signed up, nothing connected, nothing earned. Today's first run and every page's empty state. */
function seedNew(now: number): DemoState {
  const state = seed(now);
  return {
    ...state,
    fresh: true,
    threads: [], missingFacts: {}, ledger: [], offers: [], rules: [], samples: [], deals: [], dealNotes: [], emailAccounts: [], billingProfiles: [],
    leadSources: [], leadEvents: [], commentKeywords: {}, commentLeads: [], creatorNotes: [], ignoreList: [], businessContext: {}, audit: [], consent: {}, leaveToMe: {},
    settings: { ...state.settings, accounts: [], voiceConsent: [], monthlyGoalMinor: null },
    seats: state.seats.filter((seat) => seat.role === "creator").map((seat) => ({ ...seat, createdAt: new Date(now).toISOString() })),
    billing: { ...state.billing, activeUseStartedAt: null },
    refreshedAt: new Date(now).toISOString(), lastDistilledAt: new Date(now).toISOString(), joinedAt: now,
  };
}

function seedThread(item: SeedThread, now: number): DemoRecord {
  const messages: DemoMessage[] = item.messages.map((message, index) => ({
    id: `${item.id}-m${index + 1}`,
    direction: message.inbound ? "inbound" : "outbound",
    text: expandDemoDates(message.text, now),
    sentAt: now - message.ago * MINUTE,
    contentType: message.audio ? "audio" : "text",
    origin: message.inbound ? null : message.origin ?? "native",
    audio: message.audio ? demoAudio(message.audio.transcript, message.audio.language) : null,
    ...(message.attachments ? { attachments: message.attachments } : {}),
    classification: message.inbound && index === item.messages.length - 1 || (message.inbound && index === 0) ? {
      id: `c-${item.id}-${index + 1}`, label: item.label, confidence: item.confidence, rationale: item.rationale, valueMinMinor: item.min, valueMaxMinor: item.max, reviewedAt: null,
    } : undefined,
  }));
  const lastInbound = [...messages].reverse().find((message) => message.direction === "inbound");
  const last = messages[messages.length - 1]!;
  const signalMessage = item.signal ? lastInbound : undefined;
  const thread: DemoRecord = {
    id: item.id,
    igAccountId: item.account ?? DEMO_ACCOUNT_ID,
    handle: item.handle,
    participant: { handle: item.handle, name: item.name, avatarUrl: null, followerCount: item.followers, verified: item.verified, followsYou: item.followsYou, closedTotalMinor: 0, closedDeals: 0, fetchedAt: new Date(now - 2 * DAY).toISOString() },
    state: item.state,
    waitingSince: item.waitingAgo ? now - item.waitingAgo * MINUTE : null,
    nudgeDismissedAt: null,
    lastMessageAt: last.sentAt,
    lastInboundAt: lastInbound?.sentAt ?? null,
    unreplied: last.direction === "inbound",
    // Review rows carry the best guess as topLabel, exactly like the API's review-queue rows.
    topLabel: item.label,
    estValueMinMinor: item.min,
    estValueMaxMinor: item.max,
    estCurrencyCode: item.min === null ? null : "INR",
    estValueSource: item.min === null ? null : item.from ?? "offers",
    rationale: item.rationale,
    routedTo: item.review ? "review_queue" : "inbox",
    reviewed: false,
    classificationId: item.review ? `c-${item.id}-${item.messages.length}` : null,
    preview: last.text,
    previewOutbound: last.direction === "outbound",
    messageCount: messages.length,
    nudgeDue: false,
    draftReady: false,
    hasAudio: Boolean(item.messages.some((message) => message.audio)),
    hasDealSignal: Boolean(item.signal),
    dealSignal: item.signal && signalMessage ? { messageId: signalMessage.id, phrase: item.signal.phrase, suggestedAmountMinor: item.signal.amountMinor, suggestedDealType: item.signal.dealType } : null,
    source: item.source,
    replyWindow: { status: "unknown", lastInboundAt: null, standardClosesAt: null, extendedClosesAt: null, humanAgentEnabled: true },
    sendInFlight: false,
    closedDeals: [],
    deals: [],
    canSendVoice: false,
    detail: true,
    channel: item.channel ?? "instagram",
    subject: item.subject ?? null,
    scamReason: null,
    messages,
    draft: null,
  };
  if (item.draft) {
    const subject = subjectOf(thread, item.draft);
    thread.draft = {
      id: `d-${item.id}-seed`, body: item.draftBody ? expandDemoDates(item.draftBody, now) : baseDraft(subject, seedOffers(now), DEMO_MONEY), kind: item.draft, status: "ready", version: 1,
      label: thread.topLabel, instruction: null, chips: [], alternatives: [], chosenAlternative: null,
      context: { rules: [{ id: "rule-signoff", text: "Sign off with “– D”" }], exemplars: [], offers: [], lessons: [], missingFacts: item.missingFacts ?? [] }, purpose: null,
    };
  }
  return thread;
}

/** Demo voice note: a soft tone per word (clearly not a voice), with its real duration. */
function demoAudio(transcript: string, language: string | null) {
  const bytes = toneWav(transcript, 6);
  return { url: wavDataUrl(bytes), mimeType: "audio/wav", durationMs: wavDurationMs(bytes), transcript, transcriptLanguage: language, status: "ready" as const };
}

function closedThread(entry: DemoLedgerEntry & { threadId: string }, name: string, closedAt: number): DemoRecord {
  const conversation = saleConversation({ monthsAgo: 0, day: 0, handle: entry.handle, name, dealType: entry.dealType, rupees: entry.amountMinor / 100 });
  const times = [closedAt - 2 * DAY, closedAt - 2 * DAY + HOUR, closedAt - HOUR];
  const label: ClassificationLabel = LABEL_FOR_DEAL_TYPE[entry.dealType];
  const messages: DemoMessage[] = conversation.map((message, index) => ({
    id: `${entry.threadId}-m${index + 1}`, direction: message.inbound ? "inbound" : "outbound", text: message.text, sentAt: times[index]!,
    contentType: "text", origin: message.inbound ? null : "dealdock", audio: null,
    classification: index === 0 ? { id: `c-${entry.threadId}`, label, confidence: 0.9, rationale: "Asked to buy with clear intent.", valueMinMinor: entry.amountMinor, valueMaxMinor: entry.amountMinor, reviewedAt: null } : undefined,
  }));
  return {
    id: entry.threadId, igAccountId: DEMO_ACCOUNT_ID, handle: entry.handle,
    participant: { handle: entry.handle, name, avatarUrl: null, followerCount: entry.dealType === "brand" ? 20_000 + (entry.amountMinor % 70_000) : 400 + (entry.amountMinor % 4_000), verified: entry.dealType === "brand", followsYou: entry.dealType !== "brand", closedTotalMinor: 0, closedDeals: 0, fetchedAt: null },
    state: "closed", waitingSince: null, nudgeDismissedAt: null, lastMessageAt: times[2]!, lastInboundAt: times[2]!, unreplied: false,
    topLabel: label, estValueMinMinor: entry.amountMinor, estValueMaxMinor: entry.amountMinor, estCurrencyCode: "INR", rationale: "Asked to buy with clear intent.",
    routedTo: "inbox", reviewed: false, classificationId: null, preview: messages[2]!.text, previewOutbound: false, messageCount: 3,
    nudgeDue: false, draftReady: false, hasAudio: false, hasDealSignal: false, dealSignal: null, source: "dm",
    replyWindow: { status: "closed", lastInboundAt: null, standardClosesAt: null, extendedClosesAt: null, humanAgentEnabled: true },
    sendInFlight: false, closedDeals: [], deals: [], canSendVoice: false, detail: true, channel: "instagram", subject: null, scamReason: null, messages, draft: null,
  };
}

/** The demo's one connected Gmail inbox, for @diya.moves. */
function seedEmailAccounts(now: number): EmailAccountView[] {
  return [{ id: DEMO_EMAIL_INBOX.id, address: DEMO_EMAIL_INBOX.address, status: "active", connectedAt: new Date(now - 12 * DAY).toISOString(), lastSyncedAt: new Date(now - 4 * MINUTE).toISOString(), ownerAccountId: DEMO_ACCOUNT_ID }];
}

/**
 * Three sample deals on existing conversations: one agreed with a session due
 * in a couple of days, one whose payment is six days late, and one paid this
 * month (the GlowTonic sale already in Revenue). Recording a deal closes its
 * conversation, so the agreed one leaves the inbox. Also backfills sessions
 * saved before deals existed, so it skips whatever those no longer have.
 */
function seedDeals(now: number, threads: DemoRecord[], ledger: DemoLedgerEntry[]): DealDto[] {
  const iso = (at: number) => new Date(at).toISOString();
  const deals: DealDto[] = [];
  const add = (thread: DemoRecord, deal: Omit<DealDto, "threadId" | "igAccountId" | "counterpartyHandle" | "counterpartyName" | "channel" | "currencyCode" | "updatedAt">) =>
    deals.push({ ...deal, threadId: thread.id, igAccountId: thread.igAccountId ?? DEMO_ACCOUNT_ID, counterpartyHandle: thread.handle, counterpartyName: thread.participant.name, channel: "instagram", currencyCode: "INR", updatedAt: deal.createdAt });
  const terms = (patch: Partial<DealTerms>): DealTerms => normalizeDealTerms(patch);

  const founders = threads.find((thread) => thread.id === "t-founders");
  if (founders) {
    const agreedAt = iso(now - 90 * MINUTE);
    founders.state = "closed";
    founders.unreplied = false;
    founders.dealSignal = null;
    add(founders, {
      id: "deal-founders", title: "Founder fitness session", dealType: "other", amountMinor: 50_000_00, stage: "agreed",
      terms: terms({ deliverables: [
        { id: "d1", label: "45-minute session", dueAt: iso(now + 2 * DAY + 6 * HOUR), done: false, goLiveAt: iso(nextWallTime(now + 6 * HOUR, 6, 10, 0)) },
        // The to-do the Today guide shows as a day late (Tonight's deal to-do, This week's late row).
        { id: "d2", label: "Send the session outline", dueAt: iso(now - DAY), done: false },
      ], advancePercent: 50, paymentDays: 15, notes: "In person, for about 60 members." }),
      agreedAt, dueAt: null, invoicedAt: null, paidAt: null, receivedMinor: null, tdsMinor: null, createdAt: agreedAt,
    });
  }

  // A returning brand: round two was delivered and invoiced, and the payment is late.
  const tealeaf = threads.find((thread) => thread.handle === "tealeaf.co" && thread.state === "closed");
  if (tealeaf) {
    const text = (id: number, inbound: boolean, sentAt: number, body: string): DemoMessage => ({ id: `${tealeaf.id}-m${id}`, direction: inbound ? "inbound" : "outbound", text: body, sentAt, contentType: "text", origin: inbound ? null : "native", audio: null });
    tealeaf.messages.push(
      text(4, true, now - 48 * DAY, "Diya, loved the last campaign! Round two for our winter blend? Same as before: 1 reel + 2 stories, ₹60,000."),
      text(5, false, now - 48 * DAY + HOUR, "Heyy! Yes, let's do it. Shooting next week. – D"),
      text(6, false, now - 16 * DAY - 2 * HOUR, "Reel is live! Sharing the invoice for ₹70,800 (₹60,000 + GST), payable by the 12th. – D"),
      text(7, true, now - 15 * DAY, "Got it, thank you! Passing it to our accounts team."),
    );
    // Their accounts team has paid, net of TDS: this message reads like a payment and matches the ₹70,800 invoice below (Inbox guide 08 · A3).
    const released = "Hi Diya, we've released ₹64,800 today: ₹70,800 less ₹6,000 TDS. Thank you for waiting! – Anita";
    tealeaf.messages.push(text(8, true, now - 14 * MINUTE, released));
    tealeaf.state = "open";
    tealeaf.unreplied = true;
    tealeaf.topLabel = "brand_deal";
    // The estimate came from the old sale; a payment note has none, so it never counts among the Big ones.
    tealeaf.estValueMinMinor = null;
    tealeaf.estValueMaxMinor = null;
    tealeaf.estCurrencyCode = null;
    tealeaf.estValueSource = null;
    tealeaf.lastInboundAt = now - 14 * MINUTE;
    tealeaf.lastMessageAt = now - 14 * MINUTE;
    tealeaf.preview = released;
    tealeaf.previewOutbound = false;
    tealeaf.messageCount = tealeaf.messages.length;
    // Revenue guide: DM-2026-27-001, made Fri 27 Nov, sent Wed 2 Dec, due Sat 12 Dec (on Fri 18 Dec).
    const invoicedAt = now - 21 * DAY - 2 * HOUR;
    add(tealeaf, {
      id: "deal-tealeaf", title: "Winter blend reel + 2 stories", dealType: "brand", amountMinor: 60_000_00, stage: "invoiced",
      terms: terms({ deliverables: [{ id: "d1", label: "1 reel", dueAt: iso(now - 24 * DAY), done: true }, { id: "d2", label: "2 stories", dueAt: iso(now - 24 * DAY), done: true }], usage: "Organic only", revisionsIncluded: 1, paymentDays: 10 }),
      agreedAt: iso(now - 48 * DAY + HOUR), dueAt: iso(now - 6 * DAY), invoicedAt: iso(invoicedAt), paidAt: null, receivedMinor: null, tdsMinor: null, createdAt: iso(now - 48 * DAY + HOUR),
    });
  }

  // Paid this month: the deal behind Revenue's GlowTonic sale, with 10% TDS withheld.
  const glowSale = ledger.find((entry) => entry.handle === "glowtonic.in");
  const glowtonic = threads.find((thread) => thread.id === glowSale?.threadId);
  if (glowSale && glowtonic) {
    glowSale.dealId = "deal-glowtonic";
    const tdsMinor = Math.round(glowSale.amountMinor / 10);
    add(glowtonic, {
      id: "deal-glowtonic", title: glowSale.note ?? "Launch reel + 2 stories", dealType: glowSale.dealType, amountMinor: glowSale.amountMinor, stage: "paid",
      // Paid ad rights run out in 12 days: Docky offers the renewal.
      terms: terms({ deliverables: [{ id: "d1", label: "1 reel", dueAt: iso(glowSale.closedAt - 6 * DAY), done: true }, { id: "d2", label: "2 stories", dueAt: iso(glowSale.closedAt - 6 * DAY), done: true }], usage: "Paid ads on their handle, 3 months", usageEndsAt: iso(now + 12 * DAY), paymentDays: 15 }),
      agreedAt: iso(glowSale.closedAt - 12 * DAY), dueAt: dueFromPaymentDays(glowSale.closedAt - 4 * DAY, 15), invoicedAt: iso(glowSale.closedAt - 4 * DAY), paidAt: iso(glowSale.closedAt),
      receivedMinor: glowSale.amountMinor - tdsMinor, tdsMinor, createdAt: iso(glowSale.closedAt - 12 * DAY),
    });
  }
  return deals.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/**
 * The workspace's billing details and two invoiced deals, issued through the
 * same rules as a live invoice: TeaLeaf's overdue deal invoiced in full, and a
 * deal agreed on a call (no conversation in DealDock) whose 30% advance was
 * paid, less TDS, and whose balance is invoiced. Also backfills sessions saved
 * before invoices, skipping what those no longer have. Returns the profile
 * with its numbering moved on.
 */
function seedInvoices(now: number, state: Pick<DemoState, "deals" | "ledger">): DemoBillingProfile {
  const org = { timezone: DEMO_TIMEZONE, locale: "en-IN" };
  let profile: DemoBillingProfile = { igAccountId: null, input: DEMO_BILLING, numberYear: "", nextNumber: 1, updatedAt: new Date(now - 40 * DAY).toISOString() };
  const deals = state.deals ?? [];
  const save = (deal: DealDto) => { state.deals = (state.deals ?? []).some((item) => item.id === deal.id) ? (state.deals ?? []).map((item) => (item.id === deal.id ? deal : item)) : [deal, ...(state.deals ?? [])]; };
  const issue = (deal: DealDto, at: number, request: InvoiceCreateRequest) => {
    const issued = makeInvoice(deal, profile, request, at, org);
    profile = issued.profile;
    save(issued.deal);
    return issued;
  };

  // Sent: the day the creator shared it (the API backfills it from issuedAt; the demo's TeaLeaf went out later).
  const sent = (issued: { invoice: InvoiceDto; deal: DealDto }, at: number) => {
    const invoice = { ...issued.invoice, sentAt: new Date(at).toISOString() };
    const deal = { ...issued.deal, invoices: (issued.deal.invoices ?? []).map((item) => (item.id === invoice.id ? invoice : item)) };
    save(deal);
    return { invoice, deal };
  };
  const tealeaf = deals.find((deal) => deal.id === "deal-tealeaf" && deal.stage === "invoiced" && !deal.invoices?.length);
  if (tealeaf?.invoicedAt && tealeaf.dueAt) sent(issue(tealeaf, Date.parse(tealeaf.invoicedAt), { kind: "full", billTo: DEMO_BILL_TO.tealeaf, dueAt: tealeaf.dueAt }), now - 16 * DAY - 2 * HOUR);

  if (!deals.some((deal) => deal.id === "deal-expo")) {
    const iso = (at: number) => new Date(at).toISOString();
    const agreedAt = iso(now - 20 * DAY);
    const expo: DealDto = {
      id: "deal-expo", threadId: "t-expo", igAccountId: DEMO_ACCOUNT_ID, counterpartyHandle: "punerunexpo", counterpartyName: "Pune Run Expo", channel: "instagram",
      title: "Expo stage session + 2 reels", dealType: "brand", amountMinor: 80_000_00, currencyCode: "INR", stage: "agreed",
      terms: normalizeDealTerms({
        // The design guide's Pune Run Expo: the session done, Reel 1 live, Reel 2 with the brand in its second round.
        deliverables: [
          { id: "d1", label: "Stage session", dueAt: iso(now - 9 * DAY), done: true, status: "posted", format: "live", postedAt: iso(now - 9 * DAY) },
          { id: "d3", label: "Reel 1", dueAt: iso(now - 2 * DAY), done: true, status: "posted", format: "reel", postedAt: iso(demoHour(now - 5 * DAY, 19)), approvedVia: "link", approvedAt: iso(now - 7 * DAY), postUrl: "https://www.instagram.com/reel/DEMOEXPO1/", metrics: { views: 48_200, reach: 31_400, likes: 2_140, comments: 86, shares: 312, saves: 540 }, metricsAt: iso(now - 14 * HOUR) },
          { id: "d2", label: "Reel 2", dueAt: iso(now + 5 * DAY), done: false, status: "approval", format: "reel", draftDueAt: iso(now - DAY), goLiveAt: iso(demoHour(now + 3 * DAY, 18)), revisionsUsed: 1 },
        ],
        advancePercent: 30, paymentDays: 15, notes: "Agreed on a call with their marketing team.",
        brief: {
          mustInclude: ["Walk through the race-day kit", "Expo dates and venue"], hashtags: ["#ad", "#PuneRunExpo"], mentions: ["@punerunexpo"], links: [],
          promoCode: "DIYA15", avoid: ["Other race events"], productShipped: false, productReceived: false, checked: ["hashtags"],
        },
      }),
      agreedAt, dueAt: null, invoicedAt: null, paidAt: null, receivedMinor: null, tdsMinor: null, createdAt: agreedAt, updatedAt: agreedAt, invoices: [],
      // Riya's team asked for a tighter start in round 1; round 2 is out with them. Reel 1 was approved on the link in one round.
      reviews: [
        demoReview("expo-r0", "deal-expo", "d3", 1, "approved", { createdAt: iso(now - 9 * DAY), decidedAt: iso(now - 7 * DAY), decidedBy: "Riya Shah", note: "First cut of Reel 1." }),
        demoReview("expo-r1", "deal-expo", "d2", 1, "changes", { createdAt: iso(now - 6 * DAY), decidedAt: iso(now - 4 * DAY), decidedBy: "Riya Shah", note: "First cut of Reel 2.", decisionNote: "Show the expo venue in the first 3 seconds." }),
        demoReview("expo-r2", "deal-expo", "d2", 2, "open", { createdAt: iso(now - DAY), note: "Moved the venue shot to the very start, as asked." }),
      ],
    };
    // Revenue guide: the advance DM-2026-27-002 made and sent Sat 28 Nov, paid Thu 3 Dec; the balance DM-2026-27-003 sent Wed 16 Dec, due Thu 31 Dec.
    const advance = sent(issue(expo, now - 20 * DAY, { kind: "advance", billTo: DEMO_BILL_TO.expo, dueAt: iso(now - 15 * DAY) }), now - 20 * DAY);
    // 10% TDS on the fee share, withheld by the payer.
    const paid = payInvoice(advance.deal, advance.invoice, { idempotencyKey: "seed-advance-paid", tdsMinor: advance.invoice.subtotalMinor / 10, paidAt: iso(now - 15 * DAY - 3 * HOUR) }, now - 15 * DAY, "pay-seed-1");
    save(paid.deal);
    state.ledger.push(revenueEntry(paid.deal, paid.revenueMinor, paid.payment.paidAt, paid.invoice, paid.payment));
    state.ledger.sort((a, b) => b.closedAt - a.closedAt);
    sent(issue(paid.deal, now - 2 * DAY, { kind: "balance", billTo: DEMO_BILL_TO.expo, dueAt: iso(now + 13 * DAY) }), now - 2 * DAY);
  }
  return profile;
}

/** A review link as the demo keeps one. The token is fixed so the brand's page can be opened. */
function demoReview(id: string, dealId: string, deliverableId: string, round: number, status: ReviewLinkDto["status"], extra: Partial<ReviewLinkDto> & { createdAt: string }): ReviewLinkDto {
  return {
    id, dealId, deliverableId, token: `${id}-demo-token-0000000000000000`.slice(0, 32).padEnd(32, "0"), draftUrl: "https://drive.example/expo-reels", status, round,
    note: null, decisionNote: null, decidedBy: null, decidedAt: null, expiresAt: new Date(Date.parse(extra.createdAt) + 30 * DAY).toISOString(), ...extra,
  };
}

/**
 * Two more deals the guide shows, agreed outside DealDock (no conversation): a gifted collab with no fee and a
 * campaign the brand cancelled. Added once, by id, so saved sessions of this version don't gain them twice.
 */
function seedOtherDeals(now: number, state: Pick<DemoState, "deals">): void {
  const iso = (at: number) => new Date(at).toISOString();
  const base = { threadId: null, igAccountId: DEMO_ACCOUNT_ID, channel: null, currencyCode: "INR" as const, dueAt: null, invoicedAt: null, paidAt: null, receivedMinor: null, tdsMinor: null, invoices: [] as InvoiceDto[], dealType: "brand" as const };
  const gifted: DealDto = {
    ...base, id: "deal-nomadloop", counterpartyHandle: "nomadloop", counterpartyName: "Nomad Loop", title: "Gifted trail pouch + 1 reel", amountMinor: 0, stage: "agreed",
    terms: normalizeDealTerms({
      deliverables: [{ id: "d1", label: "Reel", dueAt: iso(now + 9 * DAY), done: false, status: "drafting", format: "reel", draftDueAt: iso(now + 6 * DAY), goLiveAt: iso(demoHour(now + 9 * DAY, 11)) }],
      notes: "Product only, no fee. They may ask for a second reel later.", brief: { mustInclude: ["Show the pouch on a trail"], hashtags: ["#gifted"], mentions: ["@nomadloop"], links: [], promoCode: null, avoid: [], productShipped: true, productReceived: true, checked: [] },
    }),
    agreedAt: iso(now - 4 * DAY), createdAt: iso(now - 4 * DAY), updatedAt: iso(now - 4 * DAY),
  };
  const cancelled: DealDto = {
    ...base, id: "deal-kiwi", counterpartyHandle: "kiwi.bottles", counterpartyName: "Kiwi Bottles", title: "Summer bottle launch reel", amountMinor: 30_000_00, stage: "cancelled",
    terms: normalizeDealTerms({ deliverables: [{ id: "d1", label: "1 reel", dueAt: null, done: false }], paymentDays: 15 }),
    agreedAt: iso(now - 34 * DAY), createdAt: iso(now - 34 * DAY), updatedAt: iso(now - 21 * DAY), cancelledAt: iso(now - 21 * DAY), cancelReason: "Brand paused the launch and may return in spring.",
  };
  for (const deal of [gifted, cancelled]) if (!(state.deals ?? []).some((item) => item.id === deal.id)) state.deals = [...(state.deals ?? []), deal];
}

/** Billing details as GET /settings/billing-profile returns them: a creator's own, else the workspace's. */
function billingOf(state: DemoState, account: string | null, now: number): BillingProfileResponse {
  const profiles = state.billingProfiles ?? [];
  const own = account ? profiles.find((profile) => profile.igAccountId === account) : undefined;
  const chosen = own ?? profiles.find((profile) => profile.igAccountId === null);
  return { profile: chosen ? profileDto(chosen, state.settings.timezone, now) : null, inherited: account !== null && !own && chosen !== undefined };
}

/** The year and sequence the profile's next invoice gets: a new (financial) year starts again at 1. */
function nextNumberOf(profile: DemoBillingProfile, timeZone: string, at: number) {
  const year = invoiceNumberYear(new Date(at), timeZone, profile.input.country);
  const sequence = profile.numberYear === year ? profile.nextNumber : 1;
  return { year, sequence, number: formatInvoiceNumber(profile.input.invoicePrefix, year, sequence) };
}

function profileDto(profile: DemoBillingProfile, timeZone: string, now: number): BillingProfileDto {
  return { ...profile.input, igAccountId: profile.igAccountId, nextInvoiceNumber: nextNumberOf(profile, timeZone, now).number, updatedAt: profile.updatedAt };
}

/** The API's 409s for an invoice the deal's fee can't take (core's invoiceShareMinor). */
const SHARE_ERRORS: Record<string, string> = {
  deal_has_no_advance: "This deal has no advance. Make a full invoice instead.",
  advance_must_be_first_invoice: "An advance invoice has to come first. Invoice the balance instead.",
  nothing_left_to_invoice: "Everything on this deal is already invoiced.",
  invoice_exceeds_deal_amount: "That's more than what's left to invoice on this deal.",
};

/**
 * An invoice for (part of) a deal, as the API issues it: numbered from the
 * profile, taxed by core's rules and frozen as printed. An agreed deal moves
 * to invoiced and takes the invoice's due date when it has none. Throws the
 * API's errors.
 */
function makeInvoice(deal: DealDto, profile: DemoBillingProfile, request: InvoiceCreateRequest, at: number, org: { timezone: string; locale: string }) {
  if (!isDealOpen(deal)) throw demoError(409, "deal_not_open", "This deal is paid or cancelled, so it can't be invoiced.");
  const billTo = InvoicePartySchema.safeParse(request.billTo);
  if (!billTo.success) throw Object.assign(demoError(400, "invalid_body", "Check who the invoice is to."), { detail: billTo.error.flatten() });
  let baseMinor: number;
  try {
    baseMinor = invoiceShareMinor(request.kind, { amountMinor: deal.amountMinor, advancePercent: deal.terms.advancePercent }, liveInvoices(deal).reduce((sum, invoice) => sum + invoice.subtotalMinor, 0) + dealPaymentsMinor(deal));
  } catch (error) {
    if (isDomainError(error)) throw demoError(error.status, error.code, SHARE_ERRORS[error.code] ?? "That invoice doesn't fit this deal.");
    throw error;
  }
  const draft = request.draft === true;
  const { year, sequence, number } = nextNumberOf(profile, org.timezone, at);
  if (!draft && profile.input.country === "IN" && number.length > GST_INVOICE_NUMBER_MAX) throw demoError(409, "invoice_number_too_long", "Invoice numbers have to fit GST's 16 characters. Use a shorter prefix in Billing details.");
  const { invoicePrefix: _prefix, ...printed } = profile.input;
  const supplier = { ...printed, timezone: org.timezone, locale: org.locale };
  const computed = computeInvoice({ baseMinor, description: invoiceLineDescription(request.kind, deal.title, deal.terms.advancePercent), supplier, billTo: billTo.data });
  const issuedAt = new Date(at).toISOString();
  const dueAt = request.dueAt ?? invoiceDueDefault(request.kind, deal, at);
  const invoice: InvoiceDto = {
    id: draft ? `inv-draft-${at.toString(36)}` : `inv-${number}`, dealId: deal.id, kind: request.kind, number: draft ? null : number, status: draft ? "draft" : "issued", title: invoiceTitle(computed.supplyType, supplier.tax.kind),
    issuedAt, dueAt, currencyCode: deal.currencyCode, supplier, billTo: billTo.data, ...computed,
    declaration: invoiceDeclaration(computed.supplyType, supplier.tax.lutArn), notes: request.notes?.trim() || null,
    paidAt: null, receivedMinor: null, tdsMinor: null, voidedAt: null, voidReason: null, lastRemindedAt: null, sentAt: null, remindCount: 0, lastRemindedVia: null, payments: [], paidGrossMinor: 0, createdAt: issuedAt, updatedAt: issuedAt,
  };
  // As the API: a draft has no number and leaves the deal as it is; it is numbered when issued.
  if (draft) return { invoice, deal: { ...deal, invoices: [...(deal.invoices ?? []), invoice], updatedAt: issuedAt }, profile };
  const moved: DealDto = { ...deal, invoices: [...(deal.invoices ?? []), invoice], ...(deal.stage === "agreed" ? { stage: "invoiced" as const, invoicedAt: issuedAt } : {}), dueAt: deal.dueAt ?? dueAt, updatedAt: issuedAt };
  return { invoice, deal: moved, profile: { ...profile, numberYear: year, nextNumber: sequence + 1 } };
}

/** A draft issued: it takes the next number now, and its deal moves to invoiced as on issue. */
function issueDraft(deal: DealDto, draft: InvoiceDto, profile: DemoBillingProfile, at: number, org: { timezone: string }) {
  const { year, sequence, number } = nextNumberOf(profile, org.timezone, at);
  if (profile.input.country === "IN" && number.length > GST_INVOICE_NUMBER_MAX) throw demoError(409, "invoice_number_too_long", "Invoice numbers have to fit GST's 16 characters. Use a shorter prefix in Billing details.");
  const issuedAt = new Date(at).toISOString();
  const invoice: InvoiceDto = { ...draft, number, status: "issued", issuedAt, updatedAt: issuedAt };
  const moved: DealDto = { ...deal, invoices: (deal.invoices ?? []).map((item) => (item.id === draft.id ? invoice : item)), ...(deal.stage === "agreed" ? { stage: "invoiced" as const, invoicedAt: issuedAt } : {}), dueAt: deal.dueAt ?? invoice.dueAt, updatedAt: issuedAt };
  return { invoice, deal: moved, profile: { ...profile, numberYear: year, nextNumber: sequence + 1 } };
}

/**
 * One invoice paid, as the API records it: received defaults to the total
 * less TDS; Revenue gets what arrived plus TDS, less the GST/VAT it collected.
 * The deal is paid once its paid invoices cover the fee; until then a due
 * date it took from this invoice moves on.
 */
function payInvoice(deal: DealDto, invoice: InvoiceDto, input: InvoicePaidInput, at: number, paymentId: string) {
  let plan: ReturnType<typeof planInvoicePayment>;
  try {
    plan = planInvoicePayment(invoice, invoice.payments, input);
  } catch (error) {
    if (!isDomainError(error)) throw error;
    throw demoError(error.status, "invalid_body", error.code === "payment_too_small" ? "That is less than the invoice's GST, so it can't count as a payment." : "Enter what you received.");
  }
  const paidAt = input.paidAt ?? new Date(at).toISOString();
  if (!Number.isFinite(Date.parse(paidAt)) || Date.parse(paidAt) > Date.now() + MINUTE) throw demoError(400, "invalid_body", "Choose the day it was paid: today or earlier.");
  const updatedAt = new Date(at).toISOString();
  const payment: InvoicePaymentDto = { id: paymentId, paidAt, receivedMinor: plan.receivedMinor, tdsMinor: plan.tdsMinor, revenueMinor: plan.revenueMinor, ledgerEntryId: `sale-${invoice.id}-${paymentId}` };
  const payments = [...invoice.payments, payment];
  const received = payments.reduce((total, item) => total + item.receivedMinor, 0);
  const held = payments.reduce((total, item) => total + (item.tdsMinor ?? 0), 0);
  const counted: InvoiceDto = { ...invoice, payments, paidGrossMinor: received + held, updatedAt };
  const paid: InvoiceDto = plan.closes ? { ...counted, status: "paid", paidAt, receivedMinor: received, tdsMinor: payments.some((item) => item.tdsMinor !== null) ? held : null } : counted;
  const invoices = (deal.invoices ?? []).map((item) => (item.id === invoice.id ? paid : item));
  const settled = invoices.filter((item) => item.status === "paid");
  const sum = (pick: (item: InvoiceDto) => number | null) => settled.reduce((total, item) => total + (pick(item) ?? 0), 0);
  const direct = dealPaymentsMinor(deal);
  const directTds = (deal.payments ?? []).reduce((total, item) => total + (item.tdsMinor ?? 0), 0);
  const covered = plan.closes && deal.stage !== "cancelled" && sum((item) => item.subtotalMinor) + direct >= deal.amountMinor;
  const next: DealDto = covered
    ? { ...deal, invoices, stage: "paid", paidAt, receivedMinor: sum((item) => item.receivedMinor) + direct - directTds, tdsMinor: directTds > 0 || settled.some((item) => item.tdsMinor !== null) ? sum((item) => item.tdsMinor) + directTds : null, updatedAt }
    : { ...deal, invoices, ...(plan.closes ? { dueAt: dueAfter(deal, invoice, invoices) } : {}), updatedAt };
  return { invoice: paid, deal: next, revenueMinor: plan.revenueMinor, payment };
}

/** An invoice without one payment (its ledger entry was deleted): it reopens unless the others still cover its total. */
function withoutPayment(invoice: InvoiceDto, ledgerEntryId: string): InvoiceDto {
  const payments = invoice.payments.filter((item) => item.ledgerEntryId !== ledgerEntryId);
  if (payments.length === invoice.payments.length) return invoice;
  const received = payments.reduce((total, item) => total + item.receivedMinor, 0);
  const held = payments.reduce((total, item) => total + (item.tdsMinor ?? 0), 0);
  const counted: InvoiceDto = { ...invoice, payments, paidGrossMinor: received + held };
  if (invoice.status !== "paid") return counted;
  return received + held >= invoice.totalMinor
    ? { ...counted, receivedMinor: received, tdsMinor: payments.some((item) => item.tdsMinor !== null) ? held : null }
    : { ...counted, status: "issued", paidAt: null, receivedMinor: null, tdsMinor: null };
}

/** A private reason (void or cancel): trimmed, at most 300 characters, null when blank. */
function cleanReason(value: string | null | undefined): string | null {
  const reason = value?.trim() ?? "";
  if (reason.length > 300) throw demoError(400, "invalid_body", "A reason can be 300 characters at most.");
  return reason || null;
}

/** A due date the deal took from this invoice moves to its next unpaid invoice's, or clears. */
function dueAfter(deal: DealDto, settled: InvoiceDto, invoices: InvoiceDto[]): string | null {
  if (deal.dueAt !== settled.dueAt) return deal.dueAt;
  return invoices.filter((item) => item.status === "issued" && item.id !== settled.id).sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))[0]?.dueAt ?? null;
}

/** A payment's Revenue entry: an invoice's carries its number in the note, so Revenue says which invoice it settled. */
function revenueEntry(deal: DealDto, amountMinor: number, paidAt: string, invoice?: InvoiceDto, payment?: InvoicePaymentDto): DemoLedgerEntry {
  return {
    id: payment?.ledgerEntryId ?? `sale-${invoice?.id ?? deal.id}-${Date.parse(paidAt)}`, threadId: deal.threadId, channel: deal.channel, handle: deal.counterpartyHandle, dealType: deal.dealType, amountMinor,
    closedAt: Date.parse(paidAt), note: invoice ? `${deal.title} · ${invoice.number}` : deal.title, dealId: deal.id, ...(invoice ? { invoiceId: invoice.id } : {}),
  };
}

/** A deal as the API returns it: its invoices, and the revenue recorded for it so far (paidMinor). */
function withPaid(deal: DealDto, ledger: DemoLedgerEntry[]): DealDto {
  // Approval links come with the deal only while brand review is on, as from the API.
  const { reviews, ...rest } = deal;
  return {
    ...rest,
    invoices: deal.invoices ?? [],
    paidMinor: ledger.filter((entry) => entry.dealId === deal.id).reduce((sum, entry) => sum + entry.amountMinor, 0),
    payments: ledger.filter((entry) => entry.dealId === deal.id && !entry.invoiceId).sort((a, b) => a.closedAt - b.closedAt)
      .map((entry) => ({ id: entry.id, paidAt: new Date(entry.closedAt).toISOString(), receivedMinor: Math.max(0, entry.amountMinor - (entry.tdsMinor ?? 0)), tdsMinor: entry.tdsMinor || null })),
    ...(demoFeatures().brandReview ? { reviews: reviews ?? [] } : {}),
  };
}

function seedAudit(state: DemoState, now: number): AuditRow[] {
  const rows: AuditRow[] = [];
  const row = (at: number, action: string, extra: Partial<AuditRow> = {}, actor: AuditRow["actor"] = ACTOR): AuditRow =>
    ({ id: `audit-seed-${rows.length + 1}`, at: new Date(at).toISOString(), action, actor, threadId: null, handle: null, editDistance: null, originalDraft: null, finalText: null, asVoice: false, ...extra });
  state.ledger.slice(0, 12).forEach((entry, index) => rows.push(row(entry.closedAt, "ledger.created", { threadId: entry.threadId, handle: entry.handle }, index % 4 === 3 ? MANAGER : ACTOR)));
  for (const thread of state.threads) {
    for (const message of thread.messages) {
      if (message.direction !== "outbound" || message.origin !== "dealdock" || thread.state === "closed") continue;
      const edited = message.text.replace(/^Heyy/, "Hey").replace(" – D", "");
      rows.push(row(message.sentAt, "message.sent", { threadId: thread.id, handle: thread.handle, editDistance: editDistance(edited, message.text), originalDraft: edited, finalText: message.text }));
    }
  }
  for (const deal of state.deals ?? []) rows.push(row(Date.parse(deal.createdAt), "deal.created", { threadId: deal.threadId, handle: deal.counterpartyHandle }));
  rows.push(row(now - 20 * DAY, "voice.rule_created"));
  rows.push(row(now - 26 * DAY, "settings.region_changed"));
  rows.push(row(now - 3 * DAY, "classification.reviewed", { handle: "fit.with.faiz" }, MANAGER));
  return rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** A day in a past (or the current) month. Sales keep their own dates; only a day still ahead this month moves to earlier today. */
function saleTime(now: number, monthsAgo: number, day: number, index: number): number {
  const date = new Date(now);
  date.setDate(1);
  date.setMonth(date.getMonth() - monthsAgo);
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, daysInMonth));
  date.setHours(13, 0, 0, 0);
  const at = date.getTime();
  return at < now ? at : now - (index + 1) * 20 * MINUTE;
}

function subjectOf(thread: DemoThread, kind: "reply" | "nudge"): DraftSubject {
  const name = thread.participant.name;
  const person = thread.topLabel === "coaching_lead" || thread.topLabel === "course_inquiry";
  return {
    label: thread.topLabel,
    kind,
    firstName: person && name && /^[A-Za-z]/.test(name) ? name.split(" ")[0]! : null,
    hinglish: /\b(hai|kya|abhi|chahiye|kitna|aapke|bhai)\b/i.test(thread.messages.map((message) => message.text || message.audio?.transcript || "").join(" ")),
  };
}

// ── Pure projections ─────────────────────────────────────────────────────

/** A row looks exactly like an API inbox row: one pseudo message, no draft or deal facts. */
function rowOf(thread: DemoThread): DemoThread {
  const lastInbound = [...thread.messages].reverse().find((message) => message.direction === "inbound") ?? thread.messages[0];
  return {
    ...thread,
    detail: false,
    draft: null,
    dealSignal: null,
    closedDeals: [],
    deals: [],
    leadPayments: undefined,
    sendInFlight: false,
    canSendVoice: false,
    messages: lastInbound ? [{ ...lastInbound }] : [],
  };
}

const MONTH_FORMAT = new Intl.DateTimeFormat("en-CA", { timeZone: DEMO_TIMEZONE, year: "numeric", month: "2-digit" });
function monthKey(at: number): string {
  return MONTH_FORMAT.format(new Date(at)).slice(0, 7);
}
const DAY_FORMAT = new Intl.DateTimeFormat("en-CA", { timeZone: DEMO_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" });
/** "2026-12-16" at 12:00 in the time zone, as the API stores an edited sale's day. */
function zonedNoon(day: string, timeZone: string): number {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const check = new Date(Date.UTC(year, month - 1, date));
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== date) return NaN;
  const guess = Date.UTC(year, month - 1, date, 12);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(new Date(guess));
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value);
  const shown = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"));
  return guess - (shown - guess);
}
/** The next Saturday-style wall-clock moment (weekday 0 = Sunday), in the demo's time zone, at or after `from`: the session is always "Sat 10:00", whatever time the demo opens. */
/** The same calendar day in the demo's time zone (India, no daylight saving) at a round hour, so posting times read like a plan. */
function demoHour(at: number, hour: number): number {
  const offset = 5.5 * 3_600_000;
  return Math.floor((at + offset) / 86_400_000) * 86_400_000 - offset + hour * 3_600_000;
}
function nextWallTime(from: number, weekday: number, hour: number, minute: number): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: DEMO_TIMEZONE, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const step = 30 * 60_000;
  for (let at = Math.ceil(from / step) * step, end = at + 9 * 24 * 3_600_000; at < end; at += step) {
    const got = Object.fromEntries(parts.formatToParts(new Date(at)).map((part) => [part.type, part.value]));
    if (got.weekday === names[weekday] && Number(got.hour) % 24 === hour && Number(got.minute) === minute) return at;
  }
  return from;
}
function mondayOf(now: number): number {
  const date = new Date(now);
  const day = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - day);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}
function lastMonths(now: number, count: number): string[] {
  const months: string[] = [];
  const date = new Date(now);
  date.setDate(15);
  for (let i = count - 1; i >= 0; i--) {
    const at = new Date(date);
    at.setMonth(date.getMonth() - i);
    months.push(monthKey(at.getTime()));
  }
  return months;
}

function dashboardOf(ledger: DemoLedgerEntry[]): DashboardView {
  const total = ledger.reduce((sum, entry) => sum + entry.amountMinor, 0);
  return { mtdRecoveredMinor: total, biggestMinor: ledger.reduce((max, entry) => Math.max(max, entry.amountMinor), 0), avgMinor: ledger.length ? Math.round(total / ledger.length) : 0, mtdDealCount: ledger.length };
}

/** GET /ledger/report's rows, as the API builds them: each confirmed sale with its TDS and days to pay, and every invoice not voided. */
type DemoReportLine = ReportEntryRow & { date: string; invoiceNumber: string | null; invoiceTaxMinor: number | null; invoiceTotalMinor: number | null; note: string | null; dealTitle: string | null; creatorHandle: string };
function reportRowsOf(state: DemoState, account: string | null): { entries: DemoReportLine[]; invoices: ReportInvoiceRow[]; gifts: ReportGiftRow[] } {
  const deals = state.deals ?? [];
  const entries = scopedLedger(state, account).map((entry): DemoReportLine => {
    const row = ledgerRowOf(state, entry);
    const deal = entry.dealId ? deals.find((item) => item.id === entry.dealId) ?? null : null;
    const invoice = entry.invoiceId && deal ? deal.invoices?.find((item) => item.id === entry.invoiceId) ?? null : null;
    return {
      // The workspace's day, the same calendar as the month (as the API's CSV).
      date: DAY_FORMAT.format(new Date(entry.closedAt)),
      month: monthKey(entry.closedAt),
      handle: entry.handle,
      name: row.counterpartyName ?? state.threads.find((thread) => thread.id === entry.threadId)?.participant.name ?? null,
      channel: entry.threadId ? (entry.channel ?? "instagram") : null,
      dealType: entry.dealType,
      amountMinor: entry.amountMinor,
      tdsMinor: row.tdsMinor ?? null,
      daysToPay: row.daysToPay ?? null,
      invoiceNumber: invoice?.number ?? null,
      invoiceTaxMinor: invoice ? invoice.taxMinor : null,
      invoiceTotalMinor: invoice ? invoice.totalMinor : null,
      note: entry.note ?? null,
      dealTitle: row.dealTitle ?? null,
      creatorHandle: row.creatorHandle,
    };
  });
  const owned = deals.filter((deal) => !account || deal.igAccountId === account);
  // As the API: invoices with a number that weren't voided, and gifted deals (no fee) that weren't cancelled.
  const invoices = owned.flatMap((deal) => (deal.invoices ?? []).filter((invoice) => invoice.status === "issued" || invoice.status === "paid").map((invoice): ReportInvoiceRow => ({
    month: monthKey(Date.parse(invoice.issuedAt)), subtotalMinor: invoice.subtotalMinor, taxMinor: invoice.taxMinor,
    invoice: {
      id: invoice.id, number: invoice.number ?? "", dealId: deal.id, name: deal.counterpartyName, handle: deal.counterpartyHandle, sentAt: invoice.sentAt ?? null, issuedAt: invoice.issuedAt, dueAt: invoice.dueAt,
      subtotalMinor: invoice.subtotalMinor, taxMinor: invoice.taxMinor, totalMinor: invoice.totalMinor, status: invoice.status, paidAt: invoice.paidAt,
    },
  })));
  const gifts = owned.filter((deal) => deal.amountMinor === 0 && deal.stage !== "cancelled").map((deal): ReportGiftRow => ({
    month: monthKey(Date.parse(deal.agreedAt)), dealId: deal.id, name: deal.counterpartyName, handle: deal.counterpartyHandle, title: deal.title, agreedAt: deal.agreedAt,
  }));
  return { entries, invoices, gifts };
}

/** GET /ledger's row as the API decorates it: the deal's brand or client and title, the invoice it settled, the TDS held, days to pay and the creator. */
function ledgerRowOf(state: DemoState, entry: DemoLedgerEntry): DemoLedgerEntry & { creatorHandle: string } {
  const deal = entry.dealId ? state.deals?.find((item) => item.id === entry.dealId) ?? null : null;
  const invoice = entry.invoiceId && deal ? deal.invoices?.find((item) => item.id === entry.invoiceId) ?? null : null;
  const payment = invoice?.payments.find((item) => item.ledgerEntryId === entry.id);
  const start = invoice?.issuedAt ?? deal?.invoicedAt ?? deal?.agreedAt ?? null;
  const igAccountId = entryAccount(state, entry) ?? DEMO_ACCOUNT_ID;
  return {
    ...entry,
    counterpartyName: deal?.counterpartyName ?? state.threads.find((thread) => thread.id === entry.threadId)?.participant.name ?? null,
    dealTitle: deal?.title ?? null,
    invoiceNumber: invoice?.number ?? null,
    tdsMinor: payment ? payment.tdsMinor : invoice ? invoice.tdsMinor ?? null : entry.tdsMinor ?? deal?.tdsMinor ?? null,
    daysToPay: start ? daysBetween(start, new Date(entry.closedAt)) : null,
    igAccountId,
    creatorHandle: state.settings.accounts.find((account) => account.id === igAccountId)?.handle ?? "",
  };
}
function scopedLedger(state: DemoState, account: string | null): DemoLedgerEntry[] {
  return account ? state.ledger.filter((entry) => entryAccount(state, entry) === account) : state.ledger;
}
/** The creator a payment belongs to: its conversation's, or its deal's when the deal was agreed elsewhere. */
function entryAccount(state: DemoState, entry: DemoLedgerEntry): string | null {
  if (entry.threadId) return state.threads.find((thread) => thread.id === entry.threadId)?.igAccountId ?? null;
  return state.deals?.find((deal) => deal.id === entry.dealId)?.igAccountId ?? null;
}

function ledgerViewOf(state: DemoState, month: string, account: string | null): LedgerView {
  const ledger = scopedLedger(state, account);
  const byMonth = new Map<string, { totalMinor: number; count: number }>();
  for (const entry of ledger) {
    const key = monthKey(entry.closedAt);
    const bucket = byMonth.get(key) ?? { totalMinor: 0, count: 0 };
    bucket.totalMinor += entry.amountMinor;
    bucket.count += 1;
    byMonth.set(key, bucket);
  }
  const entries = ledger.filter((entry) => monthKey(entry.closedAt) === month).sort((a, b) => b.closedAt - a.closedAt).map((entry) => ledgerRowOf(state, entry));
  const total = entries.reduce((sum, entry) => sum + entry.amountMinor, 0);
  const byType: Partial<Record<DealType, number>> = {};
  for (const entry of entries) byType[entry.dealType] = (byType[entry.dealType] ?? 0) + entry.amountMinor;
  return {
    selectedMonth: month,
    timezone: state.settings.timezone,
    currencyCode: state.money.currency,
    totalMinor: total,
    biggestMinor: entries.reduce((max, entry) => Math.max(max, entry.amountMinor), 0),
    avgMinor: entries.length ? Math.round(total / entries.length) : 0,
    months: [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => ({ month: key, ...value })),
    byType,
    entries,
  };
}

function insightsOf(state: DemoState, threads: DemoThread[], now: number, monthCount: number): Insights {
  const months = lastMonths(now, monthCount);
  const current = months[months.length - 1]!;
  const inMonth = (key: string) => state.ledger.filter((entry) => monthKey(entry.closedAt) === key);
  const mtd = inMonth(current);
  const mtdMinor = mtd.reduce((sum, entry) => sum + entry.amountMinor, 0);
  const goal = state.settings.monthlyGoalMinor;
  const date = new Date(now);
  const day = date.getDate();
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const open = threads.filter((thread) => thread.routedTo === "inbox" && thread.state === "open" && isCommerceLabel(thread.topLabel));
  const atRisk = open.filter((thread) => {
    const closes = Date.parse(thread.replyWindow.standardClosesAt ?? "");
    return thread.unreplied && thread.replyWindow.status === "open" && closes - now <= 6 * HOUR;
  });
  const byType = new Map<DealType, { totalMinor: number; deals: number }>();
  for (const entry of mtd) {
    const bucket = byType.get(entry.dealType) ?? { totalMinor: 0, deals: 0 };
    bucket.totalMinor += entry.amountMinor;
    bucket.deals += 1;
    byType.set(entry.dealType, bucket);
  }
  return {
    currencyCode: state.money.currency,
    locale: state.money.locale ?? "en-IN",
    timezone: state.settings.timezone,
    goal: {
      monthlyGoalMinor: goal,
      mtdMinor,
      // Floored, like the API: the ring reads 99% until the goal is actually met.
      pct: goal ? Math.floor((mtdMinor * 100) / goal) : null,
      projectedMinor: day >= 5 ? Math.round(((mtdMinor / day) * daysInMonth) / 100) * 100 : null,
    },
    months: months.map((month) => { const entries = inMonth(month); return { month, recoveredMinor: entries.reduce((sum, entry) => sum + entry.amountMinor, 0), deals: entries.length }; }),
    byType: [...byType.entries()].sort((a, b) => b[1].totalMinor - a[1].totalMinor).map(([dealType, value]) => ({ dealType, ...value })),
    pipeline: {
      openCommerceThreads: open.length,
      openValueMaxMinor: open.reduce((sum, thread) => sum + (thread.estValueMaxMinor ?? 0), 0),
      atRiskThreads: atRisk.length,
      atRiskValueMaxMinor: atRisk.reduce((sum, thread) => sum + (thread.estValueMaxMinor ?? 0), 0),
      nudgesDue: threads.filter((thread) => thread.nudgeDue).length,
      reviewCount: threads.filter((thread) => thread.routedTo === "review_queue" && !thread.reviewed).length,
    },
    speed: state.fresh ? { medianFirstReplyMinutes: null, prevMedianFirstReplyMinutes: null, within4hPct: null, within24hPct: null, sampleSize: 0 } : { medianFirstReplyMinutes: 130, prevMedianFirstReplyMinutes: 220, within4hPct: 78, within24hPct: 92, sampleSize: 14 },
    voice: state.fresh ? { voiceMatchPct: null, prevVoiceMatchPct: null, sentThisWeek: state.sentThisSession } : { voiceMatchPct: WEEKLY_MATCH[WEEKLY_MATCH.length - 1]!, prevVoiceMatchPct: WEEKLY_MATCH[WEEKLY_MATCH.length - 2]!, sentThisWeek: WEEKLY_SENT[WEEKLY_SENT.length - 1]! + state.sentThisSession },
    leak: { baselineMinMinor: state.fresh ? null : DEMO_LEAK_BASELINE_MINOR, recoveredSinceJoinMinor: state.ledger.filter((entry) => entry.closedAt >= state.joinedAt).reduce((sum, entry) => sum + entry.amountMinor, 0), joinedAt: new Date(state.joinedAt).toISOString() },
    topDeals: [...mtd].sort((a, b) => b.amountMinor - a.amountMinor).slice(0, 10).map((entry) => ({ id: entry.id, threadId: entry.threadId, handle: entry.handle, dealType: entry.dealType, amountMinor: entry.amountMinor, closedAt: new Date(entry.closedAt).toISOString() })),
  };
}

function rosterOf(state: DemoState, threads: DemoThread[], mtd: DemoLedgerEntry[]): RosterRow[] {
  return state.settings.accounts.map((account) => {
    const mine = threads.filter((thread) => (thread.igAccountId ?? DEMO_ACCOUNT_ID) === account.id);
    return {
      igAccountId: account.id,
      handle: account.handle,
      status: account.status,
      mtdRecoveredMinor: mtd.filter((entry) => entryAccount(state, entry) === account.id).reduce((sum, entry) => sum + entry.amountMinor, 0),
      unreadHighPriority: mine.filter((thread) => thread.routedTo === "inbox" && thread.state === "open" && thread.unreplied && isCommerceLabel(thread.topLabel)).length,
      reviewQueueSize: mine.filter((thread) => thread.routedTo === "review_queue" && !thread.reviewed).length,
    };
  });
}

/** The API's post matching (core matchPost) on the demo's recent posts: one open question per deliverable. */
function postSuggestionsOf(state: DemoState, now: number): PostSuggestionDto[] {
  const answered = state.postAnswers ?? {};
  const deals = (state.deals ?? []).filter((deal) => deal.igAccountId === DEMO_ACCOUNT_ID);
  const waiting = new Set<string>();
  const suggestions: PostSuggestionDto[] = [];
  for (const post of demoRecentPosts(now)) {
    if (answered[post.mediaId]) continue;
    const open = deals.map((deal) => ({ ...deal, terms: { ...deal.terms, deliverables: deal.terms.deliverables.filter((item) => !waiting.has(`${deal.id}:${item.id}`)) } }));
    const found = matchPost(post, DEMO_ACCOUNT_ID, open);
    if (!found) continue;
    waiting.add(`${found.deal.id}:${found.item.id}`);
    suggestions.push({
      id: `post-${post.mediaId}`, igAccountId: DEMO_ACCOUNT_ID, dealId: found.deal.id, deliverableId: found.item.id, permalink: post.permalink,
      caption: post.caption ? post.caption.slice(0, SUGGESTION_CAPTION_CHARS) : null, postedAt: post.postedAt, mediaType: post.mediaType,
      reasons: found.reasons, checks: captionChecks(post.caption, found.deal.terms.brief ?? null, found.deal.counterpartyHandle), createdAt: post.postedAt ?? new Date(now).toISOString(),
    });
  }
  return suggestions;
}

/** The API's payment reading (core matchPayment) on the demo's inbound messages and its bank alert: one hint per deal, its newest. */
function paymentHintsOf(state: DemoState, now: number): PaymentHintDto[] {
  const dismissed = new Set(state.paymentHintsDismissed ?? []);
  const deals = (state.deals ?? []).map((deal) => withPaid(deal, state.ledger));
  const since = now - PAYMENT_HINT_DAYS * DAY;
  const messages = [
    ...state.threads.flatMap((thread) => thread.messages.filter((message) => message.direction === "inbound" && message.sentAt >= since).map((message) => ({ id: message.id, threadId: thread.id, text: message.text, at: new Date(message.sentAt).toISOString() }))),
    ...demoPaymentMessages(now),
  ].filter((message) => !dismissed.has(message.id)).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const hinted = new Set<string>();
  const hints: PaymentHintDto[] = [];
  for (const message of messages) {
    const found = matchPayment(message, deals, state.money.currency);
    if (!found || hinted.has(found.deal.id)) continue;
    hinted.add(found.deal.id);
    hints.push({
      id: message.id, dealId: found.deal.id, invoiceId: found.invoiceId, tdsMinor: found.tdsMinor, threadId: message.threadId, sameThread: message.threadId !== null && message.threadId === found.deal.threadId,
      amountMinor: found.signal.amountMinor, currencyCode: found.signal.currencyCode, excerpt: found.signal.excerpt, at: message.at,
    });
  }
  return hints;
}

/** GET /comment-leads as the API answers it: every creator's keywords, leads newest first, skipped ones left out. */
function commentLeadsOf(state: DemoState): CommentLeadsView {
  if (!demoCommentLeads()) return { available: false, keywords: {}, leads: [] };
  return {
    available: true,
    keywords: state.commentKeywords ?? {},
    leads: (state.commentLeads ?? []).filter((lead) => lead.status !== "skipped").sort((a, b) => Date.parse(b.commentedAt) - Date.parse(a.commentedAt)),
  };
}

const KEYWORD_ERRORS: Record<string, string> = {
  too_many_keywords: "Keep it to 10 keywords.",
  keyword_too_long: "Keep each keyword to 30 characters.",
  keyword_needs_a_word: "A keyword needs a letter, number or emoji.",
};

function dataSummaryOf(state: DemoState): DataSummary {
  const messages = state.threads.reduce((sum, thread) => sum + thread.messages.length, 0);
  return {
    messagesProcessed: (state.fresh ? 0 : 1_140) + messages,
    classifications: (state.fresh ? 0 : 1_090) + messages,
    draftsGenerated: (state.fresh ? state.threads.filter((thread) => thread.draft).length : 38) + state.sentThisSession,
    ledgerEntries: state.ledger.length,
    auditRows: state.audit.length,
    deals: state.deals?.length ?? 0,
    invoices: (state.deals ?? []).reduce((sum, deal) => sum + (deal.invoices?.length ?? 0), 0),
    billingProfiles: state.billingProfiles?.length ?? 0,
    emailInboxes: (state.emailAccounts ?? []).map((inbox) => ({ id: inbox.id, address: inbox.address, status: inbox.status, connectedAt: inbox.connectedAt })),
    storingSince: new Date(state.joinedAt).toISOString(),
    deletionRequestedAt: state.settings.deletionRequestedAt,
  };
}

function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function demoError(status: number, code: string, message: string): Error {
  return Object.assign(new Error(message), { status, code });
}

/** Add-on prices as the API stores them: validated, every key present, null when none is set, and only on a brand offer. */
function offerAddOns(input: unknown, dealType: OfferDto["dealType"]): OfferAddOns | null {
  let addOns: OfferAddOns | null;
  try { addOns = normalizeOfferAddOns(input); } catch { throw demoError(400, "invalid_body", "Add-on prices must be whole amounts of zero or more."); }
  if (addOns && dealType !== "brand") throw demoError(400, "offer_add_ons_are_for_brand_offers", "Add-on prices are for brand offers.");
  return addOns;
}

/** A rate-card link token as the API makes one: 24 random bytes, base64url. */
function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const demoStore = new DemoStore();
