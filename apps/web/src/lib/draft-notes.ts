import type { DraftContextSummary, DraftDto, SharedContent } from "@dealdock/core";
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
const MAX_PRICES = 3;

/** What a missing price is for: "No usage-rights price per month yet" → "usage rights", "No price for a reel yet" → "a reel". */
function pricedThing(note: string): string | null {
  const fact = note.replace(/^No /, "").replace(/ yet$/, "");
  const name = /^(?:price|fee|rate|cost) for (.+)$/i.exec(fact)?.[1] ?? /^(.+?)[ -](?:price|fee|rate|cost)(?: per \w+)?$/i.exec(fact)?.[1];
  return name ? name.replace(/(?<=\p{L})-(?=\p{L})/gu, " ") : null;
}

const NOT_NAMES = new Set(["and", "the", "for", "with", "per", "plus", "pack", "package"]);

/** The reply draws on this offer: it names a sum, or something the offer sells. An offer Docky was only given isn't one he put in. */
function drawsOn(body: string, offer: string): boolean {
  if (namesPrice(body)) return true;
  const words = (value: string) => (value.toLowerCase().match(/\p{L}{3,}/gu) ?? []).map((word) => word.replace(/ies$/, "y").replace(/s$/, ""));
  const said = new Set(words(body));
  return words(offer).some((word) => !NOT_NAMES.has(word) && said.has(word));
}

/** They wrote again after the message this draft answers: Docky's next one is still coming, or that message didn't need one. */
export function draftIsBehind(draft: Pick<DraftDto, "replyToMessageId"> | null | undefined, messages: ReadonlyArray<{ id: string; direction: "inbound" | "outbound" }>): boolean {
  const answered = draft?.replyToMessageId ? messages.findIndex((message) => message.id === draft.replyToMessageId) : -1;
  return answered >= 0 && messages.slice(answered + 1).some((message) => message.direction === "inbound");
}

/** The message this draft answers was unsent. */
export function draftAnswersUnsent(draft: Pick<DraftDto, "replyToMessageId"> | null | undefined, messages: ReadonlyArray<{ id: string; shared?: SharedContent }>): boolean {
  return Boolean(draft?.replyToMessageId && messages.find((message) => message.id === draft.replyToMessageId)?.shared?.unsent);
}

export function draftNotes(
  context: DraftContextSummary | null | undefined,
  body: string,
  { rateCardUrl = null, igAccountId = null, aboutYou = false, keptRule = null, behind = false, unsent = false }: {
    rateCardUrl?: string | null;
    igAccountId?: string | null;
    aboutYou?: boolean;
    /** The rule the composer's header already names ("Kept your rule: …"): not counted again; the rest count as "more". */
    keptRule?: string | null;
    /** The draft answers an older message (draftIsBehind): said first. */
    behind?: boolean;
    /** The message it answers was unsent (draftAnswersUnsent): said first. */
    unsent?: boolean;
  } = {},
): DraftNote[] {
  const first: DraftNote[] = [
    ...(unsent ? [{ tone: "check" as const, text: "They unsent the message this answers. Check you still want to reply" }] : []),
    ...(behind ? [{ tone: "check" as const, text: "They wrote again after this draft. Check it still fits" }] : []),
  ];
  if (!context) return first;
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

  // Several prices missing are one job, on one page: say them once, with one way there.
  const prices = gaps.filter((note) => note.fix?.label === "Add price");
  const named = prices.map((note) => pricedThing(note.text));
  if (prices.length > 1 && named.every((name) => name !== null)) {
    const shown = named.slice(0, MAX_PRICES).join(", ");
    gaps.splice(0, gaps.length, ...gaps.filter((note) => !prices.includes(note)));
    gaps.unshift({ tone: "missing", text: `No prices yet: ${shown}${named.length > MAX_PRICES ? ` +${named.length - MAX_PRICES} more` : ""}`, fix: { label: "Add prices", href: prices[0]!.fix!.href } });
  }

  const used: DraftNote[] = [];
  for (const question of context.knowledge ?? []) used.push({ tone: "used", text: `Your answer to “${question.replace(/[?.\s]+$/, "")}?”` });
  for (const offer of context.offers) if (drawsOn(body, offer.name)) used.push({ tone: "used", text: `Your offer: ${offer.name}` });
  if ((rateCardUrl && body.includes(rateCardUrl)) || /\/rates\/[\w-]+/.test(body)) used.push({ tone: "used", text: "Your rate card link" });
  const plain = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const rules = keptRule ? context.rules.filter((rule) => plain(rule.text) !== plain(keptRule)).length : context.rules.length;
  if (rules > 0) used.push({ tone: "used", text: `${rules}${keptRule ? " more" : ""} ${rules === 1 ? "rule" : "rules"} from Your voice` });
  if (context.exemplars.length) used.push({ tone: "used", text: `Written like ${context.exemplars.length} of your past replies` });
  return [...first, ...gaps, ...used.slice(0, MAX_USED)];
}
