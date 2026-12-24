import { z } from "zod";
import { formatMoneyExact, type MoneyContext } from "./money";

/**
 * "About you" (flag creatorKnowledge): what drafts know about a creator
 * beyond their prices (Offers & rates) and voice. Stored per creator account.
 * Every field is optional, so a creator fills it in over time, mostly from
 * the "Add it" links on what a draft couldn't say.
 */

const Line = (max: number) => z.string().trim().min(1).max(max);
const Https = z.string().trim().max(500).refine((value) => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}, "Links must be https URLs");
const Count = z.number().int().nonnegative().safe().nullable();
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const CreatorKnowledgeSchema = z.object({
  you: z.object({
    niche: Line(80).nullable(),
    city: Line(60).nullable(),
    languages: z.array(Line(30)).max(6),
    bio: Line(200).nullable(),
    links: z.array(Https).max(5),
  }),
  audience: z.object({
    followers: Count,
    avgViews: Count,
    topCities: z.array(Line(40)).max(5),
    ageRange: Line(40).nullable(),
    genderSplit: Line(60).nullable(),
    engagementPercent: z.number().min(0).max(100).nullable(),
  }),
  defaults: z.object({
    minimumFeeMinor: Count,
    usageIncluded: Line(120).nullable(),
    revisionsIncluded: z.number().int().min(0).max(20).nullable(),
    advancePercent: z.number().int().min(0).max(100).nullable(),
    paymentDays: z.number().int().min(0).max(365).nullable(),
    turnaroundDays: z.number().int().min(0).max(365).nullable(),
    barter: z.boolean().nullable(),
  }),
  /** Categories and brands the creator declines ("alcohol", "betting", "crypto"). */
  wontDo: z.array(Line(60)).max(20),
  /** Busy dates and travel. */
  busy: z.array(z.object({ from: Day, to: Day, note: Line(60).nullable() })).max(10),
  faqs: z.array(z.object({ question: Line(160), answer: Line(600) })).max(20),
});
export type CreatorKnowledge = z.infer<typeof CreatorKnowledgeSchema>;

export const EMPTY_KNOWLEDGE: CreatorKnowledge = Object.freeze({
  you: { niche: null, city: null, languages: [], bio: null, links: [] },
  audience: { followers: null, avgViews: null, topCities: [], ageRange: null, genderSplit: null, engagementPercent: null },
  defaults: { minimumFeeMinor: null, usageIncluded: null, revisionsIncluded: null, advancePercent: null, paymentDays: null, turnaroundDays: null, barter: null },
  wontDo: [],
  busy: [],
  faqs: [],
}) as CreatorKnowledge;

/** Stored JSON read back: anything that no longer validates reads as empty, never as an error. */
export function parseKnowledge(stored: unknown): CreatorKnowledge {
  const parsed = CreatorKnowledgeSchema.safeParse(stored);
  return parsed.success ? parsed.data : EMPTY_KNOWLEDGE;
}

/** The About you sections a creator has filled, of six (the setup checklist and the page header). */
export function knowledgeSections(knowledge: CreatorKnowledge): { filled: number; total: number } {
  const { you, audience, defaults } = knowledge;
  const sections = [
    Boolean(you.niche || you.bio || you.city || you.languages.length || you.links.length),
    Object.values(audience).some((value) => (Array.isArray(value) ? value.length > 0 : value !== null)),
    Object.values(defaults).some((value) => value !== null),
    knowledge.wontDo.length > 0,
    knowledge.busy.length > 0,
    knowledge.faqs.length > 0,
  ];
  return { filled: sections.filter(Boolean).length, total: sections.length };
}

/** What a draft may say about the creator, one fact per line (the prompt's <about_you> block). */
export function knowledgeFacts(knowledge: CreatorKnowledge, money: MoneyContext, pastBrands: readonly string[] = []): string[] {
  const { you, audience, defaults } = knowledge;
  const count = new Intl.NumberFormat(money.locale ?? "en-IN");
  return [
    you.niche && `Niche: ${you.niche}`,
    you.city && `Based in: ${you.city}`,
    you.languages.length > 0 && `Creates in: ${you.languages.join(", ")}`,
    you.bio && `In their words: ${you.bio}`,
    you.links.length > 0 && `Media kit and links: ${you.links.join(" ")}`,
    audience.followers !== null && `Followers: ${count.format(audience.followers)}`,
    audience.avgViews !== null && `Average views per reel: ${count.format(audience.avgViews)}`,
    audience.topCities.length > 0 && `Top audience cities: ${audience.topCities.join(", ")}`,
    audience.ageRange && `Audience age: ${audience.ageRange}`,
    audience.genderSplit && `Audience gender split: ${audience.genderSplit}`,
    audience.engagementPercent !== null && `Engagement rate: ${audience.engagementPercent}%`,
    defaults.minimumFeeMinor !== null && `Minimum fee for any paid collaboration: ${formatMoneyExact(defaults.minimumFeeMinor, money)}`,
    defaults.usageIncluded && `Usage rights included by default: ${defaults.usageIncluded}`,
    defaults.revisionsIncluded !== null && `Revisions included: ${defaults.revisionsIncluded}`,
    defaults.advancePercent !== null && `Advance asked upfront: ${defaults.advancePercent}%`,
    defaults.paymentDays !== null && `Payment terms: within ${defaults.paymentDays} ${defaults.paymentDays === 1 ? "day" : "days"}`,
    defaults.turnaroundDays !== null && `Usual turnaround from brief to draft: ${defaults.turnaroundDays} ${defaults.turnaroundDays === 1 ? "day" : "days"}`,
    defaults.barter === false && "Does not do barter or product-only collaborations",
    defaults.barter === true && "Open to barter for products they love",
    knowledge.wontDo.length > 0 && `Declines: ${knowledge.wontDo.join(", ")}`,
    knowledge.busy.length > 0 && `Busy or travelling: ${knowledge.busy.map((range) => `${range.from} to ${range.to}${range.note ? ` (${range.note})` : ""}`).join("; ")}`,
    pastBrands.length > 0 && `Past brand partners: ${pastBrands.slice(0, 6).join(", ")}`,
  ].filter((line): line is string => typeof line === "string");
}

const STOP = new Set(["the", "a", "an", "and", "or", "you", "your", "do", "does", "is", "are", "to", "of", "for", "in", "on", "what", "how", "can", "i", "we", "it", "with", "me", "my", "hai", "kya", "ka", "ki", "ke"]);
/** The words of a text that carry meaning, for matching: lower case, three letters or more. */
export const tokens = (text: string): Set<string> => new Set(text.toLowerCase().normalize("NFKD").split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2 && !STOP.has(word)));

/** The FAQs that match a message, best first: shared words between the message and the question (answers count half). */
export function relevantFaqs(knowledge: CreatorKnowledge, message: string, limit = 3): CreatorKnowledge["faqs"] {
  const words = tokens(message);
  if (words.size === 0) return [];
  return knowledge.faqs
    .map((faq, index) => {
      const question = [...tokens(faq.question)].filter((word) => words.has(word)).length;
      const answer = [...tokens(faq.answer)].filter((word) => words.has(word)).length;
      return { faq, index, score: question + answer / 2 };
    })
    .filter((entry) => entry.score >= 1)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.faq);
}

/** What the creator declines that a message mentions ("alcohol" in a beer brand's pitch). */
export function wontDoHits(knowledge: CreatorKnowledge, message: string): string[] {
  const text = message.toLowerCase();
  return knowledge.wontDo.filter((item) => {
    const term = item.toLowerCase().trim();
    return term.length > 1 && new RegExp(`(?<![\\p{L}])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u").test(text);
  });
}
