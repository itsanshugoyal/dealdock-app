import { isContentDeliverable, latestReview, pieceStage, resultsDueAt, type DealDeliverable, type DealDto, type PieceTab } from "@dealdock/core";
import { postChecks } from "./post-checks";
import { weekdayDay } from "./deal-words";

export interface PieceTabLabel {
  id: PieceTab;
  label: string;
  /** The small pill beside the label: state in words; amber when something inside needs you. */
  pill: { text: string; tone: "neutral" | "waiting" | "money" | "review" } | null;
}

/**
 * The three tabs under a piece (08 · B3): Brand review, Before you post, Results. Every label carries its state;
 * the pill turns amber when something inside needs you. A session or event has no Brand review.
 */
export function pieceTabLabels(deal: DealDto, item: DealDeliverable, ctx: { now: number; timeZone: string; locale?: string }, brandReview: boolean): PieceTabLabel[] {
  const locale = ctx.locale ?? "en-IN";
  const stage = pieceStage({ reviews: brandReview ? deal.reviews : undefined }, item);
  const link = brandReview ? latestReview(deal, item.id) : null;
  const tabs: PieceTabLabel[] = [];

  const approved = item.status === "approved" || stage === "ready_to_post" || stage === "live" || stage === "done";
  // With brandReview off there are no review links and no Brand review tab; a piece the creator has marked as with the
  // brand keeps a plain "Approval" tab, where "Brand approved" is marked by hand.
  if (isContentDeliverable(item) && !brandReview) {
    if (stage === "with_brand" || approved) tabs.push({ id: "review", label: "Approval", pill: approved ? { text: "approved", tone: "neutral" } : { text: "waiting", tone: "review" } });
  } else if (isContentDeliverable(item)) {
    const pill = approved ? { text: "approved", tone: "neutral" as const }
      : link?.status === "changes" ? { text: "changes asked", tone: "waiting" as const }
      : link?.status === "open" || stage === "with_brand" ? { text: "waiting", tone: "review" as const }
      : { text: "not shared", tone: "neutral" as const };
    tabs.push({ id: "review", label: "Brand review", pill });
  }

  const { done, total } = postChecks(deal, item);
  const missing = total - done;
  tabs.push({
    id: "post",
    label: "Before you post",
    pill: total === 0 ? null
      : missing === 0 ? { text: `${total}/${total}`, tone: "money" }
      : (stage === "ready_to_post" || stage === "live") && missing <= 3 ? { text: `${missing} missing`, tone: "waiting" }
      : { text: `${done}/${total}`, tone: "neutral" },
  });

  if (isContentDeliverable(item)) {
    const live = stage === "live" || stage === "done";
    const due = resultsDueAt(deal, item);
    tabs.push({
      id: "results",
      label: "Results",
      pill: item.status === "results" ? { text: "sent", tone: "neutral" }
        : live && due ? { text: `due ${weekdayDay(due, locale, ctx.timeZone).split(" ")[0]}`, tone: Date.parse(due) < ctx.now ? "waiting" : "neutral" }
        // Live with no post date known (marked live by hand): the numbers can be added now.
        : live ? { text: "to add", tone: "neutral" }
        : item.goLiveAt ? { text: `after ${weekdayDay(item.goLiveAt, locale, ctx.timeZone)}`, tone: "neutral" }
        : { text: "after it's live", tone: "neutral" },
    });
  }
  return tabs;
}
