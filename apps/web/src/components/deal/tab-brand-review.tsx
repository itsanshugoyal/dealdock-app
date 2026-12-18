"use client";

import { useState } from "react";
import { Check, Copy, Eye, Link2, MessageSquareText, Share2 } from "lucide-react";
import { extraRevisionNote, reviewMessage, reviewState, type DealDeliverable, type DealDto, type PieceTab, type ReviewLinkDto } from "@dealdock/core";
import { askAboutTerms, contactNameOf, reviewRound, weekdayDate, weekdayDay, type MoneyWordsContext } from "../../lib/deal-words";
import { deliverableName } from "../../lib/deals";
import { pluralize } from "../../lib/format";
import { appStore, useFeature } from "../../lib/use-demo";
import { copyText, reviewUrl, ReviewSheet } from "../brand-review";
import { Button } from "../ui/button";
import { toastAction } from "../ui/toast";
import { BrandApprovedButton } from "./brand-approved";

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
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-review-tint px-4 py-3">
          <Check aria-hidden size={20} className="shrink-0 text-review" />
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-[16px] font-semibold text-review">Approved by {by}{round ? ` · round ${round}` : ""}</p>
            <p className="text-[14px] text-ink-2">{when ? `${weekdayDate(when, locale, ctx.timeZone)} · ` : ""}{via}{state === "approved" && link?.decisionNote ? <> · “{link.decisionNote}”</> : null}</p>
          </div>
          {item.status === "approved" && <button type="button" onClick={() => onTab("post")} className="dd-press text-[14px] font-semibold text-review hover:underline">Before you post →</button>}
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
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-edge px-4 py-6 text-center">
          <Share2 aria-hidden size={20} className="text-ink-2" />
          <p className="text-[16px] font-semibold text-ink">{state === "expired" ? `The link to ${who} expired without an answer` : `Share ${name}'s draft with ${who}`}</p>
          <p className="max-w-[46ch] text-[14px] text-ink-2">Paste a link to the draft (Drive, Dropbox, Frame.io). DealDock makes a private review link for you to copy.</p>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            <Button variant="primary" icon={Link2} onClick={() => setSharing(state === "expired" ? link!.round + 1 : 1)}>{state === "expired" ? "Make a new link" : "Paste a link"}</Button>
            <BrandApprovedButton deal={deal} item={item} />
          </div>
          <p className="text-caption text-ink-3">{who} needs no account. Nothing is sent: you paste the link to them.</p>
        </div>
      );
    }
    if (state === "changes") {
      return (
        <div className="rounded-2xl bg-inset px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="min-w-0 flex-1 basis-56 text-[15px] font-semibold text-ink">Round {link.round} · {link.decidedBy ?? who} asked for changes{link.decidedAt && <span className="font-normal text-ink-3"> · {day(link.decidedAt)}</span>}</p>
            <BrandApprovedButton deal={deal} item={item} />
            <Button variant="primary" icon={Share2} onClick={() => setSharing(link.round + 1)}>Share v{link.round + 1}</Button>
          </div>
          {link.decisionNote && <p className="mt-2 rounded-xl bg-surface px-3 py-2 text-[14px] text-ink">“{link.decisionNote}”</p>}
          <p className="mt-2 text-caption text-ink-3">Fix them in your editor, then share v{link.round + 1}. Nothing is sent from here.</p>
        </div>
      );
    }
    return (
      <div className="rounded-2xl bg-review-tint px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Link2 aria-hidden size={20} className="shrink-0 text-review" />
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-[16px] font-semibold text-ink">Review link ready · v{link.round}</p>
            <p data-testid="review-url" data-url={reviewUrl(link.token)} className="truncate text-[14px] text-ink-2">{reviewUrl(link.token).replace(/^https?:\/\//, "")} · open until {weekdayDay(link.expiresAt, locale, ctx.timeZone)}</p>
          </div>
          <BrandApprovedButton deal={deal} item={item} />
          <Button variant="primary" icon={Copy} onClick={() => void copyText(reviewMessage(name, reviewUrl(link.token), link.round), "Link copied. Paste it to " + who + "; DealDock doesn't send it.")}>Copy link</Button>
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 text-[14px] text-ink-2">
          Paste it to {who} in your chat or email. When they open it, approve or leave notes, it shows here and in History.
          <button type="button" disabled={busy} onClick={() => void turnOff()} className="dd-press text-label font-semibold text-ink-3 hover:text-danger">Turn off link</button>
        </p>
      </div>
    );
  })();

  return (
    <div className="flex flex-col gap-3" data-testid="tab-review">
      {body}
      {on && over && state === "changes" && !anyway && (
        <div className="rounded-2xl bg-waiting-tint px-4 py-3" data-testid="rounds-over">
          <p className="text-eyebrow uppercase tracking-[0.08em] text-waiting">When rounds run over</p>
          <p className="mt-1 text-[16px] font-semibold text-ink">{who} asked for a {ordinal(used)} round on {name}</p>
          <p className="mt-1 text-[14px] text-ink-2">You agreed {included} {pluralize(included!, "round")}. Extra rounds are usually paid.</p>
          <p className="mt-2 rounded-xl bg-surface px-3 py-2 text-[14px] text-ink">“{extraRevisionNote(name, used, included!)}”</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button variant="primary" icon={Copy} onClick={() => void copyText(extraRevisionNote(name, used, included!), "Note copied. Paste it in your reply.")}>Copy note</Button>
            <Button variant="ghost" onClick={() => setAnyway(true)}>Do it anyway</Button>
          </div>
          <p className="mt-2 text-caption text-ink-3">A draft only. Nothing goes to the brand from here.</p>
        </div>
      )}
      {notAgreed && (used > 0 || reviewRound(deal, item.id) > 0) && (
        <p className="rounded-2xl border border-hairline px-4 py-3 text-[14px] text-ink-2">
          Revisions: <b className="font-semibold text-waiting">not agreed</b> · {used} used
          <button type="button" onClick={() => void copyText(askAboutTerms(["revisions"], deal, contactNameOf(deal)), "Question copied. Paste it in your reply.")} className="dd-press mt-1 flex items-center gap-1.5 font-semibold text-waiting hover:underline"><MessageSquareText aria-hidden size={14} />Copy a question to agree a number</button>
        </p>
      )}
      {links.length > 1 && (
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
