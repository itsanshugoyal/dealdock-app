"use client";

import {
  checkScam,
  DEAL_TYPES,
  nextStep as stepFor,
  EMPTY_DEAL_TERMS,
  isDealType,
  type AudioPreviewResponse,
  type CreatorKnowledge,
  type KnowledgeResponse,
  type LeaveToMe,
  type LeaveToMeResponse,
  type BrandPage,
  type BrandPageResponse,
  type CreatorNoteDto,
  type CreatorNotesResponse,
  type CreatorPatch,
  type CreatorsResponse,
  type PublicInvoiceDto,
  type PublicShortlist,
  type ShortlistDto,
  type ShortlistRequest,
  type AuditRow,
  type BillingProfileDto,
  type BillingProfileInput,
  type ChooseAlternativeRequest,
  type ClassificationLabel,
  type CommentLeadDto,
  type CommentLeadsResponse,
  type CreateSpeakingVoiceRequest,
  type CurrencyCode,
  type DealCreateRequest,
  type DealDto,
  type DealHistoryEntry,
  type DealPaidRequest,
  type DealSuggestion,
  type DealType,
  type DealUpdateRequest,
  type DealBriefTerms,
  type PublicReviewDto,
  type PaymentHintDto,
  type ReportRange,
  type RevenueReportDto,
  type PostSuggestionDto,
  type ReviewDecision,
  type ReviewLinkDto,
  type ReviewLinkRequest,
  type DraftDto,
  type DraftRequest,
  type InboxResponse,
  type InboxRow,
  type Insights,
  type InvoiceCreateRequest,
  type InvoiceDto,
  type InvoicePaidRequest,
  type InvoicePaidResponse,
  type InvoiceVoidRequest,
  type LeadEventDto,
  type LeadSourceCreated,
  type LeadSourceCreateRequest,
  type LeadSourceDto,
  type LeadSourcesResponse,
  type LeadStage,
  type RenewalDto,
  type LeakScanSummary,
  type MoneyContext,
  type OfferDto,
  type OfferInput,
  type PublicRateCard,
  type RateCardLinkResponse,
  type ReplyWindow,
  type ReviewQueueResponse,
  type ReviewQueueRow,
  type SendResponse,
  type SpeakingVoiceDto,
  type StyleCard,
  type ThreadDetail,
  type ThreadMessage,
  type ThreadState,
  type VoicePreviewRequest,
  type VoicePreviewResponse,
  type VoiceRuleDto,
  type VoiceRuleScope,
  type VoiceRuleStatus,
  type VoiceStudio,
  FEATURE_FLAGS,
  FEATURE_NAMES,
  type FeatureFlags,
} from "@dealdock/core";
import { emptySnapshot, errorMessage, errorStatus, failed, IDLE, loading, ready } from "./snapshot";
import type {
  AppSnapshot,
  DeliverablePatch,
  AppStoreApi,
  BillingView,
  CommentLeadsView,
  DashboardView,
  DataSummary,
  DemoLedgerEntry,
  DemoMessage,
  DemoThread,
  EmailAccountView,
  EmailInboxes,
  LedgerView,
  MeView,
  NotificationPrefs,
  OnboardingInput,
  OnboardingView,
  RegionInput,
  RosterRow,
  RuleInput,
  SeatView,
  SendOptions, SendResult,
  SettingsView,
  Slice,
  SliceKey,
} from "./types";

type TokenProvider = () => Promise<string | null>;
type Listener = () => void;
type SliceData<K extends SliceKey> = AppSnapshot[K] extends Slice<infer T> ? T : never;
type Json = Record<string, unknown>;

/** The core refresh: one GET per part. Everything else is a lazy slice. */
const CORE = {
  dashboard: "/dashboard",
  inbox: "/inbox",
  review: "/review-queue",
  ledger: "/ledger",
  waiting: "/inbox?state=waiting",
  onboarding: "/onboarding",
} as const;
type CorePart = keyof typeof CORE;
const CORE_PARTS = Object.keys(CORE) as CorePart[];
/** The core parts `threads` is built from, in this order. */
type ListPart = "inbox" | "waiting" | "review";

/** Slices derived from threads and the ledger: a full refresh after the first marks them stale. */
const CORE_DERIVED: SliceKey[] = ["insights", "ledgerView", "closed", "audit", "roster", "creators"];
/** Every write adds an audit row or moves the stored-data counts, and nearly every one changes a creator's row. */
const WRITE_TOUCHED: SliceKey[] = ["audit", "dataSummary", "creators", "creatorActivity"];

const REQUEST_FAILURES = {
  offline: "You are offline. DealDock does not queue sends or edits; reconnect and try again.",
  cancelled: "This request was cancelled because you changed accounts.",
  changed: "Account changed while loading this request.",
};

/** The request reached fetch, so a send may have reached the server despite this failure. */
class DispatchedRequestError extends Error {}
const EXPORT_FAILURES = {
  offline: "You are offline. Reconnect before exporting data.",
  cancelled: "Account changed while loading this export.",
  changed: "Account changed while loading this export.",
};
const ATTACHMENT_FAILURES = {
  offline: "You are offline. Reconnect to download this file.",
  cancelled: "Account changed while downloading this file.",
  changed: "Account changed while downloading this file.",
};

/**
 * Browser client for the authenticated API. It owns no persistent cache: a
 * Clerk identity change clears the in-memory snapshot (and every lazy slice)
 * and aborts requests before another render can show the old tenant's data.
 * Demo state deliberately lives in demo-store instead.
 *
 * A write never reloads everything: it applies what its response says (the
 * one thread row, ledger entry, offer or rule), refetches only the core parts
 * it changed, reloads the open conversation, and marks the lazy slices it
 * changed stale so screens showing them reload (useLazy) and the rest reload
 * on their next mount.
 */
export class ApiStore implements AppStoreApi {
  private listeners = new Set<Listener>();
  private snapshot: AppSnapshot = emptySnapshot("idle");
  private tokenProvider: TokenProvider | null = null;
  private identity: string | null = null;
  private seatClaim: { identity: string | null; claimed: Promise<boolean> } | null = null;
  /** Moves on each time the signed-in account changes, even when the same one comes back: work started before then no longer counts. */
  private epoch = 0;
  private controllers = new Set<AbortController>();
  private localDevelopment = false;
  private refreshing: Promise<void> | null = null;
  private pushCleanup: Promise<void> = Promise.resolve();
  private inflight = new Map<string, Promise<unknown>>();
  /** Send idempotency key per draft: stable across retries of the same approval. */
  private sendKeys = new Map<string, string>();
  private uncertainDrafts = new Set<string>();
  private lists: Record<ListPart, DemoThread[]> = { inbox: [], waiting: [], review: [] };
  /** The org time zone as GET /onboarding and GET /ledger report it; onboarding's wins. */
  private zones = { onboarding: "", ledger: "" };
  /** Lazy slices a screen loaded; until one loads the ledger view, the core refresh seeds it. */
  private requested = new Set<SliceKey>();
  /** Request identity for each lazy slice, independent of tenant identity. */
  private slicePaths = new Map<SliceKey, string>();
  /**
   * Load ordering, per slot (a slice key, `detail:<threadId>` or `core:<part>`).
   * Every load and local patch takes the next number. A response lands only
   * if no later load of its slot started; one that started before a write
   * touched the slot (a local patch or a stale mark) is fetched again instead,
   * so pre-write data never lands and a stale slice ends fresh.
   */
  private seq = 0;
  private latest = new Map<string, number>();
  private patchedAt = new Map<string, number>();
  private staleAt = new Map<string, number>();

  setLocalDevelopment(enabled: boolean) {
    this.localDevelopment = enabled && process.env.NODE_ENV === "development";
    this.authenticate(this.localDevelopment ? "local-integration" : null, null);
  }

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  getSnapshot = () => this.snapshot;
  private emit() { this.listeners.forEach((listener) => listener()); }
  private patch(partial: Partial<AppSnapshot>) {
    this.snapshot = { ...this.snapshot, ...partial };
    this.emit();
  }

  authenticate(identity: string | null, tokenProvider: TokenProvider | null) {
    if (this.identity !== identity) {
      this.clearPreviousPushOwner(identity);
      this.controllers.forEach((controller) => controller.abort());
      this.controllers.clear();
      this.refreshing = null;
      this.inflight.clear();
      this.sendKeys.clear();
      this.uncertainDrafts.clear();
      this.lists = { inbox: [], waiting: [], review: [] };
      this.zones = { onboarding: "", ledger: "" };
      this.requested.clear();
      this.slicePaths.clear();
      this.latest.clear();
      this.patchedAt.clear();
      this.staleAt.clear();
      this.identity = identity;
      this.epoch += 1;
      this.snapshot = emptySnapshot(identity ? "loading" : "idle", this.epoch);
      this.emit();
    }
    this.tokenProvider = tokenProvider;
    if (identity && (tokenProvider || this.localDevelopment)) void this.refresh();
  }

  private clearPreviousPushOwner(nextIdentity: string | null) {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    let owner: string | null = null;
    try { owner = localStorage.getItem("dealdock.push.owner"); } catch { /* unavailable storage: conservatively unsubscribe */ }
    if (owner && owner === nextIdentity) return;
    this.pushCleanup = this.pushCleanup.catch(() => {}).then(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) await subscription.unsubscribe();
      try { if (localStorage.getItem("dealdock.push.owner") === owner) localStorage.removeItem("dealdock.push.owner"); } catch { /* no persisted owner */ }
    });
    // Keep a failed cleanup visible to explicit opt-in without an unhandled rejection.
    void this.pushCleanup.catch(() => {});
  }

  async preparePush() {
    const identity = this.identity;
    if (!identity) throw new Error("Sign in before enabling notifications.");
    await this.pushCleanup;
    this.assertPushIdentity(identity);
    return identity;
  }
  assertPushIdentity(identity: string) {
    if (this.identity !== identity) throw new Error("Account changed while enabling notifications. Try again in the current workspace.");
  }
  confirmPushIdentity(identity: string) {
    this.assertPushIdentity(identity);
    localStorage.setItem("dealdock.push.owner", identity);
  }

  async init() { if (this.snapshot.state === "idle" && this.identity && (this.tokenProvider || this.localDevelopment)) await this.refresh(); }

  /**
   * The one way this store reaches the API: refuses offline, captures the
   * account before awaiting its token and re-checks it after, adds the token
   * and base URL, and tracks the request — body read included — so an account
   * switch aborts it.
   */
  private async authorizedFetch<T>(path: string, init: RequestInit, read: (response: Response) => Promise<T>, failures: typeof REQUEST_FAILURES): Promise<T> {
    if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error(failures.offline);
    const requestedFor = this.identity;
    const token = await this.tokenProvider?.();
    if (this.identity !== requestedFor) throw new Error("Account changed while authorizing this request.");
    if (!token && !this.localDevelopment) throw new Error("Your session is unavailable. Sign in again to continue.");
    const base = this.localDevelopment ? "/api/dev" : process.env.NEXT_PUBLIC_API_URL;
    if (!base) throw new Error("DealDock is not configured for this environment.");
    if (!this.localDevelopment) {
      try {
        const url = new URL(base);
        if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
      } catch {
        throw new Error("DealDock is not configured for this environment.");
      }
    }
    const headers = new Headers(init.headers);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    const controller = new AbortController();
    this.controllers.add(controller);
    let dispatched = false;
    try {
      dispatched = true;
      const result = await read(await fetch(`${base.replace(/\/$/, "")}${path}`, {
        ...init, headers, cache: "no-store", credentials: "omit", signal: controller.signal,
      }));
      if (controller.signal.aborted) throw new Error(failures.cancelled);
      if (this.identity !== requestedFor) throw new Error(failures.changed);
      return result;
    } catch (error) {
      if (controller.signal.aborted) throw new Error(failures.cancelled);
      const { status, code } = (error as { status?: unknown; code?: unknown } | null) ?? {};
      // Synthesis fails before the API creates a send intent or calls Instagram.
      const knownNotSent = code === "speech_synthesis_failed";
      const isSend = init.method === "POST" && /^\/threads\/[^/]+\/send$/.test(path);
      if (isSend && dispatched && !knownNotSent && (typeof status !== "number" || status >= 500)) throw new DispatchedRequestError("The request outcome is unconfirmed.");
      throw error;
    } finally {
      this.controllers.delete(controller);
    }
  }

  async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    try {
      return await this.fetchJson<T>(path, init);
    } catch (error) {
      if ((error as { code?: unknown } | null)?.code !== "no_seat_in_org" || !(await this.claimInvitedSeat())) throw error;
      return this.fetchJson<T>(path, init);
    }
  }

  /** An invited teammate's first visit: their seat waits for them. Asked once per account; false when nobody invited them. */
  private claimInvitedSeat(): Promise<boolean> {
    if (this.seatClaim?.identity !== this.identity) {
      this.seatClaim = { identity: this.identity, claimed: this.fetchJson("/seats/activate", { method: "POST" }).then(() => true, () => false) };
    }
    return this.seatClaim!.claimed;
  }

  private async fetchJson<T>(path: string, init: RequestInit): Promise<T> {
    return this.authorizedFetch(path, init, async (response) => {
      if (!response.ok) {
        let detail = "";
        let code = "";
        let fields: unknown;
        try {
          const body = (await response.json()) as { error?: string; hint?: string; message?: string; detail?: unknown };
          code = body.error ?? "";
          detail = body.hint ?? body.message ?? body.error ?? "";
          fields = body.detail;
        } catch { /* response is not JSON */ }
        throw httpError(response.status, code, detail, fields);
      }
      return (await response.json()) as T;
    }, REQUEST_FAILURES);
  }

  async refresh() {
    if (this.refreshing) return this.refreshing;
    const current = this.loadSnapshot();
    this.refreshing = current;
    try { await current; } finally { if (this.refreshing === current) this.refreshing = null; }
  }

  /** The full core refresh (sign-in, retry, back online, onboarding): every part at once. */
  private async loadSnapshot() {
    if (!this.identity || (!this.tokenProvider && !this.localDevelopment)) return;
    const epoch = this.epoch;
    // A retry, coming back online or onboarding — not the first load, whose screens are loading their slices right now.
    const reloaded = this.snapshot.loadedAt !== null || this.snapshot.state === "error";
    this.patch({ state: "loading", error: null });
    try {
      const { next, refetch } = await this.fetchCore(CORE_PARTS);
      if (this.epoch !== epoch) return;
      this.patch({ ...next, state: "ready", error: null, loadedAt: Date.now() });
      if (refetch.length) void this.refreshParts(refetch);
      // What threads and the ledger feed may have moved as well: screens showing it reload now, the rest on their next mount.
      if (reloaded) this.markStale(...CORE_DERIVED);
    } catch (error) {
      if (this.epoch === epoch) this.failCore(error);
    }
  }

  /**
   * A light refresh for the page that is open (Today): threads, dashboard and ledger again,
   * deals, comment leads and what Docky noticed marked stale. Never sets `state` to loading and never throws:
   * a failure keeps the last data and shows nothing.
   */
  async refreshLive(): Promise<void> {
    if (!this.identity || this.snapshot.state !== "ready" || this.refreshing) return;
    const epoch = this.epoch;
    try {
      const { next } = await this.fetchCore(["dashboard", "inbox", "waiting", "review", "ledger"]);
      if (this.epoch !== epoch) return;
      this.patch(next);
      this.markStale("deals", "paymentHints", "postSuggestions", "commentLeads");
      // The conversation on screen too: a list that moved on beside an old message and its old draft invites the wrong reply.
      await Promise.all([...this.watched.keys()].map((threadId) => this.reloadDetail(threadId, true)));
    } catch { /* keep the last data on screen; the next tick tries again */ }
  }

  /** After a write: refetch only the core parts it changed, keeping everything on screen meanwhile. Never throws. */
  private async refreshParts(parts: CorePart[]): Promise<void> {
    if (!parts.length || !this.identity) return;
    const epoch = this.epoch;
    try {
      const { next, refetch } = await this.fetchCore(parts);
      if (this.epoch !== epoch) return;
      this.patch(next);
      if (refetch.length) await this.refreshParts(refetch);
    } catch (error) {
      if (this.epoch === epoch) this.failCore(error);
    }
  }

  /** GETs core parts; returns the fields of the ones that landed and the ones to fetch again (see `seq`). */
  private async fetchCore(parts: CorePart[]): Promise<{ next: Partial<AppSnapshot>; refetch: CorePart[] }> {
    const seq = ++this.seq;
    for (const part of parts) this.latest.set(`core:${part}`, seq);
    const responses = await Promise.all(parts.map((part) => part === "inbox" || part === "waiting" || part === "review"
      ? this.requestAllPages(CORE[part], part === "review" ? "classificationId" : "threadId")
      : this.request<unknown>(CORE[part])));
    const landed = new Map<CorePart, unknown>();
    const refetch: CorePart[] = [];
    parts.forEach((part, index) => {
      const landing = this.landing(`core:${part}`, seq);
      if (landing === "apply") landed.set(part, responses[index]);
      else if (landing === "again") refetch.push(part);
    });
    return { next: this.coreFields(landed), refetch };
  }

  /** Complete a cursor scan before publishing it. A failed page leaves the previous list intact. */
  private async requestAllPages(path: string, key: "threadId" | "classificationId"): Promise<{ rows: unknown[] }> {
    const epoch = this.epoch;
    const seenCursors = new Set<string>();
    const rows = new Map<string, unknown>();
    let cursor: string | undefined;
    do {
      if (this.epoch !== epoch) throw new Error(REQUEST_FAILURES.changed);
      const url = cursor ? `${path}${path.includes("?") ? "&" : "?"}cursor=${enc(cursor)}` : path;
      const page = await this.request<{ rows: unknown[]; nextCursor?: string | null }>(url);
      if (this.epoch !== epoch) throw new Error(REQUEST_FAILURES.changed);
      if (!Array.isArray(page.rows)) throw new Error("DealDock could not read this list.");
      for (const row of page.rows) {
        const id = obj(row)[key];
        if (typeof id !== "string" || !id) throw new Error("DealDock could not read this list.");
        rows.set(id, row);
      }
      cursor = page.nextCursor ?? undefined;
      if (cursor) {
        if (typeof cursor !== "string" || seenCursors.has(cursor)) throw new Error("DealDock could not finish loading this list.");
        seenCursors.add(cursor);
      }
    } while (cursor);
    return { rows: [...rows.values()] };
  }

  /** Snapshot fields from core responses; also files the lists and time zones they carry. */
  private coreFields(landed: Map<CorePart, unknown>): Partial<AppSnapshot> {
    const next: Partial<AppSnapshot> = {};
    if (landed.has("dashboard")) {
      const dashboard = obj(landed.get("dashboard"));
      const org = obj(dashboard.org);
      next.dashboard = toDashboard(dashboard);
      next.money = toMoney(dashboard.org ? org : dashboard);
      next.workspaceName = str(org.name) || null;
      next.features = toFeatures(dashboard.features);
    }
    const lists = { ...this.lists };
    if (landed.has("inbox")) lists.inbox = (landed.get("inbox") as InboxResponse).rows.map(fromInboxRow);
    if (landed.has("waiting")) lists.waiting = (landed.get("waiting") as InboxResponse).rows.map(fromInboxRow);
    if (landed.has("review")) lists.review = (landed.get("review") as ReviewQueueResponse).rows.map(fromReviewRow);
    const zones = { ...this.zones };
    if (landed.has("onboarding")) {
      const onboarding = obj(landed.get("onboarding"));
      zones.onboarding = str(onboarding.timezone);
      next.onboarded = Boolean(onboarding.complete);
    }
    if (landed.has("ledger")) {
      const ledger = obj(landed.get("ledger"));
      zones.ledger = str(ledger.timezone);
      next.ledger = toLedger(ledger);
      // A month the creator picked stays picked; until a screen loads one, the ledger view follows the current month.
      if (!this.requested.has("ledgerView")) next.ledgerView = ready(toLedgerView(ledger, (next.money ?? this.snapshot.money).currency));
    }
    this.lists = lists;
    this.zones = zones;
    if (landed.has("inbox") || landed.has("waiting") || landed.has("review")) next.threads = threadsOf(lists);
    if (landed.has("onboarding") || landed.has("ledger")) next.timezone = zones.onboarding || zones.ledger || this.snapshot.timezone;
    return next;
  }

  /** A core load failed: keep what this account already saw on a transient failure; never after an auth or permission failure. */
  private failCore(error: unknown) {
    const status = errorStatus(error);
    if (this.snapshot.loadedAt !== null && status !== 401 && status !== 403) {
      this.patch({ state: "error", error: errorMessage(error) });
      return;
    }
    this.lists = { inbox: [], waiting: [], review: [] };
    this.zones = { onboarding: "", ledger: "" };
    this.snapshot = { ...emptySnapshot("error", this.epoch), error: errorMessage(error) };
    this.emit();
  }

  /** Waits out a full refresh that started before a write, then runs one that sees it. */
  private async refreshAfterWrite() {
    if (this.refreshing) await this.refreshing;
    await this.refresh();
  }

  // ── Load ordering and staleness ────────────────────────────────────────

  private begin(slot: string): number {
    const seq = ++this.seq;
    this.latest.set(slot, seq);
    return seq;
  }
  private landing(slot: string, seq: number): "apply" | "again" | "drop" {
    if (this.latest.get(slot) !== seq) return "drop";
    return (this.patchedAt.get(slot) ?? 0) > seq || (this.staleAt.get(slot) ?? 0) >= seq ? "again" : "apply";
  }
  /** A write was applied to `slot` locally. */
  private touched(slot: string) {
    this.patchedAt.set(slot, ++this.seq);
  }
  /** Drops a slot's requests in flight, so the next load sends its own instead of joining one from before a write. */
  private forget(slot: string) {
    for (const key of [...this.inflight.keys()]) if (key.startsWith(`${slot}|`)) this.inflight.delete(key);
  }
  /**
   * A write changed what these slices show. Screens showing one reload it now
   * (useLazy watches `stale`); the rest reload when a screen next mounts them.
   * A slice a failed refresh cleared back to idle is flagged too when a
   * screen had loaded it, so the screen still showing it loads it again.
   */
  private markStale(...changed: SliceKey[]) {
    const next: Partial<Record<SliceKey, Slice<unknown>>> = {};
    // Whatever changes deals can change which brands are due a renewal pitch, and which posts and payments are still questions.
    const keys = changed.includes("deals") ? [...new Set<SliceKey>([...changed, "renewals", "postSuggestions", "paymentHints"])] : changed;
    for (const key of keys) {
      this.staleAt.set(key, this.seq);
      this.forget(key);
      const slice = this.snapshot[key] as Slice<unknown>;
      if ((slice.status !== "idle" || this.requested.has(key)) && !slice.stale) next[key] = { ...slice, stale: true };
    }
    if (Object.keys(next).length) this.patch(next as Partial<AppSnapshot>);
  }

  private dedupe<T>(key: string, run: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(key) as Promise<T> | undefined;
    if (existing) return existing;
    const promise = run().finally(() => { if (this.inflight.get(key) === promise) this.inflight.delete(key); });
    this.inflight.set(key, promise);
    return promise;
  }

  /** Loads one lazy slice; never throws (the outcome lives in the slice). */
  private loadSlice<K extends SliceKey>(key: K, path: string, map: (raw: unknown) => SliceData<K>, paged = false): Promise<SliceData<K> | null> {
    this.requested.add(key);
    if (this.slicePaths.get(key) !== path) {
      this.slicePaths.set(key, path);
      // Do not join an older request when a user selects A, then B, then A.
      this.forget(key);
      this.patch({ [key]: loading(IDLE) } as Partial<AppSnapshot>);
    }
    return this.dedupe(`${key}|${path}`, async () => {
      if (!this.identity) return null;
      const requestedFor = this.identity;
      const seq = this.begin(key);
      const slice = this.snapshot[key] as Slice<SliceData<K>>;
      // Data already on screen stays there while it reloads.
      if (slice.data === null) this.patch({ [key]: loading(slice) } as Partial<AppSnapshot>);
      try {
        const data = map(await (paged ? this.requestAllPages(path, "threadId") : this.request<unknown>(path)));
        const landing = this.landing(key, seq);
        if (this.identity !== requestedFor || landing === "drop") return null;
        if (landing === "again") {
          this.forget(key);
          return this.loadSlice(key, path, map, paged);
        }
        this.patch({ [key]: ready(data) } as Partial<AppSnapshot>);
        return data;
      } catch (error) {
        if (this.identity === requestedFor && this.landing(key, seq) !== "drop") this.patch({ [key]: failed(this.snapshot[key] as Slice<SliceData<K>>, errorMessage(error), errorStatus(error)) } as Partial<AppSnapshot>);
        return null;
      }
    });
  }
  /** A write applied to a loaded slice's data now. */
  private patchSlice<K extends SliceKey>(key: K, update: (data: SliceData<K>) => SliceData<K>) {
    const slice = this.snapshot[key] as Slice<SliceData<K>>;
    if (slice.data === null) return;
    this.touched(key);
    this.patch({ [key]: { ...slice, data: update(slice.data) } } as Partial<AppSnapshot>);
  }
  /** A write that answers with the whole slice: it lands like a load that started after every earlier one. */
  private replaceSlice<K extends SliceKey>(key: K, data: SliceData<K>) {
    this.begin(key);
    this.patch({ [key]: ready(data) } as Partial<AppSnapshot>);
  }

  /** A write; its result patches local state only if the account did not change meanwhile. */
  private async write<T>(path: string, init: RequestInit, apply?: (result: T) => void): Promise<T> {
    const requestedFor = this.identity;
    const result = await this.request<T>(path, init);
    if (this.identity !== requestedFor) throw new Error("Account changed while saving.");
    apply?.(result);
    this.markStale(...WRITE_TOUCHED);
    return result;
  }

  /**
   * The rest of a write's effect: refetch the core parts it changed, reload
   * the conversation when it is open, mark the lazy slices it changed stale.
   * Never throws — the write itself already succeeded.
   */
  private async settle(effects: { parts?: CorePart[]; thread?: string; stale?: SliceKey[] }) {
    this.markStale(...(effects.stale ?? []));
    await Promise.all([this.refreshParts(effects.parts ?? []), effects.thread ? this.reloadDetail(effects.thread) : null]);
  }

  // ── Core lists ─────────────────────────────────────────────────────────

  /** Applies a write to the core lists now (see `seq` for loads already in flight). */
  private patchLists(parts: ListPart[], update: (lists: Record<ListPart, DemoThread[]>) => Record<ListPart, DemoThread[]>) {
    this.lists = update(this.lists);
    for (const part of parts) this.touched(`core:${part}`);
    this.patch({ threads: threadsOf(this.lists) });
  }
  private patchLedger(update: (entries: DemoLedgerEntry[]) => DemoLedgerEntry[]) {
    this.touched("core:ledger");
    this.patch({ ledger: update(this.snapshot.ledger) });
  }
  private inboxRow(threadId: string): DemoThread | undefined {
    return this.lists.inbox.find((row) => row.id === threadId) ?? this.lists.waiting.find((row) => row.id === threadId);
  }
  /** Patches one conversation's inbox row; a state change moves it to Waiting, back to the inbox, or out when closed. */
  private patchRow(threadId: string, update: (row: DemoThread) => DemoThread) {
    const row = this.inboxRow(threadId);
    if (row) this.placeRow(update(row));
  }
  private placeRow(row: DemoThread) {
    const target: ListPart | null = row.state === "open" ? "inbox" : row.state === "waiting" ? "waiting" : null;
    const file = (list: DemoThread[], part: ListPart) => {
      const listed = list.some((item) => item.id === row.id);
      if (part !== target) return listed ? list.filter((item) => item.id !== row.id) : list;
      return listed ? list.map((item) => (item.id === row.id ? row : item)) : [...list, row];
    };
    this.patchLists(["inbox", "waiting"], (lists) => ({ ...lists, inbox: file(lists.inbox, "inbox"), waiting: file(lists.waiting, "waiting") }));
  }
  /** Files the conversation's inbox row from its freshly loaded detail, as GET /inbox would list it. */
  private syncRow(detail: ThreadDetail) {
    // The Review Queue owns a conversation with an undecided item; the inbox lists leave it out.
    if (this.lists.review.some((row) => row.id === detail.id)) return;
    if (!this.inboxRow(detail.id) && (detail.state === "closed" || detail.topLabel == null)) return;
    this.placeRow(fromInboxRow(inboxRowFromDetail(detail)));
  }

  // ── Threads ────────────────────────────────────────────────────────────

  loadThread(threadId: string): Promise<DemoThread | null> {
    return this.loadDetail(threadId).then((loaded) => loaded?.thread ?? null);
  }
  /** Conversations on screen, with how many places show each. */
  private watched = new Map<string, number>();
  watchThread(threadId: string): () => void {
    this.watched.set(threadId, (this.watched.get(threadId) ?? 0) + 1);
    let on = true;
    return () => {
      if (!on) return;
      on = false;
      const left = (this.watched.get(threadId) ?? 1) - 1;
      if (left > 0) this.watched.set(threadId, left);
      else this.watched.delete(threadId);
    };
  }
  /** GET /threads/:id into `details`; never throws (the outcome lives in the slice). `quiet`: a failure keeps what is on screen. */
  private loadDetail(threadId: string, quiet = false): Promise<{ raw: ThreadDetail; thread: DemoThread } | null> {
    const slot = `detail:${threadId}`;
    return this.dedupe(`${slot}|`, async () => {
      if (!this.identity) return null;
      const requestedFor = this.identity;
      const seq = this.begin(slot);
      const current = this.snapshot.details[threadId];
      if (!current?.data) this.setDetail(threadId, loading(current ?? IDLE));
      try {
        const raw = await this.request<ThreadDetail>(`/threads/${enc(threadId)}`);
        const thread = fromThreadDetail(raw);
        if (thread.draft && this.uncertainDrafts.has(thread.draft.id)) thread.sendInFlight = true;
        const landing = this.landing(slot, seq);
        if (this.identity !== requestedFor || landing === "drop") return null;
        if (landing === "again") {
          this.forget(slot);
          return this.loadDetail(threadId, quiet);
        }
        this.setDetail(threadId, ready(thread));
        return { raw, thread };
      } catch (error) {
        const kept = quiet && Boolean(this.snapshot.details[threadId]?.data);
        if (!kept && this.identity === requestedFor && this.landing(slot, seq) !== "drop") this.setDetail(threadId, failed(this.snapshot.details[threadId] ?? IDLE, errorMessage(error), errorStatus(error)));
        return null;
      }
    });
  }
  private setDetail(threadId: string, slice: Slice<DemoThread>) {
    this.patch({ details: { ...this.snapshot.details, [threadId]: slice } });
  }
  /** After a write to a conversation that is open: reload it with a request of its own and file its row to match. */
  private async reloadDetail(threadId: string, quiet = false) {
    if (!this.snapshot.details[threadId]) return;
    this.forget(`detail:${threadId}`);
    const loaded = await this.loadDetail(threadId, quiet);
    if (loaded) this.syncRow(loaded.raw);
  }
  private patchDetail(threadId: string, update: (thread: DemoThread) => DemoThread) {
    const slice = this.snapshot.details[threadId];
    if (!slice?.data) return;
    this.touched(`detail:${threadId}`);
    this.setDetail(threadId, { ...slice, data: update(slice.data) });
  }
  loadClosed() {
    return this.loadSlice("closed", "/inbox?state=closed", (raw) => (raw as InboxResponse).rows.map(fromInboxRow), true);
  }
  async generateDraft(threadId: string, request: DraftRequest = {}) {
    const steered = Boolean(request.chips?.length || request.instruction);
    const hasBody = steered || Boolean(request.variants) || Boolean(request.purpose);
    const draft = await this.write<DraftDto>(`/threads/${enc(threadId)}/draft`, hasBody ? jsonInit("POST", request) : { method: "POST" });
    if (!draft?.id) throw new Error("DealDock could not prepare a draft for this conversation.");
    this.patchDetail(threadId, (thread) => ({ ...thread, draft, draftReady: true }));
    if (this.inboxRow(threadId)?.draftReady === false) this.patchRow(threadId, (row) => ({ ...row, draftReady: true }));
    // Steering a draft is feedback on the one it replaces; style chips teach the voice.
    if (steered) this.markStale("voice");
    return draft;
  }
  async chooseAlternative(threadId: string, request: ChooseAlternativeRequest) {
    const draft = await this.write<DraftDto>(`/threads/${enc(threadId)}/draft/choose`, jsonInit("POST", request));
    if (!draft?.id) throw new Error("That take is no longer available. Generate a new draft.");
    this.patchDetail(threadId, (thread) => ({ ...thread, draft }));
    return draft;
  }
  async send(threadId: string, finalText: string, options: SendOptions = {}): Promise<SendResult> {
    const thread = this.snapshot.details[threadId]?.data ?? this.snapshot.threads.find((item) => item.id === threadId);
    const draftId = options.draftId ?? thread?.draft?.id;
    if (!draftId) throw new Error("A fresh draft is required before you can approve a send.");
    if (this.uncertainDrafts.has(draftId)) throw new Error("This send is unconfirmed. Check Instagram before taking further action.");
    let idempotencyKey = this.sendKeys.get(draftId);
    if (!idempotencyKey) { idempotencyKey = crypto.randomUUID(); this.sendKeys.set(draftId, idempotencyKey); }
    const epoch = this.epoch;
    let result: SendResponse;
    try {
      result = await this.write<SendResponse>(`/threads/${enc(threadId)}/send`, jsonInit("POST", {
        draftId, finalText, idempotencyKey, ...(typeof options.seenInboundAt === "number" ? { seenInboundAt: options.seenInboundAt } : {}), ...(options.asVoice ? { asVoice: true, voiceClipId: options.voiceClipId } : {}),
      }));
    } catch (error) {
      // Refused because the conversation moved on: bring in what they wrote, and Docky's new draft, before saying so.
      if (this.epoch === epoch && ["newer_message", "draft_not_found_or_already_sent"].includes(String((error as { code?: unknown } | null)?.code))) {
        await this.reloadDetail(threadId, true);
        // Docky redrafts for each new message, so the approved draft is often gone by then: say what happened, not what it did to the draft.
        const newest = this.snapshot.details[threadId]?.data?.lastInboundAt;
        if (typeof options.seenInboundAt === "number" && newest && newest > options.seenInboundAt) throw Object.assign(new Error(FRIENDLY_CODES.newer_message), { status: 409, code: "newer_message" });
      }
      if (!(error instanceof DispatchedRequestError) || this.epoch !== epoch) throw error;
      this.uncertainDrafts.add(draftId);
      this.patchDetail(threadId, (current) => ({ ...current, sendInFlight: true }));
      await this.settle({ thread: threadId, stale: ["insights", "roster", "voice"] });
      if (this.epoch !== epoch) throw new Error(REQUEST_FAILURES.changed);
      return { status: "unknown", pending: false, ambiguous: true, learned: [], hint: "The send result is unconfirmed. Check Instagram before taking any further action; DealDock won't retry it automatically." };
    }
    // The sent message, the cleared draft and the row's new preview come back with the conversation; a sent pitch leaves Today's renewals.
    await this.settle({ thread: threadId, stale: ["insights", "roster", "voice", "renewals"] });
    return { ...result, learned: result.learned ?? [], pending: result.status === "pending" || result.status === "remote_accepted", ambiguous: result.status === "unknown" };
  }
  async setState(threadId: string, state: ThreadState) {
    const listed = this.inboxRow(threadId) !== undefined;
    const result = await this.write<{ state: ThreadState; waitingSince: string | null }>(`/threads/${enc(threadId)}`, jsonInit("PATCH", { state }));
    // A new state starts a new follow-up clock, so nothing is due yet.
    this.patchRow(threadId, (row) => ({ ...row, state: result.state, waitingSince: ms(result.waitingSince), nudgeDue: false }));
    // Reopened from Closed with the conversation not loaded: only its list can supply the row.
    const unlisted: CorePart[] = !listed && !this.snapshot.details[threadId] && result.state !== "closed" ? [result.state === "open" ? "inbox" : "waiting"] : [];
    await this.settle({ parts: unlisted, thread: threadId, stale: ["closed", "insights", "roster"] });
    return result;
  }
  async markSentElsewhere(threadId: string) {
    const result = await this.write<{ state: ThreadState; waitingSince: string | null }>(`/threads/${enc(threadId)}/sent-elsewhere`, { method: "POST" });
    // Answered outside DealDock: it leaves Needs you and waits, with a fresh follow-up clock; its draft is gone.
    this.patchRow(threadId, (row) => ({ ...row, state: result.state, waitingSince: ms(result.waitingSince), unreplied: false, nudgeDue: false, draftReady: false }));
    this.patchDetail(threadId, (thread) => ({ ...thread, state: result.state, waitingSince: ms(result.waitingSince), unreplied: false, draft: null, draftReady: false }));
    await this.settle({ thread: threadId, stale: ["insights", "roster"] });
    return result;
  }
  async dismissNudge(threadId: string) {
    const result = await this.write<{ dismissed: boolean }>(`/threads/${enc(threadId)}/nudge/dismiss`, { method: "POST" });
    // Dismissing restarts the waiting clock (PRD §6.5); the follow-up draft is discarded with it.
    this.patchRow(threadId, (row) => ({ ...row, nudgeDue: false, ...(row.state === "waiting" ? { waitingSince: Date.now() } : {}) }));
    await this.settle({ thread: threadId, stale: ["insights"] });
    return result;
  }
  async closeDeal(threadId: string, amountMinor: number, dealType: DealType, options: { note?: string; idempotencyKey?: string } = {}) {
    const result = await this.write<{ entryId: string; amountMinor: number }>(`/threads/${enc(threadId)}/close`, {
      method: "POST",
      headers: { "Idempotency-Key": options.idempotencyKey ?? `close-${threadId}` },
      body: JSON.stringify({ amountMinor, dealType, ...(options.note ? { note: options.note } : {}) }),
    });
    // Recording a sale closes the conversation; the new ledger entry comes back with the ledger.
    this.patchRow(threadId, (row) => ({ ...row, state: "closed", waitingSince: null, nudgeDue: false, hasDealSignal: false }));
    await this.settle({ parts: ["ledger", "dashboard"], thread: threadId, stale: ["closed", "insights", "ledgerView", "roster"] });
    return result;
  }
  async review(classificationId: string, outcome: "confirmed" | "overridden", label?: ClassificationLabel) {
    const queued = this.lists.review.some((row) => row.classificationId === classificationId);
    const result = await this.write<{ label: ClassificationLabel; outcome: string }>(`/classifications/${enc(classificationId)}/review`, jsonInit("POST", { outcome, overrideLabel: label }));
    // The decided item leaves the queue; its conversation may join an inbox list now.
    if (queued) this.patchLists(["review"], (lists) => ({ ...lists, review: lists.review.filter((row) => row.classificationId !== classificationId) }));
    await this.settle({ parts: queued ? ["inbox", "waiting"] : ["inbox", "waiting", "review"], stale: ["closed", "insights", "roster"] });
    return result;
  }

  // ── Ledger, insights, audit ────────────────────────────────────────────

  loadLedger(month?: string, igAccountId?: string) {
    const params = new URLSearchParams();
    if (month) params.set("month", month);
    if (igAccountId) params.set("igAccountId", igAccountId);
    const query = params.toString();
    const path = `/ledger${query ? `?${query}` : ""}`;
    return this.loadSlice("ledgerView", path, (raw) => toLedgerView(obj(raw), this.snapshot.money.currency));
  }
  async updateLedger(entryId: string, body: Partial<Pick<DemoLedgerEntry, "amountMinor" | "dealType" | "note">> & { closedOn?: string }) {
    const thisMonth = this.snapshot.ledger.some((entry) => entry.id === entryId);
    const result = await this.write<{ id: string; amountMinor: number; closedAt?: string }>(`/ledger/${enc(entryId)}`, jsonInit("PATCH", body));
    // Fields left undefined were not sent, so the server kept them.
    const { closedOn: _closedOn, ...fields } = body;
    const changes = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as Partial<DemoLedgerEntry>;
    const closedAt = dateMs(result.closedAt);
    const update = (entry: DemoLedgerEntry) => (entry.id === entryId ? { ...entry, ...changes, amountMinor: result.amountMinor, ...(closedAt !== null ? { closedAt } : {}) } : entry);
    this.patchLedger((entries) => entries.map(update));
    this.patchSlice("ledgerView", (view) => ({ ...view, entries: view.entries.map(update) }));
    // Totals are the server's: the month's dashboard comes back, the ledger view and insights reload.
    await this.settle({ parts: thisMonth ? ["dashboard"] : [], stale: ["ledgerView", "insights", "roster"] });
    return result;
  }
  async deleteLedger(entryId: string) {
    const thisMonth = this.snapshot.ledger.some((entry) => entry.id === entryId);
    const result = await this.write<{ deleted: boolean }>(`/ledger/${enc(entryId)}`, { method: "DELETE" });
    this.patchLedger((entries) => entries.filter((entry) => entry.id !== entryId));
    this.patchSlice("ledgerView", (view) => ({ ...view, entries: view.entries.filter((entry) => entry.id !== entryId) }));
    // A deal's payment entry going reopens that deal, so it is owed again.
    await this.settle({ parts: thisMonth ? ["dashboard"] : [], stale: ["ledgerView", "insights", "roster", "deals"] });
    return result;
  }
  async download(path: string, fallbackName: string) {
    const attachment = path.startsWith("/email/") || path.startsWith("/invoices/");
    const blob = await this.authorizedFetch(path, { method: path === "/settings/export" ? "POST" : "GET" }, async (response) => {
      if (!response.ok) throw new Error(attachment ? "This file couldn't be downloaded. Try again." : "DealDock could not prepare that export.");
      return response.blob();
    }, attachment ? ATTACHMENT_FAILURES : EXPORT_FAILURES);
    saveBlob(blob, fallbackName);
  }
  loadInsights(months = 6) {
    return this.loadSlice("insights", `/insights?months=${months}`, toInsights);
  }
  async setGoal(monthlyGoalMinor: number | null) {
    await this.write<{ monthlyGoalMinor: number | null }>("/settings/goal", jsonInit("PUT", { monthlyGoalMinor }), (result) =>
      this.patchSlice("settings", (settings) => ({ ...settings, monthlyGoalMinor: result.monthlyGoalMinor })));
    // The goal ring's percentage is the server's (it floors): reload it rather than recompute it here.
    this.markStale("insights");
  }
  loadAudit(limit = 100) {
    return this.loadSlice("audit", `/audit?limit=${limit}`, (raw) => rows(raw) as AuditRow[]);
  }

  // ── Deals ──────────────────────────────────────────────────────────────

  loadDeals(options: { status?: "open" | "all"; igAccountId?: string } = {}) {
    const params = new URLSearchParams({ status: options.status ?? "open" });
    if (options.igAccountId) params.set("igAccountId", options.igAccountId);
    return this.loadSlice("deals", `/deals?${params}`, (raw) => arr(obj(raw).deals) as DealDto[]);
  }
  /** The deal wherever this store already holds it: the deals slice or an open conversation. */
  private knownDeal(dealId: string): DealDto | undefined {
    return this.snapshot.deals.data?.find((deal) => deal.id === dealId)
      ?? Object.values(this.snapshot.details).flatMap((slice) => slice.data?.deals ?? []).find((deal) => deal.id === dealId);
  }
  /** A write's answer, applied where the deal shows: its conversation and the deals slice. */
  private applyDeal(deal: DealDto) {
    this.refreshHistory(deal.id);
    const replace = (deals: DealDto[]) => deals.some((item) => item.id === deal.id) ? deals.map((item) => (item.id === deal.id ? deal : item)) : [deal, ...deals];
    if (deal.threadId) this.patchDetail(deal.threadId, (thread) => ({ ...thread, deals: replace(thread.deals) }));
    this.patchSlice("deals", (deals) => deals.map((item) => (item.id === deal.id ? deal : item)));
  }
  async createDeal(request: DealCreateRequest) {
    const deal = await this.write<DealDto>("/deals", jsonInit("POST", request));
    if (!deal?.id) throw new Error("DealDock couldn't save this deal. Try again.");
    // Recording a deal closes the conversation, as recording a sale does.
    if (request.threadId) this.patchRow(request.threadId, (row) => ({ ...row, state: "closed", waitingSince: null, nudgeDue: false, hasDealSignal: false }));
    this.applyDeal(deal);
    const paid = deal.stage === "paid";
    await this.settle({ parts: paid ? ["ledger", "dashboard"] : [], thread: request.threadId, stale: ["deals", "closed", "insights", "roster", ...(paid ? (["ledgerView"] as const) : [])] });
    return deal;
  }
  async updateDeal(dealId: string, patch: DealUpdateRequest) {
    const deal = await this.write<DealDto>(`/deals/${enc(dealId)}`, jsonInit("PATCH", patch));
    this.applyDeal(deal);
    await this.settle({ thread: deal.threadId ?? undefined, stale: ["deals"] });
    return deal;
  }
  async markDealPaid(dealId: string, request: DealPaidRequest) {
    const deal = await this.write<DealDto>(`/deals/${enc(dealId)}/paid`, jsonInit("POST", request));
    this.applyDeal(deal);
    // Paying a deal is a Revenue entry: the month's ledger and dashboard come back, the rest reloads.
    await this.settle({ parts: ["ledger", "dashboard"], thread: deal.threadId ?? undefined, stale: ["deals", "insights", "ledgerView", "roster"] });
    return deal;
  }
  async deleteDeal(dealId: string) {
    const deal = this.knownDeal(dealId);
    await this.write(`/deals/${enc(dealId)}`, { method: "DELETE" }, () => {
      this.patchSlice("deals", (deals) => deals.filter((item) => item.id !== dealId));
      if (deal?.threadId) this.patchDetail(deal.threadId, (thread) => ({ ...thread, deals: thread.deals.filter((item) => item.id !== dealId) }));
    });
    // Its Revenue entries (a paid deal's, or a paid advance's) are deleted with it.
    const paid = deal?.stage === "paid" || (deal?.paidMinor ?? 0) > 0;
    await this.settle({ parts: paid ? ["ledger", "dashboard"] : [], thread: deal?.threadId ?? undefined, stale: ["deals", ...(paid ? (["insights", "ledgerView", "roster"] as const) : [])] });
  }
  // ── Renewals ───────────────────────────────────────────────────────────

  loadRenewals() {
    return this.loadSlice("renewals", "/renewals", (raw) => arr(obj(raw).renewals) as RenewalDto[]);
  }
  async handleRenewal(dealId: string, how: "not_now" | "copied") {
    await this.write<DealDto>(`/deals/${enc(dealId)}/renewal-handled`, jsonInit("POST", { how }), (deal) => {
      this.patchSlice("renewals", (renewals) => renewals.filter((item) => item.deal.id !== dealId));
      this.applyDeal(deal);
    });
  }
  async draftForDeal(dealId: string) {
    // Text to copy: nothing is stored, so nothing else changes.
    const result = await this.request<{ body?: unknown }>(`/deals/${enc(dealId)}/draft`, jsonInit("POST", { purpose: "renewal" }));
    if (typeof result?.body !== "string" || !result.body.trim()) throw new Error("DealDock couldn't write a pitch right now. Try again.");
    return result.body;
  }

  // ── Coach pipeline ─────────────────────────────────────────────────────

  async setLeadStage(threadId: string, stage: LeadStage) {
    await this.write<{ leadStage: LeadStage }>(`/threads/${enc(threadId)}/lead-stage`, jsonInit("PUT", { stage }));
    this.patchRow(threadId, (row) => ({ ...row, leadStage: stage }));
    this.patchDetail(threadId, (thread) => ({ ...thread, leadStage: stage }));
    this.patchSlice("closed", (rows) => rows.map((row) => (row.id === threadId ? { ...row, leadStage: stage } : row)));
  }
  loadLeadSources() {
    return this.loadSlice("leadSources", "/lead-sources", (raw) => ({ sources: arr(obj(raw).sources), unmatched: arr(obj(raw).unmatched) }) as LeadSourcesResponse);
  }
  connectLeadSource(request: LeadSourceCreateRequest) {
    return this.write<LeadSourceCreated>("/lead-sources", jsonInit("POST", request), (created) =>
      this.patchSlice("leadSources", (view) => ({ ...view, sources: [...view.sources, created.source] })));
  }
  async saveLeadSourceSecret(sourceId: string, secret: string) {
    await this.write<LeadSourceDto>(`/lead-sources/${enc(sourceId)}/secret`, jsonInit("PUT", { secret }), (saved) =>
      this.patchSlice("leadSources", (view) => ({ ...view, sources: view.sources.map((source) => (source.id === saved.id ? saved : source)) })));
  }
  async removeLeadSource(sourceId: string) {
    await this.write(`/lead-sources/${enc(sourceId)}`, { method: "DELETE" }, () =>
      this.patchSlice("leadSources", (view) => ({ sources: view.sources.filter((source) => source.id !== sourceId), unmatched: view.unmatched.filter((event) => event.sourceId !== sourceId) })));
  }
  async matchLeadEvent(eventId: string, threadId: string) {
    await this.write<LeadEventDto>(`/lead-events/${enc(eventId)}/match`, jsonInit("POST", { threadId }), () =>
      this.patchSlice("leadSources", (view) => ({ ...view, unmatched: view.unmatched.filter((event) => event.id !== eventId) })));
    // The conversation's stage moved forward, and a payment now waits to be recorded there.
    await this.settle({ parts: ["inbox", "waiting"], thread: threadId, stale: ["closed"] });
  }
  async dismissLeadEvent(eventId: string) {
    const threadId = Object.values(this.snapshot.details).find((slice) => slice.data?.leadPayments?.some((event) => event.id === eventId))?.data?.id;
    await this.write(`/lead-events/${enc(eventId)}/dismiss`, { method: "POST" }, () => {
      this.patchSlice("leadSources", (view) => ({ ...view, unmatched: view.unmatched.filter((event) => event.id !== eventId) }));
      if (threadId) this.patchDetail(threadId, (thread) => ({ ...thread, leadPayments: (thread.leadPayments ?? []).filter((event) => event.id !== eventId) }));
    });
  }

  async suggestDeal(threadId: string): Promise<DealSuggestion> {
    const raw = await this.request<Partial<DealSuggestion>>(`/threads/${enc(threadId)}/deal-suggestion`, { method: "POST" });
    return {
      title: raw.title ?? null, dealType: raw.dealType ?? null, amountMinor: raw.amountMinor ?? null, dueAt: raw.dueAt ?? null,
      terms: { ...EMPTY_DEAL_TERMS, ...raw.terms }, missing: raw.missing ?? [], modelVersion: raw.modelVersion ?? "",
    };
  }

  // ── Invoices and billing details ───────────────────────────────────────

  loadBillingProfile(igAccountId?: string) {
    return this.loadSlice("billingProfile", `/settings/billing-profile${igAccountId ? `?igAccountId=${enc(igAccountId)}` : ""}`, (raw) => ({ profile: (obj(raw).profile ?? null) as BillingProfileDto | null, inherited: obj(raw).inherited === true }));
  }
  saveBillingProfile(input: BillingProfileInput, igAccountId?: string) {
    // Saved from the screen showing this profile, so the answer is what that screen shows now.
    return this.write<BillingProfileDto>(`/settings/billing-profile${igAccountId ? `?igAccountId=${enc(igAccountId)}` : ""}`, jsonInit("PUT", input), (profile) => this.replaceSlice("billingProfile", { profile, inherited: false }));
  }
  /** Shows an invoice on its deal at once; returns the deal it belongs to, when this store holds it. */
  private applyInvoice(invoice: InvoiceDto): DealDto | undefined {
    const deal = this.knownDeal(invoice.dealId);
    if (!deal) return undefined;
    const invoices = deal.invoices ?? [];
    this.applyDeal({ ...deal, invoices: invoices.some((item) => item.id === invoice.id) ? invoices.map((item) => (item.id === invoice.id ? invoice : item)) : [...invoices, invoice] });
    return deal;
  }
  async createInvoice(dealId: string, request: InvoiceCreateRequest) {
    const invoice = await this.write<InvoiceDto>(`/deals/${enc(dealId)}/invoices`, jsonInit("POST", request));
    // Issuing moves an agreed deal on and may date it: the server's deal comes back with its conversation and the deals list.
    const deal = this.applyInvoice(invoice);
    await this.settle({ thread: deal?.threadId ?? undefined, stale: ["deals"] });
    return invoice;
  }
  async voidInvoice(invoiceId: string, request: InvoiceVoidRequest = {}) {
    const invoice = await this.write<InvoiceDto>(`/invoices/${enc(invoiceId)}/void`, jsonInit("POST", request));
    const deal = this.applyInvoice(invoice);
    await this.settle({ thread: deal?.threadId ?? undefined, stale: ["deals"] });
    this.refreshHistory(invoice.dealId);
    return invoice;
  }
  async markInvoiceReminded(invoiceId: string, via: "sent" | "copied" = "sent") {
    const invoice = await this.write<InvoiceDto>(`/invoices/${enc(invoiceId)}/reminded`, jsonInit("POST", { via }));
    const deal = this.applyInvoice(invoice);
    await this.settle({ thread: deal?.threadId ?? undefined, stale: ["deals"] });
    this.refreshHistory(invoice.dealId);
    return invoice;
  }
  async issueInvoice(invoiceId: string) {
    const invoice = await this.write<InvoiceDto>(`/invoices/${enc(invoiceId)}/issue`, jsonInit("POST", {}));
    const deal = this.applyInvoice(invoice);
    await this.settle({ thread: deal?.threadId ?? undefined, stale: ["deals"] });
    this.refreshHistory(invoice.dealId);
    return invoice;
  }
  async deleteDraftInvoice(invoiceId: string) {
    const owner = (this.snapshot.deals.data ?? []).find((deal) => deal.invoices?.some((item) => item.id === invoiceId));
    await this.write<{ deleted: boolean }>(`/invoices/${enc(invoiceId)}`, { method: "DELETE" });
    if (owner) this.applyDeal({ ...owner, invoices: (owner.invoices ?? []).filter((item) => item.id !== invoiceId) });
    await this.settle({ thread: owner?.threadId ?? undefined, stale: ["deals"] });
  }
  async markInvoiceSent(invoiceId: string) {
    const invoice = await this.write<InvoiceDto>(`/invoices/${enc(invoiceId)}/sent`, jsonInit("POST", {}));
    const deal = this.applyInvoice(invoice);
    await this.settle({ thread: deal?.threadId ?? undefined, stale: ["deals"] });
    this.refreshHistory(invoice.dealId);
    return invoice;
  }
  async setInvoiceLink(invoiceId: string, on: boolean) {
    const invoice = await this.write<InvoiceDto>(`/invoices/${enc(invoiceId)}/link`, on ? jsonInit("POST", {}) : { method: "DELETE" });
    const deal = this.applyInvoice(invoice);
    await this.settle({ thread: deal?.threadId ?? undefined, stale: ["deals"] });
    return invoice;
  }
  async loadPublicInvoice(token: string): Promise<PublicInvoiceDto | null> {
    const response = await fetch(this.publicUrl(`/public/invoices/${enc(token)}`), { cache: "no-store", credentials: "omit" });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("This invoice didn't load. Try again in a moment.");
    return (await response.json()) as PublicInvoiceDto;
  }
  async downloadPublicInvoice(token: string, fileName: string) {
    const response = await fetch(this.publicUrl(`/public/invoices/${enc(token)}/pdf`), { cache: "no-store", credentials: "omit" });
    if (!response.ok) throw new Error("The PDF couldn't be downloaded. Try again.");
    saveBlob(await response.blob(), fileName);
  }
  async markInvoicePaid(invoiceId: string, request: InvoicePaidRequest) {
    const result = await this.write<InvoicePaidResponse>(`/invoices/${enc(invoiceId)}/paid`, jsonInit("POST", request));
    this.applyDeal(result.deal);
    // Each paid invoice is a Revenue entry, as paying a deal is.
    await this.settle({ parts: ["ledger", "dashboard"], thread: result.deal.threadId ?? undefined, stale: ["deals", "insights", "ledgerView", "roster"] });
    return result;
  }

  // ── A deal's History and notes (flag dealsWorkspace) ───────────────────

  /** GET /deals/:id/history into `dealHistory`; never throws (the outcome lives in the slice). */
  async loadDealHistory(dealId: string): Promise<DealHistoryEntry[] | null> {
    if (!this.identity) return null;
    const requestedFor = this.identity;
    const current = this.snapshot.dealHistory[dealId];
    if (!current?.data) this.setHistory(dealId, loading(current ?? IDLE));
    try {
      const raw = await this.request<{ entries?: unknown }>(`/deals/${enc(dealId)}/history`);
      if (this.identity !== requestedFor) return null;
      const entries = arr(raw?.entries) as DealHistoryEntry[];
      this.setHistory(dealId, ready(entries));
      return entries;
    } catch (error) {
      if (this.identity === requestedFor) this.setHistory(dealId, failed(this.snapshot.dealHistory[dealId] ?? IDLE, errorMessage(error), errorStatus(error)));
      return null;
    }
  }
  private setHistory(dealId: string, slice: Slice<DealHistoryEntry[]>) {
    this.patch({ dealHistory: { ...this.snapshot.dealHistory, [dealId]: slice } });
  }
  /** A write changed what a deal's History tells: when it is open, read it again. */
  private refreshHistory(dealId: string) {
    if (this.snapshot.dealHistory[dealId]) void this.loadDealHistory(dealId);
  }
  async addDealNote(dealId: string, body: string) {
    await this.write(`/deals/${enc(dealId)}/notes`, jsonInit("POST", { body, idempotencyKey: crypto.randomUUID() }));
    await this.loadDealHistory(dealId);
  }
  async updateDealNote(dealId: string, noteId: string, body: string) {
    await this.write(`/deals/${enc(dealId)}/notes/${enc(noteId)}`, jsonInit("PATCH", { body }));
    await this.loadDealHistory(dealId);
  }
  async deleteDealNote(dealId: string, noteId: string) {
    await this.write(`/deals/${enc(dealId)}/notes/${enc(noteId)}`, { method: "DELETE" });
    await this.loadDealHistory(dealId);
  }

  // ── Offers ─────────────────────────────────────────────────────────────

  loadOffers() {
    return this.loadSlice("offers", "/offers", (raw) => sortOffers(arr(obj(raw).offers) as OfferDto[]));
  }
  createOffer(input: OfferInput) {
    return this.write<OfferDto>("/offers", jsonInit("POST", input), (offer) => this.patchSlice("offers", (offers) => sortOffers([...offers, offer])));
  }
  updateOffer(offerId: string, patch: Partial<OfferInput>) {
    return this.write<OfferDto>(`/offers/${enc(offerId)}`, jsonInit("PATCH", patch), (offer) => this.patchSlice("offers", (offers) => sortOffers(offers.map((item) => (item.id === offer.id ? offer : item)))));
  }
  async deleteOffer(offerId: string) {
    await this.write(`/offers/${enc(offerId)}`, { method: "DELETE" }, () => this.patchSlice("offers", (offers) => offers.filter((item) => item.id !== offerId)));
  }
  async setRateCardLink(igAccountId: string, on: boolean) {
    const link = await this.write<RateCardLinkResponse>(on ? "/offers/rate-card" : `/offers/rate-card/${enc(igAccountId)}`, on ? jsonInit("POST", { igAccountId }) : { method: "DELETE" }, (result) =>
      this.patchSlice("settings", (settings) => ({ ...settings, accounts: settings.accounts.map((account) => (account.id === result.igAccountId ? { ...account, rateCardToken: result.token } : account)) })));
    return link.token;
  }
  /** The public rate card: no session and no account, so it never goes through authorizedFetch. */
  async loadPublicRateCard(token: string): Promise<PublicRateCard | null> {
    const response = await fetch(this.publicUrl(`/public/rate-cards/${enc(token)}`), { cache: "no-store", credentials: "omit" });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("This rate card didn't load. Try again in a moment.");
    return (await response.json()) as PublicRateCard;
  }

  // ── Usage rights and proof of results ──────────────────────────────────

  async setUsageHandled(dealId: string, handled: boolean) {
    const deal = await this.write<DealDto>(`/deals/${enc(dealId)}/usage-handled`, jsonInit("POST", { handled }));
    this.applyDeal(deal);
    await this.settle({ stale: ["deals"] });
    return deal;
  }
  async fetchInsights(dealId: string, deliverableId: string) {
    const deal = await this.write<DealDto>(`/deals/${enc(dealId)}/deliverables/${enc(deliverableId)}/insights`, { method: "POST" });
    this.applyDeal(deal);
    await this.settle({ stale: ["deals"] });
    return deal;
  }
  async updateDeliverable(dealId: string, deliverableId: string, patch: DeliverablePatch) {
    const deal = await this.write<DealDto>(`/deals/${enc(dealId)}/deliverables/${enc(deliverableId)}`, jsonInit("PATCH", patch));
    this.applyDeal(deal);
    await this.settle({ thread: deal.threadId ?? undefined, stale: ["deals"] });
    return deal;
  }
  async saveDealBrief(dealId: string, brief: DealBriefTerms) {
    const deal = await this.write<DealDto>(`/deals/${enc(dealId)}/brief`, jsonInit("PUT", brief));
    this.applyDeal(deal);
    await this.settle({ stale: ["deals"] });
    return deal;
  }

  // ── Brand review (flag brandReview) ────────────────────────────────────

  async createReviewLink(dealId: string, deliverableId: string, body: ReviewLinkRequest) {
    const made = await this.write<{ link: ReviewLinkDto; deal: DealDto }>(`/deals/${enc(dealId)}/deliverables/${enc(deliverableId)}/review-links`, jsonInit("POST", body));
    this.applyDeal(made.deal);
    await this.settle({ thread: made.deal.threadId ?? undefined, stale: ["deals"] });
    return made;
  }
  async revokeReviewLink(dealId: string, linkId: string) {
    const deal = await this.write<DealDto>(`/deals/${enc(dealId)}/review-links/${enc(linkId)}`, { method: "DELETE" });
    this.applyDeal(deal);
    await this.settle({ thread: deal.threadId ?? undefined, stale: ["deals"] });
    return deal;
  }
  /** The brand's page: no session and no account, so it never goes through authorizedFetch. */
  private publicReviewUrl(token: string, path = "") {
    return this.publicUrl(`/public/reviews/${enc(token)}${path}`);
  }
  private publicUrl(path: string) {
    const base = this.localDevelopment ? "/api/dev" : process.env.NEXT_PUBLIC_API_URL;
    if (!base) throw new Error("DealDock is not configured for this environment.");
    return `${base.replace(/\/$/, "")}${path}`;
  }
  async loadPublicReview(token: string): Promise<PublicReviewDto | null> {
    const response = await fetch(this.publicReviewUrl(token), { cache: "no-store", credentials: "omit" });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("This page didn't load. Try again in a moment.");
    return (await response.json()) as PublicReviewDto;
  }
  async decideReview(token: string, decision: ReviewDecision): Promise<PublicReviewDto> {
    const response = await fetch(this.publicReviewUrl(token, "/decision"), { ...jsonInit("POST", decision), headers: { "content-type": "application/json" }, cache: "no-store", credentials: "omit" });
    if (response.ok) return (await response.json()) as PublicReviewDto;
    const message = response.status === 409 ? "This draft has already been answered, or the link has expired."
      : response.status === 404 ? "This link was turned off. Ask the creator for a new one."
      : response.status === 429 ? "Too many tries. Wait a minute, then try again."
      : "That didn't go through. Try again in a moment.";
    throw Object.assign(new Error(message), { status: response.status });
  }

  // ── Posts and payments noticed (flags postDetection, paymentDetection) ──

  loadPostSuggestions() {
    return this.loadSlice("postSuggestions", "/posts/suggestions", (raw) => arr(obj(raw).suggestions) as PostSuggestionDto[]);
  }
  async scanPosts() {
    const result = await this.request<{ suggestions?: unknown }>("/posts/scan", jsonInit("POST", {}));
    const suggestions = arr(result?.suggestions) as PostSuggestionDto[];
    this.replaceSlice("postSuggestions", suggestions);
    return suggestions;
  }
  async confirmPostSuggestion(id: string) {
    const deal = await this.write<DealDto>(`/posts/suggestions/${enc(id)}/confirm`, jsonInit("POST", {}), (saved) => {
      this.patchSlice("postSuggestions", (items) => items.filter((item) => item.id !== id));
      this.applyDeal(saved);
    });
    await this.settle({ thread: deal.threadId ?? undefined, stale: ["deals"] });
    return deal;
  }
  async dismissPostSuggestion(id: string) {
    await this.write(`/posts/suggestions/${enc(id)}/dismiss`, jsonInit("POST", {}), () => this.patchSlice("postSuggestions", (items) => items.filter((item) => item.id !== id)));
  }
  async restorePostSuggestion(id: string) {
    await this.write(`/posts/suggestions/${enc(id)}/restore`, jsonInit("POST", {}), () => undefined);
    await this.settle({ stale: ["postSuggestions"] });
  }
  loadPaymentHints() {
    return this.loadSlice("paymentHints", "/deals/payment-hints", (raw) => arr(obj(raw).hints) as PaymentHintDto[]);
  }
  async dismissPaymentHint(id: string) {
    await this.write(`/deals/payment-hints/${enc(id)}/dismiss`, jsonInit("POST", {}), () => this.patchSlice("paymentHints", (items) => items.filter((item) => item.id !== id)));
  }

  async restorePaymentHint(id: string) {
    await this.write(`/deals/payment-hints/${enc(id)}/restore`, jsonInit("POST", {}), () => undefined);
    await this.settle({ stale: ["paymentHints"] });
  }

  loadRevenueReport(range: ReportRange, igAccountId?: string) {
    const query = new URLSearchParams({ from: range.from, to: range.to });
    if (igAccountId) query.set("igAccountId", igAccountId);
    return this.request<RevenueReportDto>(`/ledger/report?${query}`);
  }

  // ── About you ──────────────────────────────────────────────────────────

  loadKnowledge(igAccountId?: string) {
    return this.loadSlice("knowledge", `/knowledge${igAccountId ? `?igAccountId=${enc(igAccountId)}` : ""}`, (raw) => raw as KnowledgeResponse);
  }
  saveKnowledge(igAccountId: string, knowledge: CreatorKnowledge) {
    return this.write<KnowledgeResponse>("/knowledge", jsonInit("PUT", { igAccountId, knowledge }), (saved) => this.replaceSlice("knowledge", saved));
  }
  // ── Leave to me ────────────────────────────────────────────────────────

  loadLeaveToMe(igAccountId?: string) {
    return this.loadSlice("leaveToMe", `/leave-to-me${igAccountId ? `?igAccountId=${enc(igAccountId)}` : ""}`, (raw) => raw as LeaveToMeResponse);
  }
  saveLeaveToMe(igAccountId: string, settings: LeaveToMe) {
    return this.write<LeaveToMeResponse>("/leave-to-me", jsonInit("PUT", { igAccountId, settings }), (saved) => this.replaceSlice("leaveToMe", saved));
  }

  // ── Creators, what brands see and shortlists (flags creatorPages, brandPage, brandShortlist) ──

  loadCreators() { return this.loadSlice("creators", "/creators", (raw) => raw as CreatorsResponse); }
  async updateCreator(igAccountId: string, patch: CreatorPatch) {
    const everyone = await this.write<CreatorsResponse>(`/creators/${enc(igAccountId)}`, jsonInit("PUT", patch));
    this.replaceSlice("creators", everyone);
    return everyone;
  }
  loadCreatorNotes(igAccountId: string) { return this.loadSlice("creatorNotes", `/creators/${enc(igAccountId)}/notes`, (raw) => raw as CreatorNotesResponse); }
  addCreatorNote(igAccountId: string, body: string, idempotencyKey: string) {
    return this.write<CreatorNoteDto>(`/creators/${enc(igAccountId)}/notes`, jsonInit("POST", { body, idempotencyKey }), (note) =>
      this.patchSlice("creatorNotes", (view) => (view.igAccountId === igAccountId ? { ...view, notes: [note, ...view.notes.filter((item) => item.id !== note.id)] } : view)));
  }
  async deleteCreatorNote(igAccountId: string, noteId: string) {
    await this.write(`/creators/${enc(igAccountId)}/notes/${enc(noteId)}`, { method: "DELETE" }, () =>
      this.patchSlice("creatorNotes", (view) => ({ ...view, notes: view.notes.filter((item) => item.id !== noteId) })));
  }
  loadCreatorActivity(igAccountId: string) { return this.loadSlice("creatorActivity", `/creators/${enc(igAccountId)}/activity`, (raw) => rows(raw) as AuditRow[]); }
  loadBrandPage(igAccountId: string) { return this.loadSlice("brandPage", `/creators/${enc(igAccountId)}/brand-page`, (raw) => raw as BrandPageResponse); }
  saveBrandPage(igAccountId: string, page: BrandPage) {
    return this.write<BrandPageResponse>(`/creators/${enc(igAccountId)}/brand-page`, jsonInit("PUT", page), (saved) => this.replaceSlice("brandPage", saved));
  }
  loadShortlists() { return this.loadSlice("shortlists", "/shortlists", (raw) => (raw as { shortlists: ShortlistDto[] }).shortlists); }
  createShortlist(request: ShortlistRequest) {
    return this.write<ShortlistDto>("/shortlists", jsonInit("POST", request), (made) => this.patchSlice("shortlists", (list) => [made, ...list]));
  }
  revokeShortlist(id: string) {
    return this.write<ShortlistDto>(`/shortlists/${enc(id)}`, { method: "DELETE" }, (off) => this.patchSlice("shortlists", (list) => list.map((item) => (item.id === off.id ? off : item))));
  }
  /** The brand's page: no session and no account, so it never goes through authorizedFetch. */
  async loadPublicShortlist(token: string): Promise<PublicShortlist | null> {
    const response = await fetch(this.publicUrl(`/public/shortlists/${enc(token)}`), { cache: "no-store", credentials: "omit" });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("This page didn't load. Try again in a moment.");
    return (await response.json()) as PublicShortlist;
  }
  refreshInstagramProfile(igAccountId?: string) {
    return this.write<KnowledgeResponse>("/knowledge/instagram/refresh", jsonInit("POST", igAccountId ? { igAccountId } : {}), (saved) => this.replaceSlice("knowledge", saved));
  }
  async setRateCardStats(igAccountId: string, show: boolean) {
    await this.write<{ igAccountId: string; show: boolean }>(`/offers/rate-card/${enc(igAccountId)}/stats`, jsonInit("PUT", { show }), (result) =>
      this.patchSlice("settings", (settings) => ({ ...settings, accounts: settings.accounts.map((account) => (account.id === result.igAccountId ? { ...account, rateCardStats: result.show } : account)) })));
  }

  // ── Your voice ─────────────────────────────────────────────────────────

  private voiceAccount(igAccountId?: string) { return igAccountId ?? this.snapshot.voice.data?.igAccountId; }
  loadVoice(igAccountId?: string) {
    return this.loadSlice("voice", `/voice${igAccountId ? `?igAccountId=${enc(igAccountId)}` : ""}`, toVoiceStudio);
  }
  setStyleOverrides(overrides: Partial<StyleCard>, igAccountId?: string) {
    return this.write<VoiceStudio>("/voice/style", jsonInit("PUT", { igAccountId: this.voiceAccount(igAccountId), overrides }), (studio) => this.replaceSlice("voice", toVoiceStudio(studio)));
  }
  createRule(input: RuleInput) {
    const igAccountId = this.voiceAccount(input.igAccountId);
    return this.write<VoiceRuleDto>("/voice/rules", jsonInit("POST", { ...input, igAccountId }), (rule) =>
      this.patchSlice("voice", (studio) => studio.igAccountId === igAccountId
        ? { ...studio, rules: [rule, ...studio.rules.filter((item) => item.id !== rule.id && !(item.key === rule.key && item.scope === rule.scope))] }
        : studio));
  }
  updateRule(ruleId: string, patch: { text?: string; status?: VoiceRuleStatus; scope?: VoiceRuleScope }) {
    return this.write<VoiceRuleDto>(`/voice/rules/${enc(ruleId)}`, jsonInit("PATCH", patch), (rule) =>
      this.patchSlice("voice", (studio) => ({ ...studio, rules: studio.rules.map((item) => (item.id === rule.id ? rule : item)) })));
  }
  async deleteRule(ruleId: string) {
    await this.write(`/voice/rules/${enc(ruleId)}`, { method: "DELETE" }, () =>
      this.patchSlice("voice", (studio) => ({ ...studio, rules: studio.rules.filter((item) => item.id !== ruleId) })));
  }
  async setSampleExcluded(messageId: string, excluded: boolean, igAccountId?: string) {
    await this.write(`/voice/samples/${enc(messageId)}`, jsonInit("PUT", { igAccountId: this.voiceAccount(igAccountId), excluded }), () =>
      this.patchSlice("voice", (studio) => ({ ...studio, samples: studio.samples.map((sample) => (sample.messageId === messageId ? { ...sample, excluded } : sample)) })));
  }
  async refreshVoice(igAccountId?: string) {
    await this.write("/voice/refresh", jsonInit("POST", { igAccountId: this.voiceAccount(igAccountId) }));
    await this.loadVoice(this.voiceAccount(igAccountId));
  }
  async rebuildVoice(igAccountId?: string) {
    await this.write("/voice/rebuild", jsonInit("POST", { igAccountId: this.voiceAccount(igAccountId) }));
    await this.loadVoice(this.voiceAccount(igAccountId));
  }
  async setLearningPaused(paused: boolean, igAccountId?: string) {
    await this.write("/voice/learning", jsonInit("PUT", { igAccountId: this.voiceAccount(igAccountId), paused }), () =>
      this.patchSlice("voice", (studio) => ({ ...studio, learningPaused: paused })));
  }
  previewVoice(request: VoicePreviewRequest) {
    return this.write<VoicePreviewResponse>("/voice/preview", jsonInit("POST", { ...request, igAccountId: this.voiceAccount(request.igAccountId) }));
  }
  createSpeakingVoice(request: CreateSpeakingVoiceRequest) {
    return this.write<SpeakingVoiceDto>("/voice/speaking", jsonInit("POST", { ...request, igAccountId: this.voiceAccount(request.igAccountId) }), (speaking) =>
      this.patchSlice("voice", (studio) => ({ ...studio, speaking })));
  }
  async deleteSpeakingVoice(igAccountId?: string) {
    const account = this.voiceAccount(igAccountId);
    await this.write(`/voice/speaking${account ? `?igAccountId=${enc(account)}` : ""}`, { method: "DELETE" });
    await this.loadVoice(account);
  }
  setSpeakingDisclosure(enabled: boolean, igAccountId?: string) {
    return this.write<SpeakingVoiceDto>("/voice/speaking/settings", jsonInit("PUT", { igAccountId: this.voiceAccount(igAccountId), disclosureEnabled: enabled }), (speaking) =>
      this.patchSlice("voice", (studio) => ({ ...studio, speaking })));
  }
  previewSpeaking(text: string, igAccountId?: string, draftId?: string) {
    return this.write<AudioPreviewResponse>("/voice/speaking/preview", jsonInit("POST", draftId ? { draftId, text } : { igAccountId: this.voiceAccount(igAccountId), text }));
  }

  // ── Settings, account, team ────────────────────────────────────────────

  loadSettings() { return this.loadSlice("settings", "/settings", toSettings); }
  loadMe() { return this.loadSlice("me", "/me", toMe); }
  async updateRegion(body: RegionInput) {
    const zone = this.snapshot.timezone;
    const delay = this.snapshot.settings.data?.nudgeDelayDays;
    await this.write<Json>("/settings/region", jsonInit("PUT", body), (result) => {
      const locale = str(result.locale) || this.snapshot.money.locale;
      const timezone = str(result.timezone) || this.snapshot.timezone;
      // Later core refetches report the new zone too; keep them from restoring the old one meanwhile.
      this.zones = { onboarding: timezone, ledger: timezone };
      this.patch({ money: { ...this.snapshot.money, locale }, timezone });
      this.patchSlice("settings", (settings) => ({ ...settings, locale: locale ?? settings.locale, timezone, nudgeDelayDays: num(result.nudgeDelayDays) ?? settings.nudgeDelayDays }));
    });
    // A new zone moves the month boundary; a new follow-up delay moves which waiting threads are due.
    const zoneMoved = this.snapshot.timezone !== zone;
    const delayMoved = body.nudgeDelayDays !== undefined && body.nudgeDelayDays !== delay;
    await this.settle({
      parts: [...(zoneMoved ? (["ledger", "dashboard"] as const) : []), ...(delayMoved ? (["waiting"] as const) : [])],
      stale: ["insights", ...(zoneMoved ? (["ledgerView", "roster"] as const) : [])],
    });
  }
  async setVoiceConsent(igAccountId: string, consented: boolean) {
    await this.write("/settings/voice/consent", jsonInit("PUT", { igAccountId, consented }), () =>
      this.patchSlice("settings", (settings) => ({ ...settings, voiceConsent: [...settings.voiceConsent.filter((item) => item.igAccountId !== igAccountId), { igAccountId, consented }] })));
    this.markStale("voice");
  }
  loadIgnoreList() { return this.loadSlice("ignoreList", "/settings/ignore-list", (raw) => arr(obj(raw).handles).map(String)); }
  setIgnoreList(handles: string[]) {
    return this.write("/settings/ignore-list", jsonInit("PUT", { handles }), () => this.replaceSlice("ignoreList", handles));
  }
  loadNotificationPrefs() { return this.loadSlice("notificationPrefs", "/notifications/prefs", toPrefs); }
  setNotificationPrefs(prefs: Partial<Omit<NotificationPrefs, "subscribed">>) {
    return this.write("/notifications/prefs", jsonInit("PUT", prefs), () => this.patchSlice("notificationPrefs", (current) => ({ ...current, ...prefs })));
  }
  subscribePush(subscription: PushSubscriptionJSON) { return this.request("/notifications/subscribe", jsonInit("POST", subscription)); }
  loadBilling() { return this.loadSlice("billing", "/billing", toBilling); }
  async cancelBilling() {
    const result = await this.write("/billing/cancel", { method: "POST" });
    this.markStale("billing");
    return result;
  }
  loadSeats() { return this.loadSlice("seats", "/seats", (raw) => arr(obj(raw).seats) as SeatView[]); }
  async inviteSeat(body: { email: string; name?: string; role: "assistant" | "manager" }) {
    const result = await this.write("/seats/invite", jsonInit("POST", body));
    this.markStale("seats");
    return result;
  }
  async removeSeat(seatId: string) {
    await this.write(`/seats/${enc(seatId)}`, { method: "DELETE" }, () => this.patchSlice("seats", (seats) => seats.filter((seat) => seat.id !== seatId)));
  }
  loadRoster() { return this.loadSlice("roster", "/roster", (raw) => rows(raw) as RosterRow[]); }
  loadDataSummary() { return this.loadSlice("dataSummary", "/settings/data", (raw) => ({ ...(raw as DataSummary), emailInboxes: arr(obj(raw).emailInboxes) as DataSummary["emailInboxes"] })); }
  async scheduleDeletion() {
    const result = await this.write("/account", { method: "DELETE" });
    this.markStale("settings");
    return result;
  }
  async cancelDeletion() {
    await this.write("/account/cancel-deletion", { method: "POST" });
    this.markStale("settings");
  }

  // ── Email (Gmail) ──────────────────────────────────────────────────────

  loadEmailAccounts() {
    return this.loadSlice("emailAccounts", "/email/accounts", (raw): EmailInboxes => ({ accounts: arr(obj(raw).accounts).map(toEmailAccount), available: obj(raw).configured !== false }));
  }
  async connectEmail(igAccountId?: string, returnTo?: "onboarding") {
    const query = new URLSearchParams({ ...(igAccountId ? { igAccountId } : {}), ...(returnTo ? { returnTo } : {}) }).toString();
    try {
      return await this.request<{ authorizeUrl: string }>(`/email/connect${query ? `?${query}` : ""}`);
    } catch (error) {
      // Not set up on this deployment: Settings hides the Email section from now on.
      if ((error as { code?: unknown }).code === "email_not_configured") this.patchSlice("emailAccounts", (inboxes) => ({ ...inboxes, available: false }));
      throw error;
    }
  }
  async disconnectEmail(accountId: string) {
    await this.write(`/email/accounts/${enc(accountId)}/disconnect`, { method: "POST" }, () =>
      this.patchSlice("emailAccounts", (inboxes) => ({ ...inboxes, accounts: inboxes.accounts.filter((account) => account.id !== accountId) })));
  }

  // ── Comment leads ──────────────────────────────────────────────────────

  loadCommentLeads() {
    return this.loadSlice("commentLeads", "/comment-leads", toCommentLeads);
  }
  async setCommentKeywords(keywords: string[], igAccountId?: string) {
    const saved = await this.write<{ igAccountId: string; keywords: string[] }>("/comment-leads/keywords", jsonInit("PUT", { keywords, ...(igAccountId ? { igAccountId } : {}) }), (result) =>
      this.patchSlice("commentLeads", (view) => ({ ...view, keywords: { ...view.keywords, [result.igAccountId]: result.keywords } })));
    return saved.keywords;
  }
  async sendCommentLead(leadId: string, text: string) {
    try {
      await this.write<{ lead: CommentLeadDto }>(`/comment-leads/${enc(leadId)}/send`, jsonInit("POST", { text }), ({ lead }) => this.patchCommentLead(lead));
    } catch (error) {
      // Whatever happened (sent before, too late, refused), show the lead as the server has it now.
      this.markStale("commentLeads");
      throw error;
    }
  }
  async skipCommentLead(leadId: string) {
    await this.write(`/comment-leads/${enc(leadId)}/skip`, { method: "POST" }, () =>
      this.patchSlice("commentLeads", (view) => ({ ...view, leads: view.leads.filter((lead) => lead.id !== leadId) })));
  }
  async redraftCommentLead(leadId: string) {
    await this.write<{ lead: CommentLeadDto }>(`/comment-leads/${enc(leadId)}/draft`, { method: "POST" }, ({ lead }) => this.patchCommentLead(lead));
  }
  async clearExpiredCommentLeads(igAccountId?: string) {
    const { cleared } = await this.write<{ cleared: number }>("/comment-leads/clear", jsonInit("POST", igAccountId ? { igAccountId } : {}));
    this.markStale("commentLeads");
    return cleared;
  }
  private patchCommentLead(lead: CommentLeadDto) {
    this.patchSlice("commentLeads", (view) => ({ ...view, leads: view.leads.map((item) => (item.id === lead.id ? lead : item)) }));
  }

  // ── Instagram + onboarding ─────────────────────────────────────────────

  connectInstagram() { return this.request<{ authorizeUrl: string }>("/ig/connect", { method: "POST" }); }
  async disconnectInstagram(igAccountId?: string) {
    await this.write("/ig/disconnect", igAccountId ? jsonInit("POST", { igAccountId }) : { method: "POST" });
    // Only the account's status changes; its conversations stay where they are.
    this.markStale("settings", "roster", "voice");
  }
  loadOnboarding() { return this.loadSlice("onboarding", "/onboarding", (raw) => toOnboarding(obj(raw))); }
  async saveOnboarding(input: OnboardingInput) {
    await this.write("/onboarding", jsonInit("PUT", input));
    this.markStale("onboarding", "settings", "ignoreList", "voice");
    await this.refreshAfterWrite();
  }
  async bootstrapWorkspace(body: { currencyCode: CurrencyCode; locale: string; timezone: string }) {
    await this.write("/organizations/bootstrap", jsonInit("POST", body));
    this.markStale("onboarding", "settings", "me");
    await this.refreshAfterWrite();
  }
  startLeakScan() { return this.request<{ enqueued: number }>("/onboarding/leak-scan", { method: "POST" }); }
  async getLeakScan(): Promise<LeakScanSummary> {
    const summary = await this.request<Omit<LeakScanSummary, "status" | "byLabel"> & Partial<Pick<LeakScanSummary, "status" | "byLabel">>>("/onboarding/leak-scan");
    // An API from before `status`: the scan reads as running until it has counted something.
    return { ...summary, byLabel: summary.byLabel ?? [], status: summary.status ?? (summary.scannedCount > 0 ? "done" : "running") };
  }
}

// ── HTTP helpers ──────────────────────────────────────────────────────────

const FRIENDLY_CODES: Record<string, string> = {
  newer_message: "They wrote again before this went, so nothing was sent. Read their message, then approve your reply.",
  draft_not_found_or_already_sent: "This draft was replaced or already sent, so nothing went out just now. Check the conversation, then approve again.",
  send_window_closed: "Instagram's reply window has closed. Reply from Instagram instead.",
  voice_consent_required: "Drafts need permission to learn from your sent replies. Turn it on in Your voice.",
  voice_modeling_disabled: "Drafting is turned off for this workspace.",
  draft_send_in_flight: "This reply has already been approved. DealDock will not send it again automatically.",
  draft_not_sendable_or_already_claimed: "This draft was already approved. Refresh the conversation before sending again.",
  not_enough_samples: "Not enough replies yet — send a few more first.",
  currency_immutable_for_organization: "Currency is set once for this workspace and can't change.",
  no_connected_account: "Connect an Instagram account first.",
  seat_limit_reached: "Your plan has no free seats left.",
  role_not_allowed_on_tier: "Your plan doesn't include that role.",
  invite_not_sent: "The invite email couldn't be sent, so nobody was added. Check the address and try again.",
  account_not_active: "This account is disconnected. Reconnect it in Settings.",
  deal_amount_below_paid: "More than that has already arrived on this deal. Take a payment back in Revenue first.",
  deal_already_paid: "This deal is already marked paid.",
  deal_not_open: "This deal is paid or cancelled, so that can't change.",
  deal_stage_change_not_allowed: "This deal can't move to that stage from where it is.",
  handle_ignored: "This sender is on your People to skip list, so DealDock doesn't read their chat.",
  email_not_configured: "Email isn't available for this workspace yet.",
  offer_add_ons_are_for_brand_offers: "Add-on prices are for brand offers.",
  post_link_required: "Add the post link first.",
  post_not_found: "Instagram didn't find this post on the creator's account. Check the link, or type the results in.",
  story_results_not_available: "Instagram keeps story results for a day only. Type them in from the story's insights.",
  insights_unavailable: "Instagram didn't share this post's results. Type them in from its insights.",
  instagram_reconnect_required: "Reconnect Instagram in Settings, then try again.",
  instagram_busy: "Instagram is busy right now. Try again in a minute.",
  ai_busy: "Docky has written a lot just now and needs a break. Try again in a few minutes, or write this one yourself.",
  ai_unavailable: "Docky can't write right now. Try again in a few minutes, or write this one yourself.",
  review_needs_a_label: "Pick what this message is, or skip it for now.",
  billing_profile_required: "Add your billing details in Settings before making an invoice.",
  deal_has_no_advance: "This deal has no advance. Make a full invoice instead.",
  advance_must_be_first_invoice: "An advance invoice has to come first. Invoice the balance instead.",
  nothing_left_to_invoice: "Everything on this deal is already invoiced.",
  invoice_exceeds_deal_amount: "That's more than what's left to invoice on this deal.",
  invoice_number_too_long: "Invoice numbers have to fit GST's 16 characters. Use a shorter prefix in Billing details.",
  invoice_number_conflict: "That invoice number is already used. Change the prefix in Billing details, then try again.",
  invoice_already_paid: "This invoice is already paid.",
  invoice_void: "This invoice was voided, so it can't be paid.",
  invoice_not_open: "This invoice was paid or voided. Draft a new note to send.",
  invoice_prefix_in_use: "Another billing profile uses this prefix. Pick a different one.",
  deal_has_open_invoices: "This deal has an unpaid invoice. Mark that invoice paid instead.",
  deal_has_invoices: "This deal has invoices. Void them before changing the amount.",
  void_invoices_first: "This deal has an unpaid invoice. Void it, or keep it open, when you cancel the deal.",
  deal_has_no_conversation: "This deal wasn't agreed in DealDock, so there's no conversation to send it from.",
  voice_not_supported: "An invoice goes as text with its PDF, not as a voice note.",
  public_media_url_unconfigured: "Nothing was sent: Instagram can't fetch the PDF from this server. Download it and share it in the chat yourself.",
  roster_plan_required: "Separate billing details for each creator need the Roster plan.",
  ig_account_required: "Choose which creator this inbox belongs to.",
  disclosure_required: "In India, every voice note has to start by saying it's AI-generated.",
  deal_not_paid: "Only a paid deal can be pitched again.",
  deal_has_conversation: "This deal has a conversation. Open it to draft the pitch there.",
  calendly_key_refused: "Calendly didn't accept that key. Copy a new one from Calendly and try again.",
  calendly_unavailable: "Calendly didn't answer. Nothing was connected; try again in a minute.",
  public_api_url_unconfigured: "DealDock's public address isn't set up on this server yet, so no tool can reach it.",
  lead_event_handled: "That payment was already recorded or dismissed.",
  lead_event_already_matched: "That payment is already matched to another conversation.",
  comment_leads_not_configured: "Comment replies aren't available for this workspace yet.",
  comment_lead_too_late: "Too late to reply privately: Instagram allows it for 7 days after the comment.",
  comment_lead_already_sent: "This comment already has its private reply.",
  comment_lead_send_in_flight: "This reply is already being sent. DealDock won't send it twice.",
  comment_lead_not_open: "This comment was already answered or skipped.",
  too_many_keywords: "Keep it to 10 keywords.",
  keyword_too_long: "Keep each keyword to 30 characters.",
  keyword_needs_a_word: "A keyword needs a letter, number or emoji.",
};

/** `fields` is the API's field-level detail on a 400 (zod's flatten()), kept so a form can mark its fields. */
function httpError(status: number, code: string, detail: string, fields?: unknown): Error {
  const plain = detail && !/^[a-z0-9_:]+$/.test(detail) ? detail : "";
  let message: string;
  if (status === 401) message = "Your session expired. Sign in again to continue.";
  else if (status === 403) message = code === "no_seat_in_org" || detail === "no_seat_in_org" ? "Your workspace needs setup. Open onboarding to continue." : FRIENDLY_CODES[code] ?? "This account is read-only or your seat does not have permission for that action.";
  else if (status === 404) message = FRIENDLY_CODES[code] ?? "This isn't available. It may belong to another account or have been removed.";
  else if (status === 409) message = FRIENDLY_CODES[code] ?? (plain || "This action is no longer available. Refresh and try again.");
  else if (status === 429) message = FRIENDLY_CODES[code] ?? "DealDock is temporarily rate limited. Wait a moment, then try again.";
  else if (status === 400) message = FRIENDLY_CODES[code] ?? (plain || "Something here wasn't accepted, so nothing was saved. Check what you filled in, then try again.");
  else message = FRIENDLY_CODES[code] ?? (plain || "Something went wrong on our side. Try again in a minute.");
  return Object.assign(new Error(message), { status, code: code || detail, ...(fields === undefined ? {} : { detail: fields }) });
}
function jsonInit(method: string, body: unknown): RequestInit {
  return { method, body: JSON.stringify(body) };
}
/** Saves a file the browser already has. */
function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
function enc(value: string) { return encodeURIComponent(value); }

// ── Contract mappers: @dealdock/core shapes → the shared view-model ──────

function threadsOf(lists: Record<ListPart, DemoThread[]>): DemoThread[] {
  return [...lists.inbox, ...lists.waiting, ...lists.review];
}
/** Epoch ms of an ISO timestamp; null stays null. */
function ms(at: string | null): number | null {
  if (at === null) return null;
  const value = Date.parse(at);
  return Number.isFinite(value) ? value : null;
}
/** What a message says: its text, else the voice-note transcript, else what was shared (the inbox repository's rule). */
function messageBody(message: Pick<ThreadMessage, "text" | "audio" | "shared">): string {
  return message.text.trim() ? message.text : message.audio?.transcript ?? message.shared?.label ?? "";
}
/** Review items have no reply window; the review queue doesn't send one. */
const NO_REPLY_WINDOW: ReplyWindow = { status: "unknown", lastInboundAt: null, standardClosesAt: null, extendedClosesAt: null, humanAgentEnabled: false };

/** GET /inbox row → view-model: one preview message, no draft or deal facts until the conversation loads. */
export function fromInboxRow(row: InboxRow): DemoThread {
  const lastMessageAt = ms(row.lastMessageAt) ?? Date.now();
  return {
    id: row.threadId,
    igAccountId: row.igAccountId,
    handle: row.participantHandle,
    participant: row.participant,
    state: row.state,
    waitingSince: ms(row.waitingSince),
    lastMessageAt,
    lastInboundAt: ms(row.lastInboundAt),
    unreplied: row.unreplied,
    topLabel: row.topLabel,
    estValueMinMinor: row.estValueMinMinor,
    estValueMaxMinor: row.estValueMaxMinor,
    estCurrencyCode: row.estCurrencyCode,
    estValueSource: row.estValueSource ?? null,
    rationale: null,
    routedTo: "inbox",
    reviewed: false,
    classificationId: null,
    preview: row.preview,
    previewOutbound: row.previewOutbound,
    messageCount: row.messageCount,
    nudgeDue: row.nudgeDue,
    draftReady: row.draftReady,
    hasAudio: row.hasAudio,
    hasDealSignal: row.dealSignal,
    dealSignal: null,
    source: row.source,
    replyWindow: row.replyWindow,
    sendInFlight: false,
    closedDeals: [],
    deals: [],
    canSendVoice: false,
    detail: false,
    // An API from before email sends none of these.
    channel: row.channel ?? "instagram",
    subject: row.subject ?? null,
    scamReason: row.scamReason ?? null,
    leadStage: row.leadStage ?? null,
    // An API from before the Inbox redesign sends none; lib/next-step falls back to the row's own rules.
    ...(row.nextStep !== undefined ? { nextStep: row.nextStep } : {}),
    messages: row.preview ? [{
      id: row.threadId, direction: row.previewOutbound ? "outbound" : "inbound", text: row.preview, sentAt: lastMessageAt,
      contentType: "text", origin: null, audio: null,
    }] : [],
    draft: null,
  };
}

/** GET /review-queue item → view-model: one inbound message carrying the best guess. */
export function fromReviewRow(row: ReviewQueueRow): DemoThread {
  const sentAt = ms(row.sentAt) ?? Date.now();
  return {
    id: row.threadId,
    igAccountId: row.igAccountId,
    handle: row.handle,
    participant: { handle: row.handle, name: null, avatarUrl: null, followerCount: null, verified: null, followsYou: null, closedTotalMinor: 0, closedDeals: 0, fetchedAt: null },
    state: "open",
    waitingSince: null,
    lastMessageAt: sentAt,
    lastInboundAt: null,
    unreplied: false,
    topLabel: row.bestGuess,
    estValueMinMinor: null,
    estValueMaxMinor: null,
    estCurrencyCode: null,
    rationale: row.rationale,
    routedTo: "review_queue",
    reviewed: false,
    classificationId: row.classificationId,
    preview: row.text || row.shared?.label || "",
    previewOutbound: false,
    messageCount: 1,
    nudgeDue: false,
    draftReady: false,
    hasAudio: false,
    hasDealSignal: false,
    dealSignal: null,
    source: null,
    replyWindow: NO_REPLY_WINDOW,
    sendInFlight: false,
    closedDeals: [],
    deals: [],
    canSendVoice: false,
    detail: false,
    // Review items don't say their channel: an Instagram handle never contains "@", an email address always does.
    channel: row.handle.includes("@") ? "email" : "instagram",
    subject: null,
    // The API's own rule (checkScam in @dealdock/core), on the one message the item carries.
    scamReason: checkScam(row.text).reason,
    messages: row.text || row.shared ? [{
      id: row.classificationId, direction: "inbound", text: row.text, sentAt, contentType: row.shared ? "attachment" : "text", origin: null, audio: null,
      ...(row.shared ? { shared: row.shared } : {}),
      classification: { id: row.classificationId, label: row.bestGuess, confidence: row.confidence, rationale: row.rationale, valueMinMinor: null, valueMaxMinor: null, reviewedAt: null },
    }] : [],
    draft: null,
  };
}

/** The row GET /inbox would list for this conversation, by the inbox repository's rules. */
export function inboxRowFromDetail(detail: ThreadDetail): InboxRow {
  const messages = detail.messages;
  const last = messages[messages.length - 1];
  const lastInbound = [...messages].reverse().find((message) => message.direction === "inbound");
  const lastOutbound = [...messages].reverse().find((message) => message.direction === "outbound");
  const inboundAt = ms(detail.lastInboundAt);
  return {
    threadId: detail.id,
    igAccountId: detail.igAccountId,
    participantHandle: detail.participantHandle,
    participant: detail.participant,
    state: detail.state,
    lastMessageAt: last?.sentAt ?? detail.lastInboundAt ?? new Date().toISOString(),
    lastInboundAt: detail.lastInboundAt,
    topLabel: detail.topLabel,
    estValueMinMinor: detail.estValueMinMinor,
    estValueMaxMinor: detail.estValueMaxMinor,
    estCurrencyCode: detail.estCurrencyCode,
    estValueSource: detail.estValueSource ?? null,
    preview: last ? messageBody(last) : "",
    previewOutbound: last?.direction === "outbound",
    messageCount: messages.length,
    unreplied: inboundAt !== null && (lastOutbound === undefined || inboundAt > (ms(lastOutbound.sentAt) ?? 0)),
    waitingSince: detail.waitingSince,
    nudgeDue: detail.nudgeDue,
    draftReady: detail.currentDraft !== null,
    hasAudio: messages.some((message) => message.contentType === "audio"),
    // The list only reads the latest inbound message for a closing phrase.
    dealSignal: detail.dealSignal !== null && detail.dealSignal.messageId === lastInbound?.id,
    source: detail.source,
    replyWindow: detail.replyWindow,
    channel: detail.channel,
    subject: detail.subject,
    scamReason: detail.scamReason,
    leadStage: detail.leadStage ?? null,
    // As GET /inbox works it out: the read (absent while dealRead is off) and the live draft's missing facts.
    nextStep: stepFor({
      state: detail.state,
      scamReason: detail.scamReason,
      dealSignal: detail.dealSignal !== null && detail.dealSignal.messageId === lastInbound?.id,
      channel: detail.channel,
      windowClosed: detail.replyWindow.status === "closed",
      unreplied: inboundAt !== null && (lastOutbound === undefined || inboundAt > (ms(lastOutbound.sentAt) ?? 0)),
      draftReady: detail.currentDraft !== null,
      nudgeDue: detail.nudgeDue,
      read: detail.scamReason ? null : detail.dealRead ?? null,
      missingFacts: detail.currentDraft?.context?.missingFacts ?? [],
      leftToYou: Boolean(detail.currentDraft?.context?.leftToYou),
    }),
  };
}

function fromMessage(message: ThreadMessage): DemoMessage {
  return {
    id: message.id,
    direction: message.direction,
    text: message.text,
    sentAt: ms(message.sentAt) ?? Date.now(),
    contentType: message.contentType,
    origin: message.origin,
    audio: message.audio,
    ...(message.attachments?.length ? { attachments: message.attachments } : {}),
    ...(message.shared ? { shared: message.shared } : {}),
    ...(message.classification ? { classification: message.classification } : {}),
  };
}

/** GET /threads/:id → view-model: the row fields plus the full history, live draft and deal facts. */
export function fromThreadDetail(detail: ThreadDetail): DemoThread {
  return {
    ...fromInboxRow(inboxRowFromDetail(detail)),
    rationale: detail.rationale,
    hasDealSignal: detail.dealSignal !== null,
    dealSignal: detail.dealSignal,
    sendInFlight: detail.sendInFlight,
    closedDeals: detail.closedDeals,
    // An API from before deals sends none.
    deals: detail.deals ?? [],
    leadPayments: detail.leadPayments ?? [],
    exclusivities: detail.exclusivities ?? [],
    // Absent while the dealRead flag is off (or from an API without it).
    ...(detail.dealRead !== undefined ? { dealRead: detail.dealRead } : {}),
    canSendVoice: detail.canSendVoice,
    detail: true,
    messages: detail.messages.map(fromMessage),
    draft: detail.currentDraft,
  };
}

/** GET /comment-leads → keywords by account; `configured` false (or an older API without it) hides the feature. */
function toCommentLeads(raw: unknown): CommentLeadsView {
  const body = obj(raw) as Partial<CommentLeadsResponse>;
  return {
    available: body.configured === true,
    keywords: Object.fromEntries(arr(body.keywords).map((row) => [str(obj(row).igAccountId), arr(obj(row).keywords).map((keyword) => str(keyword))])),
    leads: arr(body.leads) as CommentLeadDto[],
  };
}

// ── Defensive mappers for the read models without a contract type ────────

function obj(value: unknown): Json { return value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {}; }
function arr(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }
function rows(raw: unknown): unknown[] { return arr(obj(raw).rows); }
function str(value: unknown, fallback = ""): string { return typeof value === "string" ? value : fallback; }
function num(value: unknown): number | null { return typeof value === "number" && Number.isFinite(value) ? value : null; }
function dateMs(value: unknown): number | null { const at = typeof value === "number" ? value : typeof value === "string" ? Date.parse(value) : NaN; return Number.isFinite(at) ? at : null; }
function iso(value: unknown): string | null { const at = dateMs(value); return at === null ? null : new Date(at).toISOString(); }
/** An unknown deal type reads as "other", like every other fallback in the app. */
function dealType(value: unknown): DealType { return isDealType(value) ? value : "other"; }

function toLedgerEntry(raw: unknown): DemoLedgerEntry {
  const item = obj(raw);
  return {
    id: str(item.id), threadId: str(item.threadId) || null, channel: item.channel === "instagram" || item.channel === "email" ? item.channel : null, handle: str(item.handle) || "unknown",
    dealType: dealType(item.dealType),
    amountMinor: num(item.amountMinor) ?? 0, closedAt: dateMs(item.closedAt) ?? Date.now(), note: typeof item.note === "string" ? item.note : undefined,
    ...(str(item.dealId) ? { dealId: str(item.dealId) } : {}),
    ...(str(item.invoiceId) ? { invoiceId: str(item.invoiceId) } : {}),
    counterpartyName: str(item.counterpartyName) || null,
    dealTitle: str(item.dealTitle) || null,
    invoiceNumber: str(item.invoiceNumber) || null,
    tdsMinor: num(item.tdsMinor),
    daysToPay: num(item.daysToPay),
    ...(str(item.igAccountId) ? { igAccountId: str(item.igAccountId) } : {}),
  };
}
function toLedger(raw: Json): DemoLedgerEntry[] {
  return arr(raw.entries).map(toLedgerEntry);
}
function toLedgerView(raw: Json, currency: CurrencyCode): LedgerView {
  const byType = obj(raw.byType);
  return {
    selectedMonth: str(raw.selectedMonth),
    timezone: str(raw.timezone),
    currencyCode: (str(raw.currencyCode) as CurrencyCode) || currency,
    totalMinor: num(raw.totalMinor) ?? 0,
    biggestMinor: num(raw.biggestMinor) ?? 0,
    avgMinor: num(raw.avgMinor) ?? 0,
    months: arr(raw.months).map((item) => { const month = obj(item); return { month: str(month.month), totalMinor: num(month.totalMinor) ?? 0, count: num(month.count) ?? 0 }; }),
    byType: Object.fromEntries(DEAL_TYPES.flatMap((type) => (num(byType[type]) === null ? [] : [[type, num(byType[type])!]]))),
    entries: toLedger(raw),
  };
}
function toDashboard(raw: Json): DashboardView {
  const fields = ["mtdRecoveredMinor", "biggestMinor", "avgMinor", "mtdDealCount"] as const;
  for (const field of fields) {
    if (typeof raw[field] !== "number" || !Number.isSafeInteger(raw[field]) || raw[field] < 0) throw new Error("The dashboard totals could not be loaded.");
  }
  return { mtdRecoveredMinor: raw.mtdRecoveredMinor as number, biggestMinor: raw.biggestMinor as number, avgMinor: raw.avgMinor as number, mtdDealCount: raw.mtdDealCount as number };
}
function toMoney(raw: Json): MoneyContext {
  const currency = raw.currencyCode;
  const known = currency === "INR" || currency === "USD" || currency === "GBP" || currency === "EUR" || currency === "AED" ? currency : "INR";
  return { currency: known, locale: typeof raw.locale === "string" ? raw.locale : "en-IN" };
}
function toInsights(raw: unknown): Insights {
  const row = obj(raw);
  if (!row.goal || !Array.isArray(row.months)) throw new Error("Insights could not be read.");
  return raw as Insights;
}
function sortOffers(offers: OfferDto[]): OfferDto[] {
  return [...offers].sort((a, b) => a.sortOrder - b.sortOrder);
}
function toVoiceStudio(raw: unknown): VoiceStudio {
  const row = obj(raw);
  if (!str(row.igAccountId) || !Array.isArray(row.rules) || !Array.isArray(row.samples)) throw new Error("Your voice could not be read.");
  return { ...(raw as VoiceStudio), overrides: obj(row.overrides) as Partial<StyleCard>, measured: arr(row.measured) as VoiceStudio["measured"], rebuildingSince: str(row.rebuildingSince) || null };
}
function toSettings(raw: unknown): SettingsView {
  const row = obj(raw);
  const tier = row.tier === "studio" || row.tier === "roster" ? row.tier : "solo";
  return {
    currencyCode: toMoney(row).currency,
    locale: str(row.locale) || "en-IN",
    timezone: str(row.timezone) || "Asia/Kolkata",
    nudgeDelayDays: num(row.nudgeDelayDays) ?? 3,
    // Gmail inboxes come back here too; every screen reading `accounts` means Instagram creators (Email has its own list).
    accounts: arr(row.accounts).filter((item) => obj(item).provider !== "gmail").map((item) => {
      const account = obj(item);
      const status = account.status === "disconnected" || account.status === "token_expired" ? account.status : "active";
      return { id: str(account.id), handle: str(account.handle), status, provider: str(account.provider) || "instagram_graph", rateCardToken: str(account.rateCardToken) || null, rateCardStats: account.rateCardStats === true };
    }),
    voiceConsent: arr(row.voiceConsent).map((item) => { const consent = obj(item); return { igAccountId: str(consent.igAccountId), consented: Boolean(consent.consented) }; }),
    deletionRequestedAt: iso(row.deletionRequestedAt),
    monthlyGoalMinor: num(row.monthlyGoalMinor),
    humanAgentEnabled: Boolean(row.humanAgentEnabled),
    speechAvailable: Boolean(row.speechAvailable),
    insightsAvailable: row.insightsAvailable === true,
    tier,
  };
}
function toEmailAccount(raw: unknown): EmailAccountView {
  const row = obj(raw);
  return {
    id: str(row.id), address: str(row.address), status: row.status === "token_expired" ? "token_expired" : "active",
    connectedAt: iso(row.connectedAt) ?? new Date().toISOString(), lastSyncedAt: iso(row.lastSyncedAt), ownerAccountId: str(row.ownerAccountId) || null,
  };
}
/** Each registry flag the API answered with a boolean; any it left out keeps its default. */
function toFeatures(raw: unknown): FeatureFlags {
  const row = obj(raw);
  return Object.fromEntries(FEATURE_NAMES.map((name) => [name, typeof row[name] === "boolean" ? row[name] : FEATURE_FLAGS[name].default])) as FeatureFlags;
}
function toMe(raw: unknown): MeView {
  const row = obj(raw);
  // Unknown roles get the least privilege; the API enforces permissions regardless.
  const role = row.role === "creator" || row.role === "manager" ? row.role : "assistant";
  const tier = row.tier === "solo" || row.tier === "studio" || row.tier === "roster" ? row.tier : null;
  return { clerkUserId: str(row.clerkUserId), orgId: str(row.orgId), role, name: str(row.name) || null, email: str(row.email) || null, tier };
}
function toPrefs(raw: unknown): NotificationPrefs {
  const row = obj(raw);
  return { notifyHighValue: row.notifyHighValue !== false, notifyNudge: row.notifyNudge !== false, notifyWeeklySummary: row.notifyWeeklySummary !== false, subscribed: Boolean(row.subscribed) };
}
function toBilling(raw: unknown): BillingView {
  const row = obj(raw);
  const tier = row.tier === "solo" || row.tier === "studio" || row.tier === "roster" ? row.tier : null;
  return {
    status: str(row.status) || "pilot_manual",
    rail: row.rail === "razorpay" || row.rail === "paddle" ? row.rail : null,
    tier,
    checkoutUrl: str(row.checkoutUrl) || null,
    activeUseStartedAt: iso(row.activeUseStartedAt),
    currentPeriodEnd: iso(row.currentPeriodEnd),
    cancelledAt: iso(row.cancelledAt),
  };
}
function toOnboarding(row: Json): OnboardingView {
  return {
    currencyCode: toMoney(row).currency,
    locale: str(row.locale) || "en-IN",
    timezone: str(row.timezone) || "Asia/Kolkata",
    businessContext: row.businessContext ? obj(row.businessContext) : null,
    igAccounts: arr(row.igAccounts).map((item) => {
      const account = obj(item);
      const voice = account.voice ? obj(account.voice) : null;
      return { id: str(account.id), handle: str(account.handle), platform: account.platform === "email" ? "email" as const : "instagram" as const, status: account.status === "disconnected" || account.status === "token_expired" ? account.status : "active" as const, ownerAccountId: str(account.ownerAccountId) || null, voice: voice ? { enabled: Boolean(voice.enabled), consentedAt: iso(voice.consentedAt), revokedAt: iso(voice.revokedAt) } : null };
    }),
    voiceConsent: arr(row.voiceConsent).map((item) => { const consent = obj(item); return { igAccountId: str(consent.igAccountId), consented: Boolean(consent.consented) }; }),
    complete: Boolean(row.complete),
  };
}

export const apiStore = new ApiStore();
