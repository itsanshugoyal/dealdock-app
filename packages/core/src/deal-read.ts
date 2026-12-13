import { z } from "zod";
import type { DealReadDto, DealReadQuote, DeliverableFormat, ExclusivityNote, OfferAddOns, ReadCheck } from "./api-types";
import type { ClassificationLabel } from "./index";
import { addOnPrice } from "./rate-card";

/**
 * Docky's read of a money message (flag dealRead). A model, or the heuristic
 * reader, only extracts what the message says: the ask, what a quote still
 * needs, red flags, deliverables, usage, exclusivity, a stated budget and
 * dates. Everything with a number or a rule is computed here, without a
 * model: the creator's own price for that ask, clashes with exclusivities
 * still running, and Docky's mood.
 */

export const DELIVERABLE_FORMATS = ["reel", "story", "post", "carousel", "video", "short", "live", "ugc", "other"] as const satisfies readonly DeliverableFormat[];

const Line = (max: number) => z.string().trim().min(1).max(max);

/** What is stored with the classification; it is only what the message said. */
export const DealReadExtractSchema = z.object({
  summary: Line(160),
  asks: z.array(Line(120)).max(8),
  missing: z.array(Line(120)).max(8),
  /** severe: a red flag (perpetual usage, unpaid work, commission only); otherwise worth asking about. */
  flags: z.array(z.object({ text: Line(160), severe: z.boolean() })).max(6),
  deliverables: z.array(z.object({ format: z.enum(DELIVERABLE_FORMATS), count: z.number().int().min(1).max(50) })).max(10),
  usage: z.string().trim().min(1).max(120).nullable(),
  exclusivity: z.string().trim().min(1).max(120).nullable(),
  budgetMinor: z.number().int().nonnegative().safe().nullable(),
  giftingOnly: z.boolean(),
  dates: z.array(z.object({ label: Line(40), text: Line(60) })).max(4),
});
export type DealReadExtract = z.infer<typeof DealReadExtractSchema>;

/** A stored read, or null when it doesn't parse (a read saved by an older shape is simply not shown). */
export function parseDealReadExtract(value: unknown): DealReadExtract | null {
  const parsed = DealReadExtractSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const B = "(?<![\\p{L}\\p{N}])";
const E = "(?![\\p{L}\\p{N}])";
/** The words each format goes by on a rate card or in a brief. */
const FORMAT_WORDS: Array<[DeliverableFormat, string]> = [
  ["reel", "reels?"],
  ["story", "stor(?:y|ies)"],
  ["carousel", "carousels?"],
  ["post", "(?:static |feed )?posts?"],
  ["short", "shorts?"],
  ["video", "(?:youtube |yt |dedicated )?videos?|integrations?"],
  ["live", "lives?|live sessions?"],
  ["ugc", "ugc(?: videos?)?"],
];
const COUNT_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, single: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const FORMAT_PATTERN = new RegExp(
  `${B}(?:(\\d{1,2})\\s*(?:x\\s*)?|(${Object.keys(COUNT_WORDS).join("|")})\\s+)?(${FORMAT_WORDS.map(([, words]) => `(?:${words})`).join("|")})${E}`,
  "giu",
);

/** "Reel + 2 stories" → reel 1, story 2. A format named without a count counts once. */
export function formatCounts(text: string): Map<DeliverableFormat, number> {
  const counts = new Map<DeliverableFormat, number>();
  for (const m of text.matchAll(FORMAT_PATTERN)) {
    const word = m[3]!.toLowerCase();
    const format = FORMAT_WORDS.find(([, words]) => new RegExp(`^(?:${words})$`, "iu").test(word))?.[0];
    if (!format) continue;
    const count = m[1] ? Number(m[1]) : COUNT_WORDS[m[2]?.toLowerCase() ?? ""] ?? 1;
    counts.set(format, (counts.get(format) ?? 0) + count);
  }
  return counts;
}

const FORMAT_NAMES: Record<DeliverableFormat, [string, string]> = {
  reel: ["reel", "reels"], story: ["story", "stories"], post: ["post", "posts"], carousel: ["carousel", "carousels"],
  video: ["video", "videos"], short: ["short", "shorts"], live: ["live", "lives"], ugc: ["UGC video", "UGC videos"], other: ["deliverable", "deliverables"],
};

/** "2 reels + 3 stories" */
export function deliverablesText(items: ReadonlyArray<{ format: DeliverableFormat; count: number }>): string {
  return items.map(({ format, count }) => `${count} ${FORMAT_NAMES[format][count === 1 ? 0 : 1]}`).join(" + ");
}

type QuoteOffer = { name: string; dealType: string; priceMinMinor: number | null; priceMaxMinor: number | null; addOns?: OfferAddOns | null };

const OFFER_TYPE: Partial<Record<ClassificationLabel, string>> = { coaching_lead: "coaching", course_inquiry: "course", other_commerce: "other" };

/**
 * The creator's price for this ask, from their active offers (the caller
 * passes this creator's, in their order). A brand ask needs its deliverables
 * and a brand offer whose name lists one of those formats: the offer that
 * matches the counts exactly, else the one covering the most of them. Other
 * money asks take the first offer of their kind. Usage, partnership ads and
 * exclusivity add their prices when the message asks for them and an offer
 * sets them. Null when nothing fits: Docky never invents a rate.
 */
export function quoteForRead(read: Pick<DealReadExtract, "deliverables" | "usage" | "exclusivity">, label: ClassificationLabel, offers: readonly QuoteOffer[]): DealReadQuote | null {
  const priced = offers.filter((offer) => offer.priceMinMinor !== null);
  if (label !== "brand_deal") {
    const type = OFFER_TYPE[label];
    const offer = type ? priced.find((item) => item.dealType === type) : undefined;
    return offer ? { offerName: offer.name, minMinor: offer.priceMinMinor!, maxMinor: offer.priceMaxMinor, exact: false, addOns: [] } : null;
  }
  if (read.deliverables.length === 0) return null;
  const asked = new Map(read.deliverables.map((item) => [item.format, item.count]));
  let best: { offer: QuoteOffer; exact: boolean; score: number } | null = null;
  for (const offer of priced.filter((item) => item.dealType === "brand")) {
    const has = formatCounts(offer.name);
    const covered = [...asked.keys()].filter((format) => has.has(format)).length;
    if (covered === 0) continue;
    const exact = has.size === asked.size && [...asked].every(([format, count]) => has.get(format) === count);
    const score = (exact ? 1000 : 0) + covered * 10 - Math.abs(has.size - asked.size);
    if (!best || score > best.score) best = { offer, exact, score };
  }
  if (!best) return null;
  const addOns: DealReadQuote["addOns"] = [];
  const add = (key: Parameters<typeof addOnPrice>[1], label: string) => {
    const minor = addOnPrice(offers, key);
    if (minor !== null) addOns.push({ label, minor, unit: "per month" });
  };
  const usage = read.usage?.toLowerCase() ?? "";
  if (usage && !usage.startsWith("organic only")) add("usagePerMonthMinor", "Usage rights");
  if (/paid ads|partnership|whitelist|boost/.test(usage)) add("partnershipAdsPerMonthMinor", "Partnership ads");
  if (read.exclusivity && read.exclusivity.toLowerCase() !== "none") add("exclusivityPerMonthMinor", "Exclusivity");
  return { offerName: best.offer.name, minMinor: best.offer.priceMinMinor!, maxMinor: best.offer.priceMaxMinor, exact: best.exact, addOns };
}

/** Red flags make Docky concerned, open questions curious; a clean ask excites him. */
export function readMood(read: Pick<DealReadDto, "flags" | "missing" | "clashes" | "exclusivity">): DealReadDto["mood"] {
  if (read.flags.some((flag) => flag.state === "bad")) return "concerned";
  if (read.clashes.length > 0 && read.exclusivity !== null && read.exclusivity.toLowerCase() !== "none") return "concerned";
  return read.missing.length > 0 ? "curious" : "excited";
}

/** The read a conversation shows: the stored extract plus the price, the clashes and the mood. */
export function buildDealRead(
  extract: DealReadExtract,
  ctx: { messageId: string; modelVersion: string; generatedAt: string; label: ClassificationLabel; offers: readonly QuoteOffer[]; exclusivities: readonly ExclusivityNote[] },
): DealReadDto {
  const check = (state: ReadCheck["state"]) => (text: string): ReadCheck => ({ text, state });
  const read: Omit<DealReadDto, "mood"> = {
    messageId: ctx.messageId,
    summary: extract.summary,
    asks: extract.asks.map(check("ok")),
    missing: extract.missing.map(check("miss")),
    flags: extract.flags.map((flag) => ({ text: flag.text, state: flag.severe ? "bad" : "note" })),
    deliverables: extract.deliverables,
    usage: extract.usage,
    exclusivity: extract.exclusivity,
    budgetMinor: extract.budgetMinor,
    giftingOnly: extract.giftingOnly,
    dates: extract.dates,
    // A gifting-only ask has no fee to quote against.
    quote: extract.giftingOnly ? null : quoteForRead(extract, ctx.label, ctx.offers),
    clashes: ctx.label === "brand_deal" ? [...ctx.exclusivities] : [],
    modelVersion: ctx.modelVersion,
    generatedAt: ctx.generatedAt,
  };
  return { ...read, mood: readMood(read) };
}
