"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, GraduationCap, ListChecks, Lock, PencilLine } from "lucide-react";
import { ALSO_READY, digestCounts, isNews } from "../lib/today-finds";
import { pluralize } from "../lib/format";
import { useCommand } from "../lib/commands";
import { DOCKY_HREF } from "../lib/frame";
import { useFeature } from "../lib/use-demo";
import type { Finds } from "../lib/use-finds";
import { Docky } from "./docky";
import { FindingNav } from "./docky-finding";
import { DraftedRows, draftedWords, FindLine, GroupLine, OpenFind, TeachRows, useFindSheets } from "./finds";
import { CardNote } from "./today-states";
import { FIGURE_LABEL } from "./ui/card-head";
import { cx } from "./ui/cx";

/**
 * Docky's finds on Today (design guide 06 · A): one find open on the left with everything it changes, the others on one
 * line each on the right, then what's drafted and what he'd like to learn. ‹ › and the lines move between them, so the
 * card never grows. The rest is on Docky's own page (flag dockyPage); while that's off, "See all" opens it in place.
 */
export function DockyFinds({ finds, away, creatorOf }: {
  finds: Finds;
  /** Docky knows the last visit: "while you were away" reads true. */
  away: boolean;
  creatorOf: (igAccountId: string | null) => string | null | undefined;
}) {
  const { ready, leads, renewals, review, text, now, deals, drafted, total, note } = finds;
  const page = useFeature("dockyPage");
  const { actions, sheets } = useFindSheets(deals, now);
  const [picked, setPicked] = useState<string | null>(null);
  const [seeAll, setSeeAll] = useState(false);
  // Docky in the rail opens Today here while his own page is off: /#finds from another page, the command while Today is open.
  const reveal = () => {
    if (!page) setSeeAll(true);
    requestAnimationFrame(() => {
      const section = document.getElementById("finds");
      section?.scrollIntoView({ block: "start" });
      section?.focus({ preventScroll: true });
    });
  };
  useCommand("open-finds", reveal);
  // Once, on arrival: the address asked for the finds.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (window.location.hash === "#finds") reveal(); }, []);
  if (total === 0) return null;

  // The open find, or the first one once the open one was handled.
  const at = Math.max(0, ready.findIndex((find) => find.key === picked));
  const open = ready[at] ?? null;
  const news = ready.filter(isNews).length;
  const others = ready.filter((find) => find !== open);
  const shown = seeAll ? others : others.slice(0, ALSO_READY);
  const step = (by: 1 | -1) => { const next = ready[at + by]; if (next) setPicked(next.key); };
  // With his page off, the drafts and the messages to teach open in the card.
  const lists = !page && (seeAll || !open);
  const more = others.length > ALSO_READY || drafted > 0 || review.length > 0;
  const draftedText = draftedWords(leads.length, renewals.length);
  const waiting = (drafted > 0 || review.length > 0) && !lists;
  const waitingLines = (
    <>
      {drafted > 0 && <GroupLine icon={<PencilLine size={15} />} tone="bg-docky-tint text-docky-ink" title="Drafted for you" ask={draftedText} count={drafted} label={`Drafted for you: ${draftedText}`} {...(page ? { href: `${DOCKY_HREF}#drafted` } : { onClick: () => setSeeAll(true) })} />}
      {review.length > 0 && <GroupLine icon={<GraduationCap size={15} />} tone="bg-inset text-ink-2" title="Teach me" ask="messages I'm unsure of" count={review.length} label={`Teach me: ${review.length} ${pluralize(review.length, "message")} I'm unsure of`} {...(page ? { href: `${DOCKY_HREF}#teach` } : { onClick: () => setSeeAll(true) })} />}
    </>
  );
  return (
    <section id="finds" tabIndex={-1} aria-labelledby="finds-title" className="scroll-mt-6 overflow-hidden rounded-card bg-surface shadow-card outline-none">
      <div className="dd-finds-head flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-hairline px-4 py-3 md:px-5">
        <span aria-hidden className="-mb-1 shrink-0"><Docky mood="happy" size={42} still /></span>
        <div className="min-w-0 flex-1 basis-52 max-sm:basis-0">
          <h2 id="finds-title" className="text-[15px] font-[650] leading-5 tracking-[-0.015em] text-ink">{total} {pluralize(total, "thing")} I found {away ? "while you were away" : "for you"}</h2>
          <p className="mt-px flex items-center gap-1 text-[12.5px] leading-[18px] text-ink-3"><Lock aria-hidden size={11} className="shrink-0" />Only you see these · nothing changes until you apply</p>
        </div>
        <p className="text-[12.5px] text-ink-2 max-sm:hidden">{digestCounts({ ready: ready.length - news, news, drafted, teach: review.length })}</p>
        <FindingNav at={at} count={ready.length} onStep={step} what="find" />
      </div>
      {open ? (
        <div className={cx("grid gap-x-5 gap-y-4 p-4 md:p-5", (others.length > 0 || waiting) && "lg:grid-cols-[minmax(0,1.22fr)_minmax(0,1fr)]")}>
          <OpenFind key={open.key} find={open} text={text} now={now} creatorOf={creatorOf} actions={actions} className="dd-fade-in lg:self-start" />
          {(others.length > 0 || waiting) && (
            <div className="min-w-0 lg:border-l lg:border-hairline lg:pl-5">
              {others.length > 0 && (
                <>
                  <h3 className={cx(FIGURE_LABEL, "mb-1 mt-1")}>Also ready · {others.length}</h3>
                  <ul aria-label="Also ready">{shown.map((find) => <FindLine key={find.key} find={find} text={text} now={now} onOpen={() => setPicked(find.key)} />)}</ul>
                </>
              )}
              {waiting && (
                <>
                  <h3 className={cx(FIGURE_LABEL, "mb-1", others.length > 0 ? "mt-3.5" : "mt-1")}>Waiting for you</h3>
                  <ul aria-label="Waiting for you">{waitingLines}</ul>
                </>
              )}
            </div>
          )}
        </div>
      ) : waiting && <ul aria-label="Waiting for you" className="px-4 py-2 md:px-5">{waitingLines}</ul>}
      {lists && (
        <div className={cx("flex flex-col gap-4 px-4 pb-3 md:px-5", open ? "border-t border-hairline pt-4" : "pt-3")}>
          {drafted > 0 && <div><h3 className={FIGURE_LABEL}>Drafted for you · {drafted}</h3><DraftedRows leads={leads} renewals={renewals} onPitch={actions.onPitch} /></div>}
          {review.length > 0 && <div><h3 className={FIGURE_LABEL}>Teach me · {review.length}</h3><TeachRows threads={review} now={now} limit={5} /></div>}
        </div>
      )}
      {note && <CardNote>{note}</CardNote>}
      {page ? (
        <Link href={DOCKY_HREF} className="group flex items-center gap-2.5 border-t border-hairline bg-inset/40 px-4 py-2.5 text-[13px] text-ink-2 md:px-5">
          <ListChecks aria-hidden size={15} className="shrink-0 text-ink-3" />
          <span className="min-w-0 flex-1 truncate">Review one at a time<span className="max-sm:hidden"> on Docky&apos;s page</span></span>
          <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand group-hover:text-brand-strong">See all {total}<ChevronRight aria-hidden size={14} /></span>
        </Link>
      ) : more && open && (
        <div className="flex items-center gap-2.5 border-t border-hairline bg-inset/40 px-4 py-2.5 text-[13px] text-ink-2 md:px-5">
          <ListChecks aria-hidden size={15} className="shrink-0 text-ink-3" />
          <span className="min-w-0 flex-1 truncate">Review one at a time. Nothing is sent from here.</span>
          <button type="button" aria-expanded={seeAll} onClick={() => setSeeAll((value) => !value)} className="dd-press dd-hit inline-flex shrink-0 items-center gap-1 rounded-md font-semibold text-brand hover:text-brand-strong">{seeAll ? "Show less" : `See all ${total}`}<ChevronDown aria-hidden size={14} className={cx("transition-transform", seeAll && "rotate-180")} /></button>
        </div>
      )}
      {sheets}
    </section>
  );
}
