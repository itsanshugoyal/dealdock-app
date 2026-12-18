"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type DragEvent } from "react";
import { Check, Eye, GripVertical, Send } from "lucide-react";
import { dealMoneyFact, dealPill, nextUp, type DealDeliverable, type DealDto, type DealViewFlags, type PieceStage } from "@dealdock/core";
import { BOARD_STAGES, boardColumns, boardDealColumns, doneGroups, moveTarget, type BoardCard } from "../../lib/deals-board";
import { moneyHeadline, pieceStateWords, shortPieceName, type MoneyWordsContext } from "../../lib/deal-words";
import { nextUpRows } from "../../lib/next-up-rows";
import { dealWith, deliverableName } from "../../lib/deals";
import { runUndoable } from "../../lib/undo";
import { appStore, useFeature } from "../../lib/use-demo";
import { ReviewSheet } from "../brand-review";
import { BrandApprovedButton } from "../deal/brand-approved";
import { CoverTile, type CoverBadge } from "../deal/cover-tile";
import { DealPill } from "../deal/deal-pill";
import { MoneyBar } from "../deal/money-bar";
import { useNextUpActions } from "../deal/next-up-actions";
import { Button } from "../ui/button";
import { TextField } from "../ui/field";
import { Menu } from "../ui/menu";
import { Sheet } from "../ui/sheet";
import { Avatar } from "../ui/sender";
import { cx } from "../ui/cx";
import { toast, toastAction } from "../ui/toast";

const BADGE: Record<PieceStage, CoverBadge> = { to_make: null, with_brand: "brand", ready_to_post: "ready", live: "live", done: "done" };
const DOT: Record<PieceStage, string> = { to_make: "bg-ink-3", with_brand: "bg-review", ready_to_post: "bg-info", live: "bg-ink", done: "bg-ink-3" };
const EMPTY: Record<PieceStage, string> = {
  to_make: "Nothing to make right now.",
  with_brand: "Nothing is waiting on a brand.",
  ready_to_post: "Approved pieces wait here until they go live. When Docky spots the post, it asks before moving it to Live.",
  live: "Posted pieces wait here until their results are sent.",
  done: "Finished pieces collect here.",
};

/** The post link, asked once a card is moved into Live. Optional: with none, the piece is marked posted today. */
function LiveDialog({ card, onClose }: { card: BoardCard; onClose: () => void }) {
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = deliverableName(card.item.label);
  const save = async () => {
    const value = link.trim();
    if (value && !/^https:\/\/\S+$/i.test(value)) { setError("Use the post's full link, starting with https://"); return; }
    setBusy(true);
    const before = card.deal.terms.deliverables;
    const now = new Date().toISOString();
    const saved = await toastAction(
      () => (value
        ? appStore.updateDeal(card.deal.id, { terms: { deliverables: before.map((entry) => (entry.id === card.item.id ? { ...entry, postUrl: value, postedAt: now, status: "posted" as const } : entry)) } })
        : appStore.updateDeliverable(card.deal.id, card.item.id, { status: "posted" })),
      { fallback: "That didn't save. Try again." },
    );
    setBusy(false);
    if (!saved) return;
    onClose();
    runUndoable({ message: `${name} is live.`, commit: async () => {}, reverse: async () => { await (value ? appStore.updateDeal(card.deal.id, { terms: { deliverables: before } }) : appStore.updateDeliverable(card.deal.id, card.item.id, { status: card.item.status ?? "todo" })); }, onUndo: () => toast(`${name}: back where it was.`) });
  };
  return (
    <Sheet open onClose={onClose} title={`${name} is live?`} description="Paste the post's link if you have it. It only changes your deal: nothing is sent to the brand." placement="dialog"
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="primary" icon={Send} loading={busy} loadingLabel="Saving…" onClick={() => void save()}>Mark live</Button></>}>
      <TextField label="Post link (optional)" type="url" inputMode="url" value={link} placeholder="https://www.instagram.com/reel/…" maxLength={500} onChange={(event) => { setLink(event.target.value); setError(null); }} error={error ?? undefined} />
    </Sheet>
  );
}

function PieceCard({ card, ctx, flags, brandReview, onMove, dragging, onDragStart, onDragEnd, compact }: {
  card: BoardCard; ctx: MoneyWordsContext; flags: DealViewFlags; brandReview: boolean;
  onMove: (card: BoardCard, to: PieceStage) => void; dragging: boolean; onDragStart: (event: DragEvent, card: BoardCard) => void; onDragEnd: () => void; compact?: boolean;
}) {
  const router = useRouter();
  const { deal, item, index, stage } = card;
  const { run, sheets } = useNextUpActions(deal, ctx, { onOpenPiece: (pieceId, tab) => router.push(`/deals/${encodeURIComponent(deal.id)}?piece=${encodeURIComponent(pieceId)}${tab ? `&tab=${tab}` : ""}`) });
  const state = pieceStateWords(deal, item, ctx.now, ctx);
  const brand = deal.counterpartyName?.trim() || dealWith(deal);
  const link = `/deals/${encodeURIComponent(deal.id)}?piece=${encodeURIComponent(item.id)}`;
  const rows = nextUpRows(deal, nextUp(deal, ctx.now, flags).filter((entry) => entry.pieceId === item.id && entry.kind !== "nothing").slice(0, 1), { now: ctx.now, timeZone: ctx.timeZone, locale: ctx.locale, money: ctx.money, taxPercent: 0, brandReview });
  const row = rows[0] ?? null;
  const action = row?.action ? { row, label: row.action.id === "copy_review_link" ? "Copy link" : row.action.label } : null;
  const otherStages = BOARD_STAGES.filter((entry) => entry.id !== stage);
  const name = shortPieceName(item.label);

  if (compact) {
    return (
      <li className="flex items-center gap-3 px-3 py-2.5">
        <CoverTile item={item} index={index} size={36} muted />
        <div className="min-w-0 flex-1">
          <Link href={link} className="block truncate text-[14px] font-semibold text-ink hover:underline">{name}</Link>
          <p className="truncate text-label text-ink-2">{item.postedAt ? `Live ${new Intl.DateTimeFormat(ctx.locale ?? "en-IN", { day: "numeric", month: "short", timeZone: ctx.timeZone }).format(new Date(item.postedAt))}` : "No post"} · {item.metricsAt || item.status === "results" ? "results sent" : "no results"}</p>
        </div>
        <span role="img" aria-label="Done" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary"><Check aria-hidden size={13} /></span>
      </li>
    );
  }
  return (
    <li
      draggable
      onDragStart={(event) => onDragStart(event, card)}
      onDragEnd={onDragEnd}
      data-testid="board-card"
      data-stage={stage}
      className={cx("group relative rounded-2xl bg-surface p-3 shadow-card ring-1 ring-hairline", stage === "with_brand" && "ring-2 ring-review", dragging && "opacity-45")}
    >
      <div className="flex items-start gap-3">
        <CoverTile item={item} index={index} size={56} badge={BADGE[stage]} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Avatar handle={deal.counterpartyHandle} name={brand} size={18} />
            <span className="truncate text-label text-ink-2">{brand}</span>
          </div>
          <Link href={link} className="mt-0.5 block text-[15px] font-semibold leading-5 text-ink hover:underline">{item.label}</Link>
        </div>
      </div>
      <p className={cx("mt-2.5 flex items-start gap-1.5 text-[13px]", state.tone === "waiting" ? "font-semibold text-waiting" : state.tone === "review" ? "text-review" : state.tone === "info" ? "text-info" : "text-ink-2")}>
        {stage === "with_brand" && <Eye aria-hidden size={13} className="mt-0.5 shrink-0" />}{state.text}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {action && <Button size="sm" variant={stage === "with_brand" ? "primary" : "secondary"} onClick={() => void run(action.row)}>{action.label}</Button>}
        {stage === "with_brand" && <BrandApprovedButton deal={deal} item={item} />}
        <span className="ml-auto flex items-center gap-1">
          <Link href={link} className="rounded-md px-1.5 py-1 text-label font-semibold text-ink-2 hover:text-ink">Open</Link>
          <Menu label={`Move ${name}`} align="end" items={otherStages.map((entry) => ({ label: `Move to ${entry.label}`, onSelect: () => onMove(card, entry.id) }))} />
        </span>
      </div>
      <span aria-hidden className="pointer-events-none absolute right-1.5 top-1.5 hidden text-ink-3 group-hover:block"><GripVertical size={14} /></span>
      {sheets}
    </li>
  );
}

function DealCardSmall({ deal, ctx, taxPercent }: { deal: DealDto; ctx: MoneyWordsContext; taxPercent: number }) {
  const fact = dealMoneyFact(deal, ctx.now, taxPercent);
  const head = moneyHeadline(fact, ctx);
  const name = deal.counterpartyName?.trim() || dealWith(deal);
  return (
    <li className="rounded-2xl bg-surface p-3 shadow-card ring-1 ring-hairline">
      <Link href={`/deals/${encodeURIComponent(deal.id)}`} className="flex items-center gap-2.5">
        <Avatar handle={deal.counterpartyHandle} name={name} size={32} />
        <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold text-ink">{name}</span><span className="block truncate text-[13px] text-ink-2">{deal.title}</span></span>
      </Link>
      <div className="mt-2.5 flex items-center justify-between gap-2"><DealPill pill={dealPill(deal, ctx.now)} /><span className="text-[13px] text-ink-2"><span className="font-semibold text-ink">{head.text}</span> {head.of}</span></div>
      <MoneyBar fact={fact} className="mt-2" />
    </li>
  );
}

/**
 * The board (sheet 02): pieces in five columns, by where they are. Dragging a card (or "Move to" in its menu, the
 * keyboard and phone way) changes the stage in DealDock only; nothing is sent. Moves that need something from the
 * creator open the step the deal page uses.
 */
export function DealsBoard({ deals, ctx, flags, now, cards: mode, hidePaid, onShowPaid, taxPercent }: {
  deals: readonly DealDto[]; ctx: MoneyWordsContext; flags: DealViewFlags; now: number; cards: "pieces" | "deals"; hidePaid: boolean; onShowPaid: () => void; taxPercent: number;
}) {
  const brandReview = useFeature("brandReview");
  const [over, setOver] = useState<PieceStage | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [pending, setPending] = useState<{ kind: "share" | "approved" | "live"; card: BoardCard } | null>(null);
  const pieces = useMemo(() => boardColumns(deals, { hidePaid, now, reviews: brandReview }), [deals, hidePaid, now, brandReview]);
  const byDeal = useMemo(() => boardDealColumns(deals, { hidePaid, now }), [deals, hidePaid, now]);
  const hidden = mode === "pieces" ? pieces.hiddenPaid : byDeal.hiddenPaid;
  const cardKey = (card: BoardCard) => `${card.deal.id}:${card.item.id}`;

  const move = async (card: BoardCard, to: PieceStage) => {
    const target = moveTarget(card, to, { brandReview });
    if (target.kind === "none") return;
    if (target.kind === "blocked") { toast(target.reason); return; }
    if (target.kind === "share" || target.kind === "approved" || target.kind === "live") { setPending({ kind: target.kind, card }); return; }
    const before = card.item.status ?? "todo";
    const saved = await toastAction(() => appStore.updateDeliverable(card.deal.id, card.item.id, { status: target.status }), { fallback: "That didn't save. Try again." });
    if (!saved) return;
    runUndoable({ message: `${deliverableName(card.item.label)}: ${target.said}.`, commit: async () => {}, reverse: async () => { await appStore.updateDeliverable(card.deal.id, card.item.id, { status: before }); }, onUndo: () => toast(`${deliverableName(card.item.label)}: back where it was.`) });
  };
  const find = (id: string) => pieces.columns.flatMap((column) => column.cards).find((card) => cardKey(card) === id) ?? null;
  const drop = (event: DragEvent, to: PieceStage) => {
    event.preventDefault();
    setOver(null);
    const card = find(event.dataTransfer.getData("text/plain"));
    setDragging(null);
    if (card) void move(card, to);
  };
  const pendingItem: DealDeliverable | null = pending ? (pending.card.deal.terms.deliverables.find((entry) => entry.id === pending.card.item.id) ?? pending.card.item) : null;

  return (
    <div>
      <div className="grid auto-cols-[minmax(250px,1fr)] grid-flow-col gap-3 overflow-x-auto px-4 pb-4 md:px-5 lg:grid-flow-row lg:grid-cols-5 lg:overflow-visible">
        {(mode === "pieces" ? pieces.columns : byDeal.columns).map((column) => {
          const isPieces = "cards" in column;
          const count = isPieces ? column.cards.length : column.deals.length;
          const stage = column.stage;
          return (
            <section
              key={stage}
              aria-label={`${column.label}, ${count}`}
              onDragOver={isPieces ? (event) => { event.preventDefault(); setOver(stage); } : undefined}
              onDragLeave={isPieces ? () => setOver((current) => (current === stage ? null : current)) : undefined}
              onDrop={isPieces ? (event) => drop(event, stage) : undefined}
              className={cx("flex min-w-0 flex-col rounded-2xl bg-inset p-2.5", over === stage && "ring-2 ring-ink/30")}
            >
              <header className="px-1.5 pb-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-[14px] font-semibold text-ink"><span aria-hidden className={cx("h-2 w-2 rounded-full", DOT[stage])} />{column.label}<span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-surface px-1.5 text-label font-semibold text-ink-2">{count}</span></h3>
                  {stage === "done" && <span className="text-label text-ink-3">this month</span>}
                </div>
                <p className="mt-0.5 text-label text-ink-3">{column.hint}</p>
              </header>
              {count === 0 ? (
                <div className={cx("flex flex-1 items-center justify-center rounded-xl px-4 py-8 text-center text-[13.5px] text-ink-2", isPieces && "border border-dashed border-ink/25")}>
                  {EMPTY[stage]}
                </div>
              ) : isPieces && stage === "done" ? (
                <ul className="flex flex-col gap-2">
                  {doneGroups(column.cards).map((group) => {
                    const fact = dealMoneyFact(group.deal, now, taxPercent);
                    return (
                      <li key={group.deal.id} className="overflow-hidden rounded-2xl bg-surface shadow-card ring-1 ring-hairline">
                        <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                          <Link href={`/deals/${encodeURIComponent(group.deal.id)}`} className="flex min-w-0 items-center gap-2 text-[14px] font-semibold text-ink hover:underline"><Avatar handle={group.deal.counterpartyHandle} name={group.deal.counterpartyName ?? dealWith(group.deal)} size={24} /><span className="truncate">{group.deal.counterpartyName?.trim() || dealWith(group.deal)}</span></Link>
                          <span className={cx("shrink-0 text-label", fact.lateMinor > 0 ? "font-semibold text-waiting" : "text-ink-3")}>{group.of > group.cards.length ? `${group.cards.length} of ${group.of} here` : fact.owedMinor > 0 ? `${new Intl.NumberFormat(ctx.locale ?? "en-IN", { style: "currency", currency: ctx.money.currency, maximumFractionDigits: 0 }).format(fact.owedMinor / 100)}${fact.lateMinor > 0 ? " · late" : " owed"}` : "paid"}</span>
                        </div>
                        <ul className="divide-y divide-hairline border-t border-hairline">
                          {group.cards.map((card) => <PieceCard key={cardKey(card)} card={card} ctx={ctx} flags={flags} brandReview={brandReview} onMove={move} dragging={false} onDragStart={() => {}} onDragEnd={() => {}} compact />)}
                        </ul>
                      </li>
                    );
                  })}
                </ul>
              ) : isPieces ? (
                <ul className="flex flex-col gap-2">
                  {column.cards.map((card) => (
                    <PieceCard key={cardKey(card)} card={card} ctx={ctx} flags={flags} brandReview={brandReview} onMove={move} dragging={dragging === cardKey(card)}
                      onDragStart={(event, dragged) => { event.dataTransfer.setData("text/plain", cardKey(dragged)); event.dataTransfer.effectAllowed = "move"; setDragging(cardKey(dragged)); }}
                      onDragEnd={() => { setDragging(null); setOver(null); }} />
                  ))}
                </ul>
              ) : (
                <ul className="flex flex-col gap-2">{column.deals.map((deal) => <DealCardSmall key={deal.id} deal={deal} ctx={ctx} taxPercent={taxPercent} />)}</ul>
              )}
              {stage === "done" && hidden.length > 0 && (
                <p className="px-1.5 pt-3 text-label text-ink-3">{hidden.map((deal) => deal.counterpartyName?.trim() || dealWith(deal)).join(" and ")} {hidden.length === 1 ? "is" : "are"} paid and hidden. <button type="button" onClick={onShowPaid} className="font-semibold text-docky-ink hover:underline">Show paid</button></p>
              )}
            </section>
          );
        })}
      </div>
      <p className="flex items-center gap-2 border-t border-hairline px-5 py-3 text-[13.5px] text-ink-2"><GripVertical aria-hidden size={14} className="shrink-0 text-ink-3" />Drag a card to move a piece, or use its menu. It changes your deal only; nothing is sent to the brand. The brand&apos;s approval moves a card by itself when it comes through your review link.</p>
      {pending?.kind === "share" && pendingItem && <ReviewSheet deal={pending.card.deal} item={pendingItem} round={1} onClose={() => setPending(null)} />}
      {pending?.kind === "approved" && pendingItem && <BrandApprovedButton deal={pending.card.deal} item={pendingItem} open onClose={() => setPending(null)} />}
      {pending?.kind === "live" && <LiveDialog card={pending.card} onClose={() => setPending(null)} />}
    </div>
  );
}
