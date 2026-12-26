import type { DeliverableFormat, EstimateSource, OfferAddOns } from "./api-types";
import type { ClassificationLabel } from "./index";
import { formatCounts, quoteForRead, type DealReadExtract } from "./deal-read";
import { asksExclusivity, asksUsage, deliverablesWeight, marketGuide, termMonths, PAID_ADS, type MarketAudience } from "./market-guide";
import type { CurrencyCode } from "./money";
import { addOnPrice } from "./rate-card";

/**
 * What a money conversation could be worth, from the best thing DealDock
 * knows: the budget they named, the creator's own prices for that ask, what
 * they were paid for the same kind of work, their usual range, and only then
 * a rough market guide. Worked out here, never by a model, and always with
 * where it came from.
 */

type Deliverable = { format: DeliverableFormat; count: number };

export interface EstimateDealRow {
  dealType: string;
  amountMinor: number;
  deliverables: ReadonlyArray<{ format?: DeliverableFormat | null; label: string }>;
}

export interface EstimateInput {
  label: ClassificationLabel;
  /** What the conversation says so far (readInConversation); null when nothing was read. */
  read: Pick<DealReadExtract, "deliverables" | "usage" | "exclusivity" | "budgetMinor" | "giftingOnly"> | null;
  /** This creator's active offers, in their order. */
  offers: ReadonlyArray<{ name: string; dealType: string; priceMinMinor: number | null; priceMaxMinor: number | null; addOns?: OfferAddOns | null }>;
  /** This creator's agreed deals, newest first. */
  deals: readonly EstimateDealRow[];
  /** Their usual range for this kind of money ("Your usual prices"). */
  usual: { min: number; max: number } | null;
  audience: MarketAudience;
  minimumFeeMinor: number | null;
  currency: CurrencyCode;
}

export interface DealEstimate {
  /** Both null for a gifted-only ask: there is no fee to estimate. */
  minMinor: number | null;
  maxMinor: number | null;
  source: EstimateSource;
}

const DEAL_TYPE: Partial<Record<ClassificationLabel, string>> = { brand_deal: "brand", coaching_lead: "coaching", course_inquiry: "course", other_commerce: "other" };
/** One past deal is a story, not a range. */
const MIN_DEALS = 2;
const RECENT_DEALS = 10;

const minor = (value: number) => Math.min(Number.MAX_SAFE_INTEGER, Math.round(value));
const range = (min: number, max: number, source: EstimateSource): DealEstimate => ({ minMinor: minor(Math.min(min, max)), maxMinor: minor(Math.max(min, max)), source });

function fromOffers(input: EstimateInput, asked: readonly Deliverable[]): DealEstimate | null {
  const { read, offers, label } = input;
  const quote = quoteForRead({ deliverables: [...asked], usage: read?.usage ?? null, exclusivity: read?.exclusivity ?? null }, label, offers);
  if (quote) {
    // A close offer covers more or less than they asked: price it by the work.
    const covers = deliverablesWeight([...formatCounts(quote.offerName)].map(([format, count]) => ({ format, count })));
    const scale = quote.exact || label !== "brand_deal" || !covers ? 1 : deliverablesWeight(asked) / covers;
    const usage = read?.usage ?? null;
    const exclusivity = read?.exclusivity ?? null;
    const monthly = (key: Parameters<typeof addOnPrice>[1], text: string) => (addOnPrice(offers, key) ?? 0) * (termMonths(text) ?? 1);
    const extras = label !== "brand_deal" ? 0
      : (asksUsage(usage) ? monthly("usagePerMonthMinor", usage) + (PAID_ADS.test(usage) ? monthly("partnershipAdsPerMonthMinor", usage) : 0) : 0)
        + (asksExclusivity(exclusivity) ? monthly("exclusivityPerMonthMinor", exclusivity) : 0);
    return range(quote.minMinor * scale + extras, (quote.maxMinor ?? quote.minMinor) * scale + extras, "offers");
  }
  if (label !== "brand_deal" || asked.length > 0) return null;
  // Nothing named yet: somewhere between their cheapest and dearest brand offer.
  const priced = offers.filter((offer) => offer.dealType === "brand" && offer.priceMinMinor !== null);
  if (priced.length === 0) return null;
  return range(Math.min(...priced.map((offer) => offer.priceMinMinor!)), Math.max(...priced.map((offer) => offer.priceMaxMinor ?? offer.priceMinMinor!)), "offers");
}

/** The reels a past deal came to, or null when it doesn't say what was delivered. */
function workOf(deal: EstimateDealRow): number | null {
  const items = deal.deliverables.flatMap((item): Deliverable[] => {
    if (item.format) return [{ format: item.format, count: 1 }];
    const [named] = formatCounts(item.label);
    return named ? [{ format: named[0], count: 1 }] : [];
  });
  return items.length > 0 && items.length === deal.deliverables.length ? deliverablesWeight(items) : null;
}

function fromPastDeals(input: EstimateInput, asked: readonly Deliverable[]): DealEstimate | null {
  const deals = input.deals.filter((deal) => deal.dealType === DEAL_TYPE[input.label] && deal.amountMinor > 0).slice(0, RECENT_DEALS);
  if (deals.length < MIN_DEALS) return null;
  const work = input.label === "brand_deal" ? deliverablesWeight(asked) : 0;
  // Like with like: per reel's worth of work when this ask and enough deals say what it is.
  const perReel = work > 0 ? deals.flatMap((deal) => { const done = workOf(deal); return done ? [deal.amountMinor / done] : []; }) : [];
  const amounts = (perReel.length >= MIN_DEALS ? perReel.map((each) => each * work) : deals.map((deal) => deal.amountMinor)).sort((a, b) => a - b);
  // With enough of them, the middle half; an odd one out says little about the next.
  const trim = amounts.length >= 5 ? Math.floor(amounts.length / 4) : 0;
  return range(amounts[trim]!, amounts[amounts.length - 1 - trim]!, "past_deals");
}

/** Null when there is nothing to go on: no number beats an invented one. */
export function estimateDeal(input: EstimateInput): DealEstimate | null {
  const { read, label } = input;
  if (!DEAL_TYPE[label]) return null;
  if (read?.giftingOnly) return { minMinor: null, maxMinor: null, source: "gifting" };
  if (read?.budgetMinor) return range(read.budgetMinor, read.budgetMinor, "budget");
  const asked = read?.deliverables ?? [];
  const known = fromOffers(input, asked) ?? fromPastDeals(input, asked) ?? (input.usual ? range(input.usual.min, input.usual.max, "usual") : null);
  if (known || label !== "brand_deal") return known;
  const guide = marketGuide({ ...input.audience, currency: input.currency, deliverables: asked, usage: read?.usage ?? null, exclusivity: read?.exclusivity ?? null });
  if (!guide) return null;
  const floor = input.minimumFeeMinor ?? 0;
  return range(Math.max(guide.minMinor, floor), Math.max(guide.maxMinor, floor), "market");
}

const SOURCE_TEXT: Record<EstimateSource, string | null> = {
  budget: "their budget", offers: "from your prices", past_deals: "from your past deals", usual: "your usual range", market: "rough market guide", gifting: null,
};

/** Where an estimate came from, beside the number. Null when it isn't known (saved before sources were). */
export function estimateSourceText(source: EstimateSource | null | undefined): string | null {
  return source ? SOURCE_TEXT[source] ?? null : null;
}
