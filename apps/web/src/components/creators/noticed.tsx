"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronRight, CircleQuestionMark } from "lucide-react";
import { dayLong, dayShort, daysText, creatorFinds, clashKey, askName, otherDatesInstruction, promiseText, threadHref, type CreatorFind, type CreatorView, type WordsContext } from "../../lib/creators";
import { agoText, pluralize } from "../../lib/format";
import { setNotAClash, useNotClashes } from "../../lib/not-a-clash";
import { errorMessage } from "../../lib/snapshot";
import { appStore, useFeature } from "../../lib/use-demo";
import { Docky } from "../docky";
import { Button, buttonClasses } from "../ui/button";
import { cx } from "../ui/cx";
import { Avatar } from "../ui/sender";
import { toast } from "../ui/toast";
import type { CreatorSheetState } from "./sheets";

/** What a clash breaks, in one line: the promise, then the days asked for. */
export function clashText(view: Pick<CreatorView, "promises" | "first">, ask: Extract<CreatorFind, { kind: "clash" }>["ask"], locale: string): string {
  const note = view.promises.find((item) => item.dealId === ask.clash?.dealId);
  const promise = note ? promiseText(note).replace(/^Only (.+) brand: (.+)$/, `$2 is ${view.first}'s only $1 brand`) : `${ask.clash!.brand} has an exclusivity`;
  return `${promise} until ${dayLong(ask.clash!.until, locale)}. ${askName(ask)} asked for ${daysText(ask, locale)}.`;
}

/** Offer later dates (a draft to approve), or say it isn't a clash. */
export function ClashActions({ view, ask, ctx, primary = true, others = false }: { view: CreatorView; ask: Extract<CreatorFind, { kind: "clash" }>["ask"]; ctx: WordsContext; primary?: boolean; /** Other creators could take it: offer a shortlist (flag brandShortlist). */ others?: boolean }) {
  const shortlist = useFeature("brandShortlist");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const offer = async () => {
    setBusy(true);
    try {
      await appStore.generateDraft(ask.threadId, { instruction: otherDatesInstruction(ask, ctx.locale) });
      toast("Draft written. Read it before you send it.", { tone: "success" });
      router.push(threadHref(ask.threadId, view.creator.id));
    } catch (failure) {
      toast(errorMessage(failure, "The draft didn't work. Try again."), { tone: "error" });
      setBusy(false);
    }
  };
  const dismiss = () => {
    const key = clashKey(ask);
    setNotAClash(key, true);
    toast("Marked as not a clash.", { action: { label: "Undo", onClick: () => setNotAClash(key, false) } });
  };
  return (
    <span className="flex flex-wrap gap-2">
      <Button size="sm" variant={primary ? "primary" : "secondary"} loading={busy} loadingLabel="Writing…" onClick={() => void offer()}>Offer dates after {dayShort(ask.clash!.until, ctx.locale)}</Button>
      {others && shortlist && <Link href={`/shortlist?thread=${encodeURIComponent(ask.threadId)}`} className={buttonClasses({ variant: "secondary", size: "sm" })}>Suggest other creators</Link>}
      <Button size="sm" onClick={dismiss}>Not a clash</Button>
    </span>
  );
}

/** Docky's finds across creators. He only points: nothing changes until a person acts. */
export function CreatorsNoticed({ views, ctx, onSheet, className }: { views: readonly CreatorView[]; ctx: WordsContext; onSheet: (state: CreatorSheetState) => void; className?: string }) {
  const notClashes = useNotClashes();
  const finds = creatorFinds(views, notClashes);
  const row = "dd-press flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-surface/70";
  return (
    <section aria-labelledby="creators-noticed-title" data-testid="creators-noticed" className={cx("rounded-card p-3 shadow-card", finds.length ? "bg-docky-tint" : "bg-surface", className)}>
      <div className="flex items-center gap-2.5 px-2 pb-3 pt-1">
        <Docky mood={finds.length ? "curious" : "happy"} size={32} variant="head" />
        <h2 id="creators-noticed-title" className="min-w-0 flex-1 text-[16px] font-semibold tracking-[-0.01em] text-ink">Docky noticed</h2>
        {finds.length > 0 && <span className="text-label text-ink-2 tabular-nums">{finds.length}</span>}
      </div>
      {finds.length === 0 ? <p className="px-2 pb-2 text-[14px] leading-5 text-ink-2">All caught up. No clashing dates, missing prices or open questions.</p> : (
        <ul className="flex flex-col gap-1">
          {finds.map((find, index) => {
            const { view } = find;
            if (find.kind === "clash") {
              return (
                <li key={find.key} className="flex gap-3 rounded-2xl bg-surface p-3.5 shadow-card">
                  <Avatar handle={find.ask.handle} name={find.ask.name} size={28} />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14px] font-semibold leading-5 text-ink">{askName(find.ask)} may clash with {find.ask.clash!.brand}</h3>
                    <p className="mb-3 mt-1 text-caption leading-[18px] text-ink-2">{clashText(view, find.ask, ctx.locale)}</p>
                    <ClashActions view={view} ask={find.ask} ctx={ctx} primary={index === 0} others={views.length > 1} />
                  </div>
                </li>
              );
            }
            if (find.kind === "no_price") {
              return (
                <li key={find.key}>
                  <Link href={`/offers?account=${encodeURIComponent(view.creator.id)}`} className={row}>
                    <Avatar handle={view.creator.handle} name={view.creator.name} size={28} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] text-ink">{view.first} has no {find.what}</span>
                      <span className="block text-caption text-ink-3">{find.question.name ?? `@${find.question.handle}`} asked {agoText(Date.parse(find.question.askedAt), ctx.now, ctx.locale, ctx.timeZone)} · Add it to Offers</span>
                    </span>
                    <ChevronRight aria-hidden size={16} className="shrink-0 text-ink-3" />
                  </Link>
                </li>
              );
            }
            const count = view.creator.questions.length;
            return (
              <li key={find.key}>
                <button type="button" onClick={() => onSheet({ kind: "ask", id: view.creator.id })} className={row}>
                  <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface text-ink-2"><CircleQuestionMark size={16} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] text-ink">{count} {pluralize(count, "question")} only {view.first} can answer</span>
                    <span className="block text-caption text-ink-3">{count === 1 ? "Write the message" : "Ask them together, in one message"}</span>
                  </span>
                  <ChevronRight aria-hidden size={16} className="shrink-0 text-ink-3" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
