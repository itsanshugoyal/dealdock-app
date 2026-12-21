import type { DraftContextSummary } from "./api-types";
import { tokens } from "./creator-knowledge";

/**
 * Draft marks (Studio's Workbench): which words of a draft came from which fact, so the preview can number them. A
 * mark is made only where the words themselves show it: an offer's own price, the sign-off, a rule's quoted phrase, an
 * answer's words. Everything else a draft was given (past replies, lessons, a length rule) shaped the whole reply, and
 * is listed without a number rather than pinned on a guess.
 */

export type DraftMarkKind = "greeting" | "signoff" | "rule" | "offer" | "knowledge" | "rate_card" | "missing";

export interface DraftMark {
  kind: DraftMarkKind;
  /** The fact: a rule's or an offer's id, a FAQ's question, the missing fact as listed; the words themselves for a greeting or sign-off; null for the rate card. */
  ref: string | null;
  /** The words, as offsets into the draft: its number goes after `end`. */
  start: number;
  end: number;
  /** The draft puts this fact off here (a price a rule holds back). */
  held?: boolean;
}

export interface DraftMarkFacts {
  rules: DraftContextSummary["rules"];
  /** The offers the draft was given, with their prices. */
  offers: ReadonlyArray<{ id: string; name: string; priceMinMinor: number | null; priceMaxMinor: number | null }>;
  faqs: ReadonlyArray<{ question: string; answer: string }>;
  greetings: readonly string[];
  signoffs: readonly string[];
  rateCardUrl: string | null;
  missingFacts: readonly string[];
}

type Span = { start: number; end: number };

/** "Never quote prices in the first reply…": a rule that holds the price back. */
const PRICE_HOLD = /\b(never|don['’]?t|do not|no)\b.*\b(quote|price|prices|rate|rates)\b/i;
export const holdsPriceBack = (rule: string): boolean => PRICE_HOLD.test(rule);

const NEGATIVE = /\b(never|don['’]?t|do not|avoid|without|no)\b/i;
const AMOUNT = /(?:₹|rs\.?|inr|us\$|\$|£|€|aed)\s?(\d[\d,]*(?:\.\d+)?)(?:\s?(k|lakhs?|l|cr)\b)?|\b(\d[\d,]*(?:\.\d+)?)\s?(k|lakhs?)\b/gi;
const TIMES: Record<string, number> = { k: 1e3, l: 1e5, lakh: 1e5, lakhs: 1e5, cr: 1e7 };
/** "Then I'll send my rates", "I'll confirm the fee": where a draft puts a price off. */
const PRICE_LATER = /\b(send|share|confirm|come back|get back|let you know|follow)\b.*\b(rates?|rate card|pric(?:e|es|ing)|fees?|quote|cost)\b/i;
const LATER = /\b(confirm|check|get back|come back|let you know|find out)\b/i;
const EMOJI = /\p{Extended_Pictographic}\uFE0F?/gu;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Finds words in the draft whatever their case and kind of dash or quote; whole words only. */
function find(body: string, words: string): Span | null {
  const wanted = words.trim();
  if (wanted.length < 2 && !/\p{Extended_Pictographic}/u.test(wanted)) return null;
  const pattern = escape(wanted).replace(/[-–—]/g, "[-–—]").replace(/['’]/g, "['’]").replace(/\s+/g, "\\s+");
  const match = new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "iu").exec(body);
  return match ? { start: match.index, end: match.index + match[0].length } : null;
}

/** The draft's sentences with where they sit; the end leaves out trailing space. */
function sentencesOf(body: string): Array<Span & { text: string }> {
  return [...body.matchAll(/[^.!?\n]+(?:[.!?](?!\s|$)[^.!?\n]*)*[.!?]*/g)].flatMap((match) => {
    const text = match[0].trimEnd();
    const lead = text.length - text.trimStart().length;
    return text.trim() ? [{ text: text.trim(), start: match.index + lead, end: match.index + text.length }] : [];
  });
}

/** Every amount a draft states, in minor units, with where it sits. */
function amountsIn(body: string): Array<Span & { minor: number }> {
  return [...body.matchAll(AMOUNT)].map((match) => ({
    start: match.index, end: match.index + match[0].length,
    minor: Math.round(Number((match[1] ?? match[3])!.replaceAll(",", "")) * (TIMES[(match[2] ?? match[4] ?? "").toLowerCase()] ?? 1) * 100),
  }));
}

/** The words a rule asks for: what it quotes and any emoji, except in a rule that says not to, or after "instead of". */
function askedWords(rule: string): string[] {
  if (NEGATIVE.test(rule)) return [];
  const asked = rule.split(/\binstead of\b/i)[0]!;
  return [...[...asked.matchAll(/[“"]([^”"]+)[”"]/g)].map((match) => match[1]!), ...(asked.match(EMOJI) ?? [])];
}

function greetingAt(body: string, greeting: string): Span | null {
  const lead = body.length - body.trimStart().length;
  const found = find(body.slice(0, lead + greeting.trim().length + 1), greeting);
  if (!found || found.start !== lead) return null;
  // "Heyy Sana!": the number goes after the whole opening, when it ends close by.
  const rest = /^[^.!?,\n]{0,24}[.!,]/.exec(body.slice(found.end));
  return { start: found.start, end: found.end + (rest?.[0].length ?? 0) };
}

function signoffAt(body: string, signoff: string): Span | null {
  const tail = body.trimEnd();
  const found = find(tail.slice(Math.max(0, tail.length - signoff.trim().length - 2)), signoff);
  if (!found) return null;
  const from = Math.max(0, tail.length - signoff.trim().length - 2);
  return { start: from + found.start, end: from + found.end };
}

/** The sentence that uses an answer: two or more of its telling words, and at least a third of them. */
function answerAt(sentences: ReturnType<typeof sentencesOf>, answer: string): Span | null {
  const words = tokens(answer);
  let best: (Span & { shared: number }) | null = null;
  for (const sentence of sentences) {
    const shared = [...tokens(sentence.text)].filter((word) => words.has(word)).length;
    if (shared >= 2 && shared * 3 >= words.size && (!best || shared > best.shared)) best = { start: sentence.start, end: sentence.end, shared };
  }
  return best && { start: best.start, end: best.end };
}

/** The marks of a draft in reading order; one per fact. */
export function draftMarks(body: string, facts: DraftMarkFacts): DraftMark[] {
  const marks: DraftMark[] = [];
  const add = (kind: DraftMarkKind, ref: string | null, span: Span | null | undefined, held = false) => { if (span) marks.push({ kind, ref, start: span.start, end: span.end, ...(held ? { held } : {}) }); };
  const sentences = sentencesOf(body);
  const amounts = amountsIn(body);
  const later = amounts.length === 0 ? sentences.find((sentence) => PRICE_LATER.test(sentence.text)) : undefined;
  const holding = facts.rules.some((rule) => holdsPriceBack(rule.text));

  for (const rule of facts.rules) {
    if (holdsPriceBack(rule.text)) { add("rule", rule.id, later); continue; }
    const words = askedWords(rule.text).map((phrase) => find(body, phrase)).find(Boolean);
    if (words) { add("rule", rule.id, words); continue; }
    // "Ask for the brief…": the question that asks for it.
    const asked = /\bask\b.*?\bfor\s+(?:the |their |a |an )?([\p{L}]{3,})/iu.exec(rule.text)?.[1];
    if (asked) add("rule", rule.id, sentences.find((sentence) => sentence.text.endsWith("?") && find(sentence.text, asked)));
  }
  for (const offer of facts.offers) {
    const priced = amounts.filter((amount) => amount.minor === offer.priceMinMinor || amount.minor === offer.priceMaxMinor);
    if (priced.length) add("offer", offer.id, { start: priced[0]!.start, end: priced.at(-1)!.end });
    else if (find(body, offer.name)) add("offer", offer.id, find(body, offer.name));
    else if (holding) add("offer", offer.id, later, true);
  }
  for (const faq of facts.faqs) add("knowledge", faq.question, answerAt(sentences, faq.answer));
  if (facts.rateCardUrl) {
    const at = body.indexOf(facts.rateCardUrl);
    if (at >= 0) add("rate_card", null, { start: at, end: at + facts.rateCardUrl.length });
  }
  for (const fact of facts.missingFacts) {
    const words = tokens(fact);
    add("missing", fact, (/\b(price|fee|rate|cost)s?\b/i.test(fact) ? later : undefined) ?? sentences.find((sentence) => LATER.test(sentence.text) && [...tokens(sentence.text)].some((word) => words.has(word))));
  }

  // The opening and the sign-off, unless a rule already claims those words.
  const claimed = (span: Span) => marks.some((mark) => mark.kind === "rule" && mark.start < span.end && span.start < mark.end);
  const opening = facts.greetings.map((words) => ({ words: words.trim(), span: greetingAt(body, words) })).find((item) => item.span);
  if (opening?.span && !claimed(opening.span)) add("greeting", opening.words, opening.span);
  const closing = facts.signoffs.map((words) => ({ words: words.trim(), span: signoffAt(body, words) })).find((item) => item.span);
  if (closing?.span && !claimed(closing.span)) add("signoff", closing.words, closing.span);

  // Reading order; on the same words, the rule, then what it held back, then what's missing.
  return marks.map((mark, index) => ({ mark, index })).sort((a, b) => a.mark.end - b.mark.end || a.index - b.index).map(({ mark }) => mark);
}
