"use client";

import { useState } from "react";
import { Check, Copy, MessageSquareText, Timer } from "lucide-react";
import { isContentDeliverable, isStoryDeliverable, PostUrlSchema, resultsDueAt, type DealDeliverable, type DealDto } from "@dealdock/core";
import { endOfDayIso } from "../../lib/deals";
import { dayKey } from "../../lib/format";
import { contactNameOf, pieceResultsText, shortPieceName, weekdayDate, weekdayDateTime, weekdayDay, type MoneyWordsContext } from "../../lib/deal-words";
import { runUndoable } from "../../lib/undo";
import { errorMessage } from "../../lib/snapshot";
import { appStore, useSettings } from "../../lib/use-demo";
import { copyText } from "../brand-review";
import { PostRow } from "../deals";
import { Button } from "../ui/button";
import { ChannelMark } from "../ui/channel-mark";
import { TextField } from "../ui/field";
import { toast, toastAction } from "../ui/toast";
import { cx } from "../ui/cx";
import { CoverTile } from "./cover-tile";

/** The post's link and day (08 · D "Mark posted…"). It undoes for as long as the undo window runs. */
export function MarkPostedForm({ deal, item, timeZone, onDone }: { deal: DealDto; item: DealDeliverable; timeZone: string; onDone: () => void }) {
  const today = dayKey(Date.now(), timeZone);
  const [link, setLink] = useState("");
  const [day, setDay] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!PostUrlSchema.safeParse(link.trim()).success) { setError("Use the post's full link, starting with https://"); return; }
    if (!day || day > today) { setError("Choose today or an earlier day."); return; }
    setBusy(true);
    setError(null);
    const before = deal.terms.deliverables;
    try {
      const postedAt = day === today ? new Date().toISOString() : endOfDayIso(day, timeZone);
      await appStore.updateDeal(deal.id, { terms: { deliverables: before.map((entry) => (entry.id === item.id ? { ...entry, postUrl: link.trim(), postedAt, done: true } : entry)) } });
      runUndoable({ message: `${item.label} marked posted.`, commit: async () => {}, reverse: () => appStore.updateDeal(deal.id, { terms: { deliverables: before } }), onUndo: () => toast(`${item.label}: back to not posted.`) });
      onDone();
    } catch (failure) {
      setError(errorMessage(failure, "That didn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="flex flex-col gap-3 rounded-xl bg-inset/45 px-4 py-3 shadow-[inset_0_0_0_1px_var(--dd-hairline)]" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <p className="text-[14.5px] font-[650] text-ink">Where did you post it?</p>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
        <TextField label="Post link" type="url" inputMode="url" value={link} placeholder="https://www.instagram.com/reel/…" maxLength={500} onChange={(event) => setLink(event.target.value)} error={error ?? undefined} />
        <TextField label="Posted on" type="date" max={today} value={day} onChange={(event) => setDay(event.target.value)} />
      </div>
      <div className="flex gap-2">
        <Button type="submit" variant="primary" icon={Check} loading={busy} loadingLabel="Saving…">Mark posted</Button>
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

/** Hours left to save a story's numbers: Instagram keeps them for 24 hours. */
const storyHoursLeft = (item: DealDeliverable, now: number) => (item.postedAt ? Math.max(0, Math.ceil((Date.parse(item.postedAt) + 86_400_000 - now) / 3_600_000)) : null);

/**
 * Results (08 · E): before it's live, when the numbers start and when results are due; once live, the post's link and
 * its numbers (typed or fetched), "Copy results" and "Mark sent". A story's numbers last a day, so it counts the hours.
 */
export function TabResults({ deal, item, now, ctx, index }: { deal: DealDto; item: DealDeliverable; now: number; ctx: MoneyWordsContext; index: number }) {
  const locale = ctx.locale ?? "en-IN";
  const settings = useSettings();
  const [busy, setBusy] = useState(false);
  const who = contactNameOf(deal) ?? "the brand";
  const posted = Boolean(item.postUrl) || item.done || item.status === "posted" || item.status === "results";
  const story = isStoryDeliverable(item.label);
  const sent = item.status === "results";
  const due = resultsDueAt(deal, item);
  const hours = story && posted ? storyHoursLeft(item, now) : null;
  const copy = () => copyText(pieceResultsText(deal, item, ctx), "Results message copied. Paste it in your reply.");

  if (!posted) {
    return (
      <div className="flex items-center gap-4" data-testid="tab-results">
        <CoverTile item={item} index={index} seed={deal.id} size={70} height={110} />
        <div className="min-w-0">
          <p className="text-[14.5px] font-[650] text-ink">Numbers start after {shortPieceName(item.label)} goes live</p>
          <p className="mt-1 max-w-[70ch] text-[13px] leading-5 text-ink-2">
            {item.goLiveAt ? `${weekdayDateTime(item.goLiveAt, locale, ctx.timeZone)}. ` : ""}
            Once it&apos;s up, add its link here, then its numbers.{" "}
            {story ? "Instagram keeps story numbers for 24 hours." : `Results are due to ${who} ${deal.terms.resultsDueDays ?? 7} days after it goes live, as agreed.`}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3" data-testid="tab-results">
      {story && hours !== null && !sent && (
        <p className={cx("inline-flex h-[26px] items-center gap-1.5 self-start rounded-lg px-2 text-[12.5px] font-semibold", hours <= 6 ? "bg-waiting-tint text-waiting" : "bg-inset text-ink-2")}><Timer aria-hidden size={13} />{hours === 0 ? "Instagram may have dropped this story's numbers" : `${hours}h left to save the numbers`}</p>
      )}
      <div className="grid gap-4 sm:grid-cols-[112px_minmax(0,1fr)]">
        <span className="relative h-fit max-sm:hidden">
          <CoverTile item={item} index={index} seed={deal.id} size={112} title={shortPieceName(item.label)} />
          {isContentDeliverable(item) && <span aria-hidden className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-md bg-white"><ChannelMark channel="instagram" size={14} /></span>}
        </span>
        <ul aria-label="Post and numbers" className="min-w-0 self-center"><PostRow deal={deal} item={item} insights={settings.data?.insightsAvailable === true} panel /></ul>
      </div>
      {sent ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-inset/60 px-3.5 py-3">
          <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-primary text-on-primary"><Check size={16} /></span>
          <p className="min-w-0 flex-1 basis-56 text-[13px] leading-5 text-ink-2"><b className="font-[650] text-ink">Results sent to {who}</b>{item.metricsAt ? ` · ${weekdayDate(item.metricsAt, locale, ctx.timeZone)}` : ""}. You marked it sent.</p>
          <Button size="sm" variant="secondary" icon={Copy} onClick={() => void copy()}>Copy an update</Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl shadow-[inset_0_0_0_1px_var(--dd-hairline)]">
          <div className="flex flex-wrap items-center gap-2 bg-inset/45 px-3 py-2.5">
            <p className="flex min-w-0 flex-1 basis-52 items-center gap-2 text-[13.5px] text-ink-3"><MessageSquareText aria-hidden size={14} className="shrink-0 text-ink-2" /><span><b className="font-[650] text-ink">Results for {who}</b>{due ? ` · due ${weekdayDay(due, locale, ctx.timeZone)}` : ""}</span></p>
            <Button size="sm" variant="primary" icon={Copy} onClick={() => void copy()}>Copy results</Button>
            <Button size="sm" variant="secondary" icon={Check} loading={busy} onClick={async () => { setBusy(true); await toastAction(() => appStore.updateDeliverable(deal.id, item.id, { status: "results" }), { success: `Results for ${shortPieceName(item.label)} marked sent.`, fallback: "That didn't save. Try again." }); setBusy(false); }}>Mark sent</Button>
          </div>
          <p className="whitespace-pre-wrap break-words px-3 py-2.5 text-[13px] leading-5 text-ink-2">{pieceResultsText(deal, item, ctx)}</p>
          <p className="px-3 pb-2.5 text-[12px] text-ink-3">DealDock never sends it: you paste it to {who}.</p>
        </div>
      )}
    </div>
  );
}
