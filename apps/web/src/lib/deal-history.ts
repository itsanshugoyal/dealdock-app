import { formatMoneyExact, type DealDto, type DealHistoryEntry, type DealHistoryFilter, type DealHistoryKind, type FeatureFlags, type MoneyContext, type PaymentHintDto, type PostSuggestionDto } from "@dealdock/core";

/**
 * A deal's History on the web: the demo store reads it out of the deal itself (what the API reads
 * from its audit rows), and `historyWords` says each entry in the guide's words (10 · D, 06 · 9).
 */

/** A dated note in the demo store (the API keeps these in DealNote). */
export interface DemoDealNote {
  id: string;
  dealId: string;
  body: string;
  createdAt: string;
}

type Scope = Pick<FeatureFlags, "brandReview" | "invoices" | "paymentDetection" | "postDetection">;

/** What the API's History shows for a deal, worked out from the deal's own data. Newest first. */
export function demoDealHistory(input: { deal: DealDto; notes: readonly DemoDealNote[]; hints: readonly PaymentHintDto[]; suggestions: readonly PostSuggestionDto[]; features: Scope }): DealHistoryEntry[] {
  const { deal, features } = input;
  const entries: DealHistoryEntry[] = [];
  const add = (id: string, at: string | null | undefined, kind: DealHistoryKind, data: DealHistoryEntry["data"] = {}, who: Pick<DealHistoryEntry, "actor" | "actorName"> = { actor: "you", actorName: null }) => {
    if (at) entries.push({ id: `${deal.id}:${id}`, at, kind, data, ...who });
  };
  const label = (pieceId: string) => deal.terms.deliverables.find((item) => item.id === pieceId)?.label ?? null;

  add("created", deal.createdAt, "deal.created", { amountMinor: deal.amountMinor });
  for (const item of deal.terms.deliverables) {
    if (item.approvedAt && item.approvedVia && item.approvedVia !== "link") add(`approved:${item.id}`, item.approvedAt, "piece.status", { label: item.label, status: "approved", approvedVia: item.approvedVia });
    add(`posted:${item.id}`, item.postedAt, "piece.posted", { label: item.label, status: "posted" });
    if (item.metrics && item.metricsAt && (!item.status || item.status === "results")) add(`results:${item.id}`, item.metricsAt, "piece.results", { label: item.label, status: "results" });
  }
  if (features.invoices) {
    for (const invoice of deal.invoices ?? []) {
      const base = { number: invoice.number };
      add(`inv:${invoice.id}`, invoice.issuedAt, "invoice.created", { ...base, kind: invoice.kind, totalMinor: invoice.totalMinor });
      invoice.payments.forEach((payment, index) => {
        const last = index === invoice.payments.length - 1 && invoice.status === "paid";
        add(`pay:${payment.id}`, payment.paidAt, last ? "invoice.paid" : "invoice.part_paid", { ...base, receivedMinor: payment.receivedMinor, tdsMinor: payment.tdsMinor, revenueMinor: payment.revenueMinor });
      });
      if (invoice.payments.length === 0 && invoice.status === "paid") add(`pay:${invoice.id}`, invoice.paidAt, "invoice.paid", { ...base, receivedMinor: invoice.receivedMinor, tdsMinor: invoice.tdsMinor });
      add(`void:${invoice.id}`, invoice.voidedAt, "invoice.voided", { ...base, reason: invoice.voidReason });
      add(`remind:${invoice.id}`, invoice.lastRemindedAt, "invoice.reminded", base);
    }
  }
  // The payment that closed the deal is told by deal.paid.
  (deal.payments ?? []).slice(0, deal.stage === "paid" ? -1 : undefined).forEach((payment) => add(`part:${payment.id}`, payment.paidAt, "deal.part_paid", { receivedMinor: payment.receivedMinor, tdsMinor: payment.tdsMinor }));
  if (deal.stage === "paid") add("paid", deal.paidAt, "deal.paid", { receivedMinor: deal.receivedMinor, tdsMinor: deal.tdsMinor });
  if (deal.stage === "cancelled") add("cancelled", deal.cancelledAt ?? deal.updatedAt, "deal.cancelled", { reason: deal.cancelReason ?? null });
  if (features.brandReview) {
    for (const link of deal.reviews ?? []) {
      const piece = label(link.deliverableId);
      add(`link:${link.id}`, link.createdAt, "review.link_created", { label: piece, round: link.round });
      if (link.status === "approved") add(`approved:${link.id}`, link.decidedAt, "review.approved", { label: piece, round: link.round, note: link.decisionNote }, { actor: "brand", actorName: link.decidedBy });
      if (link.status === "changes") add(`changes:${link.id}`, link.decidedAt, "review.changes_requested", { label: piece, round: link.round, note: link.decisionNote }, { actor: "brand", actorName: link.decidedBy });
    }
  }
  if (features.paymentDetection) {
    for (const hint of input.hints.filter((item) => item.dealId === deal.id)) add(`hint:${hint.id}`, hint.at, "docky.payment_seen", { amountMinor: hint.amountMinor, excerpt: hint.excerpt }, { actor: "docky", actorName: null });
  }
  if (features.postDetection) {
    for (const found of input.suggestions.filter((item) => item.dealId === deal.id)) add(`post:${found.id}`, found.createdAt, "docky.post_seen", { label: label(found.deliverableId), permalink: found.permalink }, { actor: "docky", actorName: null });
  }
  for (const note of input.notes.filter((item) => item.dealId === deal.id)) {
    entries.push({ id: `note:${note.id}`, at: note.createdAt, kind: "note", actor: "you", actorName: null, data: { body: note.body }, noteId: note.id });
  }
  return entries.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || (a.id < b.id ? 1 : -1));
}

/** Which History kinds a filter keeps. Notes show only under All. */
export function matchesHistoryFilter(kind: DealHistoryKind, filter: DealHistoryFilter): boolean {
  if (filter === "all") return true;
  if (filter === "brand") return kind.startsWith("review.");
  if (filter === "money") return kind.startsWith("invoice.") || kind === "deal.paid" || kind === "deal.part_paid";
  return kind.startsWith("docky.");
}

/** The filters History offers: Brand needs brandReview, Money needs invoices, Docky needs either detection. */
export function historyFilters(features: Pick<FeatureFlags, "brandReview" | "invoices" | "paymentDetection" | "postDetection">): Array<{ id: DealHistoryFilter; label: string }> {
  return [
    { id: "all", label: "All" },
    ...(features.brandReview ? [{ id: "brand" as const, label: "Brand" }] : []),
    ...(features.invoices ? [{ id: "money" as const, label: "Money" }] : []),
    ...(features.paymentDetection || features.postDetection ? [{ id: "docky" as const, label: "Docky" }] : []),
  ];
}

/** What the words need that the entry doesn't carry. */
export interface HistoryWordsContext {
  money: MoneyContext;
  /** The brand's name, for "Docky saw ₹60,480 credited from Pune Run Expo". */
  counterparty: string;
  /** Who reviews on the brand's side, when a review entry doesn't name them. */
  contactName?: string | null;
}

const text = (value: string | number | null | undefined) => (typeof value === "string" && value.trim() ? value.trim() : null);
const amount = (value: string | number | null | undefined) => (typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null);
const KIND_WORDS: Record<string, string> = { advance: "Advance", balance: "Balance", full: "Full payment" };
const VIA_WORDS: Record<string, string> = { chat: "In chat", call: "On a call", email: "By email", link: "On the review link" };
const STATUS_WORDS: Record<string, string> = { drafting: "being made", approval: "with the brand", approved: "approved", posted: "live", results: "done" };

/** One History entry in the guide's words (10 · D, 06 · 9): a title that starts with who, and one quiet line under it. */
/** When it happened, short enough for the edge of a row (10 · D): "now", "4h ago", then the day. */
export function historyWhen(at: string, now: number, ctx: { timeZone: string; locale?: string }): string {
  const locale = ctx.locale ?? "en-IN";
  const minutes = Math.floor((now - Date.parse(at)) / 60_000);
  if (minutes < 1) return "now";
  const day = (value: number) => new Intl.DateTimeFormat("en-CA", { timeZone: ctx.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
  const days = Math.round((Date.parse(day(now)) - Date.parse(day(Date.parse(at)))) / 86_400_000);
  if (days <= 0) return minutes < 60 ? `${minutes}m ago` : `${Math.floor(minutes / 60)}h ago`;
  return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", ...(days >= 14 ? { month: "short" as const } : {}), timeZone: ctx.timeZone }).format(new Date(at)).replace(",", "");
}

export function historyWords(entry: DealHistoryEntry, ctx: HistoryWordsContext): { title: string; detail: string | null } {
  const { data } = entry;
  const who = entry.actor === "you" ? "You" : entry.actor === "docky" ? "Docky" : entry.actor === "brand" ? (entry.actorName ?? ctx.contactName ?? "The brand") : (entry.actorName ?? "A teammate");
  const money = (minor: number | null) => (minor === null ? null : formatMoneyExact(minor, ctx.money));
  const piece = text(data.label) ?? "a piece";
  const number = text(data.number) ?? "the invoice";
  const quote = (value: string | number | null | undefined) => (text(value) ? `\u201c${text(value)}\u201d` : null);
  const round = amount(data.round);
  const roundWords = round ? `, round ${round}` : "";
  const received = amount(data.receivedMinor);
  const held = amount(data.tdsMinor);
  const reached = received === null ? null : `${money(received)} reached you${held ? ` \u00b7 ${money(held)} TDS held` : ""}`;
  const gross = received === null ? null : received + (held ?? 0);

  switch (entry.kind) {
    case "deal.created":
      return { title: `${who} recorded the deal`, detail: null };
    case "deal.updated":
      return { title: `${who} changed the deal`, detail: null };
    case "deal.cancelled":
      return { title: `${who} cancelled the deal`, detail: text(data.reason) };
    case "deal.paid":
      return { title: "The deal is paid in full", detail: reached };
    case "deal.part_paid": {
      const left = amount(data.leftMinor);
      return { title: gross === null ? "Part of the fee arrived" : `${money(gross)} of the fee arrived`, detail: [held ? reached : null, left ? `${money(left)} still to come` : null].filter(Boolean).join(" \u00b7 ") || null };
    }
    case "piece.status":
      return data.approvedVia
        ? { title: `${who} marked ${piece} approved`, detail: VIA_WORDS[String(data.approvedVia)] ?? null }
        : { title: `${piece} is ${STATUS_WORDS[String(data.status)] ?? "updated"}`, detail: null };
    case "piece.posted":
      return { title: `${piece} went live`, detail: null };
    case "piece.results":
      return { title: `${who} sent ${piece}'s results`, detail: null };
    case "invoice.created": {
      const total = amount(data.totalMinor);
      return { title: `${who} issued ${number}${total === null ? "" : ` \u00b7 ${money(total)}`}`, detail: KIND_WORDS[String(data.kind)] ?? null };
    }
    case "invoice.paid":
      return { title: gross === null ? `${number} paid` : `${money(gross)} paid \u00b7 ${number}`, detail: reached };
    case "invoice.part_paid":
      return { title: gross === null ? `Part of ${number} arrived` : `${money(gross)} arrived on ${number}`, detail: received === null ? "Part payment" : `Part payment \u00b7 ${reached}` };
    case "invoice.voided":
      return { title: `${who} voided ${number}`, detail: text(data.reason) };
    case "invoice.reminded":
      return { title: `${who} marked ${number} reminded`, detail: "A reminder you sent yourself" };
    case "review.link_created":
      return { title: `${who} shared ${piece}${roundWords}`, detail: quote(data.note) };
    case "review.approved":
      return { title: `${who} approved ${piece}${roundWords}`, detail: text(data.note) ? quote(data.note) : "On the review link" };
    case "review.changes_requested":
      return { title: `${who} asked for changes on ${piece}${roundWords}`, detail: quote(data.note) };
    case "review.link_revoked":
      return { title: `${who} turned off the review link for ${piece}`, detail: null };
    case "docky.payment_seen": {
      const seen = amount(data.amountMinor);
      return { title: `Docky saw ${seen === null ? "a payment" : `${money(seen)} credited`} from ${ctx.counterparty}`, detail: "From a message in the conversation \u00b7 waiting for you" };
    }
    case "docky.post_seen":
      return { title: `Docky found a post that may be ${piece}`, detail: "Waiting for you to confirm" };
    case "note":
      return { title: `${who === "You" ? "You" : who} noted: ${quote(data.body) ?? ""}`.trim(), detail: "Private to your workspace" };
  }
}
