"use client";

import Link from "next/link";
import { useState, type ComponentType, type ReactNode } from "react";
import type { VoiceRuleDto, VoiceStudio } from "@dealdock/core";
import { AudioLines, BookOpen, Check, ChevronLeft, ChevronRight, CircleUser, Hand, ListChecks, MessageSquareQuote, Mic, PenLine, Tag as TagIcon, type LucideProps } from "lucide-react";
import { agoText, displayName } from "../../lib/format";
import { useMinuteClock, useShortcut } from "../../lib/keyboard";
import { errorMessage } from "../../lib/snapshot";
import { appStore, useApp, useFeature, useLeaveToMe, useOffers } from "../../lib/use-demo";
import { Docky } from "../docky";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { Avatar } from "../ui/sender";
import { toast } from "../ui/toast";

/** What the right pane can show instead of Docky's questions (Studio Workbench, 19 Dec): one job at a time. */
export type StudioPane = "how" | "rules" | "noticed" | "samples" | "speaking" | "learning" | "leave";
export const STUDIO_PANES: readonly StudioPane[] = ["how", "rules", "noticed", "samples", "speaking", "learning", "leave"];

/** Old links (/voice#learning, #samples, #rules…) open their part in the pane. */
export function paneFromHash(hash: string): StudioPane | null {
  const id = hash.replace(/^#/, "");
  const pane = (id === "leave-to-me" ? "leave" : id) as StudioPane;
  return STUDIO_PANES.includes(pane) ? pane : null;
}

/**
 * A message Docky couldn't fully answer from what it knows: its next step is "Set your price" or "Fill in the
 * details" (the draft left a gap). The list rows don't carry the draft, so the gap itself shows in the conversation.
 */
export interface AskedFact { threadId: string; handle: string; name: string; price: boolean; at: number }

export function askedFacts(threads: ReadonlyArray<{ id: string; igAccountId?: string | null; handle: string; participant: { name: string | null }; state: string; lastMessageAt: number; nextStep?: string | null }>, igAccountId: string): AskedFact[] {
  return threads
    .filter((thread) => (thread.igAccountId ?? igAccountId) === igAccountId && thread.state === "open" && (thread.nextStep === "set_price" || thread.nextStep === "fill_details"))
    .map((thread) => ({ threadId: thread.id, handle: thread.handle, name: displayName(thread.participant, thread.handle), price: thread.nextStep === "set_price", at: thread.lastMessageAt }))
    .sort((a, b) => b.at - a.at);
}

function NavRow({ icon: Icon, label, note, warn = false, active = false, onClick, href }: { icon: ComponentType<LucideProps>; label: string; note?: ReactNode; warn?: boolean; active?: boolean; onClick?: () => void; href?: string }) {
  const inner = (
    <>
      <Icon aria-hidden size={16} className={cx("shrink-0", active ? "text-ink" : "text-ink-3")} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {note != null && <span className={cx("shrink-0 text-[12.5px] tabular-nums", warn ? "font-semibold text-waiting" : "text-ink-3")}>{warn && <span aria-hidden className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-current align-middle" />}{note}</span>}
    </>
  );
  const cls = cx("dd-press flex min-h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-[14px]", active ? "bg-surface font-semibold text-ink shadow-[inset_0_0_0_1px_var(--dd-hairline),var(--dd-shadow-control)]" : "text-ink-2 hover:bg-surface hover:text-ink");
  return <li>{href ? <Link href={href} className={cls}>{inner}</Link> : <button type="button" aria-pressed={active} onClick={onClick} className={cls}>{inner}</button>}</li>;
}

function NavGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="px-2.5 pb-1 pt-4 text-[11px] font-bold uppercase tracking-[0.06em] text-ink-3">{title}</p>
      <ul className="flex flex-col gap-0.5">{children}</ul>
    </div>
  );
}

/** The left list: everything Docky knows, each with a count, opening its part in the pane (or its own Studio tab). */
export function KnowsList({ studio, pane, onPick, account }: { studio: VoiceStudio; pane: StudioPane | null; onPick: (pane: StudioPane) => void; account: string | null }) {
  const aboutYou = useFeature("creatorKnowledge");
  const leaveOn = useFeature("leaveToMe");
  const leave = useLeaveToMe(studio.igAccountId, leaveOn);
  const offers = useOffers();
  const mine = (offers.data ?? []).filter((offer) => !offer.igAccountId || offer.igAccountId === studio.igAccountId);
  const live = studio.rules.filter((rule) => rule.status === "pinned" || rule.status === "active").length;
  const candidates = studio.rules.filter((rule) => rule.status === "candidate").length;
  const used = studio.samples.filter((sample) => !sample.excluded).length;
  const traits = studio.styleCard ? Object.values(studio.styleCard).filter((value) => value !== null && value !== "" && !(Array.isArray(value) && value.length === 0)).length : 0;
  const settings = leave.data?.igAccountId === studio.igAccountId ? leave.data.settings : null;
  const leaveCount = settings ? Object.values(settings.topics).filter(Boolean).length + settings.custom.length : null;
  const speaking = studio.speaking.status === "ready" ? "Ready" : studio.speaking.status === "pending" ? "Creating…" : "Not set up";
  const q = account ? `?account=${encodeURIComponent(account)}` : "";
  return (
    <nav aria-label="What Docky knows" className="-mt-4">
      <NavGroup title="Your voice">
        <NavRow icon={PenLine} label="How you write" note={traits ? `${traits} traits` : undefined} active={pane === "how"} onClick={() => onPick("how")} />
        <NavRow icon={ListChecks} label="Rules" note={`${live} on`} active={pane === "rules"} onClick={() => onPick("rules")} />
        {candidates > 0 && <NavRow icon={MessageSquareQuote} label="From your edits" note={`${candidates} to confirm`} warn active={pane === "noticed"} onClick={() => onPick("noticed")} />}
        <NavRow icon={BookOpen} label="Learns from" note={`${used} ${used === 1 ? "reply" : "replies"}`} active={pane === "samples"} onClick={() => onPick("samples")} />
        {(studio.speechAvailable || studio.speaking.status === "ready" || studio.speaking.status === "pending") && <NavRow icon={Mic} label="Speaking voice" note={speaking} active={pane === "speaking"} onClick={() => onPick("speaking")} />}
        <NavRow icon={AudioLines} label="Learning" note={studio.learningPaused ? "Paused" : "On"} warn={studio.learningPaused} active={pane === "learning"} onClick={() => onPick("learning")} />
      </NavGroup>
      <NavGroup title="What you sell">
        <NavRow icon={TagIcon} label="Offers and rate card" note={offers.data ? `${mine.filter((offer) => offer.active).length} on${mine.some((offer) => !offer.active) ? ` · ${mine.filter((offer) => !offer.active).length} off` : ""}` : undefined} href="/offers" />
      </NavGroup>
      {(aboutYou || leaveOn) && (
        <NavGroup title={aboutYou && leaveOn ? "About you and boundaries" : aboutYou ? "About you" : "Boundaries"}>
          {aboutYou && <NavRow icon={CircleUser} label="About you" href={`/about-you${q}`} />}
          {leaveOn && <NavRow icon={Hand} label="Leave to me" note={leaveCount === null ? undefined : `${leaveCount} on`} active={pane === "leave"} onClick={() => onPick("leave")} />}
        </NavGroup>
      )}
    </nav>
  );
}

/** A part of Studio opened in the pane: its title comes from the part; × goes back to Docky's questions. */
export function PaneFrame({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  // Esc goes back, except while typing in the part (a holding line, a rule).
  useShortcut("escape", (event) => { if (!(event.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) onClose(); });
  return (
    <div className="dd-fade-in">
      <button type="button" onClick={onClose} className="dd-press mb-2 inline-flex h-8 items-center gap-1 rounded-lg pl-1 pr-2.5 text-[13px] font-semibold text-ink-2 hover:bg-inset hover:text-ink">
        <ChevronLeft aria-hidden size={16} />Back to Docky&apos;s questions
      </button>
      {children}
    </div>
  );
}

function NoticedRow({ rule }: { rule: VoiceRuleDto }) {
  const [busy, setBusy] = useState(false);
  const decide = async (status: "active" | "muted") => {
    setBusy(true);
    try {
      await appStore.updateRule(rule.id, { status });
      toast(status === "active" ? "Kept. Drafts will do this from now on." : "Got it. Drafts won't do this.", { tone: "success", action: { label: "Undo", onClick: () => void appStore.updateRule(rule.id, { status: "candidate" }) } });
    } catch (failure) {
      toast(errorMessage(failure, "Couldn't save that. Try again."), { tone: "error" });
      setBusy(false);
    }
  };
  return (
    <li className="flex items-start gap-3 py-3">
      <span aria-hidden className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-docky-tint text-docky-ink"><MessageSquareQuote size={15} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-[650] leading-5 text-ink">{rule.text}</p>
        {rule.examples[0] && <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-[17px] text-ink-3">You sent: &ldquo;{rule.examples[0].after}&rdquo;</p>}
        <div className="mt-2 flex gap-1.5">
          <Button size="sm" variant="secondary" icon={Check} disabled={busy} onClick={() => void decide("active")}>Keep it</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void decide("muted")}>Not me</Button>
        </div>
      </div>
    </li>
  );
}

/** The right pane's default: what brands asked that Docky didn't know, then what it noticed in your edits. */
export function NeedsYou({ studio }: { studio: VoiceStudio }) {
  const { threads, money, timezone } = useApp();
  const now = useMinuteClock();
  const locale = money.locale ?? "en-IN";
  const asked = askedFacts(threads, studio.igAccountId);
  const noticed = studio.rules.filter((rule) => rule.status === "candidate");
  const count = asked.length + noticed.length;
  return (
    <section aria-labelledby="needs-title" className="dd-find rounded-card p-4">
      <div className="flex items-center gap-2">
        <Docky mood={count ? "curious" : "happy"} size={28} still />
        <h2 id="needs-title" className="flex-1 text-[15px] font-[650] text-ink">Docky needs you</h2>
        {count > 0 && <span className="text-[13px] font-semibold tabular-nums text-ink-2">{count}</span>}
      </div>
      {count === 0 ? (
        <p className="mt-3 text-[13.5px] leading-5 text-ink-2">Nothing right now. Docky knows enough to answer everything waiting for @{studio.handle}.</p>
      ) : (
        <>
          {asked.length > 0 && (
            <>
              <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.06em] text-docky-ink">Brands asked, Docky didn&apos;t know</p>
              <ul className="mt-1 divide-y divide-[color-mix(in_oklab,var(--dd-docky)_14%,transparent)]">
                {asked.slice(0, 6).map((item) => (
                  <li key={item.threadId}>
                    <Link href={`/thread/${encodeURIComponent(item.threadId)}`} className="dd-press -mx-2 flex items-center gap-3 rounded-[10px] px-2 py-2.5 hover:bg-surface/70">
                      <Avatar handle={item.handle} name={item.name} size={32} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13.5px] font-[650] leading-5 text-ink">{item.price ? `${item.name} asked your price` : `${item.name} asked something Docky doesn't know`}</span>
                        <span className="block truncate text-[12.5px] leading-[17px] text-ink-3">{item.price ? "The draft leaves the price out" : "The draft has a gap to fill"}{now ? ` · ${agoText(item.at, now, locale, timezone)}` : ""}</span>
                      </span>
                      <ChevronRight aria-hidden size={15} className="shrink-0 text-ink-3" />
                    </Link>
                  </li>
                ))}
              </ul>
              {asked.length > 6 && <p className="pt-1 text-[12.5px] text-ink-3">and {asked.length - 6} more in the Inbox</p>}
            </>
          )}
          {noticed.length > 0 && (
            <>
              <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.06em] text-docky-ink">Docky noticed in your edits</p>
              <ul className="divide-y divide-[color-mix(in_oklab,var(--dd-docky)_14%,transparent)]">{noticed.map((rule) => <NoticedRow key={rule.id} rule={rule} />)}</ul>
            </>
          )}
        </>
      )}
      <p className="mt-3 text-[12px] text-ink-3">Answer where the brand asked, or add it to Offers or About you so Docky knows next time.</p>
    </section>
  );
}
