"use client";

import { useState } from "react";
import { Check, Copy, Timer } from "lucide-react";
import { isStoryDeliverable, PostUrlSchema, resultsDueAt, type DealDeliverable, type DealDto } from "@dealdock/core";
import { endOfDayIso } from "../../lib/deals";
import { dayKey } from "../../lib/format";
import { contactNameOf, pieceResultsText, shortPieceName, weekdayDate, weekdayDateTime, weekdayDay, type MoneyWordsContext } from "../../lib/deal-words";
import { runUndoable } from "../../lib/undo";
import { errorMessage } from "../../lib/snapshot";
import { appStore, useSettings } from "../../lib/use-demo";
import { copyText } from "../brand-review";
import { PostRow } from "../deals";
import { Button } from "../ui/button";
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
    <form className="flex flex-col gap-3 rounded-2xl bg-inset px-4 py-3" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <p className="text-[15px] font-semibold text-ink">Where did you post it?</p>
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
      <div className="flex items-center gap-4 rounded-2xl bg-inset px-4 py-4" data-testid="tab-results">
        <CoverTile item={item} index={index} size={56} muted />
        <div className="min-w-0">
          <p className="text-[16px] font-semibold text-ink">Numbers start after {shortPieceName(item.label)} goes live</p>
          <p className="mt-0.5 text-[14px] text-ink-2">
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
        <p className={cx("flex items-center gap-1.5 text-[14px] font-semibold", hours <= 6 ? "text-waiting" : "text-ink-2")}><Timer aria-hidden size={15} />{hours === 0 ? "Instagram may have dropped this story's numbers" : `${hours}h left to save the numbers`}</p>
      )}
      <ul aria-label="Post and numbers"><PostRow deal={deal} item={item} insights={settings.data?.insightsAvailable === true} /></ul>
      {sent ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-inset px-4 py-3">
          <Check aria-hidden size={20} className="shrink-0 text-ink-2" />
          <p className="min-w-0 flex-1 basis-56 text-[14px] text-ink-2"><b className="font-semibold text-ink">Results sent to {who}</b>{item.metricsAt ? ` · ${weekdayDate(item.metricsAt, locale, ctx.timeZone)}` : ""}. You marked it sent.</p>
          <Button variant="secondary" icon={Copy} onClick={() => void copy()}>Send an update</Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" icon={Copy} onClick={() => void copy()}>Copy results</Button>
          <Button variant="secondary" icon={Check} loading={busy} onClick={async () => { setBusy(true); await toastAction(() => appStore.updateDeliverable(deal.id, item.id, { status: "results" }), { success: `Results for ${shortPieceName(item.label)} marked sent.`, fallback: "That didn't save. Try again." }); setBusy(false); }}>Mark sent</Button>
          <span className="text-[14px] text-ink-3">{due ? `Due ${weekdayDay(due, locale, ctx.timeZone)}. ` : ""}DealDock never sends it: you paste it to {who}.</span>
        </div>
      )}
    </div>
  );
}
