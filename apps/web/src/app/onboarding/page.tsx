"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { CURRENCY_SYMBOL, DEFAULT_LOCALE, formatMoneyExact, parseMoneyInput, type CurrencyCode } from "@dealdock/core";
import { ArrowLeft, ArrowRight, AudioLines, Camera, Check, CheckCheck, ChevronDown, ChevronRight, Eye, Lock, LogOut, Mail, ShieldCheck } from "lucide-react";
import { atHandle, compactCount, zoneText } from "../../lib/format";
import { GMAIL_AI_NOTICE } from "../../lib/gmail-connect";
import { connectedCreator, EMAIL_ERRORS, PILOT_CONTACT, currencyForTimeZone, friendlyConnectError, nextStep, pilotInviteHelp, progressIndex, progressSteps, stepFromQuery, type Step } from "../../lib/onboarding-flow";
import { errorMessage } from "../../lib/snapshot";
import { IS_DEMO_MODE, appStore, useApp, useEmailAccounts, useFeature, useKnowledge, useMoneyContext, useOnboarding } from "../../lib/use-demo";
import type { LeakScanSummary } from "../../lib/types";
import { Docky } from "../../components/docky";
import { LabelDot, Logo } from "../../components/kit";
import { usePoll } from "../../components/use-poll";
import { Button, buttonClasses } from "../../components/ui/button";
import { cx } from "../../components/ui/cx";
import { MoneyField } from "../../components/ui/field";
import { MoneyCounter, MoneyValue } from "../../components/ui/money-value";
import { Avatar } from "../../components/ui/sender";

export default function OnboardingPage() {
  return <Suspense fallback={null}><Onboarding /></Suspense>;
}

/**
 * First run: welcome (with where you're paid) → connect Instagram, Gmail or
 * both → what you sell → voice consent → Leak Scan → the reveal. "Connect
 * later" skips everything that needs a connection and ends on "You're in"
 * (`later=1` stays in the address so the path survives reloads).
 */
function Onboarding() {
  const router = useRouter();
  const params = useSearchParams();
  const instagram = params?.get("connected") ?? null;
  const igError = params?.get("error") ?? null;
  const step = stepFromQuery(params?.get("step"), Boolean(instagram || igError));
  const later = params?.get("later") === "1";
  const openAccess = useFeature("instagramOpenAccess");
  // GET /email/accounts needs a workspace, which the welcome step creates.
  const inboxes = useEmailAccounts(step !== "welcome");
  const gmail = inboxes.data?.available !== false;
  const context = { connected: !later };
  const go = (next: Step) => router.push(`/onboarding?step=${next}${later ? "&later=1" : ""}`, { scroll: true });
  const advance = () => go(nextStep(step, context));
  const progress = progressSteps(context);
  const index = progressIndex(step, context);
  const dark = step === "scan" || step === "reveal";
  const end = step === "reveal" || step === "done";

  return (
    <div className={cx("flex flex-1 flex-col", dark ? "bg-[#07080A] text-white" : "bg-canvas")}>
      {step !== "welcome" && (
        <header className="mx-auto w-full max-w-[560px] px-5 pt-[max(20px,env(safe-area-inset-top))]">
          <div className="flex items-center gap-3">
          {!end && step !== "scan" ? (
            <button type="button" onClick={() => router.back()} aria-label="Back" className="dd-press flex h-11 w-11 items-center justify-center rounded-full hover:bg-inset focus-visible:outline-2 focus-visible:outline-info">
              <ArrowLeft aria-hidden size={22} />
            </button>
          ) : <Logo size={28} variant="tile" />}
          {index >= 0 && (
            <div className="flex flex-1 gap-1.5" role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={progress.length} aria-valuenow={index + 1}>
              {progress.map((item, i) => (
                <span key={item.step} className={cx("h-1 flex-1 rounded-full transition-colors duration-300", i <= index ? (dark ? "bg-hero-brand" : "bg-brand") : dark ? "bg-white/15" : "bg-fill")} />
              ))}
            </div>
          )}
          {!end && <span className={cx("text-caption font-semibold", dark ? "text-white/50" : "text-ink-3")}>{index >= 0 ? `${index + 1} of ${progress.length}` : ""}</span>}
          </div>
          {index >= 0 && <div className={cx("mt-3 flex justify-between gap-1 text-[10px] font-semibold uppercase tracking-[0.06em] sm:text-[11px]", dark ? "text-white/40" : "text-ink-3")} aria-hidden>{progress.map((item, i) => <span key={item.step} className={cx(i === index && (dark ? "text-white" : "text-ink"))}>{item.label}</span>)}</div>}
        </header>
      )}
      {/* Phones pin each step's action to the bottom edge; wider screens centre the step as one group. */}
      <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col px-5 pb-[max(24px,env(safe-area-inset-bottom))] md:justify-center md:pb-12">
        {step === "welcome" && <Welcome onNext={() => go("connect")} />}
        {step === "connect" && (
          <Connect
            onNext={advance}
            onLater={() => router.push(`/onboarding?step=${nextStep("connect", { connected: false })}&later=1`, { scroll: true })}
            instagram={instagram}
            igError={igError}
            emailReturned={params?.get("email") === "connected"}
            emailError={params?.get("email_error") ?? null}
            gmail={gmail}
            openAccess={openAccess}
          />
        )}
        {step === "business" && <Business onNext={advance} />}
        {step === "voice" && <Voice onNext={advance} />}
        {step === "scan" && <Scan onDone={advance} />}
        {step === "reveal" && <Reveal />}
        {step === "done" && <Done openAccess={openAccess} gmail={gmail} />}
      </div>
    </div>
  );
}

/* ── Welcome, with where you're paid ───────────────────────────────────── */

const PREVIEW = [
  { handle: "kesarandclay", name: "Kesar & Clay", channel: "instagram" as const, label: "brand_deal" as const, value: "₹80K–₹1.5L", text: "Our launch campaign needs 2 reels + 3 stories…", hot: true },
  { handle: "glowlabs", name: "Glow Labs Partnerships", channel: "email" as const, label: "brand_deal" as const, value: "₹60K", text: "Brief: 3 reels for our summer launch. Your rates?" },
  { handle: "rhea.runs", name: "Rhea Sharma", channel: "instagram" as const, label: "coaching_lead" as const, value: "₹24K–₹30K", text: "12-week program abhi open hai? Fees kya hai?" },
];

const CURRENCIES: Array<{ code: CurrencyCode; name: string }> = [
  { code: "INR", name: "Indian rupee" },
  { code: "USD", name: "US dollar" },
  { code: "GBP", name: "British pound" },
  { code: "EUR", name: "Euro" },
  { code: "AED", name: "UAE dirham" },
];

function Welcome({ onNext }: { onNext: () => void }) {
  const { money } = useApp();
  const [currency, setCurrency] = useState<CurrencyCode>(money.currency);
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [zones, setZones] = useState<string[]>(["Asia/Kolkata"]);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picked = useRef(false);
  // Detected after mount: the server's and the browser's time-zone data differ, so rendering either on the server breaks hydration.
  useEffect(() => {
    let detected = "Asia/Kolkata";
    let all: string[] = [];
    try { detected = Intl.DateTimeFormat().resolvedOptions().timeZone || detected; } catch { /* keep the default */ }
    try { all = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone") ?? []; } catch { /* list just the detected zone */ }
    // Chromium still reports the legacy alias for India.
    const zone = detected === "Asia/Calcutta" && all.includes("Asia/Kolkata") ? "Asia/Kolkata" : detected;
    setTimezone(zone);
    setZones(all.includes(zone) ? all : [zone, ...all]);
    // A first guess from where they are; the demo's sample deals are in rupees, so it keeps them.
    if (!IS_DEMO_MODE && !picked.current) setCurrency(currencyForTimeZone(zone));
  }, []);
  const name = CURRENCIES.find((item) => item.code === currency)?.name ?? currency;
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await appStore.bootstrapWorkspace({ currencyCode: currency, locale: DEFAULT_LOCALE[currency], timezone });
      onNext();
    } catch (failure) {
      setError(errorMessage(failure, "Couldn't save that. Try again."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-1 flex-col pt-[max(28px,env(safe-area-inset-top))] md:flex-none">
      <div className="flex items-center gap-2.5">
        <Logo size={30} /><span className="text-[19px] font-semibold tracking-[-0.02em] text-ink">DealDock</span>
      </div>
      <WelcomeDocky />
      <h1 className="mt-4 text-[40px] font-bold leading-[44px] tracking-[-0.035em] text-ink md:text-[48px] md:leading-[52px]">Find the money hiding in your inbox.</h1>
      <p className="mt-4 text-[17px] leading-6 text-ink-2">DealDock reads your Instagram DMs and brand emails, puts deals and paying clients on top, and drafts every reply the way you write.</p>

      <div className="relative mt-8 flex flex-col gap-2.5" aria-hidden>
        {PREVIEW.map((item, index) => (
          <div key={item.handle} className="dd-rise flex items-center gap-3 rounded-card bg-surface p-3.5 shadow-raised" style={{ animationDelay: `${120 + index * 110}ms`, transform: `scale(${1 - index * 0.025})` }}>
            {item.channel === "email"
              ? <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-info-tint text-info"><Mail size={20} /></span>
              : <Avatar handle={item.handle} name={item.name} size={44} ring={item.hot ? "urgent" : "none"} />}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[15px] font-semibold text-ink">{item.name}</span>
                <span className="shrink-0 text-[14px] font-semibold text-ink tabular-nums">{item.value}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-caption"><LabelDot label={item.label} /><span className="text-ink-3">{item.channel === "email" ? "Gmail" : "Instagram"}</span>{item.hot && <span className="font-semibold text-danger">5h left</span>}</div>
              <p className="truncate text-[13px] text-ink-3">{item.text}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-auto flex flex-col gap-3 pt-10">
        <div className="rounded-2xl bg-surface px-4 py-3 shadow-card">
          <div className="flex items-center gap-3">
            <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-inset text-[16px] font-semibold text-ink">{CURRENCY_SYMBOL[currency].trim()}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold text-ink">Paid in {name}</span>
              <span className="block truncate text-caption text-ink-3">{timezone.replace(/_/g, " ")} · the currency is fixed once you start</span>
            </span>
            <button type="button" aria-expanded={editing} aria-controls="region-pickers" onClick={() => setEditing((open) => !open)} className="dd-press min-h-11 shrink-0 rounded-full px-3 text-[14px] font-semibold text-brand hover:bg-inset focus-visible:outline-2 focus-visible:outline-info">
              {editing ? "Done" : "Change"}
            </button>
          </div>
          {editing && (
            <div id="region-pickers" className="mt-3 border-t border-hairline pt-3">
              <div role="radiogroup" aria-label="Currency" className="flex flex-wrap gap-2">
                {CURRENCIES.map((item) => {
                  const active = item.code === currency;
                  return (
                    <button key={item.code} type="button" role="radio" aria-checked={active} aria-label={item.name} onClick={() => { picked.current = true; setCurrency(item.code); }} className={cx("dd-press inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold", active ? "bg-primary text-on-primary" : "bg-inset text-ink-2")}>
                      {CURRENCY_SYMBOL[item.code].trim()} {item.code}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-caption text-ink-3">A big deal looks like <span className="font-semibold text-ink-2">{formatMoneyExact(currency === "INR" ? 32_000_000 : 420_000, { currency, locale: DEFAULT_LOCALE[currency] })}</span></p>
              <label className="mt-3 block">
                <span className="mb-1.5 block text-label font-semibold text-ink">Time zone</span>
                <select value={timezone} onChange={(event) => setTimezone(event.target.value)} className="dd-input">
                  {zones.map((zone) => <option key={zone} value={zone}>{zoneText(zone)}</option>)}
                </select>
                <span className="mt-1.5 block text-caption text-ink-3">Reply windows, months and the weekly summary follow this.</span>
              </label>
            </div>
          )}
        </div>
        <Button variant="primary" size="lg" fullWidth iconRight={ArrowRight} loading={busy} loadingLabel="Setting up…" onClick={() => void save()}>Get started</Button>
        {error && <p role="alert" className="text-center text-caption text-danger">{error}</p>}
        <p className="flex items-center justify-center gap-1.5 text-caption text-ink-3"><Lock aria-hidden size={13} />About 4 minutes · Nothing ever sends without you</p>
        <p className="text-center text-caption text-ink-3">Already set up? <Link href="/sign-in" className="font-semibold text-brand">Sign in</Link></p>
      </div>
    </div>
  );
}

/* ── Connect Instagram, Gmail or both ──────────────────────────────────── */

function Connect({ onNext, onLater, instagram, igError, emailReturned, emailError, gmail, openAccess }: {
  onNext: () => void;
  onLater: () => void;
  /** The handle Instagram's sign-in just came back with. */
  instagram: string | null;
  igError: string | null;
  /** Google's sign-in just came back with the inbox connected. */
  emailReturned: boolean;
  emailError: string | null;
  /** Gmail is set up on this deployment. */
  gmail: boolean;
  openAccess: boolean;
}) {
  const onboarding = useOnboarding();
  const inboxes = useEmailAccounts();
  const creator = connectedCreator(onboarding.data?.igAccounts ?? []);
  const inbox = inboxes.data?.accounts.find((account) => account.status === "active") ?? null;
  // The demo workspace comes pre-connected: there, only the sign-in just made counts.
  const igHandle = instagram ?? (IS_DEMO_MODE ? null : creator?.handle ?? null);
  const gmailAddress = emailReturned || (!IS_DEMO_MODE && inbox) ? inbox?.address ?? "Gmail" : null;
  const connected = Boolean(igHandle || gmailAddress);
  const missing = !igHandle ? "Instagram" : gmail && !gmailAddress ? "Gmail" : null;
  const invite = pilotInviteHelp(openAccess);
  return (
    <StepFrame
      title={connected ? "You're connected." : "Where do your deals arrive?"}
      body={connected
        ? missing ? `Add ${missing} too if you use it, or carry on. You can change this in Settings any time.` : "You can change these in Settings any time."
        : gmail ? "Connect Instagram, Gmail, or both. DealDock reads them and sorts what's worth money." : "Connect the Instagram account your DMs come to."}
      footer={connected
        ? <Button variant="primary" size="lg" fullWidth iconRight={ArrowRight} onClick={onNext}>Continue</Button>
        : <Button variant="ghost" fullWidth onClick={onLater}>Connect later</Button>}
    >
      <div className="flex flex-col gap-3">
        <InstagramCard handle={igHandle} error={igError} invite={Boolean(invite)} />
        {gmail && <GmailCard address={gmailAddress} error={emailError} ownerAccountId={igHandle ? creator?.id : undefined} />}
      </div>
      {!connected && (
        <ul className="mt-4 divide-y divide-hairline overflow-hidden rounded-2xl bg-surface shadow-card">
          <Assurance icon={<Eye aria-hidden size={18} />} title="Reads through official APIs">Meta&apos;s for Instagram, Google&apos;s for Gmail.</Assurance>
          <Assurance icon={<ShieldCheck aria-hidden size={18} />} title="Never posts, never sends on its own">Every reply waits for you to approve it.</Assurance>
          <Assurance icon={<LogOut aria-hidden size={18} />} title="Disconnect any time">You control each connection in Settings.</Assurance>
        </ul>
      )}
      {!igHandle && invite && <Help summary="How do I get the Instagram invite?">{withContact(invite)}</Help>}
      {!igHandle && (
        <Help summary="On a personal Instagram account?">Switching is free and takes about two minutes: Instagram → Settings → Account type and tools → Switch to professional account. Choose Creator or Business, then come back here.</Help>
      )}
    </StepFrame>
  );
}

function InstagramCard({ handle, error, invite }: { handle: string | null; error: string | null; invite: boolean }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(error ? friendlyConnectError(error) : null);
  const start = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const { authorizeUrl } = await appStore.connectInstagram();
      window.location.assign(authorizeUrl);
    } catch (failure) {
      const code = (failure as { code?: unknown }).code;
      setProblem(code === "meta_app_not_configured" ? friendlyConnectError(code) : errorMessage(failure, "Couldn't open Instagram. Try again."));
      setBusy(false);
    }
  };
  return (
    <ChannelCard
      icon={<span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[linear-gradient(135deg,#F58529,#DD2A7B_50%,#8134AF)] text-white"><Camera aria-hidden size={20} /></span>}
      title={handle ? `@${handle}` : "Instagram"}
      subtitle={handle ? `Instagram${IS_DEMO_MODE ? " · sample account" : ""} · Connected` : invite ? "Business or Creator account. During the pilot, accept our invite first." : "The Business or Creator account your DMs come to."}
      connected={Boolean(handle)}
    >
      {!handle && (
        <>
          <button type="button" onClick={() => void start()} disabled={busy} className="dd-press flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-[linear-gradient(90deg,#F58529,#DD2A7B_45%,#8134AF_75%,#515BD4)] text-button text-white shadow-raised disabled:opacity-60">
            <Camera aria-hidden size={18} />{busy ? "Opening Instagram…" : "Continue with Instagram"}
          </button>
          {problem && <p role="alert" className="text-caption text-danger">{problem}</p>}
        </>
      )}
    </ChannelCard>
  );
}

function GmailCard({ address, error, ownerAccountId }: { address: string | null; error: string | null; ownerAccountId?: string }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(error ? EMAIL_ERRORS[error] ?? "Gmail couldn't be connected. Try again." : null);
  const start = async () => {
    setBusy(true);
    setProblem(null);
    try {
      // With Instagram connected the inbox joins that account; without it, the inbox is the account. Google comes back here.
      const { authorizeUrl } = await appStore.connectEmail(ownerAccountId, "onboarding");
      window.location.assign(authorizeUrl);
    } catch (failure) {
      setProblem(errorMessage(failure, "Couldn't open Google. Try again."));
      setBusy(false);
    }
  };
  return (
    <ChannelCard
      icon={<span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-info-tint text-info"><Mail aria-hidden size={20} /></span>}
      title={address ?? "Gmail"}
      subtitle={address ? "Gmail · Connected. Brand emails arrive in a few minutes." : "Brand emails, next to your DMs."}
      connected={Boolean(address)}
    >
      {!address && (
        <>
          <Button variant="secondary" fullWidth icon={Mail} loading={busy} loadingLabel="Opening Google…" onClick={() => void start()}>Connect Gmail</Button>
          {problem && <p role="alert" className="text-caption text-danger">{problem}</p>}
          <p className="text-caption text-ink-2">{GMAIL_AI_NOTICE}</p>
          <p className="text-caption text-ink-3">If Google says it hasn&apos;t verified the app, tap Advanced, then Continue.</p>
        </>
      )}
    </ChannelCard>
  );
}

function ChannelCard({ icon, title, subtitle, connected, children }: { icon: React.ReactNode; title: string; subtitle: string; connected: boolean; children: React.ReactNode }) {
  return (
    <section className={cx("flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card", connected && "ring-1 ring-brand")}>
      <div className="flex items-center gap-3">
        {icon}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-semibold text-ink"><bdi>{title}</bdi></h2>
          <p className="text-caption text-ink-3">{subtitle}</p>
        </div>
        {connected && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand"><Check aria-hidden size={18} /><span className="sr-only">Connected</span></span>}
      </div>
      {children}
    </section>
  );
}

/** A one-line question that opens to a short answer: help stays out of the way until someone needs it. */
function Help({ summary, children }: { summary: string; children: React.ReactNode }) {
  return (
    <details className="group mt-3 rounded-card bg-surface px-4 shadow-card first-of-type:mt-4">
      <summary className="dd-summary flex min-h-12 items-center justify-between gap-3 rounded text-[14px] font-semibold text-ink focus-visible:outline-2 focus-visible:outline-info">{summary}<ChevronDown aria-hidden size={16} className="shrink-0 text-ink-3 transition-transform group-open:rotate-180" /></summary>
      <p className="pb-4 text-[14px] text-ink-2">{children}</p>
    </details>
  );
}

/** The pilot address in bold, so it reads as something to copy. */
function withContact(text: string) {
  const [before, after] = text.split(PILOT_CONTACT);
  return after === undefined ? text : <>{before}<b className="font-semibold text-ink">{PILOT_CONTACT}</b>{after}</>;
}

function Assurance({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 px-4 py-3.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-tint text-brand">{icon}</span>
      <span><span className="block text-[15px] font-semibold text-ink">{title}</span><span className="block text-[14px] text-ink-2">{children}</span></span>
    </li>
  );
}

/* ── You're in (connect later) ───────────────────────────────────────── */

function Done({ openAccess, gmail }: { openAccess: boolean; gmail: boolean }) {
  return (
    <StepFrame
      title="You're in."
      body={openAccess
        ? `Connect Instagram${gmail ? " or Gmail" : ""} any time from Settings.`
        : gmail
          ? "Connect Gmail from Settings any time, and Instagram once your invite arrives."
          : "Connect Instagram from Settings once your invite arrives."}
      footer={<Link href="/" className={buttonClasses({ variant: "primary", size: "lg", fullWidth: true })}>Go to Today<ArrowRight aria-hidden size={20} className="shrink-0" /></Link>}
    >
      {!openAccess && <Help summary="How do I get the invite?">{withContact(pilotInviteHelp(false)!)}</Help>}
    </StepFrame>
  );
}

/* ── What you sell ─────────────────────────────────────────────────────── */

const SELLS = ["Brand collaborations", "1:1 coaching", "Group programs", "Courses or cohorts", "Workshops and talks", "Consulting", "Products"];

function Business({ onNext }: { onNext: () => void }) {
  const { money, timezone } = useApp();
  const onboarding = useOnboarding();
  const [sells, setSells] = useState<string[]>(["Brand collaborations", "1:1 coaching"]);
  const [summary, setSummary] = useState("");
  const [prices, setPrices] = useState({ brandMin: "", brandMax: "", coaching: "", course: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const minor = (value: string) => { const parsed = parseMoneyInput(value); return parsed && parsed > 0 ? parsed : null; };
  const range = (min: string, max?: string) => {
    const low = minor(min);
    const high = max !== undefined ? minor(max) : low;
    return low && high ? { min: Math.min(low, high), max: Math.max(low, high) } : null;
  };
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await appStore.saveOnboarding({
        businessContext: {
          businessSummary: summary.trim() || `Creator selling ${sells.join(", ").toLowerCase()}.`,
          sells,
          typicalBrandDealMinor: range(prices.brandMin, prices.brandMax || prices.brandMin),
          typicalCoachingMinor: range(prices.coaching),
          typicalCourseMinor: range(prices.course),
        },
        currencyCode: money.currency,
        locale: money.locale ?? DEFAULT_LOCALE[money.currency],
        timezone,
        igAccountId: onboarding.data?.igAccounts[0]?.id,
      });
      onNext();
    } catch (failure) {
      setError(errorMessage(failure, "Couldn't save that. Try again."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <StepFrame
      title="What do you sell?"
      body="This is how DealDock tells a ₹2L brand deal from a fan saying hi, and what it can quote in your drafts."
      footer={<><Button variant="primary" size="lg" fullWidth loading={busy} loadingLabel="Saving…" onClick={() => void save()}>Continue</Button>{error && <p role="alert" className="text-center text-caption text-danger">{error}</p>}</>}
    >
      <div className="flex flex-wrap gap-2" role="group" aria-label="What you sell">
        {SELLS.map((item) => {
          const active = sells.includes(item);
          return (
            <button key={item} type="button" aria-pressed={active} onClick={() => setSells((current) => (active ? current.filter((value) => value !== item) : [...current, item]))} className={cx("dd-press inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold", active ? "bg-primary text-on-primary" : "bg-surface text-ink-2 shadow-card")}>
              {active && <Check aria-hidden size={16} />}{item}
            </button>
          );
        })}
      </div>
      <h2 className="mt-7 text-heading text-ink">Your usual prices</h2>
      <p className="text-[14px] text-ink-2">Use your usual range, or skip prices for now and add exact offers later.</p>
      <div className="mt-3 overflow-hidden rounded-2xl bg-surface shadow-card">
        <PriceRow label="Brand deal" hint="per campaign">
          <MoneyField size="inline" label="Brand deal from" value={prices.brandMin} onChange={(value) => setPrices({ ...prices, brandMin: value })} placeholder="From" />
          <span className="text-ink-3">to</span>
          <MoneyField size="inline" label="Brand deal up to" value={prices.brandMax} onChange={(value) => setPrices({ ...prices, brandMax: value })} placeholder="Up to" />
        </PriceRow>
        <PriceRow label="Coaching" hint="per package">
          <MoneyField size="inline" label="Coaching package" value={prices.coaching} onChange={(value) => setPrices({ ...prices, coaching: value })} placeholder="Price" />
        </PriceRow>
        <PriceRow label="Course" hint="per seat">
          <MoneyField size="inline" label="Course price" value={prices.course} onChange={(value) => setPrices({ ...prices, course: value })} placeholder="Price" />
        </PriceRow>
      </div>
      <label className="mt-5 block">
        <span className="mb-1.5 block text-label font-semibold text-ink">In one line, what do you do?</span>
        <input value={summary} onChange={(event) => setSummary(event.target.value)} className="dd-input" placeholder="Fitness coach with a 12-week program and a strength course" />
      </label>
    </StepFrame>
  );
}

function PriceRow({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-hairline px-4 py-3 last:border-b-0">
      <span className="min-w-[96px] flex-1"><span className="block text-[15px] font-semibold text-ink">{label}</span><span className="block text-caption text-ink-3">{hint}</span></span>
      <div className="flex max-w-full flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/* ── Voice consent ─────────────────────────────────────────────────────── */

function Voice({ onNext }: { onNext: () => void }) {
  const onboarding = useOnboarding();
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const account = onboarding.data?.igAccounts[0]?.id;
  const decide = async (consented: boolean) => {
    if (!account || busy) return;
    setBusy(consented ? "yes" : "no");
    setError(null);
    try {
      await appStore.setVoiceConsent(account, consented);
      onNext();
    } catch (failure) {
      setError(errorMessage(failure, "Couldn't save your permission. Try again before continuing."));
    } finally {
      setBusy(null);
    }
  };
  return (
    <StepFrame
      title="Drafts that sound like you"
      body="With your permission, DealDock uses selected sent replies to build your writing style. You can inspect its examples and rules, and it learns from the edits you approve."
      footer={<>
        {!account && <p role="status" className="text-caption text-ink-2">{onboarding.status === "error" ? "Your account couldn't load. Refresh before choosing your permissions." : "Loading your connected account…"}</p>}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" fullWidth disabled={!account || busy !== null} loading={busy === "no"} onClick={() => void decide(false)}>Not now</Button>
          <Button variant="primary" fullWidth disabled={!account || busy !== null} loading={busy === "yes"} loadingLabel="Saving…" onClick={() => void decide(true)}>Learn my style</Button>
        </div>
        {error && <p role="alert" className="text-caption text-danger">{error}</p>}
        <p className="text-caption text-ink-3">You can use sorting and revenue tracking without style learning. Drafts stay off until you give permission.</p>
      </>}
    >
      <div className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-card">
        <p className="text-micro uppercase text-ink-3">A brand asks your rate</p>
        <div className="dd-bubble-in self-start bg-inset px-4 py-2.5 text-[15px] text-ink shadow-none">Hi! Loved your reels. What&apos;s your rate for 2 reels?</div>
        <div className="flex flex-col items-end gap-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-3"><AudioLines aria-hidden size={12} className="text-brand" />Example draft · yours to review</span>
          <div className="dd-bubble-out max-w-[88%] px-4 py-2.5 text-[15px]">Heyy! Love this 🙏 Send the brief + timeline? – D</div>
        </div>
      </div>
      <ul className="mt-4 flex flex-col gap-2 text-[14px] leading-5 text-ink-2">
        <li className="flex gap-2"><Check aria-hidden size={16} className="mt-0.5 shrink-0 text-brand" />Only replies you sent are studied; the people you talk to never see this.</li>
        <li className="flex gap-2"><Check aria-hidden size={16} className="mt-0.5 shrink-0 text-brand" />See and switch off anything it learns, in Your voice.</li>
        <li className="flex gap-2"><Check aria-hidden size={16} className="mt-0.5 shrink-0 text-brand" />Withdraw any time: learned style and unsent drafts are deleted.</li>
      </ul>
    </StepFrame>
  );
}

/* ── Leak Scan ─────────────────────────────────────────────────────────── */

let lastScan: LeakScanSummary | null = null;

/** Leak Scan polling: 1 s, then 2 s, then every 5 s; paused while the page is hidden; it stops after 5 minutes. */
const SCAN_POLL = { delays: [1_000, 2_000, 5_000], maxMs: 5 * 60_000 } as const;

function Scan({ onDone }: { onDone: () => void }) {
  const onboarding = useOnboarding();
  const sources = sourcesOf(onboarding.data?.igAccounts ?? []);
  const [summary, setSummary] = useState<LeakScanSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const starting = useRef(false);
  const finish = useRef(onDone);
  finish.current = onDone;
  useEffect(() => {
    // Start once, even when development re-runs effects.
    if (starting.current) return;
    starting.current = true;
    void appStore.startLeakScan().then(() => setStarted(true), (failure: unknown) => setError(errorMessage(failure, "Couldn't start the scan.")));
  }, []);
  const expired = usePoll(async () => {
    try {
      const next = await appStore.getLeakScan();
      setSummary(next);
      lastScan = next;
      return next.status === "done";
    } catch (failure) {
      setError(errorMessage(failure, "The scan stopped. Try again."));
      return true;
    }
  }, { ...SCAN_POLL, enabled: started && !error, immediate: true });
  const done = summary?.status === "done";
  useEffect(() => {
    if (!done) return;
    // A beat on the final numbers before the reveal.
    const timer = setTimeout(() => finish.current(), 1100);
    return () => clearTimeout(timer);
  }, [done]);

  const scanned = summary?.scannedCount ?? 0;
  const commerce = summary?.commerceCount ?? 0;
  const total = Math.max(scanned, 180);
  const dots = Math.min(240, total);
  return (
    <div className="flex flex-1 flex-col pt-10">
      <Docky mood="thinking" size={96} />
      <p className="mt-4 text-label font-semibold text-hero-accent">Leak Scan</p>
      <h1 className="mt-1 text-[32px] font-bold leading-9 tracking-[-0.03em]">Listening to your last 30 days…</h1>
      <p className="mt-2 text-[15px] text-white/60">Reading {sources.label}{sources.instagram ? ", including message requests. Instagram may limit how far back it goes" : ""}. Nothing is sent.</p>

      <div aria-hidden className="mt-8 grid grid-cols-[repeat(16,minmax(0,1fr))] gap-[5px] rounded-card bg-white/[0.04] p-4 ring-1 ring-white/10">
        {Array.from({ length: dots }, (_, i) => {
          const read = i < (scanned / total) * dots;
          const business = read && i % Math.max(2, Math.round(dots / Math.max(1, commerce))) === 0;
          return <span key={i} className="aspect-square rounded-full transition-all duration-500" style={{ background: business ? "var(--dd-hero-accent)" : read ? "rgba(255,255,255,0.32)" : "rgba(255,255,255,0.08)", transform: business ? "scale(1.15)" : "scale(1)", boxShadow: business ? "0 0 10px rgba(47,213,142,0.65)" : "none" }} />;
        })}
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-3" aria-live="polite">
        <ScanStat label="Conversations read" value={scanned.toLocaleString()} />
        <ScanStat label="Look like business" value={commerce.toLocaleString()} accent />
      </dl>
      {error && <p role="alert" className="mt-6 rounded-2xl bg-hero-alert-tint px-4 py-3 text-[14px] text-hero-alert">{error}</p>}
      {expired && !error && (
        <div role="status" className="mt-6 flex flex-col gap-3 rounded-2xl bg-white/[0.05] p-4 ring-1 ring-white/10">
          <p className="text-[14px] text-white/70">This is taking longer than usual. The scan keeps going in the background, so you can look at what it found so far.</p>
          <button type="button" onClick={() => onDone()} className="dd-press inline-flex h-11 items-center justify-center gap-2 self-start rounded-full bg-white/10 px-5 text-button text-white hover:bg-white/15">
            See what it found <ArrowRight aria-hidden size={18} />
          </button>
        </div>
      )}
    </div>
  );
}

function ScanStat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-2xl bg-white/[0.05] p-4 ring-1 ring-white/10">
      <dt className="text-caption text-white/55">{label}</dt>
      <dd className={cx("mt-1 text-[30px] font-semibold leading-9 tracking-[-0.03em] tabular-nums", accent ? "text-hero-accent" : "text-white")}>{value}</dd>
    </div>
  );
}

function Reveal() {
  const router = useRouter();
  const [summary, setSummary] = useState<LeakScanSummary | null>(lastScan);
  // Arriving mid-scan (a reload, a shared link, or the scan step gave up waiting): keep polling gently until it is done.
  const [unfinished] = useState(() => lastScan?.status !== "done");
  usePoll(async () => {
    try {
      const next = await appStore.getLeakScan();
      setSummary(next);
      return next.status !== "running";
    } catch {
      return true; // the reveal still offers "Go to Today"
    }
  }, { ...SCAN_POLL, enabled: unfinished, immediate: true });
  const top = summary?.topThreads ?? [];
  const lines = summary?.status === "done" ? summary.byLabel : [];
  const biggest = top[0] ?? null;
  return (
    <div className="flex flex-1 flex-col pt-10 md:flex-none">
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 -z-0 h-px" />
      <div className="relative">
        <Docky mood="excited" size={96} />
        <p className="mt-4 text-label font-semibold text-white/60">Potential value · lower estimate</p>
        <h1 className="mt-2 text-[17px] font-medium text-white/80">
          {summary ? (
            <MoneyCounter countId="leak-reveal" minor={summary.totalMinMinor} mode="exact" size="hero" className="block text-[56px] font-bold leading-[60px] tracking-[-0.045em] text-white [&_.dd-symbol-hero]:text-white/70" />
          ) : <span className="block h-[60px]" />}
          <span className="mt-2 block text-[22px] font-semibold leading-7 tracking-[-0.02em] text-white">in unanswered messages.</span>
        </h1>
        <p className="mt-3 text-[15px] leading-6 text-white/60">
          Across {summary?.commerceCount ?? "—"} business conversations, adding the low end of each estimate. This is potential value, not confirmed revenue.
        </p>
      </div>

      {lines.length > 0 && (
        <div className="relative mt-7">
          <h2 className="mb-2 text-micro uppercase text-white/45">Where it is</h2>
          <ul className="overflow-hidden rounded-card bg-white/[0.05] ring-1 ring-white/10">
            {lines.map((line, index) => (
              <li key={line.label} className={cx("flex items-center gap-3 px-4 py-3", index > 0 && "border-t border-white/10")}>
                <LabelDot label={line.label} className="text-[15px] text-white" />
                <span className="text-caption text-white/55">{line.count} {line.count === 1 ? "conversation" : "conversations"}</span>
                <MoneyValue minor={line.totalMinMinor} className="ml-auto text-[15px] font-semibold text-white" />
              </li>
            ))}
          </ul>
        </div>
      )}

      {top.length > 0 && (
        <div className="relative mt-7">
          <h2 className="mb-2 text-micro uppercase text-white/45">Conversations worth a look</h2>
          <ul className="overflow-hidden rounded-card bg-white/[0.05] ring-1 ring-white/10">
            {top.slice(0, 3).map((thread, index) => (
              <li key={thread.threadId} className={cx("flex items-center gap-3 px-4 py-3.5", index > 0 && "border-t border-white/10")}>
                <Avatar handle={thread.handle} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-white">{atHandle(thread.handle)}</span>
                  {thread.label && <span className="text-caption text-white/55"><LabelDot label={thread.label} className="text-white/60" /></span>}
                </span>
                {thread.estValueMaxMinor !== null && <span className="shrink-0 text-right"><span className="block text-caption text-white/55">Upper estimate</span><MoneyValue minor={thread.estValueMaxMinor} className="text-[15px] font-semibold text-white" /></span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <ProfilePayoff />

      <div className="relative mt-auto flex flex-col gap-3 pt-10">
        {biggest ? (
          <button type="button" onClick={() => router.push(`/thread/${biggest.threadId}`)} className="dd-press flex h-[56px] w-full items-center justify-center gap-2 rounded-full bg-hero-accent text-button text-on-hero-accent shadow-[0_16px_40px_-12px_rgba(47,213,142,0.8)]">
            Review the biggest <ArrowRight aria-hidden size={20} strokeWidth={2.2} />
          </button>
        ) : null}
        <Link href="/" className="dd-press flex h-12 w-full items-center justify-center rounded-full text-button text-white/80 hover:bg-white/10">Go to Today</Link>
        <p className="flex items-center justify-center gap-1.5 text-caption text-white/45"><CheckCheck aria-hidden size={14} />Review each conversation before replying. Nothing sends without you.</p>
      </div>
    </div>
  );
}

/** Profile sync (flags creatorKnowledge and instagramProfileSync): what Docky read from Instagram, so About you never asks for it. */
function ProfilePayoff() {
  const about = useFeature("creatorKnowledge");
  const sync = useFeature("instagramProfileSync");
  const knowledge = useKnowledge(undefined, about && sync);
  const { locale } = useMoneyContext();
  const profile = about && sync ? knowledge.data?.instagram ?? null : null;
  if (!profile) return null;
  const facts = [
    profile.followers !== null ? `${compactCount(profile.followers, locale)} followers` : null,
    profile.engagementPercent !== null ? `${profile.engagementPercent}% engagement` : null,
  ].filter(Boolean).join(" · ");
  return (
    <Link href="/about-you" className="dd-press relative mt-7 flex items-center gap-3 rounded-card bg-white/[0.05] px-4 py-3.5 ring-1 ring-white/10 hover:bg-white/10">
      <Avatar handle={profile.username} src={profile.pictureUrl} size={44} channel="instagram" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-white">Docky read your Instagram profile</span>
        <span className="block text-caption text-white/60">{facts ? `${facts}. ` : ""}About you is filled from it, so you won&apos;t be asked.</span>
      </span>
      <ChevronRight aria-hidden size={18} className="shrink-0 text-white/50" />
    </Link>
  );
}

/** What the scan reads, in words: "your Instagram DMs and Gmail". */
function sourcesOf(accounts: Array<{ platform: "instagram" | "email" }>) {
  const instagram = accounts.some((account) => account.platform === "instagram");
  const email = accounts.some((account) => account.platform === "email");
  const label = instagram && email ? "your Instagram DMs and Gmail" : email ? "your Gmail" : "your Instagram DMs";
  return { instagram: instagram || !email, label };
}

/* ── Frame ─────────────────────────────────────────────────────────────── */

function StepFrame({ title, body, footer, children }: { title: React.ReactNode; body: React.ReactNode; footer: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col pt-10 md:flex-none">
      <h1 className="text-[30px] font-bold leading-9 tracking-[-0.03em] text-ink">{title}</h1>
      <p className="mt-2 text-[16px] leading-6 text-ink-2">{body}</p>
      <div className="mt-6">{children}</div>
      <div className="mt-auto flex flex-col gap-2 pt-8">{footer}</div>
    </div>
  );
}

/** Docky says hello on the first screen: a wave, then he watches the pointer. */
function WelcomeDocky() {
  const [waving, setWaving] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setWaving(false), 2400);
    return () => window.clearTimeout(timer);
  }, []);
  return <Docky mood="happy" wave={waving} size={112} follow className="mt-8 -ml-2" />;
}
