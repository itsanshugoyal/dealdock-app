import type { DraftContextSummary } from "@dealdock/core";
import { aboutSection } from "./about-you";

/**
 * "Docky put in": what a draft drew on and what it couldn't, in the composer
 * under the editor (docs/redesign/2026-12-13-redesign-v2-plan.md §9). Gaps
 * come first, each with the place to fix it; then up to three things it used.
 */
export interface DraftNote {
  /** used: in the draft; missing: a fact it needed and doesn't have; check: something to confirm before sending. */
  tone: "used" | "missing" | "check";
  text: string;
  fix?: { label: string; href: string };
}

/** The reply names a sum: "₹1,50,000", "Rs 80k", "$500", "1.5 lakh". */
export function namesPrice(text: string): boolean {
  return /(?:₹|\brs\.?|\binr|\$|€|£)\s?\d|\b\d[\d,.]*\s?(?:k|lakhs?|lacs?|crores?)\b/i.test(text);
}

const PRICE = /\b(price|fee|rate|cost)\b/i;
const MAX_USED = 3;

export function draftNotes(
  context: DraftContextSummary | null | undefined,
  body: string,
  { rateCardUrl = null, igAccountId = null, aboutYou = false, keptRule = null }: {
    rateCardUrl?: string | null;
    igAccountId?: string | null;
    aboutYou?: boolean;
    /** The rule the composer's header already names ("Kept your rule: …"): not counted again; the rest count as "more". */
    keptRule?: string | null;
  } = {},
): DraftNote[] {
  if (!context) return [];
  const scope = igAccountId ? `?account=${encodeURIComponent(igAccountId)}` : "";
  const gaps: DraftNote[] = context.missingFacts.map((fact) => {
    const clean = fact.trim().replace(/[.\s]+$/, "");
    if (/^check\b/i.test(clean)) return { tone: "check" as const, text: clean.charAt(0).toUpperCase() + clean.slice(1) };
    return {
      tone: "missing" as const,
      text: `No ${clean.replace(/^your\s+/i, "")} yet`,
      // A price belongs in Offers; any other fact about the creator in About you (when on), else Your voice.
      fix: PRICE.test(clean) ? { label: "Add price", href: `/offers${scope}` } : aboutYou ? { label: "Add it", href: `/about-you${scope}#${aboutSection(clean)}` } : { label: "Add", href: `/voice${scope}` },
    };
  });

  const used: DraftNote[] = [];
  for (const question of context.knowledge ?? []) used.push({ tone: "used", text: `Your answer to “${question.replace(/[?.\s]+$/, "")}?”` });
  for (const offer of context.offers) used.push({ tone: "used", text: `Your offer: ${offer.name}` });
  if ((rateCardUrl && body.includes(rateCardUrl)) || /\/rates\/[\w-]+/.test(body)) used.push({ tone: "used", text: "Your rate card link" });
  const plain = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const rules = keptRule ? context.rules.filter((rule) => plain(rule.text) !== plain(keptRule)).length : context.rules.length;
  if (rules > 0) used.push({ tone: "used", text: `${rules}${keptRule ? " more" : ""} ${rules === 1 ? "rule" : "rules"} from Your voice` });
  if (context.exemplars.length) used.push({ tone: "used", text: `Written like ${context.exemplars.length} of your past ${context.exemplars.length === 1 ? "reply" : "replies"}` });
  return [...gaps, ...used.slice(0, MAX_USED)];
}
