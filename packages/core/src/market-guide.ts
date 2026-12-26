import type { DeliverableFormat } from "./api-types";
import type { CurrencyCode } from "./money";

/**
 * A rough guide to what a paid Instagram collaboration goes for, from an
 * account's size: the last resort when DealDock has no budget, price, past
 * deal or usual range to go on (deal-estimate.ts). Plain arithmetic over
 * published figures, no model. Sources, figures and reasoning:
 * docs/market-guide.md. It is only ever shown as rough, and drafts never
 * quote it.
 */

export interface MarketAudience {
  followers: number | null;
  /** Average views per reel. */
  avgViews: number | null;
  engagementPercent: number | null;
  /** The creator's own words ("Fitness for new mums"). */
  niche: string | null;
}

export interface MarketAsk extends MarketAudience {
  currency: CurrencyCode;
  deliverables: ReadonlyArray<{ format: DeliverableFormat; count: number }>;
  usage: string | null;
  exclusivity: string | null;
}

type Point = readonly [followers: number, low: number, high: number];

/**
 * One reel, in whole rupees. Low is what creators that size list on open
 * marketplaces (Qolab, Hypee, OCM); high is what agencies' rate cards say
 * (BrandGrow, Digital Berries, Veridian). Published prices, checked December 2026.
 */
const INDIA: readonly Point[] = [
  [1_000, 700, 2_500], [3_000, 1_100, 4_500], [30_000, 4_000, 24_000], [75_000, 8_000, 40_000],
  [220_000, 17_000, 75_000], [700_000, 85_000, 4_00_000], [3_000_000, 2_00_000, 12_00_000], [10_000_000, 6_00_000, 25_00_000],
];
/** One reel, in whole dollars: Aspire, Later and Virev 2026, HypeAuditor below 50K. */
const UNITED_STATES: readonly Point[] = [
  [1_000, 50, 150], [3_000, 100, 200], [8_000, 150, 300], [30_000, 300, 900], [120_000, 1_200, 2_500],
  [220_000, 1_800, 4_000], [500_000, 4_000, 7_700], [3_000_000, 7_000, 15_000], [10_000_000, 15_000, 50_000],
];
/** Other currencies follow the US table: the local price level times a round exchange rate. */
const MARKETS: Record<CurrencyCode, { table: readonly Point[]; rate: number }> = {
  INR: { table: INDIA, rate: 1 },
  USD: { table: UNITED_STATES, rate: 1 },
  GBP: { table: UNITED_STATES, rate: 0.62 },
  EUR: { table: UNITED_STATES, rate: 0.7 },
  AED: { table: UNITED_STATES, rate: 2.85 },
};

/** Below this there is no market price to speak of. */
export const MARKET_MIN_FOLLOWERS = 1_000;

/** Usual reel views as a share of followers, and usual engagement in %: both fall as accounts grow. */
const USUAL_VIEWS: ReadonlyArray<readonly [number, number]> = [[1_000, 1], [3_000, 0.75], [30_000, 0.33], [220_000, 0.2], [3_000_000, 0.13]];
const USUAL_ENGAGEMENT: ReadonlyArray<readonly [number, number]> = [[3_000, 5], [30_000, 3], [220_000, 1.8], [3_000_000, 1.1]];

/** Between two points on a log scale, where sizes and prices grow evenly; flat past either end. */
function between(table: ReadonlyArray<readonly [number, number]>, at: number): number {
  const first = table[0]!;
  const last = table[table.length - 1]!;
  if (at <= first[0]) return first[1];
  if (at >= last[0]) return last[1];
  const i = table.findIndex(([size]) => size > at);
  const [x0, y0] = table[i - 1]!;
  const [x1, y1] = table[i]!;
  return y0 * (y1 / y0) ** (Math.log(at / x0) / Math.log(x1 / x0));
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The first that fits wins. Only niches several sources agree on move the price, and by less than any one of them claims. */
const NICHES: ReadonlyArray<[RegExp, number]> = [
  [/financ|invest|stock|money|\btax\b|insurance|crypto|\bbank/i, 1.5],
  [/\btech(?!ni)|gadget|software|\bai\b|coding|developer|saas/i, 1.35],
  [/educat|\bexam|career|entrepreneur|startup|marketing|\bstudy/i, 1.3],
  [/beaut|skin|makeup|cosmetic|health|fitness|yoga|wellness|nutrition|parent|\bmum|\bmom|travel|hotel/i, 1.1],
  [/fashion|outfit|styling|clothing/i, 0.95],
  [/food|recipe|cook|bak(?:e|ing)|restaurant|chef/i, 0.9],
  [/comedy|meme|funny|entertain|prank/i, 0.8],
];

/** What each piece goes for against one reel. A YouTube video here is an integration; no source prices a live, so it counts as a reel. */
const FORMAT_WEIGHT: Record<DeliverableFormat, number> = { reel: 1, story: 0.3, post: 0.6, carousel: 0.7, short: 0.6, video: 1.4, live: 1, ugc: 0.6, other: 0.6 };
/** Stories sell as a set: each one after the first adds little. */
const NEXT_STORY = 0.05;

/** How much work an ask is, in reels, with the usual discount for a bundle. 0 when nothing is named. */
export function deliverablesWeight(items: ReadonlyArray<{ format: DeliverableFormat; count: number }>): number {
  const counts = new Map<DeliverableFormat, number>();
  for (const { format, count } of items) counts.set(format, (counts.get(format) ?? 0) + count);
  let weight = 0;
  for (const [format, count] of counts) weight += format === "story" ? FORMAT_WEIGHT.story + NEXT_STORY * (count - 1) : FORMAT_WEIGHT[format] * count;
  // A run of stories is one piece of work here.
  const pieces = [...counts].reduce((sum, [format, count]) => sum + (format === "story" ? 1 : count), 0);
  return weight * (pieces >= 6 ? 0.8 : pieces >= 2 ? 0.9 : 1);
}

/** The months a term names ("3 months", "30 days", "a year"), or null. */
export function termMonths(text: string): number | null {
  const m = /(\d{1,3})\s*-?\s*(day|week|month|year)s?\b/i.exec(text) ?? /\b(a|one)\s+(week|month|year)\b/i.exec(text);
  if (!m) return null;
  const count = Number(m[1]) || 1;
  const unit = m[2]!.toLowerCase();
  return clamp(unit === "day" ? Math.round(count / 30) : unit === "week" ? Math.round(count / 4) : unit === "year" ? count * 12 : count, 1, 24);
}

export const FOREVER = /perpetu|forever|unlimited|buy-?out|lifetime|in full/i;
export const PAID_ADS = /paid ads?|partnership|whitelist|boost|spark/i;
/** Usage the brand pays for: none named, or organic only, is part of the fee. */
export const asksUsage = (usage: string | null): usage is string => Boolean(usage) && !/^organic only|^none$/i.test(usage!.trim());
export const asksExclusivity = (exclusivity: string | null): exclusivity is string => Boolean(exclusivity) && !/^none$/i.test(exclusivity!.trim());

function rightsFactor(ask: Pick<MarketAsk, "usage" | "exclusivity">): number {
  const usage = !asksUsage(ask.usage) ? 1 : FOREVER.test(ask.usage) ? 1.8 : PAID_ADS.test(ask.usage) ? 1.4 : 1.2;
  const exclusivity = !asksExclusivity(ask.exclusivity) ? 1 : (termMonths(ask.exclusivity) ?? 1) >= 3 ? 1.5 : 1.25;
  return usage * exclusivity;
}

/** Two significant figures: a rough number shouldn't look exact. */
const rough = (value: number) => {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(value)) - 1);
  return Math.round(value / step) * step;
};

/** The size whose usual reel gets these views, for an account whose followers aren't known. */
function followersFor(views: number): number {
  let low = MARKET_MIN_FOLLOWERS;
  let high = 100_000_000;
  if (views <= low * between(USUAL_VIEWS, low)) return low;
  for (let i = 0; i < 60; i += 1) {
    const middle = Math.sqrt(low * high);
    if (middle * between(USUAL_VIEWS, middle) < views) low = middle;
    else high = middle;
  }
  return low;
}

/** The rough going rate for this ask in org-currency minor units, or null when there are no numbers to go on. */
export function marketGuide(ask: MarketAsk): { minMinor: number; maxMinor: number } | null {
  const views = ask.avgViews !== null && ask.avgViews > 0 ? ask.avgViews : null;
  if (ask.followers === null && (views === null || views < MARKET_MIN_FOLLOWERS)) return null;
  const followers = ask.followers ?? followersFor(views!);
  if (followers < MARKET_MIN_FOLLOWERS) return null;

  const { table, rate } = MARKETS[ask.currency];
  const low = between(table.map(([size, value]) => [size, value]), followers);
  const high = between(table.map(([size, , value]) => [size, value]), followers);
  // The two ends come from different kinds of seller: guide with the middle half between them.
  const spread = high / low;

  // Half the price follows views, half follows followers: the square root of how far views beat what's usual.
  const reach = views !== null
    ? clamp(Math.sqrt(views / (followers * between(USUAL_VIEWS, followers))), 0.6, 2)
    : ask.engagementPercent !== null && ask.engagementPercent > 0
      ? clamp(Math.sqrt(ask.engagementPercent / between(USUAL_ENGAGEMENT, followers)), 0.75, 1.35)
      : 1;
  const niche = ask.niche ? NICHES.find(([words]) => words.test(ask.niche!))?.[1] ?? 1 : 1;
  const factor = rate * reach * niche * (deliverablesWeight(ask.deliverables) || 1) * rightsFactor(ask) * 100;
  return { minMinor: rough(low * spread ** 0.25 * factor), maxMinor: rough(low * spread ** 0.75 * factor) };
}
