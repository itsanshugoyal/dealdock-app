"use client";

import { useState } from "react";
import { Check, CircleCheck, Copy, Eye, Link2, Share2 } from "lucide-react";
import { extraRevisionNote, reviewMessage, reviewState, type DealDeliverable, type DealDto, type PieceTab, type ReviewLinkDto } from "@dealdock/core";
import { askAboutTerms, contactNameOf, daysFrom, reviewRound, weekdayDate, weekdayDay, type MoneyWordsContext } from "../../lib/deal-words";
import { deliverableName } from "../../lib/deals";
import { pluralize } from "../../lib/format";
import { appStore, useFeature } from "../../lib/use-demo";
import { copyText, reviewUrl, ReviewSheet } from "../brand-review";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { toastAction } from "../ui/toast";
import { Avatar } from "../ui/sender";
import { BrandApprovedButton } from "./brand-approved";
import { CoverTile } from "./cover-tile";

const ordinal = (n: number) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`);

/**
 * The Brand review tab (08 · C): one link per piece, every round kept. With the brandReview flag the brand answers on a
 * private link; without it, the creator marks "Brand approved" and says how it arrived. Nothing here sends: the link is
 * copied and pasted by the person.
 */
export function TabBrandReview({ deal, item, now, ctx, onTab }: { deal: DealDto; item: DealDeliverable; now: number; ctx: MoneyWordsContext; onTab: (tab: PieceTab) => void }) {
  const on = useFeature("brandReview");
  const locale = ctx.locale ?? "en-IN";
  const who = contactNameOf(deal) ?? "the brand";
  /** The same, to start a sentence with. */
  const Who = contactNameOf(deal) ?? "The brand";
  const name = deliverableName(item.label);
  const [sharing, setSharing] = useState<number | null>(null);
  const [anyway, setAnyway] = useState(false);
  const [busy, setBusy] = useState(false);
  const links = (deal.reviews ?? []).filter((link) => link.deliverableId === item.id && link.status !== "revoked").sort((a, b) => b.round - a.round);
  const link: ReviewLinkDto | null = links[0] ?? null;
  const state = on && link ? reviewState(link, now) : null;
  const approved = item.status === "approved" || item.status === "posted" || item.status === "results" || state === "approved";
  const day = (at: string) => weekdayDate(at, locale, ctx.timeZone);
  const included = deal.terms.revisionsIncluded;
  const used = item.revisionsUsed ?? 0;
  const over = included !== null && !deal.terms.revisionsUnlimited && used > included;
  const notAgreed = included === null && !deal.terms.revisionsUnlimited;

  const turnOff = async () => {
    if (!link) return;
    setBusy(true);
    await toastAction(() => appStore.revokeReviewLink(deal.id, link.id), { success: "Link turned off.", fallback: "That didn't save. Try again." });
    setBusy(false);
  };

  const body = (() => {
    if (approved) {
      const via = item.approvedVia === "chat" ? "in chat" : item.approvedVia === "call" ? "on a call" : item.approvedVia === "email" ? "by email" : "on the review link";
      const by = state === "approved" && link?.decidedBy ? link.decidedBy : who;
      const when = item.approvedAt ?? link?.decidedAt ?? null;
      const round = state === "approved" && link ? link.round : null;
      return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-review-tint px-4 py-3">
          <CircleCheck aria-hidden size={18} className="shrink-0 text-review" />
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-[14.5px] font-[650] leading-5 text-review">Approved by {by}{round ? ` · round ${round}` : ""}</p>
            <p className="text-[12.5px] leading-[18px] text-ink-2">{when ? `${weekdayDate(when, locale, ctx.timeZone)} · ` : ""}{via}{state === "approved" && link?.decisionNote ? <> · “{link.decisionNote}”</> : null}</p>
          </div>
          {item.status === "approved" && <button type="button" onClick={() => onTab("post")} className="dd-press dd-hit text-[13px] font-semibold text-brand hover:text-brand-strong">Before you post →</button>}
        </div>
      );
    }
    if (!on) {
      return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-inset px-4 py-3">
          <Eye aria-hidden size={20} className="shrink-0 text-ink-3" />
          <p className="min-w-0 flex-1 basis-56 text-[14px] text-ink-2">{item.status === "approval" ? `Waiting for ${who}'s answer on ${name}.` : `When ${who} approves ${name} in chat, on a call or by email, mark it here.`}</p>
          <BrandApprovedButton deal={deal} item={item} variant="primary" />
        </div>
      );
    }
    if (!link || state === "expired") {
      return (
        <div className="flex flex-col items-center gap-2 rounded-xl bg-inset/45 px-4 py-6 text-center shadow-[inset_0_0_0_1px_var(--dd-border)]">
          <Share2 aria-hidden size={20} className="text-ink-2" />
          <p className="text-[14.5px] font-[650] text-ink">{state === "expired" ? `The link to ${who} expired without an answer` : `Share ${name}'s draft with ${who}`}</p>
          <p className="max-w-[52ch] text-[13px] leading-5 text-ink-2">Paste a link to the draft (Drive, Dropbox, Frame.io). DealDock makes a private review link for you to copy.</p>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            <Button variant="primary" icon={Link2} onClick={() => setSharing(state === "expired" ? link!.round + 1 : 1)}>{state === "expired" ? "Make a new link" : "Paste a link"}</Button>
            <BrandApprovedButton deal={deal} item={item} />
          </div>
          <p className="text-caption text-ink-3">{Who} needs no account. Nothing is sent: you paste the link to them.</p>
        </div>
      );
    }
    // Out with the brand, or back with changes: the draft beside every round, newest first (06, 08 · C2, C3).
    const heading = state === "changes"
      ? <>Round {link.round} · {link.decidedBy?.split(/\s+/)[0] ?? who} asked for changes{link.decidedAt && <span className="font-normal text-ink-3"> · {day(link.decidedAt)}</span>}</>
      : <>Round {link.round}<span className="font-normal text-ink-3"> · shared {day(link.createdAt)} on a private link</span></>;
    const waited = Math.max(0, daysFrom(ctx.now, Date.parse(link.createdAt), ctx.timeZone));
    return (
      <div className="grid gap-4 sm:grid-cols-[112px_minmax(0,1fr)]">
        <a href={link.draftUrl} target="_blank" rel="noreferrer" aria-label={`Open the draft of ${name}, v${link.round}`} className="dd-press max-sm:hidden"><CoverTile item={item} index={Math.max(0, deal.terms.deliverables.indexOf(item))} seed={deal.id} size={112} title={name} corner={`v${link.round}`} /></a>
        <div className="min-w-0 self-start rounded-xl shadow-[inset_0_0_0_1px_var(--dd-hairline)]">
          <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
            <p className="min-w-0 flex-1 basis-52 text-[13.5px] font-[650] leading-5 text-ink">{heading}</p>
            {state !== "changes" && <Button size="sm" variant="secondary" icon={Copy} onClick={() => void copyText(reviewMessage(name, reviewUrl(link.token), link.round), "Link copied. Paste it to " + who + "; DealDock doesn't send it.")}>Copy link</Button>}
            <BrandApprovedButton deal={deal} item={item} small />
            {state === "changes" && <Button size="sm" variant="primary" icon={Share2} onClick={() => setSharing(link.round + 1)}>Share v{link.round + 1}</Button>}
          </div>
          <ul aria-label="Every round, newest first">
            {links.map((entry, place) => {
              const open = place === 0 && state !== "changes";
              const by = entry.decidedBy?.trim().split(/\s+/)[0] ?? Who;
              return (
                <li key={entry.id} className="grid grid-cols-[30px_minmax(0,1fr)] gap-2.5 border-t border-hairline px-3 py-2.5">
                  <span className={cx("flex h-[22px] items-center justify-center rounded-md text-[11.5px] font-bold", open ? "bg-review text-white" : "bg-inset text-ink-2")}>v{entry.round}</span>
                  <div className="min-w-0 text-[13px] leading-5">
                    {open ? (
                      <>
                        <p className="text-ink-3"><b className="font-[650] text-ink">Waiting for {who}</b> · {waited === 0 ? "since today" : `${waited} ${pluralize(waited, "day")} so far`} · link open until {weekdayDay(entry.expiresAt, locale, ctx.timeZone)}</p>
                        {entry.note && <p className="text-[12.5px] text-ink-3">Your note: &ldquo;<bdi>{entry.note}</bdi>&rdquo;</p>}
                        <p data-testid="review-url" data-url={reviewUrl(entry.token)} className="truncate text-[12.5px] text-ink-3">{reviewUrl(entry.token).replace(/^https?:\/\//, "")}</p>
                      </>
                    ) : (
                      <>
                        <p className="text-ink-3"><b className="font-[650] text-ink">{entry.status === "changes" ? `${by} asked for changes` : entry.status === "approved" ? `${by} approved it` : "Replaced by a newer draft"}</b>{entry.decidedAt ? ` · ${day(entry.decidedAt)}` : ""}, on the draft shared {weekdayDay(entry.createdAt, locale, ctx.timeZone)}</p>
                        {entry.decisionNote && (
                          <p className="mt-1.5 flex items-start gap-2">
                            <Avatar handle={deal.counterpartyHandle} name={by} size={22} />
                            <span className="min-w-0 rounded-[10px] bg-inset px-2.5 py-1.5 text-[12.8px] text-ink"><bdi>{entry.decisionNote}</bdi>{place > 0 && <span className="ml-2 inline-flex items-center gap-1 whitespace-nowrap text-[11.8px] font-semibold text-ink-3"><Check aria-hidden size={11} />v{links[0]!.round} sent since</span>}</span>
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="flex flex-wrap items-center gap-x-3 border-t border-hairline px-3 py-2.5 text-[12.5px] leading-[18px] text-ink-3">
            {state === "changes" ? <>Fix them in your editor, then share v{link.round + 1}. Nothing is sent from here.</> : <>Paste the link to {who} in your chat or email. Their answer shows here and in History.<button type="button" disabled={busy} onClick={() => void turnOff()} className="dd-press dd-hit font-semibold text-ink-2 hover:text-danger">Turn off link</button></>}
          </p>
        </div>
      </div>
    );
  })();


  return (
    <div className="flex flex-col gap-3" data-testid="tab-review">
      {body}
      {on && over && state === "changes" && !anyway && (
        <div className="rounded-xl bg-[color-mix(in_oklab,var(--dd-waiting-tint)_45%,var(--dd-surface))] px-4 py-3 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-hero-waiting)_45%,transparent)]" data-testid="rounds-over">
          <p className="text-eyebrow uppercase text-waiting">When rounds run over</p>
          <p className="mt-1 text-[14.5px] font-[650] text-ink">{Who} asked for a {ordinal(used)} round on {name}</p>
          <p className="mt-1 text-[13px] leading-5 text-ink-2">You agreed {included} {pluralize(included!, "round")}. Extra rounds are usually paid.</p>
          <p className="mt-2 rounded-xl bg-surface px-3 py-2 text-[14px] text-ink">“{extraRevisionNote(name, used, included!)}”</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button variant="primary" icon={Copy} onClick={() => void copyText(extraRevisionNote(name, used, included!), "Note copied. Paste it in your reply.")}>Copy note</Button>
            <Button variant="ghost" onClick={() => setAnyway(true)}>Do it anyway</Button>
          </div>
          <p className="mt-2 text-caption text-ink-3">A draft only. Nothing goes to the brand from here.</p>
        </div>
      )}
      {notAgreed && (used > 0 || reviewRound(deal, item.id) > 0) && (
        <p className="rounded-xl px-3 py-2.5 text-[13px] leading-5 text-ink-2 shadow-[inset_0_0_0_1px_var(--dd-hairline)]">
          Revisions: <b className="font-semibold text-waiting">not agreed</b> · {used} used
          <button type="button" onClick={() => void copyText(askAboutTerms(["revisions"], deal, contactNameOf(deal)), "Question copied. Paste it in your reply.")} className="dd-press dd-hit ml-3 inline-flex items-center gap-1.5 font-semibold text-brand hover:text-brand-strong"><Copy aria-hidden size={13} />Copy a question to agree a number</button>
        </p>
      )}
      {approved && links.length > 1 && (
        <ul aria-label="Earlier rounds" className="flex flex-col gap-1.5">
          {links.slice(1).map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-baseline gap-x-2 text-[14px] text-ink-2">
              <span className="inline-flex h-5 items-center rounded-md bg-inset px-1.5 text-label font-semibold text-ink-2">v{entry.round}</span>
              <span className="font-semibold text-ink">{entry.status === "changes" ? "Changes asked" : entry.status === "approved" ? "Approved" : "Replaced"}</span>
              {entry.decidedAt && <span>· {day(entry.decidedAt)}</span>}
              {entry.decisionNote && <span className="min-w-0 truncate">· “{entry.decisionNote}”</span>}
            </li>
          ))}
        </ul>
      )}
      {sharing !== null && <ReviewSheet deal={deal} item={item} round={sharing} onClose={() => setSharing(null)} />}
    </div>
  );
}
