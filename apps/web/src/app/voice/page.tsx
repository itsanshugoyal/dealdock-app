"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Fragment, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { holdsPriceBack, VOICE_CLIP_LIMITS, voiceDisclosureRequired, type ClassificationLabel, type DraftMark, type DraftChip, type MeasuredStyle, type StyleCard, type VoicePreviewResponse, type VoiceRuleDto, type VoiceRuleScope, type VoiceSampleDto, type VoiceStudio } from "@dealdock/core";
import { AlignLeft, AudioLines, Check, CircleAlert, ChevronDown, ChevronRight, TrendingDown, TrendingUp, Ellipsis, Mic, MessageSquareQuote, Pause, Pencil, Pin, PinOff, Plus, RefreshCw, Trash2, VolumeX, X } from "lucide-react";
import { agoText, chipText, formatDate, labelText, pluralize, scopeText } from "../../lib/format";
import { useMinuteClock } from "../../lib/keyboard";
import { errorMessage } from "../../lib/snapshot";
import { appStore, useApp, useCan, useFeature, useVoice } from "../../lib/use-demo";
import { Group, HeroCard, LargeTitle, ListenButton, Tag } from "../../components/kit";
import { StudioTabs } from "../../components/studio-tabs";
import { LeaveToMeCard } from "../../components/studio/leave-to-me";
import { askedFacts, KnowsList, NeedsYou, PaneFrame, paneFromHash, type StudioPane } from "../../components/studio/workbench";
import { Docky } from "../../components/docky";
import { usePoll } from "../../components/use-poll";
import { VoiceRecorderSheet } from "../../components/voice-recorder";
import { Button } from "../../components/ui/button";
import { cx } from "../../components/ui/cx";
import { NeedsInstagram } from "../../components/needs-instagram";
import { ErrorState, Skeleton } from "../../components/ui/feedback";
import { Select, Switch, TextArea, TextField } from "../../components/ui/field";
import { Menu, type MenuItem } from "../../components/ui/menu";
import { Chip, Segmented } from "../../components/ui/selection";
import { ConfirmDialog, Sheet } from "../../components/ui/sheet";
import { toast, toastAction } from "../../components/ui/toast";
import { Avatar } from "../../components/ui/sender";

const SCOPES: VoiceRuleScope[] = ["all", "brand_deal", "coaching_lead", "course_inquiry", "other_commerce", "nudge"];

function ruleSource(rule: VoiceRuleDto): string {
  if (rule.source === "user") return "Added by you";
  if (rule.source === "feedback") return "From your feedback on drafts";
  if (rule.source === "samples") return `In ${rule.evidence} of your replies`;
  return `You made this edit ${rule.evidence} ${pluralize(rule.evidence, "time")}`;
}

export default function VoicePage() {
  return <Suspense fallback={null}><Voice /></Suspense>;
}

/** Your voice, as Studio's Workbench (19 Dec): what Docky knows on the left, a real reply in the middle, Docky's questions on the right. */
function Voice() {
  const router = useRouter();
  const params = useSearchParams();
  const account = params?.get("account") ?? undefined;
  const voice = useVoice(account);
  const studio = voice.data;
  const { threads, settings } = useApp();
  const [pane, setOpenPane] = useState<StudioPane | null>(null);
  // Closing a part drops its #hash, so the same link opens it again.
  const setPane = (next: StudioPane | null) => {
    setOpenPane(next);
    if (!next && window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  };
  // Below 1280 px the three panes become three tabs (Workbench · phone).
  const [tab, setTab] = useState<"try" | "knows" | "needs">("try");
  // Links like /voice#learning open that part once the data is here.
  const ready = Boolean(studio);
  // Also while already here: the palette, a notification or a link elsewhere can point at another part.
  useEffect(() => {
    if (!ready) return;
    const open = () => {
      const hashPane = paneFromHash(window.location.hash);
      if (hashPane) { setOpenPane(hashPane); setTab("knows"); }
    };
    open();
    window.addEventListener("hashchange", open);
    window.addEventListener("popstate", open);
    return () => { window.removeEventListener("hashchange", open); window.removeEventListener("popstate", open); };
  }, [ready]);

  if (!studio && settings.data && settings.data.accounts.length === 0) {
    return <NeedsInstagram title="Your voice starts with your own replies">Connect Instagram and Docky learns how you write from the DMs you&apos;ve already sent. You can read and change everything he learns here.</NeedsInstagram>;
  }
  if (voice.status === "error" && !studio) {
    return <ErrorState as="h1" thing="your voice" reason={voice.error} onRetry={() => void appStore.loadVoice(account)} className="min-h-[60dvh] justify-center" />;
  }

  const switcher = studio && studio.accounts.length > 1 ? (
    <Menu
      label="Switch creator"
      align="end"
      items={studio.accounts.map((item) => ({ label: `@${item.handle}`, checked: item.id === studio.igAccountId, onSelect: () => router.replace(`/voice?account=${encodeURIComponent(item.id)}`) }))}
      trigger={(props) => (
        <button {...props} type="button" className="dd-press inline-flex h-10 items-center gap-2 rounded-lg bg-surface pl-1.5 pr-3 text-label font-semibold text-ink shadow-[inset_0_0_0_1px_var(--dd-border),var(--dd-shadow-control)] hover:bg-inset">
          <Avatar handle={studio.handle} size={32} />
          <span className="max-w-[140px] truncate">@{studio.handle}</span>
          <ChevronDown aria-hidden size={16} className="text-ink-3" />
        </button>
      )}
    />
  ) : null;

  const needCount = studio ? askedFacts(threads, studio.igAccountId).length + studio.rules.filter((rule) => rule.status === "candidate").length : 0;
  const parts: Record<StudioPane, ReactNode> | null = studio ? {
    how: <HowYouWrite studio={studio} />,
    rules: <Rules studio={studio} />,
    noticed: <Noticed studio={studio} />,
    samples: <Samples studio={studio} />,
    speaking: <SpeakingVoice studio={studio} />,
    learning: <Learning studio={studio} />,
    leave: <LeaveToMeCard key={studio.igAccountId} igAccountId={studio.igAccountId} handle={studio.handle} />,
  } : null;
  const pick = (next: StudioPane) => { setPane(next); setTab("knows"); };

  return (
    <div className="mx-auto w-full max-w-[var(--dd-page-w)] pb-12">
      <LargeTitle
        nav={<StudioTabs />}
        eyebrow={studio ? (studio.accounts.length > 1 ? "Writing and speaking" : `@${studio.handle}`) : " "}
        title="Your voice"
        subtitle={studio ? `What Docky knows, and the reply it would write for @${studio.handle}.` : "What Docky knows, and the reply it would write."}
        accessory={switcher}
      />
      <div className="px-4 md:px-8">
        {!studio || !parts ? <VoiceSkeleton /> : !studio.consent.granted ? (
          <ConsentGate studio={studio} />
        ) : (
          <>
            <Segmented
              label="Studio"
              stretch
              className="mb-4 xl:hidden"
              value={tab}
              onChange={(next) => { setTab(next); if (next !== "knows") setPane(null); }}
              options={[
                { value: "try", label: "Try a reply" },
                { value: "knows", label: "Knows" },
                { value: "needs", label: <>Needs you{needCount > 0 && <span className="ml-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-docky px-1 text-[11px] font-bold text-on-brand">{needCount}</span>}</> },
              ]}
            />
            <div className="grid items-start gap-5 xl:grid-cols-[248px_minmax(0,1fr)_minmax(320px,360px)]">
              <aside className={cx("flex min-w-0 flex-col gap-3", (tab !== "knows" || pane) && "max-xl:hidden")}>
                <ScoreCard studio={studio} />
                <KnowsList studio={studio} pane={pane} onPick={pick} account={account ?? null} />
              </aside>
              <div className={cx("min-w-0", tab !== "try" && "max-xl:hidden")}>
                <TryIt studio={studio} onOpen={pick} />
              </div>
              <div className={cx("min-w-0", (pane ? tab !== "knows" : tab !== "needs") && "max-xl:hidden")}>
                {pane ? <PaneFrame onClose={() => setPane(null)}>{parts[pane]}</PaneFrame> : <NeedsYou studio={studio} />}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
function VoiceSkeleton() {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(320px,1fr)]">
      <div className="flex flex-col gap-5"><Skeleton className="h-[260px] rounded-card" /><Skeleton className="h-48 rounded-card" /></div>
      <div className="flex flex-col gap-5"><Skeleton className="h-64 rounded-card" /><Skeleton className="h-40 rounded-card" /></div>
    </div>
  );
}

/* ── Consent ──────────────────────────────────────────────────────────── */

function ConsentGate({ studio }: { studio: VoiceStudio }) {
  const [busy, setBusy] = useState(false);
  const turnOn = async () => {
    setBusy(true);
    try {
      await appStore.setVoiceConsent(studio.igAccountId, true);
      await appStore.loadVoice(studio.igAccountId);
      toast(`Learning @${studio.handle}'s voice from their sent replies.`, { tone: "success" });
    } catch (failure) {
      toast(errorMessage(failure, "Couldn't turn on voice learning. Try again."), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-labelledby="consent-title" className="dd-rise mx-auto max-w-[640px] overflow-hidden rounded-card bg-surface shadow-card">
      <HeroCard as="div" flat className="px-6 pb-6 pt-7">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-on-hero/10 text-hero-brand"><AudioLines aria-hidden size={24} /></span>
        <h2 id="consent-title" className="mt-4 text-title">Teach DealDock how @{studio.handle} writes</h2>
        <p className="mt-2 max-w-md text-body text-on-hero/70">Use this account&apos;s sent replies to learn its greeting, tone, length and sign-off. Review the examples and rules, then test a draft before sending.</p>
      </HeroCard>
      <ul className="flex flex-col gap-3 px-6 py-5 text-[15px] leading-6 text-ink">
        <li className="flex gap-3"><Check aria-hidden size={18} className="mt-0.5 shrink-0 text-brand" />Only replies you sent are used, never your followers&apos; messages.</li>
        <li className="flex gap-3"><Check aria-hidden size={18} className="mt-0.5 shrink-0 text-brand" />Leave out any reply, pause learning, or turn it off. Turning it off deletes what was learned.</li>
        <li className="flex gap-3"><Check aria-hidden size={18} className="mt-0.5 shrink-0 text-brand" />Drafts are never sent without someone approving them.</li>
      </ul>
      <div className="px-6 pb-6">
        {/* Consent comes from the person the account belongs to, never from a workspace role. */}
        {studio.canConsent ? (
          <Button variant="primary" size="lg" fullWidth loading={busy} loadingLabel="Turning on…" onClick={() => void turnOn()}>Turn on voice learning</Button>
        ) : (
          <p className="text-body text-ink-2">Only @{studio.handle} can turn this on, signed in as themselves.</p>
        )}
      </div>
    </section>
  );
}

/* ── Voice match ──────────────────────────────────────────────────────── */

/* ── Noticed (candidate rules) ────────────────────────────────────────── */

function Noticed({ studio }: { studio: VoiceStudio }) {
  const candidates = studio.rules.filter((rule) => rule.status === "candidate");
  if (!candidates.length) return null;
  return (
    <Group id="noticed" title="Picked up from your edits" action={<span className="text-caption text-ink-3">{candidates.length} to confirm</span>} bare>
      <ul className="flex flex-col gap-3">
        {candidates.map((rule) => <CandidateCard key={rule.id} rule={rule} />)}
      </ul>
    </Group>
  );
}

function CandidateCard({ rule }: { rule: VoiceRuleDto }) {
  const [busy, setBusy] = useState<"keep" | "mute" | null>(null);
  const example = rule.examples[0];
  const decide = async (status: "active" | "muted") => {
    setBusy(status === "active" ? "keep" : "mute");
    try {
      await appStore.updateRule(rule.id, { status });
      toast(status === "active" ? "Kept. Drafts will do this from now on." : "Got it. Drafts won't do this.", {
        tone: "success",
        action: { label: "Undo", onClick: () => void appStore.updateRule(rule.id, { status: "candidate" }) },
      });
    } catch (failure) {
      toast(errorMessage(failure, "Couldn't save that. Try again."), { tone: "error" });
      setBusy(null);
    }
  };
  return (
    <li className="dd-rise rounded-card bg-surface shadow-card p-4 md:p-5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand"><MessageSquareQuote aria-hidden size={18} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-semibold leading-6 text-ink">{rule.text}</p>
          <p className="mt-0.5 text-caption text-ink-3">{ruleSource(rule)} · {scopeText(rule.scope)}</p>
        </div>
      </div>
      {example && (
        <div className="mt-3 grid gap-2 rounded-2xl bg-inset p-3 text-[14px] leading-5">
          <p className="text-ink-3"><span className="mr-1.5 font-semibold text-ink-2">Draft said</span><span className="line-through decoration-ink-3/60">{example.before}</span></p>
          <p className="text-ink"><span className="mr-1.5 font-semibold text-brand">You sent</span>{example.after}</p>
        </div>
      )}
      <div className="mt-4 flex gap-2">
        <Button variant="primary" size="sm" icon={Check} loading={busy === "keep"} disabled={busy !== null} onClick={() => void decide("active")}>Keep it</Button>
        <Button variant="secondary" size="sm" icon={X} loading={busy === "mute"} disabled={busy !== null} onClick={() => void decide("muted")}>Not me</Button>
      </div>
    </li>
  );
}

/* ── Rules ────────────────────────────────────────────────────────────── */

function Rules({ studio }: { studio: VoiceStudio }) {
  const [editing, setEditing] = useState<VoiceRuleDto | "new" | null>(null);
  const [showMuted, setShowMuted] = useState(false);
  const live = studio.rules.filter((rule) => rule.status === "pinned" || rule.status === "active")
    .sort((a, b) => Number(b.status === "pinned") - Number(a.status === "pinned"));
  const muted = studio.rules.filter((rule) => rule.status === "muted");

  return (
    <Group
      id="rules"
      title="What drafts always follow"
      action={<Button variant="ghost" size="sm" icon={Plus} onClick={() => setEditing("new")}>Add a rule</Button>}
    >
      {live.length === 0 ? (
        <p className="px-5 py-8 text-center text-body text-ink-2">No rules yet. Add one, or keep editing drafts and DealDock will suggest some.</p>
      ) : (
        <ul className="divide-y divide-hairline">
          {live.map((rule) => <RuleRow key={rule.id} rule={rule} onEdit={() => setEditing(rule)} />)}
        </ul>
      )}
      {muted.length > 0 && (
        <div className="border-t border-hairline">
          <button type="button" aria-expanded={showMuted} onClick={() => setShowMuted((value) => !value)} className="flex w-full items-center justify-between px-4 py-3 text-label font-semibold text-ink-2 hover:bg-inset">
            Turned off ({muted.length})
            <ChevronDown aria-hidden size={16} className={cx("transition-transform", showMuted && "rotate-180")} />
          </button>
          {showMuted && (
            <ul className="divide-y divide-hairline">
              {muted.map((rule) => <RuleRow key={rule.id} rule={rule} onEdit={() => setEditing(rule)} />)}
            </ul>
          )}
        </div>
      )}
      <RuleSheet key={editing === "new" ? "new" : editing?.id ?? "closed"} rule={editing} igAccountId={studio.igAccountId} onClose={() => setEditing(null)} />
    </Group>
  );
}

function RuleRow({ rule, onEdit }: { rule: VoiceRuleDto; onEdit: () => void }) {
  const set = (patch: Parameters<typeof appStore.updateRule>[1], done: string) =>
    toastAction(() => appStore.updateRule(rule.id, patch), { success: done, fallback: "Couldn't save that. Try again." });
  const items: MenuItem[] = [
    rule.status === "pinned"
      ? { label: "Unpin", icon: PinOff, onSelect: () => void set({ status: "active" }, "Unpinned. DealDock can adapt this rule.") }
      : rule.status === "muted"
        ? { label: "Turn back on", icon: Check, onSelect: () => void set({ status: "active" }, "Turned back on.") }
        : { label: "Always do this", icon: Pin, onSelect: () => void set({ status: "pinned" }, "Pinned. Drafts always follow this.") },
    { label: "Edit", icon: Pencil, onSelect: onEdit },
    ...(rule.status !== "muted" ? [{ label: "Turn off", icon: VolumeX, onSelect: () => void set({ status: "muted" }, "Turned off. Drafts won't do this.") }] : []),
    { label: "Delete", icon: Trash2, destructive: true, onSelect: () => void toastAction(() => appStore.deleteRule(rule.id), { success: "Rule deleted.", fallback: "Couldn't delete that rule." }) },
  ];
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", rule.status === "pinned" ? "bg-brand text-on-brand" : rule.status === "muted" ? "bg-inset text-ink-3" : "bg-brand-tint text-brand")}>
        {rule.status === "pinned" ? <Pin aria-hidden size={15} /> : rule.status === "muted" ? <VolumeX aria-hidden size={15} /> : <Check aria-hidden size={15} />}
      </span>
      <div className="min-w-0 flex-1">
        <p className={cx("text-[15px] font-semibold leading-5", rule.status === "muted" ? "text-ink-3" : "text-ink")}>{rule.text}</p>
        <p className="mt-0.5 truncate text-caption text-ink-3">{scopeText(rule.scope)} · {rule.status === "pinned" ? "Always" : ruleSource(rule)}</p>
      </div>
      <Menu label={`Options for “${rule.text}”`} items={items} icon={Ellipsis} />
    </li>
  );
}

function RuleSheet({ rule, igAccountId, onClose }: { rule: VoiceRuleDto | "new" | null; igAccountId: string; onClose: () => void }) {
  const existing = rule && rule !== "new" ? rule : null;
  const [text, setText] = useState(existing?.text ?? "");
  const [scope, setScope] = useState<VoiceRuleScope>(existing?.scope ?? "all");
  const [pinned, setPinned] = useState(existing ? existing.status === "pinned" : true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = text !== (existing?.text ?? "") || scope !== (existing?.scope ?? "all");

  const save = async () => {
    if (!text.trim()) { setError("Write the rule first."); return; }
    setBusy(true);
    setError(null);
    try {
      if (existing) await appStore.updateRule(existing.id, { text: text.trim(), scope, ...(existing.status !== "muted" ? { status: pinned ? "pinned" : "active" } : {}) });
      else await appStore.createRule({ text: text.trim(), scope, status: pinned ? "pinned" : "active", igAccountId });
      toast(existing ? "Rule updated." : "Rule added. The next draft follows it.", { tone: "success" });
      onClose();
    } catch (failure) {
      setError(errorMessage(failure, "Couldn't save the rule. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={rule !== null}
      onClose={onClose}
      title={existing ? "Edit rule" : "Add a rule"}
      dirty={dirty && !busy}
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="primary" onClick={() => void save()} loading={busy} loadingLabel="Saving…">Save rule</Button></>}
    >
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <TextField label="Rule" value={text} maxLength={120} onChange={(event) => setText(event.target.value)} helper="Say it the way you'd tell an assistant, like “Never quote prices in the first reply to a brand”." error={error} />
        <Select label="Applies to" value={scope} onChange={(event) => setScope(event.target.value as VoiceRuleScope)}>
          {SCOPES.map((item) => <option key={item} value={item}>{scopeText(item)}</option>)}
        </Select>
        {(!existing || existing.status !== "muted") && (
          <Switch checked={pinned} onChange={setPinned} label="Always do this" description="Pinned rules are never unlearned, even if your edits drift." />
        )}
      </form>
    </Sheet>
  );
}

/* ── Try it ───────────────────────────────────────────────────────────── */

const EXAMPLES: Array<{ id: string; title: string; text: string; label: ClassificationLabel }> = [
  { id: "brand", title: "A brand asks your rate", text: "Hi! Would love to collaborate on our launch. What are your rates?", label: "brand_deal" },
  { id: "coaching", title: "Coaching fees", text: "Is your coaching open? Fees kya hai?", label: "coaching_lead" },
  { id: "course", title: "Course question", text: "Hey, is the next batch of your course open? Is it live or recorded?", label: "course_inquiry" },
];
const TRY_CHIPS: DraftChip[] = ["shorter", "warmer", "more_hinglish", "more_formal", "quote_rate"];
const TRY_LABELS: ClassificationLabel[] = ["brand_deal", "coaching_lead", "course_inquiry", "other_commerce"];

/** A message to try: a real one from this creator's inbox, a sample, or one typed in. */
interface TryMessage { id: string; name: string; handle: string | null; text: string; label: ClassificationLabel; when: string | null; avatar?: string | null }

/** Sounds like you (Workbench, left): the habit score, how it moved, and how it reads per kind of message. */
function ScoreCard({ studio }: { studio: VoiceStudio }) {
  const { timezone, money } = useApp();
  const now = useMinuteClock();
  const locale = money.locale ?? "en-IN";
  const weeks = studio.metrics.weekly.filter((week) => week.voiceMatchPct !== null);
  const match = studio.metrics.voiceMatchPct;
  const first = weeks[0]?.voiceMatchPct ?? null;
  const delta = match !== null && first !== null && weeks.length > 1 ? match - first : null;
  const kinds = studio.metrics.byLabel.filter((row) => row.voiceMatchPct !== null && row.label !== "nudge").sort((a, b) => b.sent - a.sent).slice(0, 3);
  const learnedAt = studio.lastDistilledAt ? Date.parse(studio.lastDistilledAt) : null;
  return (
    <section aria-labelledby="score-title" className="rounded-card bg-surface p-4 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <h2 id="score-title" className="text-[13px] font-semibold text-ink-2">Sounds like you</h2>
        {studio.learningPaused && <span className="inline-flex items-center gap-1 rounded-full bg-waiting-tint px-2 py-0.5 text-[11.5px] font-semibold text-waiting"><Pause aria-hidden size={11} />Paused</span>}
      </div>
      {match === null ? (
        <p className="mt-1 text-[13.5px] leading-5 text-ink-2">Shows after your first few replies: the share of drafts you send with light edits or none.</p>
      ) : (
        <>
          <p className="mt-1 flex items-baseline gap-2"><span className="text-[28px] font-bold leading-8 tracking-[-0.03em] text-ink tabular-nums">{match}%</span><span className="text-[12.5px] text-ink-3">sent with light edits</span></p>
          {delta !== null && delta !== 0 && <p className="mt-0.5 flex items-center gap-1 text-[12.5px] text-ink-2">{delta > 0 ? <TrendingUp aria-hidden size={13} /> : <TrendingDown aria-hidden size={13} />}{delta > 0 ? "+" : "−"}{Math.abs(delta)} pts in {weeks.length} weeks</p>}
          {kinds.length > 1 && (
            <ul className="mt-3 flex flex-col gap-1.5 border-t border-hairline pt-3">
              {kinds.map((row) => (
                <li key={row.label} className="grid grid-cols-[minmax(0,1fr)_72px_34px] items-center gap-2 text-[12.5px]">
                  <span className="truncate text-ink-2">{labelText(row.label as ClassificationLabel)}</span>
                  <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-inset"><span className="block h-full rounded-full bg-ink" style={{ width: `${row.voiceMatchPct}%` }} /></span>
                  <span className="text-right tabular-nums text-ink">{row.voiceMatchPct}%</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[12px] leading-4 text-ink-3">{studio.metrics.sentCount} sent{studio.metrics.sentAsIsPct !== null ? ` · ${studio.metrics.sentAsIsPct}% as written` : ""}{learnedAt && now ? ` · learned ${agoText(learnedAt, now, locale, timezone)}` : ""}. A habit, not a grade for one draft.</p>
        </>
      )}
    </section>
  );
}

/** Try a reply (Workbench, middle): a real message, the reply Docky would write, and the numbered facts it used. */
function TryIt({ studio, onOpen }: { studio: VoiceStudio; onOpen: (pane: StudioPane) => void }) {
  const { threads, timezone, money } = useApp();
  const now = useMinuteClock();
  const aboutYou = useFeature("creatorKnowledge");
  const locale = money.locale ?? "en-IN";
  const recent: TryMessage[] = useMemo(() => (threads)
    .filter((thread) => (thread.igAccountId ?? studio.igAccountId) === studio.igAccountId && !thread.previewOutbound && thread.preview.trim() && thread.topLabel && thread.topLabel !== "spam" && thread.routedTo !== "review_queue")
    // A message the creator answers themselves shows only their holding line, so it's never the one picked first.
    // Messages Docky has already drafted for come first (the preview then reads against a real draft), then any still waiting.
    .sort((a, b) => Number(a.nextStep === "answer_yourself") - Number(b.nextStep === "answer_yourself") || Number(b.draftReady && b.unreplied) - Number(a.draftReady && a.unreplied) || Number(b.unreplied) - Number(a.unreplied) || b.lastMessageAt - a.lastMessageAt)
    .slice(0, 6)
    .map((thread) => ({
      id: thread.id, name: thread.participant.name?.trim() || `@${thread.handle}`, handle: thread.handle, avatar: thread.participant.avatarUrl, text: thread.preview,
      label: TRY_LABELS.includes(thread.topLabel!) ? thread.topLabel! : "other_commerce",
      when: now ? agoText(thread.lastMessageAt, now, locale, timezone) : null,
    })), [threads, studio.igAccountId, now, locale, timezone]);
  const samples: TryMessage[] = EXAMPLES.map((item) => ({ id: `sample:${item.id}`, name: item.title, handle: null, text: item.text, label: item.label, when: null }));
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [own, setOwn] = useState("");
  const [ownLabel, setOwnLabel] = useState<ClassificationLabel>("brand_deal");
  const typing = pickedId === "own";
  const picked = typing ? { id: "own", name: "Your own message", handle: null, text: own, label: ownLabel, when: null } : [...recent, ...samples].find((item) => item.id === pickedId) ?? recent[0] ?? samples[0]!;
  const [chips, setChips] = useState<DraftChip[]>([]);
  const [instruction, setInstruction] = useState("");
  const [result, setResult] = useState<({ for: string } & VoicePreviewResponse) | null>(null);
  // The fact whose number is lit (blue) in the draft and the list, and the one under the pointer (ink).
  const [lit, setLit] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const write = async (nextChips = chips, steer?: string) => {
    if (!picked.text.trim()) { setError("Type a message to reply to."); return; }
    setBusy(true);
    setError(null);
    try {
      const reply = await appStore.previewVoice({ igAccountId: studio.igAccountId, inboundText: picked.text.trim(), label: picked.label, chips: nextChips, ...(steer ? { instruction: steer } : {}) });
      setResult({ for: picked.id + picked.text, ...reply });
      setLit(null);
    } catch (failure) {
      setError(errorMessage(failure, "Couldn't write a preview right now."));
    } finally {
      setBusy(false);
    }
  };
  const choose = (id: string) => { setPickedId(id); setResult(null); setChips([]); setError(null); };
  const shown = result && result.for === picked.id + picked.text ? result : null;
  // Steering chips change this preview only: pressing one writes it again at once.
  const steer = (chip: DraftChip) => {
    const next = chips.includes(chip) ? chips.filter((item) => item !== chip) : [...chips, chip];
    setChips(next);
    if (shown) void write(next);
  };

  const facts = shown ? usedFacts(shown, aboutYou) : [];
  const heldBack = facts.filter((fact) => fact.held).length;
  // A number in the draft lights its row, and shows it when the list runs past the screen.
  const point = (key: string) => {
    setLit((current) => (current === key ? null : key));
    list.current?.querySelector(`[data-fact="${CSS.escape(key)}"]`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <section aria-labelledby="try-title" className="overflow-hidden rounded-card bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hairline px-4 py-3.5 md:px-5">
        <h2 id="try-title" className="text-[15px] font-[650] text-ink">Try a reply</h2>
        <span className="text-[12.5px] text-ink-3">Nothing is saved or sent</span>
      </div>
      <div className="p-4 md:p-5">
        <Menu
          label="Message to try"
          align="start"
          header={recent.length ? "From your inbox" : undefined}
          items={[
            ...recent.map((item) => ({ label: item.name, leading: <Avatar handle={item.handle ?? item.name} name={item.name} src={item.avatar} size={24} />, note: item.when ?? undefined, checked: picked.id === item.id, onSelect: () => choose(item.id) })),
            ...samples.map((item, index) => ({ label: item.name, icon: MessageSquareQuote, checked: picked.id === item.id, onSelect: () => choose(item.id) })),
            { label: "Type a message…", icon: Pencil, checked: typing, onSelect: () => choose("own") },
          ]}
          trigger={(props) => (
            <button {...props} type="button" className="dd-press flex w-full items-center gap-3 rounded-xl bg-surface px-3 py-2.5 text-left shadow-[inset_0_0_0_1px_var(--dd-border),var(--dd-shadow-control)] hover:bg-inset">
              {picked.handle ? <Avatar handle={picked.handle} name={picked.name} src={"avatar" in picked ? picked.avatar : null} size={32} /> : <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-inset text-ink-2">{typing ? <Pencil size={15} /> : <MessageSquareQuote size={15} />}</span>}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-ink">{picked.name}</span>
                <span className="block truncate text-[12.5px] text-ink-3">{typing ? "Paste or type what a brand or follower might send" : picked.text}</span>
              </span>
              <span className="shrink-0 text-[12.5px] text-ink-3 max-sm:hidden">{labelText(picked.label)}{picked.when ? ` · ${picked.when}` : ""}</span>
              <ChevronDown aria-hidden size={16} className="shrink-0 text-ink-3" />
            </button>
          )}
        />
        {typing ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
            <TextArea label="Their message" value={own} rows={2} className="[&_textarea]:min-h-[72px]" onChange={(event) => { setOwn(event.target.value); setResult(null); }} />
            <Select label="It's about" value={ownLabel} onChange={(event) => { setOwnLabel(event.target.value as ClassificationLabel); setResult(null); }}>
              {TRY_LABELS.map((item) => <option key={item} value={item}>{labelText(item)}</option>)}
            </Select>
          </div>
        ) : (
          <div className="mt-4 flex items-end gap-2">
            {picked.handle ? <Avatar handle={picked.handle} name={picked.name} src={"avatar" in picked ? picked.avatar : null} size={28} /> : <span aria-hidden className="w-7" />}
            <p className="dd-bubble-in max-w-[85%] whitespace-pre-wrap break-words px-4 py-2.5 text-message text-ink">{picked.text}</p>
          </div>
        )}

        {shown ? (
          <div className="dd-rise mt-4" aria-live="polite">
            <p className="mb-1.5 flex items-center justify-end gap-1.5 text-[12px] text-ink-3"><Docky mood="happy" size={18} still />Docky&apos;s draft · {labelText(picked.label)} · {shown.body.trim().split(/\s+/).length} words</p>
            <p className="whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-message text-ink shadow-[inset_0_0_0_1.5px_var(--dd-ink)]"><NumberedDraft body={shown.body} facts={facts} lit={lit} over={over} onPoint={point} onOver={setOver} /></p>
            <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Change this preview">
              {TRY_CHIPS.map((chip) => <Chip key={chip} pressed={chips.includes(chip)} disabled={busy} onClick={() => steer(chip)}>{chipText(chip)}</Chip>)}
            </div>
            <form className="mt-2 flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); if (instruction.trim()) void write(chips, instruction.trim()); }}>
              <TextField label="Tell Docky what to change" hideLabel placeholder="Tell Docky what to change…" value={instruction} onChange={(event) => setInstruction(event.target.value)} className="flex-1" />
              <Button type="submit" variant="secondary" size="sm" disabled={!instruction.trim() || busy}>Rewrite</Button>
            </form>
            <div className="mt-2 flex flex-wrap items-center justify-end gap-3">
              {shown.context.leftToYou ? <Tag>Left to you: {shown.context.leftToYou.label}</Tag> : null}
              {studio.speaking.status === "ready" && <ListenButton text={shown.body} igAccountId={studio.igAccountId} />}
            </div>
          </div>
        ) : (
          <Button variant="primary" className="mt-4" icon={AudioLines} loading={busy} loadingLabel="Writing…" onClick={() => void write()}>Write a reply in my voice</Button>
        )}
        {error && <p role="alert" className="mt-3 text-caption text-danger">{error}</p>}
      </div>

      {shown && (
        <div className="border-t border-hairline">
          <div className="flex items-baseline justify-between gap-3 px-4 pb-1 pt-3.5 md:px-5">
            <h3 className="text-[13.5px] font-semibold text-ink">What Docky used</h3>
            {!shown.context.leftToYou && <span className="text-[12.5px] text-ink-3">{facts.filter((fact) => fact.kind !== "missing").length} {pluralize(facts.filter((fact) => fact.kind !== "missing").length, "fact")}{heldBack ? ` · ${heldBack} held back` : ""} · {facts.filter((fact) => fact.kind === "missing").length} missing</span>}
          </div>
          {shown.context.leftToYou ? <p className="px-4 pb-4 text-[13px] text-ink-3 md:px-5">Only your holding line: you answer {shown.context.leftToYou.label.toLowerCase()} yourself. <button type="button" onClick={() => onOpen("leave")} className="font-semibold text-ink-2 underline underline-offset-4 hover:text-ink">Open Leave to me</button></p> : facts.length === 0 ? <p className="px-4 pb-4 text-[13px] text-ink-3 md:px-5">Only your writing style: no rules, offers or facts were needed for this one.</p> : (
            <ol ref={list} className="pb-1">
              {facts.map((fact) => {
                const go = fact.pane ? () => { setLit(fact.key); onOpen(fact.pane!); } : undefined;
                const inner = (
                  <>
                    {/* Only facts whose words are in the draft have a number; the rest shaped the whole reply. */}
                    {fact.number
                      ? <span aria-hidden className={cx("flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-[11.5px] font-bold tabular-nums", markLook(fact, lit === fact.key, over === fact.key))}>{fact.number}</span>
                      : <span aria-hidden className={cx("flex h-[22px] w-[22px] shrink-0 items-center justify-center", fact.kind === "missing" ? "text-waiting" : "text-ink-3")}>{fact.kind === "missing" ? <CircleAlert size={15} /> : <AlignLeft size={14} />}</span>}
                    <span className="w-24 shrink-0 text-[12.5px] text-ink-3 max-sm:hidden">{fact.label}</span>
                    <span className="min-w-0 flex-1">
                      <span className={cx("block text-[13.5px] leading-5", fact.kind === "missing" ? "font-semibold text-waiting" : "text-ink")}>{fact.text}</span>
                      <span className="block text-[12.5px] leading-[17px] text-ink-3">{fact.sub}</span>
                    </span>
                    {(go || fact.href) && <ChevronRight aria-hidden size={15} className="shrink-0 text-ink-3" />}
                  </>
                );
                const cls = cx("flex w-full items-center gap-3 border-t border-hairline px-4 py-2.5 text-left md:px-5", lit === fact.key && "bg-info-tint");
                return <li key={fact.key} data-fact={fact.key} onPointerEnter={() => setOver(fact.key)} onPointerLeave={() => setOver(null)}>{fact.href ? <Link href={fact.href} className={cx(cls, "dd-press hover:bg-inset")}>{inner}</Link> : go ? <button type="button" onClick={go} className={cx(cls, "dd-press hover:bg-inset")}>{inner}</button> : <div className={cls}>{inner}</div>}</li>;
              })}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}

interface UsedFact { key: string; kind: "greeting" | "signoff" | "rule" | "offer" | "rate_card" | "examples" | "knowledge" | "lesson" | "missing"; label: string; text: string; sub: string; mark?: DraftMark; number?: number; held?: boolean; pane?: StudioPane; href?: string }

/**
 * What Docky used, for "What Docky used": first the facts whose words are in the draft, numbered as a reader meets
 * them there, then what shaped the whole reply (past replies, lessons, a length rule), without a number.
 */
function usedFacts({ body, context, marks = [] }: VoicePreviewResponse, aboutYou: boolean): UsedFact[] {
  const markOf = (kind: DraftMark["kind"], ref: string | null) => marks.find((mark) => mark.kind === kind && mark.ref === ref);
  const spoken = marks.filter((mark) => mark.kind === "greeting" || mark.kind === "signoff" || mark.kind === "rate_card");
  const facts: UsedFact[] = [
    ...spoken.map((mark): UsedFact => mark.kind === "rate_card"
      ? { key: "rate_card", kind: "rate_card", label: "Rate card", text: "Your rate card link", sub: "From Offers and rate card", href: "/offers", mark }
      : { key: mark.kind, kind: mark.kind as "greeting" | "signoff", label: mark.kind === "greeting" ? "Greeting" : "Sign-off", text: `${mark.kind === "greeting" ? "Opens with" : "Signs"} “${mark.ref ?? body.slice(mark.start, mark.end)}”`, sub: "How you write", pane: "how", mark }),
    ...context.rules.map((rule): UsedFact => {
      const mark = markOf("rule", rule.id);
      const holds = holdsPriceBack(rule.text);
      return { key: `rule:${rule.id}`, kind: "rule", label: "Rule", text: rule.text, sub: holds && mark ? "Held the price back in this reply" : mark ? "A rule drafts always follow" : "Shaped the whole reply", pane: "rules", mark };
    }),
    ...context.offers.map((offer): UsedFact => {
      const mark = markOf("offer", offer.id);
      return { key: `offer:${offer.id}`, kind: "offer", label: "Offer", text: offer.name, sub: mark?.held ? "Price held back by your rule" : mark ? "From Offers" : "Read for this reply, not quoted", href: "/offers", mark, held: mark?.held };
    }),
    ...(context.knowledge ?? []).map((item): UsedFact => {
      const mark = markOf("knowledge", item);
      return { key: `knowledge:${item}`, kind: "knowledge", label: "About you", text: item, sub: mark ? "Your own answer" : "Your own answer, read for this reply", mark, ...(aboutYou ? { href: "/about-you" } : {}) };
    }),
    ...(context.exemplars.length ? [{ key: "examples", kind: "examples" as const, label: "How you write", text: `${context.exemplars.length} of your replies`, sub: "Docky matched their tone and length", pane: "samples" as const }] : []),
    ...context.lessons.map((lesson, index): UsedFact => ({ key: `lesson:${index}`, kind: "lesson", label: "Learned", text: lesson, sub: "From your edits · shaped the whole reply", pane: "noticed" })),
    ...context.missingFacts.filter((fact) => !/^\s*check\b/i.test(fact)).map((fact): UsedFact => ({ key: `missing:${fact}`, kind: "missing", label: "Missing", text: fact.charAt(0).toUpperCase() + fact.slice(1), sub: "Docky left a gap for this: add it to Offers or About you", mark: markOf("missing", fact), href: aboutYou && !/\b(price|fee|rate|cost)\b/i.test(fact) ? "/about-you" : "/offers" })),
  ];
  const numbered = facts.filter((fact) => fact.mark).sort((a, b) => marks.indexOf(a.mark!) - marks.indexOf(b.mark!)).map((fact, index) => ({ ...fact, number: index + 1 }));
  const rest = facts.filter((fact) => !fact.mark);
  return [...numbered, ...rest.filter((fact) => fact.kind === "missing"), ...rest.filter((fact) => fact.kind !== "missing")];
}

/** A number's look (Workbench, note 2): grey for used, ink under the pointer, blue when opened, outlined when held back, amber when missing. */
function markLook(fact: Pick<UsedFact, "kind" | "held">, lit: boolean, over: boolean): string {
  if (lit) return "bg-info text-surface";
  if (over) return "bg-primary text-on-primary";
  if (fact.kind === "missing") return "bg-waiting-tint text-waiting";
  return fact.held ? "text-ink shadow-[inset_0_0_0_1.5px_var(--dd-ink)]" : "bg-inset text-ink-2";
}

/** The draft with each fact's number after the words that came from it. The numbers aren't part of the text: selecting and copying skips them. */
function NumberedDraft({ body, facts, lit, over, onPoint, onOver }: { body: string; facts: readonly UsedFact[]; lit: string | null; over: string | null; onPoint: (key: string) => void; onOver: (key: string | null) => void }) {
  const numbered = facts.filter((fact) => fact.mark);
  const cuts = [...new Set(numbered.map((fact) => fact.mark!.end))].sort((a, b) => a - b);
  return (
    <>
      {cuts.map((end, index) => (
        <Fragment key={end}>
          {body.slice(cuts[index - 1] ?? 0, end)}
          <span className="select-none whitespace-nowrap">
            {numbered.filter((fact) => fact.mark!.end === end).map((fact) => (
              <button
                key={fact.key}
                type="button"
                aria-pressed={lit === fact.key}
                aria-label={`Fact ${fact.number}, ${fact.label}: ${fact.text}${fact.held ? ", held back" : ""}`}
                onClick={() => onPoint(fact.key)}
                onPointerEnter={() => onOver(fact.key)}
                onPointerLeave={() => onOver(null)}
                className={cx("dd-press mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 align-[1px] text-[11px] font-bold leading-none tabular-nums", markLook(fact, lit === fact.key, over === fact.key))}
              >
                {fact.number}
              </button>
            ))}
          </span>
        </Fragment>
      ))}
      {body.slice(cuts.at(-1) ?? 0)}
    </>
  );
}

/* ── How you write ────────────────────────────────────────────────────── */

const LENGTH_TEXT = { short: "Short", medium: "Medium", long: "Long" } as const;
const EMOJI_TEXT = { none: "None", light: "A few", heavy: "Lots" } as const;

function HowYouWrite({ studio }: { studio: VoiceStudio }) {
  const measured = studio.measured.filter((item) => item.samples > 0);
  const [scope, setScope] = useState<VoiceRuleScope>("all");
  const [editing, setEditing] = useState(false);
  const current: MeasuredStyle | undefined = measured.find((item) => item.scope === scope) ?? measured[0];
  const style = studio.styleCard ? { ...studio.styleCard, ...studio.overrides } : null;
  const overridden = (key: keyof StyleCard) => studio.overrides[key] !== undefined;

  return (
    <Group id="how" title="How you write" action={style ? <Button variant="ghost" size="sm" icon={Pencil} onClick={() => setEditing(true)}>Adjust</Button> : undefined} bare>
      {current ? (
        <div className="p-4 md:p-5">
          {measured.length > 1 && (
            <div className="-mx-1 mb-4 flex flex-wrap gap-2 px-1 pb-1" role="group" aria-label="Measured for">
              {measured.map((item) => <Chip key={item.scope} pressed={item.scope === current.scope} onClick={() => setScope(item.scope)}>{scopeText(item.scope)}</Chip>)}
            </div>
          )}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Measure label="Words per reply" value={String(current.avgWords)} meter={Math.min(1, current.avgWords / 60)} />
            <Measure label="Replies with emoji" value={`${Math.round(current.emojiRate * 100)}%`} meter={current.emojiRate} />
            <Measure label="Hindi words mixed in" value={`${Math.round(current.hinglishIndex * 100)}%`} meter={Math.min(1, current.hinglishIndex * 3)} />
            <Measure label="Replies measured" value={String(current.samples)} />
          </dl>
          {(current.topOpeners.length > 0 || current.topSignoffs.length > 0) && (
            <div className="mt-4 flex flex-col gap-2 text-[14px]">
              {current.topOpeners.length > 0 && <p className="flex flex-wrap items-center gap-1.5 text-ink-2">You open with {current.topOpeners.map((opener) => <span key={opener} className="rounded-full bg-inset px-2.5 py-0.5 font-semibold text-ink">{opener}</span>)}</p>}
              {current.topSignoffs.length > 0 && <p className="flex flex-wrap items-center gap-1.5 text-ink-2">You sign off with {current.topSignoffs.map((signoff) => <span key={signoff} className="rounded-full bg-inset px-2.5 py-0.5 font-semibold text-ink">{signoff}</span>)}</p>}
            </div>
          )}
        </div>
      ) : (
        <p className="px-5 py-6 text-body text-ink-2">DealDock measures your style once you&apos;ve sent a few replies from @{studio.handle}.</p>
      )}

      {style && (
        <dl className="divide-y divide-hairline border-t border-hairline">
          <StyleRow label="Greeting" value={style.greeting || "—"} mine={overridden("greeting")} />
          <StyleRow label="Tone" value={style.tone} mine={overridden("tone")} />
          <StyleRow label="Length" value={LENGTH_TEXT[style.sentenceLength]} mine={overridden("sentenceLength")} />
          <StyleRow label="Emoji" value={EMOJI_TEXT[style.emojiUsage]} mine={overridden("emojiUsage")} />
          <StyleRow label="Sign-off" value={style.signoff || "None"} mine={overridden("signoff")} />
          <StyleRow label="Language" value={style.codeSwitching} mine={overridden("codeSwitching")} />
          {style.characteristicPhrases.length > 0 && <StyleRow label="Says" value={style.characteristicPhrases.map((phrase) => `“${phrase}”`).join(", ")} mine={overridden("characteristicPhrases")} />}
          {(style.avoidPhrases?.length ?? 0) > 0 && <StyleRow label="Never says" value={style.avoidPhrases!.map((phrase) => `“${phrase}”`).join(", ")} mine={overridden("avoidPhrases")} />}
        </dl>
      )}
      {style && studio.styleCard && <StyleSheet open={editing} onClose={() => setEditing(false)} studio={studio} learned={studio.styleCard} />}
    </Group>
  );
}

function Measure({ label, value, meter }: { label: string; value: string; meter?: number }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-caption text-ink-3">{label}</dt>
      <dd className="mt-0.5 text-[22px] font-semibold leading-7 tracking-[-0.02em] text-ink tabular-nums">{value}</dd>
      {meter !== undefined && (
        <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-inset">
          <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(4, Math.round(meter * 100))}%` }} />
        </span>
      )}
    </div>
  );
}

function StyleRow({ label, value, mine }: { label: string; value: string; mine: boolean }) {
  return (
    <div className="flex items-baseline gap-3 px-4 py-3 md:px-5">
      <dt className="w-24 shrink-0 text-caption font-semibold text-ink-3">{label}</dt>
      <dd className="min-w-0 flex-1 text-[15px] leading-5 text-ink">{value}</dd>
      {mine && <Tag tone="money" className="h-5 px-2">Set by you</Tag>}
    </div>
  );
}

const splitPhrases = (value: string) => value.split(",").map((phrase) => phrase.trim().replace(/^["“]|["”]$/g, "")).filter(Boolean);

function StyleSheet({ open, onClose, studio, learned }: { open: boolean; onClose: () => void; studio: VoiceStudio; learned: StyleCard }) {
  const effective = { ...learned, ...studio.overrides };
  const initial = useMemo(() => ({
    greeting: effective.greeting,
    tone: effective.tone,
    signoff: effective.signoff,
    codeSwitching: effective.codeSwitching,
    sentenceLength: effective.sentenceLength,
    emojiUsage: effective.emojiUsage,
    says: effective.characteristicPhrases.join(", "),
    avoid: (effective.avoidPhrases ?? []).join(", "),
    // Reset when the sheet opens; the studio may have changed since.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [open]);
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => setForm(initial), [initial]);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const field = <K extends keyof typeof form>(key: K) => (value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));

  const save = async (reset = false) => {
    setBusy(true);
    try {
      const next: Partial<StyleCard> = {};
      if (!reset) {
        const says = splitPhrases(form.says);
        const avoid = splitPhrases(form.avoid);
        if (form.greeting.trim() !== learned.greeting) next.greeting = form.greeting.trim();
        if (form.tone.trim() !== learned.tone) next.tone = form.tone.trim();
        if (form.signoff.trim() !== learned.signoff) next.signoff = form.signoff.trim();
        if (form.codeSwitching.trim() !== learned.codeSwitching) next.codeSwitching = form.codeSwitching.trim();
        if (form.sentenceLength !== learned.sentenceLength) next.sentenceLength = form.sentenceLength;
        if (form.emojiUsage !== learned.emojiUsage) next.emojiUsage = form.emojiUsage;
        if (says.join("|") !== learned.characteristicPhrases.join("|")) next.characteristicPhrases = says;
        if (avoid.join("|") !== (learned.avoidPhrases ?? []).join("|")) next.avoidPhrases = avoid;
      }
      await appStore.setStyleOverrides(next, studio.igAccountId);
      toast(reset ? "Back to what DealDock learned." : "Style saved. The next draft uses it.", { tone: "success" });
      onClose();
    } catch (failure) {
      toast(errorMessage(failure, "Couldn't save your style. Try again."), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Adjust your style"
      description="What you set here wins over what DealDock learned."
      dirty={dirty && !busy}
      footer={
        <>
          {Object.keys(studio.overrides).length > 0 && <Button variant="ghost" onClick={() => void save(true)} disabled={busy} className="mr-auto">Reset to learned</Button>}
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={() => void save()} loading={busy} loadingLabel="Saving…">Save</Button>
        </>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Greeting" value={form.greeting} maxLength={40} onChange={(event) => field("greeting")(event.target.value)} />
          <TextField label="Sign-off" value={form.signoff} maxLength={40} onChange={(event) => field("signoff")(event.target.value)} helper="Leave empty for none." />
        </div>
        <TextField label="Tone" value={form.tone} maxLength={80} onChange={(event) => field("tone")(event.target.value)} />
        <div className="flex flex-col gap-1.5">
          <span className="text-label text-ink">Reply length</span>
          <Segmented label="Reply length" value={form.sentenceLength} onChange={field("sentenceLength")} options={(["short", "medium", "long"] as const).map((value) => ({ value, label: LENGTH_TEXT[value] }))} className="self-start" />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-label text-ink">Emoji</span>
          <Segmented label="Emoji" value={form.emojiUsage} onChange={field("emojiUsage")} options={(["none", "light", "heavy"] as const).map((value) => ({ value, label: EMOJI_TEXT[value] }))} className="self-start" />
        </div>
        <TextField label="Language" value={form.codeSwitching} maxLength={80} onChange={(event) => field("codeSwitching")(event.target.value)} helper="For example: Hinglish with followers, English with brands." />
        <TextField label="Phrases you use" value={form.says} onChange={(event) => field("says")(event.target.value)} helper="Separate with commas." />
        <TextField label="Phrases you never use" value={form.avoid} onChange={(event) => field("avoid")(event.target.value)} helper="Separate with commas." />
      </form>
    </Sheet>
  );
}

/* ── Speaking voice ───────────────────────────────────────────────────── */

const TEST_PHRASE = "Heyy! Thanks for the message. Sending the details now, let me know if you have any questions.";

/** A pending voice becomes ready server-side: check at 4, 8, then every 16 s while the page is visible, for about 3 minutes. */
const TRAINING_POLL = { delays: [4_000, 8_000, 16_000], maxMs: 180_000 } as const;

function SpeakingVoice({ studio }: { studio: VoiceStudio }) {
  const speaking = studio.speaking;
  const { money } = useApp();
  // Indian rules: synthetic audio must open with a spoken disclosure, so it can't be switched off there.
  const disclosureRequired = voiceDisclosureRequired(money.currency);
  // Recording is the account's own person's alone (studio.canConsent); they or the owner ("manage_voice") may delete or change the disclosure. Hidden until /me answers.
  const ownerCan = useCan("manage_voice");
  const canManage = studio.canConsent || ownerCan;
  const [recording, setRecording] = useState(false);
  const [phrase, setPhrase] = useState(TEST_PHRASE);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const gaveUp = usePoll(async () => {
    await appStore.loadVoice(studio.igAccountId);
    return false;
  }, { ...TRAINING_POLL, enabled: speaking.status === "pending" });

  const remove = async () => {
    setDeleting(true);
    try {
      await appStore.deleteSpeakingVoice(studio.igAccountId);
      toast("Speaking voice deleted, with its recordings.", { tone: "success" });
      setConfirmDelete(false);
    } catch (failure) {
      toast(errorMessage(failure, "Couldn't delete the voice. Try again."), { tone: "error" });
    } finally {
      setDeleting(false);
    }
  };
  const setDisclosure = (enabled: boolean) => toastAction(() => appStore.setSpeakingDisclosure(enabled, studio.igAccountId), { fallback: "Couldn't save that setting." });

  const canRecord = studio.speechAvailable && studio.canConsent;
  const status = speaking.status;

  return (
    <Group id="speaking" title="Speaking voice" action={status === "ready" ? <Tag tone="money" icon={<Check aria-hidden size={13} />}>Ready</Tag> : status === "pending" ? <Tag tone="info">Creating…</Tag> : undefined}>
      <div className="p-4 md:p-5">
        {!studio.speechAvailable ? (
          <p className="text-body text-ink-2">Voice notes in your voice aren&apos;t switched on for this workspace yet. Once they are, you can record your voice here in about a minute.</p>
        ) : status === "ready" ? (
          <div className="flex flex-col gap-4">
            <p className="text-body text-ink-2">Approved replies can go out as voice notes that sound like you. You choose per reply; text stays the default.</p>
            <TextArea label="Hear it say" value={phrase} rows={2} maxLength={VOICE_CLIP_LIMITS.previewMaxChars} className="[&_textarea]:min-h-[72px]" onChange={(event) => setPhrase(event.target.value)} />
            <ListenButton text={phrase} igAccountId={studio.igAccountId} label="Play in my voice" />
            <Switch
              checked={disclosureRequired || speaking.disclosureEnabled}
              onChange={(value) => void setDisclosure(value)}
              disabled={disclosureRequired || canManage !== true}
              label="AI disclosure"
              description={disclosureRequired ? "Required in India: each voice note starts by saying it's AI-generated." : "Start each voice note by saying it's AI-generated."}
            />
          </div>
        ) : status === "pending" ? (
          <div className="flex items-center gap-4">
            <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-info-tint text-info"><AudioLines aria-hidden size={22} className="animate-pulse motion-reduce:animate-none" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-body text-ink-2">
                {gaveUp
                  ? "This is taking longer than usual. It keeps going on our side, so check back in a few minutes."
                  : <>Creating your speaking voice from {speaking.sampleSeconds} seconds of recordings. This usually takes a minute.</>}
              </p>
              {gaveUp && <Button variant="ghost" size="sm" icon={RefreshCw} className="-ml-3 mt-1" onClick={() => void appStore.loadVoice(studio.igAccountId)}>Check again</Button>}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-tint text-brand"><Mic aria-hidden size={22} /></span>
              <p className="text-body text-ink-2">
                {status === "failed"
                  ? <>That recording didn&apos;t work{speaking.lastError ? ` (${speaking.lastError})` : ""}. Record it again in a quiet room.</>
                  : "Reply with voice notes that sound like you. Record three short reads, about a minute in total."}
              </p>
            </div>
            {canRecord
              ? <Button variant="primary" icon={Mic} className="self-start" onClick={() => setRecording(true)}>{status === "failed" ? "Record again" : "Record my voice"}</Button>
              : <p className="text-caption text-ink-3">Only @{studio.handle} can record their own voice, signed in as themselves.</p>}
          </div>
        )}
      </div>

      {(status === "ready" || status === "pending" || status === "failed") && canManage === true && (
        <div className="flex flex-wrap gap-2 border-t border-hairline px-4 py-3 md:px-5">
          {status === "ready" && studio.canConsent && <Button variant="ghost" size="sm" icon={Mic} onClick={() => setRecording(true)}>Record again</Button>}
          <Button variant="danger-ghost" size="sm" icon={Trash2} onClick={() => setConfirmDelete(true)}>Delete voice</Button>
        </div>
      )}

      <VoiceRecorderSheet open={recording} onClose={() => setRecording(false)} handle={studio.handle} igAccountId={studio.igAccountId} />
      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete your speaking voice?" confirmLabel="Delete voice" destructive busy={deleting} busyLabel="Deleting…" onConfirm={() => void remove()}>
        Voice notes stop right away. Your recordings are deleted, and so is the copy held by the voice provider. Replies you already sent stay in Instagram.
      </ConfirmDialog>
    </Group>
  );
}

/* ── Samples ──────────────────────────────────────────────────────────── */

function sampleOrigin(sample: VoiceSampleDto): string {
  if (sample.origin === "native") return "You wrote this";
  if (sample.weight >= 0.8) return "DealDock draft, lightly edited";
  return "DealDock draft you reworked";
}

/** A style rebuild lands from the worker: check at 5, 10, then every 20 s while the page is visible, for about 5 minutes. */
const REBUILD_POLL = { delays: [5_000, 10_000, 20_000], maxMs: 300_000 } as const;

function Samples({ studio }: { studio: VoiceStudio }) {
  const { money, timezone } = useApp();
  // Rebuilding resets what was learned: only seats that manage settings see it.
  const canRebuild = useCan("manage_settings") === true;
  const [all, setAll] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmRebuild, setConfirmRebuild] = useState(false);
  const [starting, setStarting] = useState(false);
  const locale = money.locale ?? "en-IN";
  const included = studio.samples.filter((sample) => !sample.excluded).length;
  const shown = all ? studio.samples : studio.samples.slice(0, 4);
  const rebuilding = Boolean(studio.rebuildingSince);

  const gaveUp = usePoll(async () => {
    await appStore.loadVoice(studio.igAccountId);
    return false;
  }, { ...REBUILD_POLL, enabled: rebuilding });

  const rebuild = async () => {
    setStarting(true);
    try {
      await appStore.rebuildVoice(studio.igAccountId);
      setConfirmRebuild(false);
    } catch (failure) {
      toast(errorMessage(failure, "Couldn't start the rebuild. Try again."), { tone: "error" });
    } finally {
      setStarting(false);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      await appStore.refreshVoice(studio.igAccountId);
      toast(`Voice refreshed from ${included} ${pluralize(included, "reply", "replies")}.`, { tone: "success" });
    } catch (failure) {
      toast(errorMessage(failure, "Couldn't refresh right now. Try again."), { tone: "error" });
    } finally {
      setRefreshing(false);
    }
  };
  const toggle = (sample: VoiceSampleDto, use: boolean) => toastAction(() => appStore.setSampleExcluded(sample.messageId, !use, studio.igAccountId), { fallback: "Couldn't change that reply." });

  return (
    <Group id="samples" title="Replies it learns from" action={<Button variant="ghost" size="sm" icon={RefreshCw} loading={refreshing} loadingLabel="Refreshing…" onClick={() => void refresh()}>Refresh</Button>}>
      {studio.samples.length === 0 ? (
        <p className="px-5 py-6 text-body text-ink-2">No sent replies yet. DealDock learns from replies you send from @{studio.handle}.</p>
      ) : (
        <>
          <p className="px-4 pt-3 text-caption text-ink-3 md:px-5">Using {included} of {studio.samples.length}. Leave out anything that isn&apos;t how you normally write.</p>
          <ul className="divide-y divide-hairline">
            {shown.map((sample) => (
              <li key={sample.messageId} className="flex items-start gap-3 px-4 py-3 md:px-5">
                <div className="min-w-0 flex-1">
                  <p className={cx("line-clamp-2 text-[15px] leading-5", sample.excluded ? "text-ink-3 line-through decoration-ink-3/50" : "text-ink")}>{sample.text}</p>
                  <p className="mt-1 text-caption text-ink-3">{formatDate(sample.sentAt, locale, timezone, { day: "numeric", month: "short" })} · {sampleOrigin(sample)}</p>
                </div>
                <Switch checked={!sample.excluded} onChange={(use) => void toggle(sample, use)} label={<span className="sr-only">Learn from this reply</span>} className="shrink-0 gap-0" />
              </li>
            ))}
          </ul>
          {studio.samples.length > 4 && (
            <button type="button" onClick={() => setAll((value) => !value)} className="w-full border-t border-hairline px-4 py-3 text-label font-semibold text-brand hover:bg-inset">
              {all ? "Show fewer" : `Show all ${studio.samples.length} replies`}
            </button>
          )}
        </>
      )}
      {rebuilding ? (
        <div role="status" className="flex items-center gap-3 border-t border-hairline px-4 py-3 md:px-5">
          <RefreshCw aria-hidden size={16} className="shrink-0 animate-spin text-ink-3 motion-reduce:animate-none" />
          <p className="min-w-0 flex-1 text-caption text-ink-2">
            {gaveUp
              ? "This is taking longer than usual. It keeps going on our side, so check back in a few minutes."
              : "Rebuilding your writing style from the replies you kept. Drafts use it within a few minutes."}
          </p>
        </div>
      ) : canRebuild && included < studio.samples.length && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-hairline px-4 py-3 md:px-5">
          <p className="min-w-0 flex-1 text-caption text-ink-3">What DealDock already learned from replies you left out stays until you rebuild.</p>
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => setConfirmRebuild(true)}>Rebuild style</Button>
        </div>
      )}
      <ConfirmDialog open={confirmRebuild} onClose={() => setConfirmRebuild(false)} title="Rebuild your writing style from the replies you kept?" confirmLabel="Rebuild" busy={starting} busyLabel="Starting…" onConfirm={() => void rebuild()}>
        DealDock clears what it learned and measures your style again from the {included} {pluralize(included, "reply", "replies")} you kept. Rules you added or pinned stay, and habits from your edits come back as you keep editing. Drafts use the rebuilt style within a few minutes.
      </ConfirmDialog>
    </Group>
  );
}

/* ── Learning controls ────────────────────────────────────────────────── */

function Learning({ studio }: { studio: VoiceStudio }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const pause = (paused: boolean) => toastAction(() => appStore.setLearningPaused(paused, studio.igAccountId), {
    success: paused ? "Learning paused. Drafts keep your current voice." : "Learning again from your edits.",
    fallback: "Couldn't change that.",
  });
  const turnOff = async () => {
    setBusy(true);
    try {
      await appStore.setVoiceConsent(studio.igAccountId, false);
      await appStore.loadVoice(studio.igAccountId);
      toast(`Voice learning is off for @${studio.handle}. What it learned was deleted.`, { tone: "success" });
      setConfirm(false);
    } catch (failure) {
      toast(errorMessage(failure, "Couldn't turn it off. Try again."), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Group id="learning" title="Learning" padded>
      <Switch checked={!studio.learningPaused} onChange={(on) => void pause(!on)} label="Learn from my edits" description="When off, drafts keep your current voice but stop picking up new habits." />
      <div className="mt-4 border-t border-hairline pt-4">
        <Button variant="danger-ghost" size="sm" className="-ml-3" onClick={() => setConfirm(true)}>Stop using my replies</Button>
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title={`Turn off voice learning for @${studio.handle}?`} confirmLabel="Turn off and delete" destructive busy={busy} busyLabel="Turning off…" onConfirm={() => void turnOff()}>
        DealDock deletes the rules and style it learned, plus any unsent drafts for this account. Drafting stays off until you give permission again. You can still sort conversations, record sales and reply in Instagram. Sent messages and your revenue aren&apos;t affected.
      </ConfirmDialog>
    </Group>
  );
}
