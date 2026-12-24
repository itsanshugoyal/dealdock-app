"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { ChevronRight, UserPlus } from "lucide-react";
import { creatorHref, creatorLine, monthText, nextWords, replyNote, type CreatorView, type WordsContext } from "../../lib/creators";
import { weekdayDay } from "../../lib/deal-words";
import { pluralize } from "../../lib/format";
import { useFeature } from "../../lib/use-demo";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { MoneyValue } from "../ui/money-value";
import { Avatar } from "../ui/sender";
import { MiniBars, NextButton, NextIcon } from "./parts";
import type { CreatorSheetState } from "./sheets";

const exact = (minor: number, className?: string) => <MoneyValue minor={minor} mode="exact" kind="neutral" className={cx("font-semibold", className)} />;

/** What's owed, with the late part in amber, else when the next part is due. */
export function OwedNote({ view, ctx }: { view: CreatorView; ctx: WordsContext }) {
  const invoices = useFeature("invoices");
  if (view.owed.lateMinor > 0) return <span className="font-semibold text-waiting"><MoneyValue minor={view.owed.lateMinor} mode="exact" /> late</span>;
  if (view.owed.next) return <>Next due {weekdayDay(view.owed.next.at, ctx.locale, ctx.timeZone)}</>;
  if (view.owed.agreedMinor > 0) return <><MoneyValue minor={view.owed.agreedMinor} mode="exact" /> agreed, {invoices ? "not invoiced" : "not paid yet"}</>;
  return <>{view.openDeals.length ? "Nothing to pay" : "No open deals"}</>;
}

export function EarnedNote({ view, ctx }: { view: CreatorView; ctx: WordsContext }) {
  if (view.firstMonth) return <>{view.earnedMinor > 0 ? "First month with sales" : "No sales yet"}</>;
  return view.lastMonth ? <><MoneyValue minor={view.lastMonth.minor} mode="exact" /> in {monthText(view.lastMonth.month, ctx.locale, "short")}</> : null;
}

export const monthsLabel = (view: CreatorView, ctx: WordsContext, money: (minor: number) => string): string =>
  `Earned by month: ${view.creator.earned.map((item) => `${monthText(item.month, ctx.locale)} ${money(item.minor)}`).join(", ")}`;

/**
 * Every creator on one screen, whoever needs the team first at the top, each
 * with one thing to do next. The row opens the creator's page; its buttons do
 * what they say.
 */
export function CreatorsTable({ views, ctx, money, month, onSheet }: {
  views: readonly CreatorView[];
  ctx: WordsContext;
  money: (minor: number) => string;
  /** "December" */
  month: string;
  onSheet: (state: CreatorSheetState) => void;
}) {
  const router = useRouter();
  const open = (id: string) => (event: MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("a,button") || window.getSelection()?.toString()) return;
    router.push(creatorHref(id));
  };
  const total = { reply: 0, owed: 0, earned: 0 };
  for (const view of views) { total.reply += view.reply.count; total.owed += view.owed.owedMinor; total.earned += view.earnedMinor; }
  const head = "px-3 py-3 text-left text-[13px] font-semibold text-ink-3";
  const sub = "mt-0.5 block text-caption text-ink-3";
  return (
    <div className="overflow-hidden rounded-card bg-surface shadow-card">
      <table className="w-full table-fixed text-[15px] text-ink">
        <caption className="sr-only">Creators, the one who needs you first at the top</caption>
        <colgroup>
          <col className="w-[23%] xl:w-[19%]" />
          <col />
          <col className="w-[12%] xl:w-[10%]" />
          <col className="w-[15%] xl:w-[11%]" />
          <col className="w-[15%] xl:w-[19%]" />
          <col className="w-0 xl:w-[11%]" />
          <col className="w-11" />
        </colgroup>
        <thead>
          <tr className="border-b border-hairline">
            <th scope="col" className={cx(head, "pl-5")}>Creator</th>
            <th scope="col" className={cx(head, "text-ink")}>Do next</th>
            <th scope="col" className={head}>To reply</th>
            <th scope="col" className={head}>Owed</th>
            <th scope="col" className={head}>Earned in {month}</th>
            <th scope="col" className={cx(head, "max-xl:hidden")}>Looked after by</th>
            <th scope="col"><span className="sr-only">Open</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline">
          {views.map((view, index) => {
            const { creator } = view;
            const words = nextWords(view.next, view, ctx);
            return (
              <tr key={creator.id} data-testid="creator-row" onClick={open(creator.id)} className="cursor-pointer align-middle transition-colors duration-140 hover:bg-[color-mix(in_oklab,var(--dd-surface)_95%,var(--dd-ink))]">
                <th scope="row" className="py-4 pl-5 pr-3 text-left font-normal">
                  <Link href={creatorHref(creator.id)} className="flex min-w-0 items-center gap-3 rounded-lg">
                    <Avatar handle={creator.handle} name={creator.name} size={44} channel="instagram" className={creator.connected ? undefined : "grayscale"} />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">@{creator.handle}</span>
                      <span className="mt-0.5 block truncate text-caption text-ink-3">{creatorLine(creator, ctx.locale, ctx.timeZone)}</span>
                    </span>
                  </Link>
                </th>
                <td className="px-3 py-4">
                  <span className="flex items-center gap-3">
                    <NextIcon kind={view.next.kind} late={words.late} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold" title={words.title}>{words.title}</span>
                      <span className={sub}>{words.sub}</span>
                    </span>
                    {words.action && <NextButton action={words.action} words={words} variant={index === 0 ? "primary" : "secondary"} onSheet={(kind) => onSheet({ kind, id: creator.id })} />}
                  </span>
                </td>
                <td className="px-3 py-4"><span className="font-semibold tabular-nums">{view.reply.count}</span><span className={sub}>{replyNote(view.reply, ctx)}</span></td>
                <td className="px-3 py-4">{exact(view.owed.owedMinor)}<span className={sub}><OwedNote view={view} ctx={ctx} /></span></td>
                <td className="px-3 py-4">
                  <span className="flex items-center justify-between gap-3">
                    <span className="min-w-0">{exact(view.earnedMinor)}<span className={sub}><EarnedNote view={view} ctx={ctx} /></span></span>
                    {!view.firstMonth && <MiniBars months={creator.earned} label={monthsLabel(view, ctx, money)} className="max-xl:hidden" />}
                  </span>
                </td>
                <td className="px-3 py-4 max-xl:hidden">
                  {view.who
                    ? <button type="button" onClick={() => onSheet({ kind: "who", id: creator.id })} aria-label={`${view.who.name} looks after ${view.first}${view.who.covering ? " for now" : ""}. Change`} className="dd-press -ml-2 flex max-w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-inset">
                        <Avatar handle={view.who.name} name={view.who.name} size={24} />
                        <span className="min-w-0"><span className="block truncate text-[14px]">{view.who.name.split(/\s+/)[0]}</span>{view.who.covering && <span className="block text-caption text-ink-3">Covering</span>}</span>
                      </button>
                    : <Button size="sm" onClick={() => onSheet({ kind: "who", id: creator.id })} aria-label={`Assign someone to look after ${view.first}`}>Assign</Button>}
                </td>
                <td className="pr-4 text-right text-ink-3"><ChevronRight aria-hidden size={18} className="ml-auto" /></td>
              </tr>
            );
          })}
        </tbody>
        {views.length > 1 && (
          <tfoot>
            <tr className="border-t border-hairline bg-inset/40 font-semibold text-ink">
              <th scope="row" className="py-3.5 pl-5 pr-3 text-left font-semibold">{views.length} {pluralize(views.length, "creator")}</th>
              <td />
              <td className="px-3 tabular-nums">{total.reply}</td>
              <td className="px-3">{exact(total.owed)}</td>
              <td className="px-3">{exact(total.earned)}</td>
              <td className="max-xl:hidden" />
              <td />
            </tr>
          </tfoot>
        )}
      </table>
      {views.length === 1 && (
        <div className="flex items-center gap-3 border-t border-hairline px-5 py-4">
          <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-inset text-ink-2"><UserPlus size={20} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">Add your second creator</span>
            <span className={sub}>They sign in on Instagram&apos;s own page. You never need their password.</span>
          </span>
          <Button size="sm" onClick={() => onSheet({ kind: "add" })}>See how</Button>
        </div>
      )}
    </div>
  );
}
