"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type DragEvent } from "react";
import { CalendarDays, ChartNoAxesColumn, Check, Clock, Eye, GripVertical, MessageSquareWarning, PenLine, Send, type LucideIcon } from "lucide-react";
import { dealMoneyFact, dealPill, nextUp, type DealDeliverable, type DealDto, type DealViewFlags, type PieceStage } from "@dealdock/core";
import { BOARD_STAGES, boardColumns, boardDealColumns, cardFacts, doneGroups, doneWords, moveTarget, type BoardCard, type CardLine } from "../../lib/deals-board";
import { moneyHeadline, shortPieceName, type MoneyWordsContext } from "../../lib/deal-words";
import { nextUpRows } from "../../lib/next-up-rows";
import { dealWith, deliverableName } from "../../lib/deals";
import { runUndoable } from "../../lib/undo";
import { appStore, useFeature } from "../../lib/use-demo";
import { ReviewSheet } from "../brand-review";
import { BrandApprovedButton } from "../deal/brand-approved";
import { CoverTile } from "../deal/cover-tile";
import { DealPill } from "../deal/deal-pill";
import { MoneyBar } from "../deal/money-bar";
import { useNextUpActions } from "../deal/next-up-actions";
import { ChannelMark } from "../ui/channel-mark";
import { Button } from "../ui/button";
import { Count } from "../ui/card-head";
import { buttonClasses } from "../ui/button-classes";
import { TextField } from "../ui/field";
import { Menu } from "../ui/menu";
import { Sheet } from "../ui/sheet";
import { Avatar } from "../ui/sender";
import { cx } from "../ui/cx";
import { toast, toastAction } from "../ui/toast";

const LINE_ICON: Record<CardLine["icon"], LucideIcon> = { date: CalendarDays, waiting: Eye, clock: Clock, results: ChartNoAxesColumn, asked: MessageSquareWarning, pen: PenLine };
const LINE_TONE: Record<CardLine["tone"], string> = { neutral: "text-ink-2 [&>svg]:text-ink-3", waiting: "font-semibold text-waiting", review: "font-semibold text-review", info: "font-semibold text-info" };
const DOT: Record<PieceStage, string> = { to_make: "bg-ink-3", with_brand: "bg-review", ready_to_post: "bg-info", live: "bg-ink", done: "bg-edge" };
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
  const facts = cardFacts(card, { now: ctx.now, timeZone: ctx.timeZone, locale: ctx.locale, invoices: flags.invoices });
  const brand = deal.counterpartyName?.trim() || dealWith(deal);
  const link = `/deals/${encodeURIComponent(deal.id)}?piece=${encodeURIComponent(item.id)}`;
  const rows = nextUpRows(deal, nextUp(deal, ctx.now, flags).filter((entry) => entry.pieceId === item.id && entry.kind !== "nothing").slice(0, 1), { now: ctx.now, timeZone: ctx.timeZone, locale: ctx.locale, money: ctx.money, taxPercent: 0, brandReview });
  const row = rows[0] ?? null;
  const action = row?.action ? { row, label: row.action.id === "copy_review_link" ? "Copy link" : row.action.label } : null;
  const otherStages = BOARD_STAGES.filter((entry) => entry.id !== stage);
  const name = shortPieceName(item.label);

  if (compact) {
    return (
      <li className="grid grid-cols-[24px_minmax(0,1fr)_18px] items-center gap-[9px] px-2.5 py-[7px]">
        <CoverTile item={item} index={index} seed={deal.id} size={24} height={34} />
        <div className="min-w-0">
          <Link href={link} className="block truncate text-[12.5px] font-semibold leading-[18px] text-ink hover:underline">{name}</Link>
          <p className="text-[11.5px] leading-4 text-ink-3">{doneWords(item, ctx)}</p>
        </div>
        <span role="img" aria-label="Done" className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[#2E2E36] text-white"><Check aria-hidden size={11} strokeWidth={2.5} /></span>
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
      className={cx("group relative rounded-[14px] bg-surface p-2.5 shadow-card", stage === "with_brand" && "!shadow-[0_0_0_1.5px_var(--dd-review),0_10px_24px_-14px_color-mix(in_oklab,var(--dd-review)_60%,transparent)]", dragging && "opacity-45")}
    >
      <div className="grid grid-cols-[58px_minmax(0,1fr)] gap-2.5">
        <span className="relative">
          <CoverTile item={item} index={index} seed={deal.id} size={58} height={100} title={name} corner={facts.corner} />
          {stage === "live" && <span aria-hidden className="absolute right-1.5 top-1.5 flex overflow-hidden rounded-[5px] ring-[1.5px] ring-white/80"><ChannelMark channel="instagram" size={16} /></span>}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 pr-7">
            <Avatar handle={deal.counterpartyHandle} name={brand} size={18} />
            <span className="truncate text-[11.8px] font-medium leading-4 text-ink-3">{brand}</span>
          </div>
          <Link href={link} className="mt-1 block text-[13.2px] font-[650] leading-[17px] text-ink hover:underline">{item.label}</Link>
          {facts.lines.map((line) => { const Icon = LINE_ICON[line.icon]; return <p key={line.text} className={cx("mt-[5px] flex items-start gap-[5px] text-[12px] leading-4", LINE_TONE[line.tone])}><Icon aria-hidden size={12} className="mt-0.5 shrink-0" /><span className="min-w-0">{line.text}</span></p>; })}
          {facts.chips.length > 0 && <p className="mt-[7px] flex flex-wrap gap-1">{facts.chips.map((chip) => <span key={chip} className="inline-flex h-5 items-center rounded-full px-[7px] text-[11px] font-semibold text-ink-2 shadow-[inset_0_0_0_1px_var(--dd-border)]">{chip}</span>)}</p>}
        </div>
      </div>
      {facts.note && (
        <p className="mt-2.5 rounded-xl px-2.5 py-2 text-[12px] leading-[17px] text-ink-2 shadow-[inset_0_0_0_1px_var(--dd-hairline)]">{facts.note.who} on v{facts.note.round}: &ldquo;<bdi>{facts.note.text}</bdi>&rdquo;{facts.note.fixedIn ? <> · <b className="font-semibold text-ink">v{facts.note.fixedIn} sent since</b></> : null}</p>
      )}
      <div className="mt-2.5 flex items-center gap-1.5 border-t border-hairline pt-[9px]">
        {action && <Button size="sm" variant={stage === "with_brand" ? "primary" : "secondary"} onClick={() => void run(action.row)} className="min-w-0 flex-auto !px-1 !text-[12px] !tracking-[-0.01em]">{action.label}</Button>}
        {stage === "with_brand" ? <BrandApprovedButton deal={deal} item={item} compact /> : <Link href={link} aria-label={`Open ${name}: ${brand}`} className={buttonClasses({ variant: action ? "ghost" : "secondary", size: "sm", className: "min-w-0 flex-auto !px-1 !text-[12px]" })}>Open</Link>}
      </div>
      <span className="absolute right-1 top-1"><Menu label={`Move ${name}`} align="end" items={otherStages.map((entry) => ({ label: `Move to ${entry.label}`, onSelect: () => onMove(card, entry.id) }))} /></span>
      {sheets}
    </li>
  );
}

function DealCardSmall({ deal, ctx, taxPercent }: { deal: DealDto; ctx: MoneyWordsContext; taxPercent: number }) {
  const fact = dealMoneyFact(deal, ctx.now, taxPercent);
  const head = moneyHeadline(fact, ctx);
  const name = deal.counterpartyName?.trim() || dealWith(deal);
  return (
    <li className="rounded-[14px] bg-surface p-2.5 shadow-card">
      <Link href={`/deals/${encodeURIComponent(deal.id)}`} className="flex items-center gap-2.5">
        <Avatar handle={deal.counterpartyHandle} name={name} size={32} />
        <span className="min-w-0 flex-1"><span className="block truncate text-[13.2px] font-[650] leading-[18px] text-ink">{name}</span><span className="block truncate text-[12px] leading-4 text-ink-3">{deal.title}</span></span>
      </Link>
      <div className="mt-2.5 flex items-center justify-between gap-2"><DealPill pill={dealPill(deal, ctx.now)} /><span className="text-[12px] text-ink-3"><span className="font-semibold text-ink">{head.text}</span> {head.of}</span></div>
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
      <div className="grid auto-cols-[minmax(250px,1fr)] grid-flow-col gap-3 overflow-x-auto border-t border-hairline bg-inset/45 p-3.5 lg:grid-flow-row lg:grid-cols-5 lg:overflow-visible">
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
              className={cx("flex min-w-0 flex-col rounded-2xl bg-[color-mix(in_oklab,var(--dd-inset)_82%,var(--dd-fill))] p-2.5", over === stage && "ring-2 ring-ink/30")}
            >
              <header className="px-1 pb-2.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-[7px] text-[13px] font-[650] text-ink"><span aria-hidden className={cx("h-[9px] w-[9px] rounded-full", DOT[stage])} />{column.label}<Count tone="surface">{count}</Count></h3>
                  {stage === "done" && <span className="text-[11.5px] font-medium text-ink-3">this month</span>}
                </div>
                <p className="mt-1 text-[11.8px] leading-4 text-ink-3">{column.hint}</p>
              </header>
              {count === 0 ? (
                <div className={cx("rounded-[14px] bg-surface/50 px-3.5 py-4 text-center text-[12.5px] leading-[19px] text-ink-3", isPieces && "border-[1.5px] border-dashed border-edge")}>
                  {stage === "ready_to_post" && <Send aria-hidden size={20} strokeWidth={1.6} className="mx-auto mb-1.5" />}{EMPTY[stage]}
                </div>
              ) : isPieces && stage === "done" ? (
                <ul className="flex flex-col gap-2">
                  {doneGroups(column.cards).map((group) => {
                    const fact = dealMoneyFact(group.deal, now, taxPercent);
                    return (
                      <li key={group.deal.id} className="overflow-hidden rounded-[14px] bg-surface shadow-card">
                        <div className="flex items-center justify-between gap-2 px-2.5 py-[9px]">
                          <Link href={`/deals/${encodeURIComponent(group.deal.id)}`} className="flex min-w-0 items-center gap-2 text-[12.8px] font-[650] text-ink hover:underline"><Avatar handle={group.deal.counterpartyHandle} name={group.deal.counterpartyName ?? dealWith(group.deal)} size={20} /><span className="truncate">{group.deal.counterpartyName?.trim() || dealWith(group.deal)}</span></Link>
                          <span className={cx("shrink-0 text-[11.5px] font-semibold", fact.lateMinor > 0 ? "text-waiting" : "text-ink-3")}>{group.of > group.cards.length ? `${group.cards.length} of ${group.of} here` : fact.owedMinor > 0 ? `${new Intl.NumberFormat(ctx.locale ?? "en-IN", { style: "currency", currency: ctx.money.currency, maximumFractionDigits: 0 }).format(fact.owedMinor / 100)}${fact.lateMinor > 0 ? " · late" : " owed"}` : "paid"}</span>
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
                <p className="px-1 pt-2.5 text-[12px] leading-[17px] text-ink-3">{hidden.map((deal) => deal.counterpartyName?.trim() || dealWith(deal)).join(" and ")} {hidden.length === 1 ? "is" : "are"} paid and hidden. <button type="button" onClick={onShowPaid} className="font-semibold text-brand hover:text-brand-strong">Show paid</button></p>
              )}
            </section>
          );
        })}
      </div>
      <p className="flex items-center gap-2 border-t border-hairline px-[18px] py-3 text-[12.5px] leading-[18px] text-ink-3"><GripVertical aria-hidden size={14} className="shrink-0 text-ink-3" />Drag a card to move a piece, or use its menu. It changes your deal only; nothing is sent to the brand. The brand&apos;s approval moves a card by itself when it comes through your review link.</p>
      {pending?.kind === "share" && pendingItem && <ReviewSheet deal={pending.card.deal} item={pendingItem} round={1} onClose={() => setPending(null)} />}
      {pending?.kind === "approved" && pendingItem && <BrandApprovedButton deal={pending.card.deal} item={pendingItem} open onClose={() => setPending(null)} />}
      {pending?.kind === "live" && <LiveDialog card={pending.card} onClose={() => setPending(null)} />}
    </div>
  );
}
