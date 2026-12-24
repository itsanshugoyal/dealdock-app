import type { ReadyFind } from "./today-finds";

/**
 * What Docky is watching, for his page: one line per thing he looks for, only for what's switched on in this workspace,
 * with how many he has open now. No React; the page adds the icons.
 */
export type WatchId = "agreed" | "payment" | "post" | "brand" | "invoice" | "usage" | "results" | "comments" | "pitches";

export interface Watch {
  id: WatchId;
  title: string;
  /** Where he looks, in plain words. */
  where: string;
  count: number;
}

export interface WatchInput {
  ready: readonly ReadyFind[];
  leads: number;
  renewals: number;
  features: { paymentDetection: boolean; postDetection: boolean; brandReview: boolean; invoices: boolean; dealsWorkspace: boolean };
  /** The workspace has comment replies set up. */
  comments: boolean;
}

export function watching({ ready, leads, renewals, features, comments }: WatchInput): Watch[] {
  const count = (kind: ReadyFind["kind"]) => ready.filter((find) => find.kind === kind).length;
  return [
    { id: "agreed", title: "A brand says yes", where: "In your DMs and emails", count: count("agreed") },
    ...(features.paymentDetection ? [{ id: "payment" as const, title: "Money arriving", where: "\"Payment done\" messages and bank alerts", count: count("payment") }] : []),
    ...(features.postDetection ? [{ id: "post" as const, title: "A deal's post going live", where: "Your recent Instagram posts", count: count("post") }] : []),
    ...(features.brandReview ? [{ id: "brand" as const, title: "A brand answering your draft", where: "Your approval links", count: count("brand") }] : []),
    ...(features.dealsWorkspace && features.invoices ? [{ id: "invoice" as const, title: "An invoice to send", where: "What each deal agreed", count: count("invoice") }] : []),
    { id: "usage", title: "Ad rights about to end", where: "The usage on each deal", count: count("usage") },
    { id: "results", title: "Results to share", where: "A week after a post goes live", count: count("results") },
    ...(comments ? [{ id: "comments" as const, title: "Comments with your keywords", where: "On your Instagram posts", count: leads }] : []),
    { id: "pitches", title: "Brands to pitch again", where: "Deals you were paid for", count: renewals },
  ];
}

/** "I found 3 things to apply, have 1 update, drafted 5 for you and need your help with 4 messages." */
export function dockySentence({ ready, news = 0, drafted, teach }: { ready: number; news?: number; drafted: number; teach: number }): string {
  const parts = [
    ready > 0 && `found ${ready} ${ready === 1 ? "thing" : "things"} to apply`,
    news > 0 && `have ${news} ${news === 1 ? "update" : "updates"} for you`,
    drafted > 0 && `drafted ${drafted} ${drafted === 1 ? "message" : "messages"} for you`,
    teach > 0 && `need your help with ${teach} ${teach === 1 ? "message" : "messages"}`,
  ].filter((part): part is string => Boolean(part));
  if (!parts.length) return "Nothing needs you right now. I'm still watching your messages, posts and deals.";
  const last = parts.pop()!;
  return `I ${parts.length ? `${parts.join(", ")} and ${last}` : last}.`;
}

/** The team's own answers to his finds, for "Handled lately". */
export const HANDLED_ACTIONS: ReadonlySet<string> = new Set([
  "deal.created", "deal.paid", "deal.part_paid", "invoice.created", "invoice.issued", "invoice.paid", "invoice.part_paid", "payment_hint.dismissed", "payment_hint.restored",
  "post.confirmed", "post.dismissed", "post.restored", "review.approved", "review.changes_requested",
  "classification.reviewed", "comment_lead.sent", "comment_lead.skipped", "deal.renewal_dismissed", "deal.renewal_copied",
]);
