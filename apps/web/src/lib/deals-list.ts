import { dealOwedMinor, type DealDto, type DealWorkStage } from "@dealdock/core";
import { isCommerceLabel } from "./format";
import type { DemoThread } from "./types";

/**
 * Deals' list helpers (flag dealsWorkspace): search, the Talking group and
 * each group's money line.
 */

const fold = (text: string) => text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** A deal matches when the brand, its handle, a deliverable or an invoice number contains every word typed. */
export function matchesDealSearch(deal: DealDto, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = fold([
    deal.counterpartyName ?? "",
    deal.counterpartyHandle,
    ...deal.terms.deliverables.map((item) => item.label),
    ...(deal.invoices ?? []).map((invoice) => invoice.number),
  ].join(" ").replace(/@/g, ""));
  return words.every((word) => haystack.includes(word.replace(/^@/, "")));
}

/**
 * Talking: money conversations with some back and forth and no deal yet,
 * newest first. Scams, closed conversations and paid leads stay out.
 */
export function talkingThreads(threads: readonly DemoThread[], deals: readonly DealDto[]): DemoThread[] {
  const withDeal = new Set(deals.map((deal) => deal.threadId).filter(Boolean));
  return threads
    .filter((thread) => thread.routedTo === "inbox" && isCommerceLabel(thread.topLabel) && thread.state !== "closed" && thread.leadStage !== "paid" && !thread.scamReason && thread.messageCount >= 2 && !withDeal.has(thread.id))
    .sort((a, b) => b.lastMessageAt - a.lastMessageAt);
}

/** What a stage group adds up to: fees while the work is on, what's owed once it's done. Null for done deals. */
export function stageTotal(stage: DealWorkStage, deals: readonly DealDto[]): { minor: number; kind: "fees" | "to_invoice" | "owed" } | null {
  if (stage === "done") return null;
  if (stage === "to_invoice") return { minor: deals.reduce((sum, deal) => sum + dealOwedMinor(deal), 0), kind: "to_invoice" };
  if (stage === "awaiting_payment") return { minor: deals.reduce((sum, deal) => sum + dealOwedMinor(deal), 0), kind: "owed" };
  return { minor: deals.reduce((sum, deal) => sum + deal.amountMinor, 0), kind: "fees" };
}
