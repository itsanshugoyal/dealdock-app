"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import {
  AudioLines, BadgeCheck, Banknote, BookUser, Check, ChartNoAxesColumn, ChevronRight, Clapperboard, FilePlus2, Hand, Handshake, Lock, MessageCircle, PencilLine, Send, ShieldCheck, Tag, type LucideIcon,
} from "lucide-react";
import { knowledgeSections, withInstagramProfile, type VoiceStudio } from "@dealdock/core";
import { brandDid, describeAudit } from "../../components/activity-words";
import { Docky } from "../../components/docky";
import { usePostScan } from "../../components/detection";
import { FindingNav } from "../../components/docky-finding";
import { DraftedRows, draftedWords, FindLine, GroupLine, OpenFind, TeachRows, useFindSheets } from "../../components/finds";
import { CardHead, Count } from "../../components/ui/card-head";
import { CreatorPicker } from "../../components/ui/creator-picker";
import { cx } from "../../components/ui/cx";
import { ErrorState, Skeleton } from "../../components/ui/feedback";
import { agoText, pluralize } from "../../lib/format";
import { readyReply } from "../../lib/send-check";
import { whoFrom } from "../../lib/deals";
import { dockySentence, HANDLED_ACTIONS, watching, type WatchId } from "../../lib/docky-watch";
import { FINDS_HREF } from "../../lib/frame";
import { useMinuteClock } from "../../lib/keyboard";
import { useLiveRefresh } from "../../lib/live-refresh";
import { putOff } from "../../lib/put-off";
import { isNews } from "../../lib/today-finds";
import { appStore, useApp, useAudit, useFeatures, useKnowledge, useLazy, useLeaveToMe, useMoneyContext, useOffers } from "../../lib/use-demo";
import { useFinds, type Finds } from "../../lib/use-finds";

const WATCH_ICON: Record<WatchId, LucideIcon> = {
  agreed: Handshake, payment: Banknote, post: Clapperboard, brand: BadgeCheck, invoice: FilePlus2, usage: ShieldCheck, results: ChartNoAxesColumn, comments: MessageCircle, pitches: Send,
};

/** Docky's page only while its flag is on; an old link or bookmark goes to his finds on Today. */
export default function DockyPage() {
  const { features, state, loadedAt } = useApp();
  const router = useRouter();
  // The server's answer, not the default shown while loading: a first paint before it must not send anyone away.
  const off = !features.dockyPage && loadedAt !== null;
  useEffect(() => { if (off) router.replace(FINDS_HREF); }, [off, router]);
  if (state === "error" && loadedAt === null) {
    return <ErrorState as="h1" thing="Docky's page" reason="Your conversations haven't loaded, so there's nothing to look through yet." onRetry={() => void appStore.refresh()} className="min-h-[60dvh] justify-center" />;
  }
  if (!features.dockyPage) return null;
  return <DockyDesk />;
}

/**
 * Docky's own page (21 Dec): everything he found, drafted or isn't sure of, in the order it needs a person, beside what
 * he's watching, what he writes from and what the team did with his finds. He only points: each answer opens the same
 * sheet, dialog or conversation it has everywhere else, and nothing on this page sends a message.
 */
function DockyDesk() {
  const all = useFinds();
  const { settings } = useApp();
  const features = useFeatures();
  useLiveRefresh(true);
  usePostScan(features.postDetection);
  const accounts = settings.data?.accounts ?? [];
  const multi = accounts.length > 1;
  const [account, setAccount] = useState<string | null>(null);
  const finds = useOnly(all, multi ? account : null);
  const { ready, later, leads, renewals, review, text, now, deals, drafted, loading, note } = finds;
  const creatorOf = (id: string | null) => (multi ? accounts.find((item) => item.id === id)?.handle : null);
  const { actions, sheets } = useFindSheets(deals, now);
  const [picked, setPicked] = useState<string | null>(null);
  const [allTeach, setAllTeach] = useState(false);

  const at = Math.max(0, ready.findIndex((find) => find.key === picked));
  const open = ready[at] ?? null;
  const step = (by: 1 | -1) => { const next = ready[at + by]; if (next) setPicked(next.key); };
  const news = ready.filter(isNews).length;
  // Only updates waiting: nothing here is "to apply".
  const readyTitle = news > 0 && news === ready.length ? "Updates for you" : "Ready to apply";
  const replies = finds.replies;
  const draftedTotal = drafted + replies;
  const total = ready.length + draftedTotal + review.length;
  const watch = watching({ ready, leads: leads.length, renewals: renewals.length, features, comments: features.commentLeads || leads.length > 0 });
  const openWatch = (id: WatchId) => {
    const find = ready.find((item) => item.kind === id);
    if (find) setPicked(find.key);
    document.getElementById(id === "comments" || id === "pitches" ? "drafted" : "ready")?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  // One over the limit is shown rather than hidden behind a button.
  const teachCap = review.length > 6 && !allTeach ? 5 : review.length;

  return (
    <div className="mx-auto flex w-full max-w-[var(--dd-page-w)] flex-col gap-4 px-4 pb-12 pt-4 md:gap-5 md:px-8 md:pt-6">
      <header className="dd-today-hero relative isolate overflow-hidden rounded-card shadow-card">
        <span aria-hidden className="pointer-events-none absolute -bottom-2 left-6 hidden md:block"><Docky mood={total > 0 ? "curious" : "happy"} size={112} /></span>
        <div className="flex flex-col gap-4 px-4 py-4 md:min-h-[136px] md:flex-row md:items-center md:justify-between md:gap-6 md:py-5 md:pl-[160px] md:pr-6">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span className="md:hidden"><Docky mood={total > 0 ? "curious" : "happy"} size={48} still /></span>
              <h1 className="dd-page-title text-ink">Docky</h1>
            </div>
            <p className="mt-1 max-w-[58ch] text-[14.5px] leading-[21px] text-ink-2">{loading ? "Looking through your messages, posts and deals…" : dockySentence({ ready: ready.length - news, news, drafted: draftedTotal, teach: review.length })}</p>
            <p className="mt-1.5 flex items-start gap-1.5 text-[12.5px] leading-[18px] text-ink-3"><Lock aria-hidden size={12} className="mt-[3px] shrink-0" />Only your team sees this. Nothing is sent or changed until you say so.</p>
          </div>
          <div className="flex shrink-0 flex-col gap-2.5 md:items-end">
            {multi && <CreatorPicker label="Whose finds" creators={accounts} value={account} onPick={(id) => { setAccount(id); setPicked(null); }} className="max-md:self-start" />}
            <nav aria-label="On this page" className="grid grid-cols-3 gap-2">
              <Jump href="#ready" label={readyTitle} count={loading ? null : ready.length} />
              <Jump href="#drafted" label="Drafted" count={loading ? null : draftedTotal} />
              <Jump href="#teach" label="Teach me" count={loading ? null : review.length} />
            </nav>
          </div>
        </div>
      </header>

      <div className="grid gap-4 md:gap-5 lg:grid-cols-[minmax(0,1fr)_352px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4 md:gap-5">
          <section id="ready" aria-labelledby="ready-title" className="scroll-mt-6 rounded-card bg-surface shadow-card">
            <CardHead id="ready-title" title={readyTitle} count={loading ? null : ready.length} countTone={ready.length ? "docky" : "neutral"} aside={<FindingNav at={at} count={ready.length} onStep={step} what="find" />} />
            {loading ? <div className="px-[18px] pb-[18px]"><Skeleton className="h-[232px] w-full rounded-[14px]" /></div> : open ? (
              <div className="px-[18px] pb-2">
                <OpenFind key={open.key} find={open} text={text} now={now} creatorOf={creatorOf} actions={actions} className="dd-fade-in" />
                {ready.length > 1 && <ul aria-label="Also ready" className="mt-2">{ready.filter((find) => find !== open).map((find) => <FindLine key={find.key} find={find} text={text} now={now} wide onOpen={() => { setPicked(find.key); document.getElementById("ready")?.scrollIntoView({ block: "nearest" }); }} />)}</ul>}
              </div>
            ) : <Quiet mood="happy" title="Nothing to apply" text="When a brand says yes, a payment arrives or a post goes live, I'll ask you here first." />}
            {note && <p className="border-t border-hairline px-[18px] py-2.5 text-[12.5px] text-ink-3">{note}</p>}
            {later.length > 0 && (
              <p className="flex items-center justify-between gap-3 border-t border-hairline px-[18px] py-2.5 text-[12.5px] leading-5 text-ink-3">
                <span>{later.length} put off for now. {later.length === 1 ? "It comes" : "They come"} back by {later.length === 1 ? "itself" : "themselves"}.</span>
                <button type="button" onClick={() => later.forEach((find) => putOff(find.key, null))} className="dd-press dd-hit shrink-0 rounded-md font-semibold text-brand hover:text-brand-strong">Bring {later.length === 1 ? "it" : "them"} back</button>
              </p>
            )}
          </section>

          <section id="drafted" aria-labelledby="drafted-title" className="scroll-mt-6 rounded-card bg-surface shadow-card">
            <CardHead id="drafted-title" title="Drafted for you" count={loading ? null : draftedTotal} aside={draftedTotal > 0 ? "You read and send each one" : undefined} />
            {loading ? <RowSkeletons /> : draftedTotal === 0 ? <Quiet title="No drafts waiting" text="Replies to comments, pitches and inbox drafts wait here until you send them." /> : (
              <div className="px-[18px] pb-2">
                {replies > 0 && (
                  <ul>
                    <GroupLine icon={<PencilLine size={15} />} tone="bg-docky-tint text-docky-ink" title={`${replies} inbox ${pluralize(replies, "reply", "replies")} ready`} ask="read each one and send it" count={replies} href={features.draftQueue ? "/drafts" : account ? `/inbox?account=${encodeURIComponent(account)}` : "/inbox"} label={`Review ${replies} inbox ${pluralize(replies, "reply", "replies")}`} />
                  </ul>
                )}
                {drafted > 0 && (
                  <div className={cx(replies > 0 && "border-t border-hairline pt-1")}>
                    <h3 className="sr-only">{draftedWords(leads.length, renewals.length)}</h3>
                    <DraftedRows leads={leads} renewals={renewals} onPitch={actions.onPitch} />
                  </div>
                )}
              </div>
            )}
          </section>

          <section id="teach" aria-labelledby="teach-title" className="scroll-mt-6 rounded-card bg-surface shadow-card">
            <CardHead id="teach-title" title="Teach me" count={loading ? null : review.length} aside={review.length > 0 ? <Link href="/review" className="font-semibold text-brand hover:text-brand-strong">Sort one by one</Link> : undefined} />
            {loading ? <RowSkeletons /> : review.length === 0 ? <Quiet title="I'm sure about every message" text="When I can't tell a brand from a fan or a scam, I'll ask you here. Your answer teaches me." /> : (
              <div className="px-[18px] pb-2">
                <p className="pb-1 text-[12.5px] leading-[18px] text-ink-3">I couldn&apos;t tell what these are. Your answer files the message and teaches me; nothing is sent.</p>
                <TeachRows threads={review} now={now} limit={teachCap} />
                {review.length > 6 && <button type="button" aria-expanded={allTeach} onClick={() => setAllTeach((value) => !value)} className="dd-press mt-1 mb-1.5 inline-flex min-h-9 items-center rounded-md text-[12.5px] font-semibold text-brand hover:text-brand-strong">{allTeach ? "Show fewer" : `Show all ${review.length}`}</button>}
              </div>
            )}
          </section>
        </div>

        <aside aria-label="About Docky" className="flex min-w-0 flex-col gap-4 md:gap-5">
          <section aria-labelledby="watch-title" className="rounded-card bg-surface shadow-card">
            <CardHead id="watch-title" title="What I'm watching" />
            <ul className="px-[18px] pb-2.5">
              {watch.map((item) => {
                const Icon = WATCH_ICON[item.id];
                const body = (
                  <>
                    <span aria-hidden className={cx("flex h-8 w-8 items-center justify-center rounded-[10px]", item.count > 0 ? "bg-docky-tint text-docky-ink" : "bg-inset text-ink-2")}><Icon size={15} /></span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-semibold leading-5 text-ink">{item.title}</span>
                      <span className="block truncate text-[12.5px] leading-[17px] text-ink-3">{item.where}</span>
                    </span>
                    {loading ? <span /> : item.count > 0 ? <Count tone="docky">{item.count}</Count> : <Check aria-hidden size={15} className="text-ink-3" />}
                  </>
                );
                const look = "grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-2.5 py-2 text-left";
                return (
                  <li key={item.id} className="border-t border-hairline first:border-t-0">
                    {item.count > 0 && !loading
                      ? <button type="button" onClick={() => openWatch(item.id)} aria-label={`${item.title}: ${item.count} now`} className={cx(look, "dd-press -mx-2 w-[calc(100%+16px)] rounded-[10px] px-2 hover:bg-inset")}>{body}</button>
                      : <div className={look}>{body}<span className="sr-only">Nothing new</span></div>}
                  </li>
                );
              })}
            </ul>
          </section>
          <WritesFrom account={multi ? account : accounts[0]?.id ?? null} handle={creatorOf(account)} many={multi && !account ? accounts.length : 0} />
          <Handled />
        </aside>
      </div>
      {sheets}
    </div>
  );
}

/** The finds of one creator (Roster), or all of them. */
function useOnly(finds: Finds, account: string | null): Finds & { replies: number } {
  const { threads } = useApp();
  const mine = <T,>(items: readonly T[], of: (item: T) => string | null | undefined) => (account ? items.filter((item) => of(item) === account) : [...items]);
  const accountOf = (find: Finds["ready"][number]) => (find.kind === "agreed" ? find.thread.igAccountId : find.deal.igAccountId);
  const leads = mine(finds.leads, (lead) => lead.igAccountId);
  const renewals = mine(finds.renewals, (renewal) => renewal.deal.igAccountId);
  return {
    ...finds,
    ready: mine(finds.ready, accountOf),
    later: mine(finds.later, accountOf),
    leads, renewals,
    review: mine(finds.review, (thread) => thread.igAccountId),
    drafted: leads.length + renewals.length,
    // Replies written and waiting in the inbox: the same rule as the ready-drafts queue.
    replies: mine(threads, (thread) => thread.igAccountId).filter((thread) => readyReply(thread, finds.now)).length,
  };
}

function Jump({ href, label, count }: { href: string; label: string; count: number | null }) {
  return (
    <a href={href} className="dd-press min-w-[104px] rounded-xl bg-surface/85 px-3 py-2 shadow-[inset_0_0_0_1px_var(--dd-hairline)] hover:bg-surface max-md:min-w-0">
      <span className="block text-[21px] font-[650] leading-[26px] tracking-[-0.025em] text-ink tabular-nums">{count === null ? <Skeleton className="h-6 w-7" /> : count}</span>
      <span className="block truncate text-[12px] leading-4 text-ink-3 max-md:whitespace-normal">{label}</span>
    </a>
  );
}

function Quiet({ title, text, mood }: { title: string; text: string; mood?: "happy" }) {
  return (
    <div className="flex items-center gap-3 px-[18px] pb-4 pt-1">
      {mood ? <span aria-hidden className="shrink-0"><Docky mood={mood} size={44} still /></span> : <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-inset text-ink-3"><Check size={16} /></span>}
      <p className="min-w-0 text-[13px] leading-[19px] text-ink-3"><b className="block text-[13.5px] font-[650] text-ink">{title}</b>{text}</p>
    </div>
  );
}

/** "3 replies learned · 1 rule": the replies kept and the rules that are on, as Studio counts them. */
function voiceWords(studio: VoiceStudio): string {
  const kept = studio.samples.filter((sample) => !sample.excluded).length;
  const on = studio.rules.filter((rule) => rule.status === "pinned" || rule.status === "active").length;
  return `${kept} ${pluralize(kept, "reply", "replies")} learned · ${on} ${pluralize(on, "rule")}`;
}

const RowSkeletons = () => <div className="flex flex-col gap-2 px-[18px] pb-4">{[0, 1, 2].map((key) => <Skeleton key={key} className="h-11 w-full rounded-[10px]" />)}</div>;

/** Where his words come from, each a step into Studio. One creator shows their numbers; several read in general. */
function WritesFrom({ account, handle, many }: { account: string | null; handle: string | null | undefined; many: number }) {
  const features = useFeatures();
  const one = account !== null && many === 0;
  const voice = useLazy("voice", () => appStore.loadVoice(account ?? undefined), [account ?? undefined], one);
  const offers = useOffers();
  const knowledge = useKnowledge(account ?? undefined, one && features.creatorKnowledge);
  const leave = useLeaveToMe(account ?? undefined, one && features.leaveToMe);
  const studio = voice.data?.igAccountId === account ? voice.data : null;
  const about = knowledge.data?.igAccountId === account ? knowledgeSections(withInstagramProfile(knowledge.data.knowledge, knowledge.data.instagram ?? null)) : null;
  const topics = leave.data?.igAccountId === account ? Object.values(leave.data.settings.topics).filter(Boolean).length + leave.data.settings.custom.length : null;
  const query = account && handle ? `?account=${encodeURIComponent(account)}` : "";
  const offerCount = (offers.data ?? []).filter((offer) => !account || !offer.igAccountId || offer.igAccountId === account).length;
  const rows: Array<{ href: string; icon: LucideIcon; title: string; detail: ReactNode }> = [
    { href: `/voice${query}`, icon: AudioLines, title: "Your voice", detail: many ? `One for each of ${many} creators` : !studio ? "How you write" : !studio.consent.granted ? "Learning is off" : studio.learningPaused ? "Learning is paused" : voiceWords(studio) },
    { href: "/offers", icon: Tag, title: "Offers and prices", detail: offers.data ? (offerCount ? `${offerCount} ${pluralize(offerCount, "offer")}` : "None yet. Add one so I can quote it") : "What you sell" },
    ...(features.creatorKnowledge ? [{ href: `/about-you${query}`, icon: BookUser, title: "About you", detail: about ? `${about.filled} of ${about.total} parts filled in` : many ? "One for each creator" : "Your niche, audience and terms" }] : []),
    ...(features.leaveToMe ? [{ href: `/voice${query}#leave-to-me`, icon: Hand, title: "Leave to me", detail: topics === null ? "Topics only the creator answers" : `${topics} ${pluralize(topics, "topic")} I won't answer for you` }] : []),
  ];
  return (
    <section aria-labelledby="writes-title" className="rounded-card bg-surface shadow-card">
      <CardHead id="writes-title" title="What I write from" aside={handle ? `@${handle}` : undefined} />
      <ul className="px-[18px] pb-2.5">
        {rows.map((row) => (
          <li key={row.title} className="border-t border-hairline first:border-t-0">
            <Link href={row.href} className="dd-press -mx-2 grid grid-cols-[32px_minmax(0,1fr)_16px] items-center gap-2.5 rounded-[10px] px-2 py-2 hover:bg-inset">
              <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-inset text-ink-2"><row.icon size={15} /></span>
              <span className="min-w-0"><span className="block truncate text-[13.5px] font-semibold leading-5 text-ink">{row.title}</span><span className="block truncate text-[12.5px] leading-[17px] text-ink-3">{row.detail}</span></span>
              <ChevronRight aria-hidden size={15} className="text-ink-3" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The last answers the team gave him, from the activity log. */
function Handled() {
  const audit = useAudit(60);
  const now = useMinuteClock() || Date.now();
  const { locale, timezone } = useMoneyContext();
  const rows = (audit.data ?? []).filter((row) => HANDLED_ACTIONS.has(row.action)).slice(0, 5);
  if (audit.data && rows.length === 0) return null;
  if (audit.status === "error" && !audit.data) return null;
  return (
    <section aria-labelledby="handled-title" className="rounded-card bg-surface shadow-card">
      <CardHead id="handled-title" title="Handled lately" aside={<Link href="/activity" className="font-semibold text-brand hover:text-brand-strong">All activity</Link>} />
      {!audit.data ? <RowSkeletons /> : (
        <ol className="px-[18px] pb-3">
          {rows.map((row) => {
            const handle = row.handle ? <bdi className="font-semibold text-ink">{whoFrom(row.handle, row.threadId !== null)}</bdi> : null;
            return (
              <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 border-t border-hairline py-2 text-[13px] leading-[19px] text-ink-2 first:border-t-0">
                <span className="min-w-0">{brandDid(row) ? <>{handle ?? "A brand"} {describeAudit(row).text(null)}</> : <><span className="font-semibold text-ink">{row.actor?.name?.split(/\s+/)[0] ?? "Someone"}</span> {describeAudit(row).text(handle)}</>}</span>
                <span className="whitespace-nowrap text-[12px] text-ink-3">{agoText(Date.parse(row.at), now, locale, timezone)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
