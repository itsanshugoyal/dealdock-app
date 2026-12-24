"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check, Trash2 } from "lucide-react";
import { CREATOR_NOTE_MAX, setupSteps, type CreatorNoteDto, type DealDto } from "@dealdock/core";
import { askName, dayLong, daysText, dealHref, monthText, SETUP_WORDS, threadHref, type CreatorView, type WordsContext } from "../../lib/creators";
import { shortPieceName, weekdayDate } from "../../lib/deal-words";
import { homePill } from "../../lib/deals-home";
import { agoText, atHandle, pluralize } from "../../lib/format";
import { errorMessage } from "../../lib/snapshot";
import { appStore, useApp, useCan, useCreatorActivity, useCreatorNotes } from "../../lib/use-demo";
import { brandDid, describeAudit } from "../activity-words";
import { CoverTile } from "../deal/cover-tile";
import { DealPill } from "../deal/deal-pill";
import { Button, buttonClasses, IconButton } from "../ui/button";
import { cx } from "../ui/cx";
import { ErrorState, Skeleton } from "../ui/feedback";
import { TextArea } from "../ui/field";
import { MoneyValue } from "../ui/money-value";
import { Avatar } from "../ui/sender";
import { ConfirmDialog } from "../ui/sheet";
import { toast } from "../ui/toast";
import { Panel } from "./parts";
import type { CreatorSheetState } from "./sheets";

type Open = (state: CreatorSheetState) => void;
const more = "inline-flex shrink-0 items-center gap-1 text-label font-semibold text-ink-2 hover:text-ink";

/* ── Deals ─────────────────────────────────────────────────────────── */

function DealRow({ deal, view, ctx }: { deal: DealDto; view: CreatorView; ctx: WordsContext }) {
  const pieces = deal.terms.deliverables;
  const next = view.live.find((item) => item.dealId === deal.id);
  const facts = [deal.title, next ? `${shortPieceName(next.label)} goes live ${dayLong(next.day, ctx.locale)}` : null].filter(Boolean).join(" · ");
  return (
    <li>
      <Link href={dealHref(deal.id, view.creator.id, ctx.dealsWorkspace)} className="dd-row-press flex items-center gap-3 rounded-lg py-3 hover:bg-inset/60 md:px-2">
        {pieces[0] ? <CoverTile item={pieces[0]} index={0} seed={deal.id} size={32} height={44} /> : <Avatar handle={deal.counterpartyHandle} name={deal.counterpartyName} size={32} />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-ink">{deal.counterpartyName?.trim() || atHandle(deal.counterpartyHandle)}</span>
          <span className="mt-0.5 block truncate text-caption text-ink-3">{facts}</span>
        </span>
        <DealPill pill={homePill(deal, ctx.now)} className="max-sm:hidden" />
        {deal.amountMinor > 0
          ? <MoneyValue minor={deal.amountMinor} mode="exact" className="w-24 shrink-0 text-right text-[15px] font-semibold text-ink" />
          : <span className="w-24 shrink-0 text-right text-caption text-ink-3">Gift</span>}
      </Link>
    </li>
  );
}

/** Deals: brands asking for dates, what's open, then what's paid. */
export function DealsTab({ view, ctx }: { view: CreatorView; ctx: WordsContext }) {
  const done = view.deals.filter((deal) => deal.stage === "paid").sort((a, b) => (b.paidAt ?? b.updatedAt).localeCompare(a.paidAt ?? a.updatedAt));
  const { asks, id } = view.creator;
  const all = ctx.dealsWorkspace ? "/deals" : `/ledger?account=${encodeURIComponent(id)}`;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-5">
        <Panel id="open-deals" title="Open" note={view.openDeals.length ? String(view.openDeals.length) : undefined} action={<Link href={all} className={more}>{ctx.dealsWorkspace ? "All deals" : "Revenue"}<ArrowRight aria-hidden size={14} /></Link>}>
          {view.openDeals.length ? <ul className="mt-2 divide-y divide-hairline">{view.openDeals.map((deal) => <DealRow key={deal.id} deal={deal} view={view} ctx={ctx} />)}</ul> : <p className="mt-3 text-[14px] text-ink-2">No open deals. One starts when a brand says yes in a conversation.</p>}
        </Panel>
        {done.length > 0 && (
          <Panel id="paid-deals" title="Paid" note={String(done.length)}>
            <ul className="mt-2 divide-y divide-hairline">{done.slice(0, 8).map((deal) => <DealRow key={deal.id} deal={deal} view={view} ctx={ctx} />)}</ul>
          </Panel>
        )}
      </div>
      <Panel id="asking" title="Asking for dates" note={asks.length ? String(asks.length) : undefined}>
        {asks.length === 0 ? <p className="mt-3 text-[14px] text-ink-2">Nobody has named dates yet.</p> : (
          <ul className="mt-2 divide-y divide-hairline">
            {asks.map((ask) => (
              <li key={ask.threadId}>
                <Link href={threadHref(ask.threadId, id)} className="flex items-center gap-3 py-3">
                  <Avatar handle={ask.handle} name={ask.name} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-ink">{askName(ask)}</span>
                    <span className="mt-0.5 block text-caption text-ink-3">{[ask.what, daysText(ask, ctx.locale)].filter(Boolean).join(" · ")}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

/* ── Money ─────────────────────────────────────────────────────────── */

/** Money: what's owed and to whom to turn, then this month's sales. The full record stays in Revenue. */
export function MoneyTab({ view, ctx, onSheet }: { view: CreatorView; ctx: WordsContext; onSheet: Open }) {
  const { ledger } = useApp();
  const { creator, owed } = view;
  const month = monthText(creator.earned.at(-1)?.month ?? "", ctx.locale);
  const sales = ledger.filter((entry) => entry.igAccountId === creator.id).sort((a, b) => b.closedAt - a.closedAt);
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Panel id="owed" title="Owed" action={<Link href={`/ledger?account=${encodeURIComponent(creator.id)}&tab=owed`} className={more}>Open in Revenue<ArrowRight aria-hidden size={14} /></Link>}>
        <p className="mt-2"><MoneyValue minor={owed.owedMinor} mode="exact" className="text-[26px] font-bold tracking-[-0.03em] text-ink" />{owed.lateMinor > 0 && <span className="ml-2 text-label font-semibold text-waiting"><MoneyValue minor={owed.lateMinor} mode="exact" /> late</span>}</p>
        {view.owedRows.length === 0 ? <p className="mt-2 text-[14px] text-ink-2">Nothing is owed. A deal lands here when it&apos;s agreed.</p> : (
          <ul className="mt-2 divide-y divide-hairline">
            {view.owedRows.map((row) => (
              <li key={row.id}>
                <Link href={dealHref(row.id, creator.id, ctx.dealsWorkspace)} className="flex items-center gap-3 py-3">
                  <Avatar handle={row.deal.counterpartyHandle} name={row.deal.counterpartyName} size={36} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold text-ink">{row.name}</span><span className={cx("mt-0.5 block text-caption", row.status.kind === "late" ? "font-semibold text-waiting" : "text-ink-3")}>{row.words}</span></span>
                  <MoneyValue minor={row.owedMinor} mode="exact" className="shrink-0 text-[15px] font-semibold text-ink" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel id="month-sales" title={month} note={`${sales.length} ${pluralize(sales.length, "sale")}`} action={<button type="button" onClick={() => onSheet({ kind: "goal", id: creator.id })} className={more}>{creator.goalMinor === null ? "Set a goal" : "Change goal"}</button>}>
        <p className="mt-2 flex flex-wrap items-baseline gap-x-2"><MoneyValue minor={view.earnedMinor} mode="exact" kind={view.earnedMinor > 0 ? "confirmed" : undefined} className={cx("text-[26px] font-bold tracking-[-0.03em]", view.earnedMinor === 0 && "text-ink")} />{creator.goalMinor !== null && <span className="text-[14px] text-ink-2">of <MoneyValue minor={creator.goalMinor} mode="exact" /></span>}</p>
        {sales.length === 0 ? <p className="mt-2 text-[14px] text-ink-2">No sales yet in {month}. Money shows here once you confirm it arrived.</p> : (
          <ul className="mt-2 divide-y divide-hairline">
            {sales.map((entry) => (
              <li key={entry.id} className="flex items-center gap-3 py-3">
                <Avatar handle={entry.handle} name={entry.counterpartyName} size={36} />
                <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold text-ink">{entry.counterpartyName?.trim() || atHandle(entry.handle)}</span><span className="mt-0.5 block truncate text-caption text-ink-3">{[entry.dealTitle ?? entry.note, weekdayDate(entry.closedAt, ctx.locale, ctx.timeZone)].filter(Boolean).join(" · ")}</span></span>
                <MoneyValue minor={entry.amountMinor} mode="exact" kind="confirmed" className="shrink-0 text-[15px] font-semibold" />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

/* ── Setup ─────────────────────────────────────────────────────────── */

/** What drafts and brands need from this creator. Each missing part says why and opens the place to add it. */
export function SetupTab({ view, canSettings, onSheet }: { view: CreatorView; canSettings: boolean; onSheet: Open }) {
  const steps = setupSteps(view.creator.setup);
  const firstMissing = steps.find((step) => !step.done)?.id;
  return (
    <Panel id="setup" title="Setup" note={`${view.setup.done} of ${view.setup.total} done`} className="max-w-3xl">
      <ul className="mt-2 divide-y divide-hairline">
        {steps.map((step) => {
          const words = SETUP_WORDS[step.id];
          const blocked = words.owner && !canSettings;
          return (
            <li key={step.id} className="flex items-center gap-3 py-3.5">
              <span aria-hidden className={cx("flex h-6 w-6 shrink-0 items-center justify-center rounded-full", step.done ? "bg-ink text-on-primary" : "border-[1.5px] border-ink-3")}>{step.done && <Check size={14} strokeWidth={2.6} />}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-ink">{words.title}<span className="sr-only">{step.done ? ", done" : ", to do"}</span></span>
                <span className="block text-caption text-ink-2">{step.missing > 0 ? `${step.missing} ${pluralize(step.missing, "answer")} missing. ` : ""}{words.why}</span>
              </span>
              {step.done ? (blocked ? null : <Link href={words.href(view.creator.id)} aria-label={`Open ${words.title}`} className={more}>Open</Link>)
                : step.id === "instagram" && blocked ? <Button size="sm" variant={step.id === firstMissing ? "primary" : "secondary"} onClick={() => onSheet({ kind: "reconnect", id: view.creator.id })}>Message {view.first}</Button>
                : blocked ? <span className="max-w-[120px] text-right text-caption text-ink-3">The owner adds this in Settings</span>
                : <Link href={words.href(view.creator.id)} aria-label={`${words.action}: ${words.title}`} className={buttonClasses({ size: "sm", variant: step.id === firstMissing ? "primary" : "secondary" })}>{words.action}{step.missing > 0 ? ` ${step.missing}` : ""}</Link>}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/* ── Team ──────────────────────────────────────────────────────────── */

/** Team: notes nobody else sees, who looks after the creator (Roster), and who did what. */
export function TeamTab({ view, ctx, roster, onSheet }: { view: CreatorView; ctx: WordsContext; roster: boolean; onSheet: Open }) {
  const canExport = useCan("export_data") === true;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
      <NotesPanel view={view} ctx={ctx} />
      <div className="flex min-w-0 flex-col gap-5">
        {roster && <WhoPanel view={view} ctx={ctx} onSheet={onSheet} />}
        {canExport && <ActivityPanel view={view} ctx={ctx} />}
      </div>
    </div>
  );
}

function WhoPanel({ view, ctx, onSheet }: { view: CreatorView; ctx: WordsContext; onSheet: Open }) {
  const { lookedAfterBy, cover, id } = view.creator;
  return (
    <Panel id="looked-after" title="Looked after by" action={<button type="button" onClick={() => onSheet({ kind: "who", id })} className={more}>{lookedAfterBy ? "Change" : "Assign"}</button>}>
      {lookedAfterBy ? (
        <p className="mt-3 flex items-center gap-3"><Avatar handle={lookedAfterBy.name} name={lookedAfterBy.name} size={36} /><span className="text-[15px] font-semibold text-ink">{lookedAfterBy.name}</span></p>
      ) : <p className="mt-3 text-[14px] text-ink-2">Nobody yet. Pick someone so the team knows who answers for {view.first}.</p>}
      {cover && <p className="mt-3 rounded-xl bg-inset px-3 py-2.5 text-[14px] text-ink-2"><b className="font-semibold text-ink">{cover.name}</b> covers {daysText(cover, ctx.locale)}.</p>}
    </Panel>
  );
}

function NotesPanel({ view, ctx }: { view: CreatorView; ctx: WordsContext }) {
  const { id } = view.creator;
  const slice = useCreatorNotes(id);
  const owner = useCan("manage_settings") === true;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<CreatorNoteDto | null>(null);
  // One key per note typed, so a retry after a lost answer can't add it twice.
  const key = useRef<string | null>(null);
  const notes = slice.data?.igAccountId === id ? slice.data.notes : null;
  const add = async (event: FormEvent) => {
    event.preventDefault();
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    key.current ??= crypto.randomUUID();
    try {
      await appStore.addCreatorNote(id, body, key.current);
      key.current = null;
      setText("");
    } catch (failure) {
      toast(errorMessage(failure, "The note didn't save. Try again."), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await appStore.deleteCreatorNote(id, deleting.id);
      setDeleting(null);
    } catch (failure) {
      toast(errorMessage(failure, "That didn't delete. Try again."), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel id="notes" title="Notes" note="Only your team sees these">
      <form onSubmit={(event) => void add(event)} className="mt-3">
        <TextArea label={`Add a note about ${view.first}`} hideLabel placeholder={`Something the team should know about ${view.first}`} maxLength={CREATOR_NOTE_MAX} value={text} onChange={(event) => { setText(event.target.value); key.current = null; }} />
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-caption text-ink-3">Docky never reads notes, and brands never see them.</p>
          <Button type="submit" size="sm" variant="primary" disabled={!text.trim()} loading={busy && !deleting} loadingLabel="Adding…">Add note</Button>
        </div>
      </form>
      {slice.status === "error" && !notes ? <ErrorState thing="the notes" reason={slice.error} onRetry={() => void appStore.loadCreatorNotes(id)} />
        : !notes ? <Skeleton className="mt-4 h-20 rounded-xl" />
        : notes.length === 0 ? null : (
          <ul className="mt-4 divide-y divide-hairline border-t border-hairline">
            {notes.map((note) => (
              <li key={note.id} className="flex gap-3 py-4">
                <Avatar handle={note.author?.name ?? "?"} name={note.author?.name ?? "?"} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="text-caption text-ink-3"><b className="font-semibold text-ink">{note.author?.name ?? "Someone who left"}</b> · {agoText(Date.parse(note.createdAt), ctx.now, ctx.locale, ctx.timeZone)}</p>
                  <p className="mt-1 whitespace-pre-line break-words text-[14px] leading-[21px] text-ink">{note.body}</p>
                </div>
                {(note.mine || owner) && <IconButton size="sm" label="Delete this note" icon={Trash2} onClick={() => setDeleting(note)} />}
              </li>
            ))}
          </ul>
        )}
      <ConfirmDialog open={deleting !== null} onClose={() => setDeleting(null)} title="Delete this note?" confirmLabel="Delete" destructive busy={busy} busyLabel="Deleting…" onConfirm={() => void remove()}>It goes for the whole team.</ConfirmDialog>
    </Panel>
  );
}

function ActivityPanel({ view, ctx }: { view: CreatorView; ctx: WordsContext }) {
  const slice = useCreatorActivity(view.creator.id);
  const rows = slice.data?.slice(0, 8) ?? null;
  return (
    <Panel id="activity" title="Who did what" action={<Link href="/activity" className={more}>All activity<ArrowRight aria-hidden size={14} /></Link>}>
      {slice.status === "error" && !rows ? <p className="mt-3 text-[14px] text-ink-2">Activity didn&apos;t load.</p>
        : !rows ? <Skeleton className="mt-3 h-24 rounded-xl" />
        : rows.length === 0 ? <p className="mt-3 text-[14px] text-ink-2">Nothing yet. Every approved reply, sale and change shows here with who did it.</p> : (
          <ul className="mt-2 flex flex-col">
            {rows.map((row) => (
              <li key={row.id} className="flex gap-3 py-2">
                <Avatar handle={row.actor?.name ?? "DealDock"} name={row.actor?.name ?? "DealDock"} size={28} />
                <span className="min-w-0"><span className="block text-[14px] leading-5 text-ink"><b className="font-semibold">{brandDid(row) ? (row.handle ? atHandle(row.handle) : "A brand") : row.actor?.name?.split(/\s+/)[0] ?? "DealDock"}</b> {describeAudit(row).text(row.handle ? atHandle(row.handle) : null)}</span><span className="block text-caption text-ink-3">{agoText(Date.parse(row.at), ctx.now, ctx.locale, ctx.timeZone)}</span></span>
              </li>
            ))}
          </ul>
        )}
    </Panel>
  );
}
