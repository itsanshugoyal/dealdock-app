"use client";

import { useState } from "react";
import { Ellipsis, Pencil, Plus, Trash2 } from "lucide-react";
import type { DealDto, DealHistoryEntry } from "@dealdock/core";
import { historyFilters, historyWords, matchesHistoryFilter } from "../../lib/deal-history";
import { contactNameOf, type MoneyWordsContext } from "../../lib/deal-words";
import { dealWith } from "../../lib/deals";
import { appStore, useDealHistory, useFeatures } from "../../lib/use-demo";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { TextArea } from "../ui/field";
import { Menu } from "../ui/menu";
import { ErrorState, Skeleton } from "../ui/feedback";
import { toastAction } from "../ui/toast";

const SHOWN = 6;

/** Today, This week, Earlier: the day an entry happened, in the workspace's time zone. */
function groupOf(at: string, now: number, ctx: MoneyWordsContext): "Today" | "This week" | "Earlier" {
  const day = (value: number) => new Intl.DateTimeFormat("en-CA", { timeZone: ctx.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
  const days = Math.round((Date.parse(day(now)) - Date.parse(day(Date.parse(at)))) / 86_400_000);
  return days <= 0 ? "Today" : days < 7 ? "This week" : "Earlier";
}

/**
 * History (06 · 9, 10 · D): what happened on this deal, newest first, grouped Today / This week / Earlier, filtered by
 * All, Brand, Money or Docky (a filter is hidden when its flag is off). Notes are the person's own: added here, edited
 * or deleted from their own menu, and shown only to the workspace.
 */
export function HistoryCard({ deal, now, ctx }: { deal: DealDto; now: number; ctx: MoneyWordsContext }) {
  const features = useFeatures();
  const history = useDealHistory(deal.id);
  const filters = historyFilters(features);
  const [filter, setFilter] = useState<"all" | "brand" | "money" | "docky">("all");
  const [all, setAll] = useState(false);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const active = filters.some((entry) => entry.id === filter) ? filter : "all";
  const entries = (history.data ?? []).filter((entry) => matchesHistoryFilter(entry.kind, active));
  const visible = all ? entries : entries.slice(0, SHOWN);
  const words = { money: ctx.money, counterparty: dealWith(deal), contactName: contactNameOf(deal) };

  const add = async () => {
    const body = draft.trim();
    if (!body) return;
    setBusy(true);
    const done = await toastAction(() => appStore.addDealNote(deal.id, body), { success: "Note added.", fallback: "That didn't save. Try again." });
    setBusy(false);
    if (done) setDraft("");
  };
  const saveEdit = async () => {
    if (!editing || !editing.body.trim()) return;
    setBusy(true);
    const done = await toastAction(() => appStore.updateDealNote(deal.id, editing.id, editing.body.trim()), { success: "Note saved.", fallback: "That didn't save. Try again." });
    setBusy(false);
    if (done) setEditing(null);
  };
  const row = (entry: DealHistoryEntry) => {
    const text = historyWords(entry, words);
    const isNote = entry.kind === "note" && entry.noteId;
    if (editing && entry.noteId === editing.id) {
      return (
        <li key={entry.id} className="flex flex-col gap-2 py-3">
          <TextArea label="Edit note" hideLabel rows={2} maxLength={1000} value={editing.body} onChange={(event) => setEditing({ id: editing.id, body: event.target.value })} />
          <div className="flex gap-2"><Button size="sm" variant="primary" loading={busy} onClick={() => void saveEdit()}>Save</Button><Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button></div>
        </li>
      );
    }
    return (
      <li key={entry.id} className="flex items-start gap-3 py-2.5">
        <span aria-hidden className={cx("mt-[7px] h-2 w-2 shrink-0 rounded-full", entry.actor === "docky" ? "bg-docky" : entry.actor === "brand" ? "bg-review" : entry.kind === "note" ? "bg-ink-3" : "bg-ink-3")} />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-medium leading-5 text-ink">{text.title}</p>
          {text.detail && <p className={cx("text-[13px] leading-5 text-ink-2", isNote && "whitespace-pre-wrap")}>{text.detail}</p>}
          <p className="text-caption text-ink-3"><time dateTime={entry.at}>{new Intl.DateTimeFormat(ctx.locale ?? "en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: ctx.timeZone }).format(new Date(entry.at))}</time></p>
        </div>
        {isNote && (
          <Menu label="Note actions" items={[
            { label: "Edit note", icon: Pencil, onSelect: () => setEditing({ id: entry.noteId!, body: String(entry.data.body ?? "") }) },
            { label: "Delete note", icon: Trash2, destructive: true, onSelect: () => void toastAction(() => appStore.deleteDealNote(deal.id, entry.noteId!), { success: "Note deleted.", fallback: "That didn't save. Try again." }) },
          ]} icon={Ellipsis} />
        )}
      </li>
    );
  };

  const groups = (["Today", "This week", "Earlier"] as const).map((name) => ({ name, items: visible.filter((entry) => groupOf(entry.at, now, ctx) === name) })).filter((group) => group.items.length > 0);
  return (
    <section id="history" aria-labelledby="history-heading" data-testid="history-card" className="scroll-mt-28 rounded-card bg-surface px-5 py-4 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="history-heading" className="text-[17px] font-semibold text-ink">History</h2>
        {filters.length > 1 && (
          <div role="radiogroup" aria-label="Show" className="inline-flex rounded-xl bg-inset p-1">
            {filters.map((entry) => <button key={entry.id} type="button" role="radio" aria-checked={active === entry.id} onClick={() => { setFilter(entry.id); setAll(false); }} className={cx("dd-press rounded-lg px-2.5 py-1 text-label font-semibold", active === entry.id ? "bg-surface text-ink shadow-raised" : "text-ink-2 hover:text-ink")}>{entry.label}</button>)}
          </div>
        )}
      </div>
      <form className="mt-3 flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); void add(); }}>
        <TextArea label="Add a note for yourself" hideLabel rows={2} maxLength={1000} placeholder="Add a note for yourself…" helper="Only your workspace sees notes." value={draft} onChange={(event) => setDraft(event.target.value)} />
        {draft.trim() && <div><Button type="submit" size="sm" variant="secondary" icon={Plus} loading={busy}>Add note</Button></div>}
      </form>
      {history.status === "loading" && !history.data ? <Skeleton className="mt-3 h-24 rounded-xl" />
        : history.status === "error" && !history.data ? <ErrorState as="h3" thing="the history" reason={history.error} onRetry={() => void appStore.loadDealHistory(deal.id)} />
        : entries.length === 0 ? <p className="mt-3 text-[14px] text-ink-2">{active === "all" ? "Nothing has happened on this deal yet." : "Nothing here yet."}</p>
        : (
          <div className="mt-2">
            {groups.map((group) => (
              <div key={group.name}>
                <h3 className="mt-2 text-eyebrow uppercase tracking-[0.08em] text-ink-3">{group.name}</h3>
                <ul className="divide-y divide-hairline">{group.items.map(row)}</ul>
              </div>
            ))}
            {entries.length > SHOWN && <button type="button" onClick={() => setAll((value) => !value)} className="dd-press mt-1 rounded-lg py-1 text-label font-semibold text-ink-2 hover:text-ink">{all ? "Show fewer" : `Show ${entries.length - SHOWN} earlier ${entries.length - SHOWN === 1 ? "update" : "updates"}`}</button>}
          </div>
        )}
    </section>
  );
}
