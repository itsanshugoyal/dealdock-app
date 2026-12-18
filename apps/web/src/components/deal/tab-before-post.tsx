"use client";

import { useState } from "react";
import { Check, Copy, Link2, Pencil } from "lucide-react";
import type { DealDeliverable, DealDto } from "@dealdock/core";
import { postChecks, tickedAfter, type PostCheck } from "../../lib/post-checks";
import { weekdayDateTime } from "../../lib/deal-words";
import { appStore } from "../../lib/use-demo";
import { copyText } from "../brand-review";
import { BriefSheet, EMPTY_BRIEF } from "../deal-work";
import { PostQuestionLine } from "../detection";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { toastAction } from "../ui/toast";
import { MarkPostedForm } from "./tab-results";

/**
 * Before you post (08 · D): the brand's asks from the brief, then the disclosure items (ASCI), as ticks saved for this
 * piece only (disclosure ticks stay the deal's). All ticked reads "All N checks done" and moves Next up to posting.
 */
export function TabBeforePost({ deal, item, now, timeZone, locale }: { deal: DealDto; item: DealDeliverable; now: number; timeZone: string; locale: string }) {
  const [ticking, setTicking] = useState<{ checked: string[]; disclosure: string[] } | null>(null);
  const view = ticking ? { terms: { ...deal.terms, disclosure: ticking.disclosure, brief: deal.terms.brief ? { ...deal.terms.brief, checked: ticking.checked } : deal.terms.brief } } : deal;
  const { checks, done, total } = postChecks(view, ticking ? { checked: ticking.checked } : item);
  const [posting, setPosting] = useState(false);
  const [editing, setEditing] = useState(false);
  const posted = Boolean(item.postUrl) || item.done || item.status === "posted" || item.status === "results";
  const brief = deal.terms.brief ?? null;

  const tick = async (check: PostCheck, on: boolean) => {
    const next = tickedAfter(deal, item, check, on);
    setTicking(next);
    await toastAction(async () => {
      await appStore.updateDeliverable(deal.id, item.id, { checked: next.checked });
      if (JSON.stringify(next.disclosure) !== JSON.stringify(deal.terms.disclosure)) await appStore.updateDeal(deal.id, { terms: { disclosure: next.disclosure } });
    }, { fallback: "That didn't save. Try again." });
    setTicking(null);
  };

  const group = (title: string, hint: string, list: PostCheck[]) => list.length === 0 ? null : (
    <fieldset className="min-w-0">
      <legend className="flex w-full items-baseline justify-between gap-2 text-[15px] font-semibold text-ink">{title}<span className="text-label font-normal text-ink-3">{hint}</span></legend>
      <ul className="mt-1 flex flex-col">
        {list.map((check) => (
          <li key={`${check.kind}-${check.id}`}>
            <label className="flex min-h-11 cursor-pointer items-start gap-3 border-t border-hairline py-2 text-[14px] text-ink first:border-t-0">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-brand" checked={check.on} onChange={(event) => void tick(check, event.target.checked)} />
              <span className="min-w-0">
                <span className={cx("block", check.on && "text-ink-2")}>{check.label}</span>
                {check.detail && <span className="block break-words text-caption text-ink-3">{check.detail}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );

  const briefChecks = checks.filter((check) => check.kind === "brief");
  const disclosure = checks.filter((check) => check.kind === "disclosure");
  const captionBits = [brief?.hashtags.join(" "), brief?.mentions.join(" "), brief?.promoCode].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-4" data-testid="tab-post">
      {total > 0 && done === total ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-money-tint px-4 py-3">
          <Check aria-hidden size={20} className="shrink-0 text-recovered" />
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-[16px] font-semibold text-ink">All {total} checks done</p>
            <p className="text-[14px] text-ink-2">{item.goLiveAt ? `Ready for ${weekdayDateTime(item.goLiveAt, locale, timeZone)}.` : "Ready when you are."}</p>
          </div>
          {captionBits && <Button variant="secondary" icon={Copy} onClick={() => void copyText(captionBits, "Caption bits copied.")}>Copy caption bits</Button>}
        </div>
      ) : (
        <p className="text-[14px] text-ink-2">{done} of {total} checks done. Tick each one as you go; they save for this piece only.</p>
      )}
      <div className={cx("grid gap-x-8 gap-y-4", briefChecks.length > 0 && disclosure.length > 0 && "lg:grid-cols-2")}>
        {group("From the brief", "Tick as you go", briefChecks)}
        {group("Disclosure (ASCI)", "Tick as you go", disclosure)}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing(true)}>{brief ? "Edit the brief" : "Add the brief"}</Button>
        {!brief && <p className="text-caption text-ink-3">Add the brand&apos;s hashtags, tags, links, code and talking points to check them here before you post.</p>}
      </div>
      {editing && <BriefSheet deal={deal} brief={brief ?? EMPTY_BRIEF} onClose={() => setEditing(false)} />}
      <PostQuestionLine deal={deal} item={item} now={now} />
      {!posted && (posting ? <MarkPostedForm deal={deal} item={item} timeZone={timeZone} onDone={() => setPosting(false)} /> : (
        <div><Button variant={total > 0 && done === total ? "primary" : "secondary"} icon={Link2} onClick={() => setPosting(true)}>Mark posted…</Button></div>
      ))}
    </div>
  );
}
