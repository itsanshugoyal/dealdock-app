"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, ChevronRight, Copy, ExternalLink, Link2, MessageSquareText, RefreshCw } from "lucide-react";
import {
  approvalSignal, brandAnswers, deliverableStatus, extraRevisionNote, isContentDeliverable, isDelivered, reviewMessage, reviewState,
  type DealDeliverable, type DealDto, type PublicReviewDto, type ReviewLinkDto,
} from "@dealdock/core";
import { dealWith, deliverableName } from "../lib/deals";
import { agoText, formatDate, pluralize } from "../lib/format";
import { errorMessage } from "../lib/snapshot";
import { appStore, IS_DEMO_MODE, useFeature, useMoneyContext } from "../lib/use-demo";
import { Group, HeroCard, Logo, Tag } from "./kit";
import { Button, buttonClasses } from "./ui/button";
import { Skeleton } from "./ui/feedback";
import { TextArea, TextField } from "./ui/field";
import { Avatar } from "./ui/sender";
import { Sheet } from "./ui/sheet";
import { toast, toastAction } from "./ui/toast";

/**
 * Brand review (flag brandReview): a private link where a brand approves a
 * draft or asks for changes, without signing in. DealDock never sends it:
 * the creator copies it, or adds it to a reply they send themselves.
 */

/** The brand's page for a link. */
export function reviewUrl(token: string): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `${origin}/approve/${encodeURIComponent(token)}`;
}

/** The newest link for a deliverable (open, answered or expired), or null; links turned off don't count. */
export function latestReview(deal: DealDto, deliverableId: string): ReviewLinkDto | null {
  const links = (deal.reviews ?? []).filter((link) => link.deliverableId === deliverableId && link.status !== "revoked");
  return links[links.length - 1] ?? null;
}

/** The open link the conversation's reply can carry: the newest one across the thread's deals. */
export function openReviewFor(deals: DealDto[], now: number): { deal: DealDto; item: DealDeliverable; link: ReviewLinkDto } | null {
  let best: { deal: DealDto; item: DealDeliverable; link: ReviewLinkDto } | null = null;
  for (const deal of deals) {
    for (const link of deal.reviews ?? []) {
      if (reviewState(link, now) !== "open") continue;
      const item = deal.terms.deliverables.find((entry) => entry.id === link.deliverableId);
      if (item && (!best || link.createdAt > best.link.createdAt)) best = { deal, item, link };
    }
  }
  return best;
}

async function copyText(text: string, done: string) {
  if (!navigator.clipboard) { toast("Couldn't copy it. Select the text and copy it yourself.", { tone: "error" }); return; }
  await navigator.clipboard.writeText(text).then(() => toast(done, { tone: "success" }), () => toast("Couldn't copy it. Select the text and copy it yourself.", { tone: "error" }));
}

/** The deal page: where a deliverable's approval link stands, with what to do next. */
export function ReviewLine({ deal, item, now }: { deal: DealDto; item: DealDeliverable; now: number }) {
  const on = useFeature("brandReview");
  const { locale, timezone } = useMoneyContext();
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  // Only content goes to the brand for approval: a session or an event doesn't.
  if (!on || isDelivered(item) || !isContentDeliverable(item)) return null;
  const link = latestReview(deal, item.id);
  const brand = dealWith(deal);
  const name = deliverableName(item.label);
  const ago = (at: string) => agoText(Date.parse(at), now, locale, timezone);
  const turnOff = async () => {
    if (!link) return;
    setBusy(true);
    await toastAction(() => appStore.revokeReviewLink(deal.id, link.id), { success: "Link turned off.", fallback: "That didn't save. Try again." });
    setBusy(false);
  };
  const state = link ? reviewState(link, now) : null;
  const action = state === "changes" ? "Send the new draft" : state === "expired" ? "Make a new link" : "Get approval";
  // A change request past the revisions the deal includes: a polite note about extra rounds, to copy.
  const included = deal.terms.revisionsIncluded;
  const used = item.revisionsUsed ?? 0;
  const overLimit = state === "changes" && included !== null && used > included;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-hairline pt-3">
      <p className="min-w-0 flex-1 text-caption text-ink-2 max-sm:basis-full">
        {state === "open" ? (
          <>Approval link sent {ago(link!.createdAt)}{link!.round > 1 ? ` · draft ${link!.round}` : ""}. Waiting on <bdi>{brand}</bdi>.</>
        ) : state === "approved" ? (
          <><Tag tone="info">Approved</Tag> <bdi>{link!.decidedBy ?? brand}</bdi> approved draft {link!.round} {ago(link!.decidedAt!)}{link!.decisionNote ? <>: “{link!.decisionNote}”</> : "."}</>
        ) : state === "changes" ? (
          <><Tag tone="waiting">Changes asked</Tag> “{link!.decisionNote}”{link!.decidedBy ? <> · <bdi>{link!.decidedBy}</bdi></> : null}{overLimit ? <> · revision {used} of {included} included</> : null}</>
        ) : state === "expired" ? (
          <>The approval link expired without an answer.</>
        ) : (
          <>When the draft&apos;s ready, get <bdi>{brand}</bdi>&apos;s sign-off with a private link. No login for them.</>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {state === "open" ? (
          <>
            <Button size="sm" variant="secondary" icon={Copy} onClick={() => void copyText(reviewMessage(name, reviewUrl(link!.token), link!.round), "Message copied. Paste it in your reply.")}>Copy message</Button>
            <Button size="sm" variant="danger-ghost" loading={busy} onClick={() => void turnOff()}>Turn off</Button>
          </>
        ) : state !== "approved" ? (
          <>
            {overLimit && <Button size="sm" variant="ghost" icon={Copy} onClick={() => void copyText(extraRevisionNote(name, used, included!), "Note copied. Paste it in your reply.")}>Copy note on extra revisions</Button>}
            <Button size="sm" variant="secondary" icon={Link2} onClick={() => setSheet(true)} aria-label={`${action}: ${name}, ${brand}`}>{action}</Button>
          </>
        ) : null}
      </div>
      {sheet && <ReviewSheet deal={deal} item={item} round={(link?.status === "changes" ? link.round : 0) + 1} onClose={() => setSheet(false)} />}
    </div>
  );
}

/** Make the link: where the draft is, and a note for the brand. Then the words to send with it. */
function ReviewSheet({ deal, item, round, onClose }: { deal: DealDto; item: DealDeliverable; round: number; onClose: () => void }) {
  const [draftUrl, setDraftUrl] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<ReviewLinkDto | null>(null);
  const name = deliverableName(item.label);

  const make = async () => {
    const value = draftUrl.trim();
    if (!/^https:\/\/\S+$/i.test(value)) { setError("Paste the draft's link. It starts with https://"); return; }
    setError(null);
    setBusy(true);
    try {
      const result = await appStore.createReviewLink(deal.id, item.id, { draftUrl: value, note: note.trim() || null });
      setMade(result.link);
    } catch (failure) {
      toast(errorMessage(failure, "That didn't save. Try again."), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const message = made ? reviewMessage(name, reviewUrl(made.token), made.round) : "";
  return (
    <Sheet
      open
      onClose={onClose}
      title={made ? "Send it in your reply" : round > 1 ? "Send the new draft" : "Get approval"}
      description={<><bdi>{dealWith(deal)}</bdi> · {name}</>}
      footer={made ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" icon={Copy} onClick={() => void copyText(message, "Message copied. Paste it in your reply.")}>Copy message</Button>
          {deal.threadId && <Link href={`/thread/${encodeURIComponent(deal.threadId)}`} className={buttonClasses({ variant: "secondary" })}><MessageSquareText aria-hidden size={18} className="shrink-0" />Open the conversation</Link>}
        </div>
      ) : (
        <Button variant="primary" icon={Link2} loading={busy} loadingLabel="Making it…" onClick={() => void make()}>Make approval link</Button>
      )}
    >
      {made ? (
        <div className="flex flex-col gap-3 pb-1">
          <p className="rounded-2xl bg-inset px-4 py-3 text-[15px] text-ink" data-testid="review-message">{message}</p>
          <p className="text-caption text-ink-3">DealDock doesn&apos;t send it. {deal.threadId ? "Paste it in your reply, or use Add approval link in the conversation." : "Paste it in your message to them."} When they answer, this deliverable moves on by itself.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4 pb-1">
          <TextField
            label="Link to the draft"
            type="url"
            inputMode="url"
            placeholder="https://"
            helper="Google Drive, Dropbox or Frame.io. Check it opens without signing in."
            error={error ?? undefined}
            value={draftUrl}
            onChange={(event) => setDraftUrl(event.target.value)}
          />
          <TextArea label="Note for the brand (optional)" rows={3} maxLength={500} placeholder="Cut 1. Music isn't final yet." value={note} onChange={(event) => setNote(event.target.value)} />
          <p className="text-caption text-ink-3">
            The brand gets a private page with your draft and their brief, and two buttons: approve, or ask for changes.
            {deal.terms.revisionsIncluded !== null ? ` A change request counts as one of the ${deal.terms.revisionsIncluded} ${pluralize(deal.terms.revisionsIncluded, "revision")} in the deal.` : ""}
          </p>
        </div>
      )}
    </Sheet>
  );
}

/**
 * The conversation: when a brand's latest message reads like an approval (or
 * a change request) of a draft that's out, offer to record it. A suggestion
 * the creator confirms; nothing changes by itself.
 */
export function ApprovalSuggestion({ deals, lastInbound }: { deals: DealDto[]; lastInbound: { id: string; text: string | null } | null }) {
  const on = useFeature("brandReview");
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!on || !lastInbound || dismissed === lastInbound.id) return null;
  const signal = approvalSignal(lastInbound.text);
  if (!signal) return null;
  const found = deals.flatMap((deal) => deal.terms.deliverables.filter((item) => deliverableStatus(item) === "approval").map((item) => ({ deal, item })))[0];
  if (!found) return null;
  const { deal, item } = found;
  const name = deliverableName(item.label);
  const record = async () => {
    setBusy(true);
    const used = (item.revisionsUsed ?? 0) + 1;
    await toastAction(
      () => appStore.updateDeliverable(deal.id, item.id, signal === "approved" ? { status: "approved" } : { status: "drafting", revisionsUsed: used }),
      { success: signal === "approved" ? `${name}: ready to post.` : `${name}: back to make, revision ${used} counted.`, fallback: "That didn't save. Try again." },
    );
    setBusy(false);
  };
  return (
    <section aria-label="Draft approval" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-review-tint px-4 py-3">
      <p className="min-w-0 flex-1 text-caption text-ink">
        {signal === "approved"
          ? <>This reads like <bdi>{dealWith(deal)}</bdi> approved the {name}.</>
          : <>This reads like <bdi>{dealWith(deal)}</bdi> wants changes to the {name}.</>}
      </p>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" icon={Check} loading={busy} onClick={() => void record()}>{signal === "approved" ? "Mark approved" : "Count a revision"}</Button>
        <Button size="sm" variant="ghost" onClick={() => setDismissed(lastInbound.id)}>Not now</Button>
      </div>
    </section>
  );
}

// The deal page's address (deal-work.tsx imports this file, so it isn't imported from there).
const dealHref = (dealId: string) => `/deals/${encodeURIComponent(dealId)}`;

/** Today: what brands answered this week that still needs the creator. Hidden while the flag is off or nothing's waiting. */
export function BrandAnswers({ deals, now, creatorOf }: { deals: DealDto[]; now: number; creatorOf: (igAccountId: string) => string | null | undefined }) {
  const on = useFeature("brandReview");
  const { locale, timezone } = useMoneyContext();
  if (!on) return null;
  const answers = brandAnswers(deals, now);
  if (answers.length === 0) return null;
  return (
    <Group id="brand-answers" title={<>Brands answered <span className="ml-1 text-ink-3">{answers.length}</span></>} description="Approvals and change requests from your approval links.">
      <ul className="divide-y divide-hairline">
        {answers.slice(0, 5).map(({ deal, item, link }) => {
          const name = deliverableName(item.label);
          const creator = creatorOf(deal.igAccountId);
          return (
            <li key={link.id}>
              <Link href={dealHref(deal.id)} className="flex items-center gap-3 px-4 py-3 hover:bg-inset">
                <Avatar handle={deal.counterpartyHandle} name={deal.counterpartyName} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[15px] font-semibold leading-5 text-ink">
                    <bdi>{link.decidedBy ?? dealWith(deal)}</bdi> {link.status === "approved" ? <>approved the {name}</> : <>asked for changes to the {name}</>}
                  </span>
                  <span className="block truncate text-caption text-ink-2">
                    {creator ? <>@{creator} · </> : null}{link.status === "approved" ? "Ready to post" : <>“{link.decisionNote}”</>} · {agoText(Date.parse(link.decidedAt!), now, locale, timezone)}
                  </span>
                </span>
                <span className={buttonClasses({ variant: "secondary", size: "sm", className: "shrink-0 max-sm:hidden" })}>{link.status === "approved" ? "Open deal" : "See the note"}<ChevronRight aria-hidden size={16} /></span>
                <ChevronRight aria-hidden size={18} className="shrink-0 text-ink-3 sm:hidden" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Group>
  );
}

// ── The brand's page ─────────────────────────────────────────────────────

type Load = { status: "loading" } | { status: "ready"; review: PublicReviewDto } | { status: "gone" } | { status: "error"; message: string };

/** What a brand sees behind the link: the draft, the brief it was made to, and approve or ask for changes. */
export function ApproveView({ token }: { token: string }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setLoad({ status: "loading" });
    appStore.loadPublicReview(token).then(
      (review) => { if (active) setLoad(review ? { status: "ready", review } : { status: "gone" }); },
      (failure: unknown) => { if (active) setLoad({ status: "error", message: errorMessage(failure, "This page didn't load. Try again in a moment.") }); },
    );
    return () => { active = false; };
  }, [token, attempt]);

  return (
    <main id="main-content" className="min-h-dvh bg-canvas px-4 pb-16 pt-[max(env(safe-area-inset-top),24px)] md:pt-12">
      <div className="mx-auto w-full max-w-[640px]">
        {IS_DEMO_MODE && <p role="note" className="mb-4 text-center text-caption text-ink-3">Demo · fictional data</p>}
        {load.status === "loading" ? (
          <div aria-busy="true" aria-label="Loading the draft" className="flex flex-col gap-3">
            <Skeleton className="h-[148px] rounded-[26px]" />
            <Skeleton className="h-[220px] rounded-[22px]" />
          </div>
        ) : load.status === "gone" ? (
          <section className="flex min-h-[60dvh] flex-col items-center justify-center text-center">
            <Logo size={48} variant="tile" />
            <h1 className="mt-6 text-title text-ink">This link isn&apos;t available.</h1>
            <p className="mt-2 max-w-sm text-body text-ink-2">It was turned off or replaced by a newer draft. Ask the creator for their latest link.</p>
          </section>
        ) : load.status === "error" ? (
          <section className="flex min-h-[60dvh] flex-col items-center justify-center text-center">
            <h1 className="text-title text-ink">This page didn&apos;t load.</h1>
            <p className="mt-2 max-w-sm text-body text-ink-2">{load.message}</p>
            <Button className="mt-5" variant="primary" icon={RefreshCw} onClick={() => setAttempt((count) => count + 1)}>Try again</Button>
          </section>
        ) : (
          <Review token={token} review={load.review} onAnswered={(review) => setLoad({ status: "ready", review })} />
        )}
      </div>
    </main>
  );
}

function Review({ token, review, onAnswered }: { token: string; review: PublicReviewDto; onAnswered: (review: PublicReviewDto) => void }) {
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<"approved" | "changes" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = Date.now();
  const state = reviewState({ status: review.status, expiresAt: review.expiresAt }, now);
  const left = review.revisionsIncluded === null ? null : Math.max(0, review.revisionsIncluded - review.revisionsUsed);
  const brief = review.brief;
  const briefLines = brief ? [
    ...brief.mustInclude,
    ...(brief.mentions.length ? [`Tag ${brief.mentions.join(", ")}`] : []),
    ...(brief.hashtags.length ? [`Hashtags: ${brief.hashtags.join(" ")}`] : []),
    ...(brief.promoCode ? [`Code ${brief.promoCode}`] : []),
  ] : [];

  const answer = async (decision: "approved" | "changes") => {
    if (decision === "changes" && note.trim().length < 3) { setError("Say what to change, so they can fix it."); return; }
    setError(null);
    setBusy(decision);
    try {
      const body = decision === "approved"
        ? { decision, note: note.trim() || null, name: name.trim() || null }
        : { decision, note: note.trim(), name: name.trim() || null };
      onAnswered(await appStore.decideReview(token, body));
    } catch (failure) {
      setError(errorMessage(failure, "That didn't go through. Try again in a moment."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <HeroCard glow="brand" className="p-5 md:p-7">
        <div className="flex items-center gap-3">
          <Avatar handle={review.creatorHandle} size={52} />
          <div className="min-w-0">
            <p className="text-label font-semibold text-on-hero/60">Draft for <bdi>{review.brand}</bdi></p>
            <h1 className="text-title text-on-hero">{deliverableName(review.deliverable)}</h1>
            <p className="mt-0.5 text-caption text-on-hero/70">From @{review.creatorHandle}{review.round > 1 ? ` · draft ${review.round}` : ""}</p>
          </div>
        </div>
        <a href={review.draftUrl} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "on-hero", className: "mt-5 w-full sm:w-auto" })}>
          <ExternalLink aria-hidden size={18} className="shrink-0" />Open the draft
        </a>
        {review.note && <p className="mt-4 rounded-2xl bg-white/[0.06] px-4 py-3 text-[15px] text-on-hero">“{review.note}”</p>}
      </HeroCard>

      {briefLines.length > 0 && (
        <section aria-labelledby="brief-title" className="mt-4 rounded-[22px] bg-surface p-4 shadow-card md:p-5">
          <h2 id="brief-title" className="text-heading text-ink">Your brief</h2>
          <ul className="mt-2 flex flex-col gap-1.5">
            {briefLines.map((line) => <li key={line} className="flex gap-2 text-[15px] text-ink-2"><Check aria-hidden size={16} className="mt-0.5 shrink-0 text-ink-3" />{line}</li>)}
          </ul>
        </section>
      )}

      <section aria-labelledby="answer-title" className="mt-4 rounded-[22px] bg-surface p-4 shadow-card md:p-5">
        {state === "open" ? (
          <>
            <h2 id="answer-title" className="text-heading text-ink">Your answer</h2>
            {left !== null && (
              <p className="mt-0.5 text-caption text-ink-3">
                {left > 0 ? `${left} ${pluralize(left, "round")} of changes left in the deal.` : "The rounds of changes in the deal are used. More changes may cost extra."}
              </p>
            )}
            <div className="mt-4 flex flex-col gap-4">
              {asking && <TextArea label="What should change?" rows={4} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} error={error ?? undefined} autoFocus />}
              <TextField label="Your name (optional)" maxLength={80} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
              {!asking && error && <p role="alert" className="text-caption text-waiting">{error}</p>}
              <div className="flex flex-wrap gap-2">
                {asking ? (
                  <>
                    <Button variant="primary" loading={busy === "changes"} disabled={busy !== null} onClick={() => void answer("changes")}>Send change request</Button>
                    <Button variant="ghost" disabled={busy !== null} onClick={() => { setAsking(false); setError(null); }}>Back</Button>
                  </>
                ) : (
                  <>
                    <Button variant="primary" icon={Check} loading={busy === "approved"} disabled={busy !== null} onClick={() => void answer("approved")}>Approve</Button>
                    <Button variant="secondary" disabled={busy !== null} onClick={() => setAsking(true)}>Ask for changes</Button>
                  </>
                )}
              </div>
            </div>
          </>
        ) : (
          <div role="status">
            <h2 id="answer-title" className="text-heading text-ink">
              {state === "approved" ? "Approved. Thank you!" : state === "changes" ? "Change request sent." : "This link has expired."}
            </h2>
            <p className="mt-1 text-body text-ink-2">
              {state === "approved" ? <>@{review.creatorHandle} can see it now{review.decidedAt ? ` (${formatDate(review.decidedAt, "en-IN", Intl.DateTimeFormat().resolvedOptions().timeZone)})` : ""}.</>
                : state === "changes" ? <>@{review.creatorHandle} will send the next draft. You asked: “{review.decisionNote}”</>
                : <>Ask @{review.creatorHandle} for a new link.</>}
            </p>
          </div>
        )}
      </section>
      <p className="mt-6 text-center text-caption text-ink-3">A private link from @{review.creatorHandle}. Only people with the link can open it.</p>
    </>
  );
}
