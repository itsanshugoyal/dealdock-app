"use client";

import { useState } from "react";
import { Ban, Bell, Check, ChevronDown, ChevronUp, CircleCheck, Ellipsis, FileText, Link2Off, MessageSquareText, Pencil, Plus, Send, Sparkles, StickyNote, Trash2, type LucideIcon } from "lucide-react";
import type { DealDto, DealHistoryEntry } from "@dealdock/core";
import { historyFilters, historyWhen, historyWords, matchesHistoryFilter } from "../../lib/deal-history";
import { contactNameOf, type MoneyWordsContext } from "../../lib/deal-words";
import { dealWith } from "../../lib/deals";
import { appStore, useDealHistory, useApp, useFeatures } from "../../lib/use-demo";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { TextArea } from "../ui/field";
import { Avatar } from "../ui/sender";
import { Menu } from "../ui/menu";
import { ErrorState, Skeleton } from "../ui/feedback";
import { toastAction } from "../ui/toast";

const SHOWN = 6;

type Look = { icon: LucideIcon; box: string };
const PLAIN = "bg-inset text-ink-2";
const REVIEW = "bg-review-tint text-review";
const MONEY = "bg-money-tint text-recovered";
const DONE = "bg-primary text-on-primary";
/** One icon per kind of moment, in the colour that kind has everywhere else. */
const LOOK: Record<DealHistoryEntry["kind"], Look> = {
  "deal.created": { icon: Plus, box: PLAIN }, "deal.updated": { icon: Pencil, box: PLAIN }, "deal.cancelled": { icon: Ban, box: PLAIN }, "deal.paid": { icon: Check, box: MONEY }, "deal.part_paid": { icon: Check, box: MONEY },
  "piece.status": { icon: CircleCheck, box: REVIEW }, "piece.posted": { icon: Check, box: DONE }, "piece.results": { icon: Send, box: PLAIN },
  "invoice.created": { icon: FileText, box: PLAIN }, "invoice.paid": { icon: Check, box: MONEY }, "invoice.part_paid": { icon: Check, box: MONEY }, "invoice.voided": { icon: Ban, box: PLAIN }, "invoice.reminded": { icon: Bell, box: PLAIN },
  "review.link_created": { icon: Send, box: REVIEW }, "review.approved": { icon: CircleCheck, box: REVIEW }, "review.changes_requested": { icon: MessageSquareText, box: REVIEW }, "review.link_revoked": { icon: Link2Off, box: PLAIN },
  "docky.payment_seen": { icon: Sparkles, box: "bg-docky-tint text-docky-ink" }, "docky.post_seen": { icon: Sparkles, box: "bg-docky-tint text-docky-ink" }, note: { icon: StickyNote, box: DONE },
};

/** "**You** shared Reel 2": who did it, or what it's about, leads in bold. */
function Title({ text, actor }: { text: string; actor: string | null }) {
  const lead = actor && text.startsWith(actor) ? actor : /^(\u20b9[\d,.]+|Reel \d+|Story \d+)/.exec(text)?.[0] ?? null;
  return lead ? <><b className="font-[650]">{lead}</b>{text.slice(lead.length)}</> : <>{text}</>;
}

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
  const me = useApp().me.data;
  const person = me?.name ?? "You";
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
    const look = LOOK[entry.kind];
    const exact = new Intl.DateTimeFormat(ctx.locale ?? "en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: ctx.timeZone }).format(new Date(entry.at));
    const actor = entry.actor === "you" ? "You" : entry.actor === "docky" ? "Docky" : entry.actorName ?? null;
    return (
      <li key={entry.id} className="flex items-center gap-2.5 py-2">
        <span aria-hidden className={cx("flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px]", look.box)}><look.icon size={14} /></span>
        <div className="min-w-0 flex-1">
          <p className="break-words text-[13px] leading-[19px] text-ink"><Title text={text.title} actor={actor} /></p>
          {text.detail && <p className={cx("break-words text-[12px] leading-[17px] text-ink-3", isNote && "whitespace-pre-wrap")}>{text.detail}</p>}
        </div>
        <time dateTime={entry.at} title={exact} className="shrink-0 text-[12px] text-ink-3">{historyWhen(entry.at, now, ctx)}</time>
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
    <section id="history" aria-labelledby="history-heading" data-testid="history-card" className="scroll-mt-28 rounded-card bg-surface px-[18px] py-3.5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="history-heading" className="text-[15px] font-[650] tracking-[-0.01em] text-ink">History</h2>
        {filters.length > 1 && (
          <div role="radiogroup" aria-label="Show" className="dd-seg">
            {filters.map((entry) => <button key={entry.id} type="button" role="radio" aria-checked={active === entry.id} onClick={() => { setFilter(entry.id); setAll(false); }} >{entry.label}</button>)}
          </div>
        )}
      </div>
      {history.status === "loading" && !history.data ? <Skeleton className="mt-3 h-24 rounded-xl" />
        : history.status === "error" && !history.data ? <ErrorState as="h3" thing="the history" reason={history.error} onRetry={() => void appStore.loadDealHistory(deal.id)} />
        : entries.length === 0 ? <p className="mt-3 text-[13px] text-ink-2">{active === "all" ? "Nothing has happened on this deal yet." : "Nothing here yet."}</p>
        : (
          <div className="mt-2">
            {groups.map((group) => (
              <div key={group.name}>
                <h3 className="mb-0.5 mt-2.5 text-eyebrow uppercase text-ink-3">{group.name}</h3>
                <ul>{group.items.map(row)}</ul>
              </div>
            ))}
            {entries.length > SHOWN && <button type="button" onClick={() => setAll((value) => !value)} className="dd-press mt-1 flex items-center gap-1.5 rounded-lg py-1 text-[12.5px] font-semibold text-ink-2 hover:text-ink">{all ? <ChevronUp aria-hidden size={14} /> : <ChevronDown aria-hidden size={14} />}{all ? "Show fewer" : `Show ${entries.length - SHOWN} earlier ${entries.length - SHOWN === 1 ? "update" : "updates"}`}</button>}
          </div>
        )}
      <form className="mt-2.5 rounded-xl bg-surface px-2.5 py-2 shadow-[inset_0_0_0_1px_var(--dd-border)] focus-within:shadow-[inset_0_0_0_1.5px_var(--dd-ink)]" onSubmit={(event) => { event.preventDefault(); void add(); }}>
        <div className="flex items-start gap-2">
          <Avatar handle={person} name={person} size={22} />
          <textarea
            aria-label="Add a note for yourself"
            rows={draft ? 2 : 1}
            maxLength={1000}
            placeholder="Add a note for yourself…"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); void add(); } }}
            className="min-w-0 flex-1 resize-none bg-transparent py-px text-[13px] leading-5 text-ink outline-none placeholder:text-ink-3 max-md:text-[16px]"
          />
        </div>
        {draft.trim() && (
          <div className="mt-1.5 flex items-center justify-end gap-2">
            <span className="mr-auto pl-[30px] text-[11.5px] text-ink-3">Only your workspace sees notes.</span>
            <Button type="button" size="sm" variant="ghost" onClick={() => setDraft("")}>Cancel</Button>
            <Button type="submit" size="sm" variant="primary" loading={busy}>Add note</Button>
          </div>
        )}
      </form>
    </section>
  );
}
