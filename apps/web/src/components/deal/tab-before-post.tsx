"use client";

import { useState } from "react";
import { BadgeCheck, Check, ClipboardList, Copy, Link2, Pencil } from "lucide-react";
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

  const group = (title: string, Icon: typeof Check, list: PostCheck[]) => list.length === 0 ? null : (
    <fieldset className="min-w-0 rounded-xl bg-inset/45 px-3.5 pb-1.5 pt-3 shadow-[inset_0_0_0_1px_var(--dd-hairline)]">
      <legend className="float-left flex w-full items-center gap-2 text-[13.5px] font-[650] leading-5 text-ink"><Icon aria-hidden size={14} className="text-ink-3" />{title}<span className="ml-auto text-[12px] font-normal text-ink-3">{list.filter((check) => check.on).length} of {list.length}</span></legend>
      <ul className="clear-both flex flex-col pt-1">
        {list.map((check) => (
          <li key={`${check.kind}-${check.id}`} className="border-t border-hairline first:border-t-0">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 py-2 text-[13px] text-ink">
              <input type="checkbox" className="dd-check dd-check-round" checked={check.on} onChange={(event) => void tick(check, event.target.checked)} />
              <span className="min-w-0">
                <span className={cx("block leading-[18px]", check.on ? "text-ink-2" : "font-semibold")}>{check.label}</span>
                {check.detail && <span className="block break-words text-[12px] leading-4 text-ink-3">{check.detail}</span>}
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
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-inset/60 px-4 py-3">
          <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-primary text-on-primary"><Check size={17} /></span>
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-[14.5px] font-[650] text-ink">All {total} checks done</p>
            <p className="text-[12.5px] leading-[18px] text-ink-3">{item.goLiveAt ? `Ready for ${weekdayDateTime(item.goLiveAt, locale, timeZone)}.` : "Ready when you are."}</p>
          </div>
          {captionBits && <Button variant="secondary" icon={Copy} onClick={() => void copyText(captionBits, "Caption bits copied.")}>Copy caption bits</Button>}
        </div>
      ) : (
        <p className="text-[13px] leading-5 text-ink-2"><b className="font-[650] text-ink">{done} of {total} checks done.</b> Tick each one as you go; they save for this piece only.</p>
      )}
      <div className={cx("grid items-start gap-3", briefChecks.length > 0 && disclosure.length > 0 && "lg:grid-cols-2")}>
        {group("From the brief", ClipboardList, briefChecks)}
        {group("Disclosure (ASCI)", BadgeCheck, disclosure)}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing(true)}>{brief ? "Edit the brief" : "Add the brief"}</Button>
        {!brief && <p className="text-[12.5px] text-ink-3">Add the brand&apos;s hashtags, tags, links, code and talking points to check them here before you post.</p>}
      </div>
      {editing && <BriefSheet deal={deal} brief={brief ?? EMPTY_BRIEF} onClose={() => setEditing(false)} />}
      <PostQuestionLine deal={deal} item={item} now={now} />
      {!posted && (posting ? <MarkPostedForm deal={deal} item={item} timeZone={timeZone} onDone={() => setPosting(false)} /> : (
        <div><Button variant={total > 0 && done === total ? "primary" : "secondary"} icon={Link2} onClick={() => setPosting(true)}>Mark posted…</Button></div>
      ))}
    </div>
  );
}
