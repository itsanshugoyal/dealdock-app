import {
  dealAskedMinor, dealMoneyFact, dealPill, isDealOpen, isDealOverdue, isMoneyOpen, latestReview, nextUp, pieceStage, resultsDueAt, reviewAnswerable,
  type DealDeliverable, type DealDto, type DealViewFlags, type InvoiceDto, type NextUpItem,
} from "@dealdock/core";
import { dayKey } from "./format";
import { shortPieceName } from "./deal-words";
import { dealWith } from "./deals";

/*
 * The Deals home (sheets 01-04), no React: the four figures, what needs the creator, and what is coming up in the next
 * fortnight. Every number comes from the deal's own money fact, so the home and the deal page never disagree.
 */

const DAY_MS = 86_400_000;

export interface HomeFigures {
  /** Invoiced and not yet paid, across the creator's open deals (tax included, as the brand pays). */
  owedMinor: number;
  lateMinor: number;
  /** The brand with the most money late, for "₹70,800 late · TeaLeaf". */
  lateBrand: string | null;
  /** Revenue this month: fees only, without tax, as the Revenue tab counts it. */
  earnedThisMonthMinor: number;
  earnedPayments: number;
  monthLabel: string;
  nextPost: { dealId: string; pieceId: string; at: string; approved: boolean } | null;
  inTalks: number;
}

export function homeFigures(
  deals: readonly DealDto[],
  ledger: ReadonlyArray<{ amountMinor: number; closedAt: number }>,
  talking: number,
  now: number,
  timeZone: string,
  taxPercent: number,
  locale = "en-IN",
): HomeFigures {
  let owedMinor = 0;
  let lateMinor = 0;
  let lateBrand: string | null = null;
  let worst = 0;
  for (const deal of deals) {
    if (deal.stage === "cancelled" && !isMoneyOpen(deal)) continue;
    const fact = dealMoneyFact(deal, now, taxPercent);
    // A fee whose own due date passed with no invoice is owed too, as Revenue counts it (core dealAskedMinor).
    const overdueFee = fact.owedMinor === 0 && isDealOverdue(deal, now) ? dealAskedMinor(deal, now) : 0;
    const late = fact.lateMinor || overdueFee;
    owedMinor += fact.owedMinor || overdueFee;
    lateMinor += late;
    if (late > worst) { worst = late; lateBrand = deal.counterpartyName?.trim() || dealWith(deal); }
  }
  const month = dayKey(now, timeZone).slice(0, 7);
  const thisMonth = ledger.filter((entry) => dayKey(entry.closedAt, timeZone).slice(0, 7) === month);

  let nextPost: HomeFigures["nextPost"] = null;
  for (const deal of deals) {
    if (!isDealOpen(deal)) continue;
    for (const item of deal.terms.deliverables) {
      if (!item.goLiveAt || item.postedAt || item.done || Date.parse(item.goLiveAt) < now - DAY_MS / 24) continue;
      if (!nextPost || Date.parse(item.goLiveAt) < Date.parse(nextPost.at)) {
        const stage = pieceStage(deal, item);
        nextPost = { dealId: deal.id, pieceId: item.id, at: item.goLiveAt, approved: stage === "ready_to_post" };
      }
    }
  }
  return {
    owedMinor, lateMinor, lateBrand,
    earnedThisMonthMinor: thisMonth.reduce((sum, entry) => sum + entry.amountMinor, 0),
    earnedPayments: thisMonth.length,
    monthLabel: new Intl.DateTimeFormat(locale, { month: "long", timeZone }).format(new Date(now)),
    nextPost,
    inTalks: talking,
  };
}

/** Every open deal's next-up rows, and a late invoice kept open on a cancelled one, that need the person (everything but "nothing to do"; the guide lists a results step among them), the most urgent first, then the oldest date. */
export function needsYou(deals: readonly DealDto[], now: number, flags: DealViewFlags): Array<{ deal: DealDto; item: NextUpItem }> {
  return deals
    .filter(isMoneyOpen)
    .flatMap((deal) => nextUp(deal, now, flags).filter((item) => item.kind !== "nothing").map((item) => ({ deal, item })))
    .sort((a, b) => a.item.rank - b.item.rank || (a.item.at ? Date.parse(a.item.at) : Infinity) - (b.item.at ? Date.parse(b.item.at) : Infinity));
}

export type EventCategory = "post" | "brand" | "money" | "event" | "right";
export type EventKind =
  | "results" | "live" | "deadline" | "review_closes" | "money_due" | "rights_end" | "session"
  | "posted" | "shared" | "approved" | "changes" | "paid" | "invoiced" | "agreed" | "done";
export type EventTone = "ink" | "brand" | "money" | "late" | "docky" | "neutral";

export interface DealEvent {
  id: string;
  kind: EventKind;
  category: EventCategory;
  tone: EventTone;
  dealId: string;
  pieceId: string | null;
  at: string;
  label: string;
  /** The brand, for the "· Pune Run Expo" after the label. */
  brand: string;
  approved?: boolean;
  looksPaid?: boolean;
  /** The event already happened. */
  past: boolean;
}

const CATEGORY: Record<EventKind, EventCategory> = {
  results: "post", live: "post", posted: "post", done: "event",
  review_closes: "brand", shared: "brand", approved: "brand", changes: "brand",
  money_due: "money", paid: "money", invoiced: "money",
  deadline: "event", session: "event", agreed: "event",
  rights_end: "right",
};

export interface EventContext {
  now: number;
  timeZone: string;
  money: (minor: number) => string;
  /** Invoices Docky thinks were paid: their due chip turns orange. */
  looksPaid?: ReadonlySet<string>;
  flags: DealViewFlags;
}

const isSession = (item: DealDeliverable) => !/\b(reel|story|stories|post|carousel|video|short)s?\b/i.test(item.label) && /session|event|talk|stage|workshop|appearance/i.test(item.label);

/** Everything with a date on the creator's deals, past and coming, for the calendar and Coming up. */
export function dealEvents(deals: readonly DealDto[], ctx: EventContext): DealEvent[] {
  const events: DealEvent[] = [];
  const add = (deal: DealDto, event: Omit<DealEvent, "category" | "brand" | "dealId" | "past" | "id"> & { id: string }) => {
    events.push({ ...event, id: `${deal.id}:${event.id}`, category: CATEGORY[event.kind], dealId: deal.id, brand: deal.counterpartyName?.trim() || dealWith(deal), past: Date.parse(event.at) < ctx.now });
  };
  const dueEvent = (deal: DealDto, invoice: InvoiceDto) => {
    const owed = Math.max(0, invoice.totalMinor - invoice.paidGrossMinor);
    const late = Date.parse(invoice.dueAt) < ctx.now;
    const hinted = ctx.looksPaid?.has(invoice.id) ?? false;
    add(deal, { id: `${invoice.id}:due`, kind: "money_due", tone: hinted ? "docky" : late ? "late" : "money", pieceId: null, at: invoice.dueAt, label: hinted ? `${ctx.money(owed)} looks paid?` : `${ctx.money(owed)} due`, looksPaid: hinted });
  };
  for (const deal of deals) {
    const brand = deal.counterpartyName?.trim() || dealWith(deal);
    if (deal.stage === "cancelled") {
      // Nothing left to make: only the day an invoice kept open falls due.
      if (ctx.flags.invoices) for (const invoice of deal.invoices ?? []) if (invoice.status === "issued") dueEvent(deal, invoice);
      continue;
    }
    add(deal, { id: "agreed", kind: "agreed", tone: "neutral", pieceId: null, at: deal.agreedAt, label: `${brand} deal agreed` });
    const reviewDeal = { reviews: ctx.flags.brandReview ? deal.reviews : undefined };
    for (const item of deal.terms.deliverables) {
      const name = shortPieceName(item.label);
      const stage = pieceStage(reviewDeal, item);
      const goLive = item.goLiveAt ?? null;
      if (item.postedAt && isSession(item)) add(deal, { id: `${item.id}:session`, kind: "done", tone: "neutral", pieceId: item.id, at: item.postedAt, label: `${item.label} · done` });
      else if (item.postedAt) add(deal, { id: `${item.id}:posted`, kind: "posted", tone: "ink", pieceId: item.id, at: item.postedAt, label: `${name} went live` });
      else if (goLive) {
        if (isSession(item)) add(deal, { id: `${item.id}:session`, kind: stage === "done" ? "done" : "session", tone: "neutral", pieceId: item.id, at: goLive, label: stage === "done" ? `${item.label} · done` : item.label });
        else add(deal, { id: `${item.id}:live`, kind: "live", tone: "ink", pieceId: item.id, at: goLive, label: `${name} goes live`, approved: stage === "ready_to_post" });
      }
      if (item.dueAt && !item.postedAt && !item.done) add(deal, { id: `${item.id}:deadline`, kind: "deadline", tone: "neutral", pieceId: item.id, at: item.dueAt, label: `${name} deadline` });
      const results = resultsDueAt(deal, item);
      if (results && stage !== "done") add(deal, { id: `${item.id}:results`, kind: "results", tone: "neutral", pieceId: item.id, at: results, label: `${name} results due` });
    }
    if (ctx.flags.brandReview) {
      for (const link of deal.reviews ?? []) {
        const item = deal.terms.deliverables.find((entry) => entry.id === link.deliverableId);
        if (!item) continue;
        const name = shortPieceName(item.label);
        if (link.status !== "revoked") add(deal, { id: `${link.id}:shared`, kind: "shared", tone: "brand", pieceId: item.id, at: link.createdAt, label: `${name} v${link.round} shared` });
        if (link.status === "approved" && link.decidedAt) add(deal, { id: `${link.id}:approved`, kind: "approved", tone: "brand", pieceId: item.id, at: link.decidedAt, label: `${name} approved` });
        if (link.status === "changes" && link.decidedAt) add(deal, { id: `${link.id}:changes`, kind: "changes", tone: "brand", pieceId: item.id, at: link.decidedAt, label: `${link.decidedBy?.split(/\s+/)[0] ?? "The brand"} asked for changes` });
        if (latestReview(reviewDeal, item.id)?.id === link.id && reviewAnswerable(link, ctx.now)) add(deal, { id: `${link.id}:closes`, kind: "review_closes", tone: "brand", pieceId: item.id, at: link.expiresAt, label: `Review link closes · ${name}` });
      }
    }
    if (ctx.flags.invoices) {
      for (const invoice of deal.invoices ?? []) {
        if (invoice.status === "void") continue;
        add(deal, { id: `${invoice.id}:issued`, kind: "invoiced", tone: "neutral", pieceId: null, at: invoice.issuedAt, label: `Invoice ${ctx.money(invoice.totalMinor)} sent` });
        for (const payment of invoice.payments ?? []) {
          add(deal, { id: `${payment.id}:paid`, kind: "paid", tone: "money", pieceId: null, at: payment.paidAt, label: `${ctx.money(payment.receivedMinor + (payment.tdsMinor ?? 0))} ${invoice.kind === "advance" ? "advance " : invoice.kind === "balance" ? "balance " : ""}paid` });
        }
        if (invoice.status === "issued") dueEvent(deal, invoice);
      }
    }
    if (deal.terms.usageEndsAt && !deal.usageHandledAt) add(deal, { id: "rights", kind: "rights_end", tone: "neutral", pieceId: null, at: deal.terms.usageEndsAt, label: `${brand}'s ad rights end` });
  }
  return events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.id < b.id ? -1 : 1));
}

export interface ComingDay { day: string; at: string; entries: DealEvent[] }

/** The next `days` days of events that still need a look: group by the creator's calendar day. Past events are left out. */
export function comingUp(events: readonly DealEvent[], now: number, timeZone: string, days = 14): ComingDay[] {
  const start = dayKey(now, timeZone);
  const end = dayKey(now + days * DAY_MS, timeZone);
  const COMING: ReadonlySet<EventKind> = new Set(["results", "live", "deadline", "review_closes", "money_due", "rights_end", "session"]);
  const groups = new Map<string, DealEvent[]>();
  for (const event of events) {
    if (!COMING.has(event.kind)) continue;
    const day = dayKey(event.at, timeZone);
    if (day < start || day > end) continue;
    // A date earlier today that already passed is no longer coming.
    if (day === start && Date.parse(event.at) < now && event.kind !== "money_due") continue;
    groups.set(day, [...(groups.get(day) ?? []), event]);
  }
  return [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, entries]) => ({ day, at: entries[0]!.at, entries }));
}

/** The deal's pill word for the list; kept here so the home and the board read the same. */
export function homePill(deal: DealDto, now: number) {
  return dealPill(deal, now);
}
