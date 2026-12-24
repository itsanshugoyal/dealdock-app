import {
  DealReadExtractSchema,
  deliverablesText,
  MINOR_PER_MAJOR,
  type ClassificationLabel,
  type DealReadExtract,
  type DeliverableFormat,
} from "@dealdock/core";
import { z } from "zod";
import { deliverablesIn, exclusivityIn, latest, usageIn } from "./deal-suggestion";
import { moneyAmounts } from "./style-text";
import type { ClassifyInput } from "./types";

/**
 * Docky's read of one money message (flag dealRead): what they asked, what a
 * quote still needs, red flags, and the dates and terms they named. This
 * deterministic reader is the demo/dev answer and every model answer's
 * per-field fallback. It never guesses: whatever the message doesn't say goes
 * in `missing`, and a budget counts only when the message names one amount.
 */

export interface DealReadInput {
  text: string;
  subject?: string | null;
  label: ClassificationLabel;
  currencyCode: string;
}

const MONEY_LABELS: ReadonlySet<ClassificationLabel> = new Set(["brand_deal", "coaching_lead", "course_inquiry", "other_commerce"]);

/** Only money labels get a read. */
export const isReadLabel = (label: string): label is ClassificationLabel => MONEY_LABELS.has(label as ClassificationLabel);

const KIND_FORMAT: Record<string, DeliverableFormat> = { reel: "reel", story: "story", carousel: "carousel", post: "post", video: "video", live: "live", integration: "video", tweet: "other", blog: "other" };

const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const DAYS = "monday|tuesday|wednesday|thursday|friday|saturday|sunday";
const WHEN = new RegExp(
  [
    `between \\d{1,2}(?:st|nd|rd|th)? (?:and|to|-|–) \\d{1,2}(?:st|nd|rd|th)? (?:${MONTHS})`,
    `(?:the )?first (?:week|half) of (?:next month|${MONTHS})`,
    `(?:this|next|coming) (?:week|month|weekend)`,
    `(?:the )?next (?:two|three|four|\\d) (?:weeks|days|months)`,
    `end of (?:the |this |next )?(?:week|month)`,
    `(?:by|on|this|next|before) (?:${DAYS})`,
    `\\d{1,2}(?:st|nd|rd|th)? (?:of )?(?:${MONTHS})`,
    `(?:in|from|by|before|until|till|during) (?:${MONTHS})`,
    `tomorrow|tonight`,
  ].join("|"),
  "giu",
);
/** What a date is for, read from its sentence; the first that matches names it. */
const DATE_LABELS: Array<[RegExp, string]> = [
  [/\b(?:call|meeting|chat|catch up)\b/, "Call"],
  [/\bshoot\b/, "Shoot"],
  [/\b(?:go live|go-live|post(?:ed|ing)?|publish|live on)\b/, "Go-live"],
  [/\blaunch/, "Their launch"],
  [/\b(?:stay|nights?|host)\b/, "Stay"],
  [/\b(?:offsite|event|fest|session|workshop|class)\b/, "Event"],
  [/\b(?:start|begin|join|slot|batch|cohort)\b/, "Start"],
];

/** Dates the message names, labelled by what they're for (at most four, one per label). */
function datesIn(text: string): DealReadExtract["dates"] {
  const found: DealReadExtract["dates"] = [];
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    for (const m of sentence.matchAll(WHEN)) {
      const lower = sentence.toLowerCase();
      const label = DATE_LABELS.find(([pattern]) => pattern.test(lower))?.[1] ?? "Timeline";
      const phrase = m[0].replace(/^(?:in|during) /i, "").trim();
      if (!found.some((date) => date.label === label)) found.push({ label, text: phrase.slice(0, 60) });
    }
  }
  return found.slice(0, 4);
}

const GREETING = /^(?:hi+|hey+|hello|dear|namaste|good (?:morning|afternoon|evening))\b[^.!?]{0,40}[.!?]?$/i;
const INTRO = /^[\p{L}\p{N}&'’.\- ]{2,40} here[.!]?$/iu;
const ASK_WORDS = /collab|campaign|program|partnership|ambassador|retainer|reels?|stor(?:y|ies)|posts?|videos?|series|session|workshop|coaching|course|cohort|batch|itinerar|host|stay|class|launch|brief/i;

/** Their ask in a line: the first sentence that names one, greetings and "X here." trimmed off. */
function summaryOf(text: string, subject: string | null | undefined): string {
  // An emoji ends a sentence too when the next one starts with a capital ("…from Jaipur 🌿 Our launch…").
  const sentences = text.replace(/\s+/g, " ").trim().split(/(?<=[.!?]|\p{Extended_Pictographic})\s+(?=\p{Lu})|(?<=[.!?])\s+/u).filter(Boolean);
  const pick = sentences.find((s) => ASK_WORDS.test(s) && !GREETING.test(s)) ?? sentences.find((s) => !GREETING.test(s) && !INTRO.test(s)) ?? subject?.trim() ?? text.trim();
  let line = pick
    .replace(/^(?:hi+|hey+|hello|dear)\s+[^,!.]{0,30}[,!]\s*/i, "")
    .replace(/^[\p{L}\p{N}&'’.\- ]{2,40} here[.,!]\s*/iu, "")
    .trim();
  if (!line) line = (subject?.trim() || text.trim()).replace(/\s+/g, " ");
  if (line.length > 160) line = `${line.slice(0, 157).replace(/\s+\S*$/, "")}…`;
  return line.charAt(0).toUpperCase() + line.slice(1);
}

const PROGRAM = /\b(\d{1,2})[- ](month|week)s?[- ](ambassador(?:ship)?|partnership|retainer|program(?:me)?|campaign|collab|series)/i;
const PAYMENT_TERMS = /\b(?:advance|upfront|net\s?-?\d+|payment (?:in|within|after|on)|paid (?:in|within|after|on)|invoice)\b/i;
const GIFTED = /\b(?:gift(?:ed|ing)?|barter|free (?:products?|stay|samples?|hamper)|in exchange for|product(?:s)? (?:in exchange|only)|no budget|complimentary)\b/i;
const PAID = /\bpaid\b|\bbudget\b|\bfee\b|\bretainer\b|\brates?\b/i;
/** "No budget right now" isn't an offer to pay. */
const NO_BUDGET = /\b(?:no|not? (?:have )?(?:a |any )?|without (?:a |any )?|don'?t have (?:a |any )?)\s*(?:\w+ )?(?:budget|fee)\b/gi;
/** A clause that offers money ("our budget is…", "we can pay…"), not one reporting a payment made. */
const BUDGET_CLAUSE = /\bbudget|\boffer(?:ing)?\b|\bfee\b|\bpay(?:ing)? (?:you|up to|around|about)|compensat|\bfor (?:a|an|the|this|\d)/i;
const PAYMENT_MADE = /\b(?:sent|transferred|received|credited|deposited)\b|\b(?:payment|paid)(?:'s| is| has been)? (?:done|sent|made|complete)|\bhave paid\b|\bpaid you\b/i;

/** A read of one message, or null for anything that isn't money or says nothing. */
export function readDealHeuristically(input: DealReadInput): DealReadExtract | null {
  if (!isReadLabel(input.label)) return null;
  const text = input.text.trim();
  const body = [input.subject?.trim(), text].filter(Boolean).join("\n");
  if (!body) return null;
  const lower = body.toLowerCase();
  const brand = input.label === "brand_deal";

  // "a 2-reel collab", "3-reel series": the count joined to the format.
  const deliverables = deliverablesIn(body.replace(/(\d{1,2})-(reels?|stor(?:y|ies)|posts?|videos?|carousels?)\b/gi, "$1 $2"))
    .filter((item) => item.kind !== "session")
    .flatMap((item) => {
      const format = KIND_FORMAT[item.kind];
      const count = Number(/^\d+/.exec(item.label)?.[0] ?? 1);
      return format && count >= 1 && count <= 50 ? [{ format, count }] : [];
    })
    .slice(0, 10);
  const usage = brand ? latest([body], usageIn) : null;
  const exclusivity = brand ? latest([body], exclusivityIn) : null;
  const amounts = [...new Set(moneyAmounts(body, input.currencyCode))];
  // A budget is one amount, named where they offer it; a payment they report sending is not a budget.
  const offered = [...new Set(body.split(/(?<=[.!?])\s+|\n+|\s[—–-]\s/).filter((clause) => BUDGET_CLAUSE.test(clause) && !PAYMENT_MADE.test(clause)).flatMap((clause) => moneyAmounts(clause, input.currencyCode)))];
  const budgetMinor = amounts.length === 1 && offered.length === 1 ? offered[0]! : null;
  const giftingOnly = brand && GIFTED.test(lower) && amounts.length === 0 && !PAID.test(lower.replace(NO_BUDGET, " "));
  const dates = datesIn(body);
  const program = PROGRAM.exec(body);
  const ambassador = /\bambassador|\bretainer\b|\blong[- ]term\b/i.test(lower);

  const asks: string[] = [];
  if (program) asks.push(`${program[1]}-${program[2]!.toLowerCase()} ${program[3]!.toLowerCase()}${/program|series|campaign/i.test(program[3]!) ? "" : " program"}`);
  if (deliverables.length) asks.push(deliverablesText(deliverables));
  if (/\bretainer\b/i.test(lower)) asks.push("Monthly retainer");
  if (/\b(?:performance )?bonus\b/i.test(lower)) asks.push("Performance bonus");
  if (usage) asks.push(`Usage: ${usage}`);
  if (exclusivity && exclusivity !== "None") asks.push(exclusivity);
  const length = brand ? null : /\b(\d{1,3})[- ]?(min(?:ute)?s?|hours?|hrs?)\b/i.exec(body);
  if (length) asks.push(`${length[1]}-${/^h/i.test(length[2]!) ? "hour" : "minute"} session`);
  if (/\b1:1\b|one[- ]on[- ]one|1-on-1|personal coaching/i.test(lower)) asks.push("1:1 coaching");
  const program2 = /\b(\d{1,2})[- ]week (?:program|plan|coaching|course)/i.exec(body);
  if (program2 && !program) asks.push(`${program2[1]}-week program`);
  const slot = /\b(\d{1,2}\s?(?:am|pm))\s+slot/i.exec(body);
  if (slot) asks.push(`A ${slot[1]!.replace(/\s/, "")} slot`);
  if (!slot && input.label === "coaching_lead" && /\bslots?\b/i.test(lower)) asks.push("Coaching slots");
  if (input.label === "course_inquiry" && /(?:next|upcoming) (?:cohort|batch|class)|cohort (?:is )?open|batch kab/i.test(lower)) asks.push("The next batch");
  if (/\bemi\b|instal(?:l)?ments?/i.test(lower)) asks.push("EMI option");
  if (/recorded or live|live or recorded/i.test(lower)) asks.push("Recorded or live");
  if (/\b(?:call|meeting)\b/i.test(lower)) asks.push(`A call${dates.find((date) => date.label === "Call") ? ` ${dates.find((date) => date.label === "Call")!.text}` : ""}`);
  if (/\brates?\b|rate card|\bcost\b|\bfees?\b|\bprice\b|kitna|kitni|kitne|\bcharge\b/i.test(lower)) asks.push(brand ? "Your rates" : "Your price");
  if (/\bavailab|are you (?:open|free)|\bfree (?:on|in|for)\b/i.test(lower)) asks.push("Your availability");

  const missing: string[] = [];
  if (brand && !giftingOnly) {
    if (!deliverables.length) missing.push(program || ambassador ? "Deliverables per month" : "Deliverables");
    if (!dates.some((date) => date.label !== "Call")) missing.push("Timeline and go-live dates");
    if (!usage) missing.push("Usage rights and how long");
    if (budgetMinor === null) missing.push("Budget");
    if (!PAYMENT_TERMS.test(lower)) missing.push("Payment terms");
    if ((program || ambassador) && !exclusivity) missing.push("Exclusivity: which category, how long");
  } else if (brand) {
    missing.push("Whether there's a fee");
  } else if (input.label === "coaching_lead") {
    if (!dates.length && !slot) missing.push("When they want to start");
    if (!/for my|\bgoal|lose|gain|weight|\bback\b|knee|marathon|wedding|\bcut\b|strength|posture|diet|transform/i.test(lower)) missing.push("What they want to work on");
  } else if (input.label === "course_inquiry") {
    if (!dates.length && !/next (?:cohort|batch)|cohort|batch/i.test(lower)) missing.push("Which batch they want");
  } else {
    if (!dates.length) missing.push("Date");
    if (!/\b\d{1,3}[- ]?(?:min(?:ute)?s?|hours?|hrs?|days?|nights?)\b/i.test(lower)) missing.push("How long");
    if (budgetMinor === null && !/\bpaid\b|happy to pay/i.test(lower)) missing.push("Budget");
  }

  const flags: DealReadExtract["flags"] = [];
  if (giftingOnly) flags.push({ text: "Product only: no fee mentioned", severe: true });
  if (/perpetu|in perpetuity|\bforever\b|lifetime (?:usage|rights)|unlimited usage|all media/i.test(lower)) flags.push({ text: "They want usage forever: price it, or limit it to a set time", severe: true });
  if (/commission[- ]only|only commission|affiliate only|no fixed fee|performance[- ]only/i.test(lower)) flags.push({ text: "Commission only: no fixed fee", severe: true });
  if (/for exposure|great exposure|exposure for you/i.test(lower)) flags.push({ text: "Paid in “exposure”", severe: true });
  const late = /net\s?-?(60|75|90|120)\b|within (60|75|90|120) days/i.exec(lower);
  if (late) flags.push({ text: `Payment in ${late[1] ?? late[2]} days is a long wait`, severe: true });
  if ((program || ambassador) && brand && !exclusivity) flags.push({ text: "Ambassador deals usually mean exclusivity: ask which category and for how long", severe: false });
  if (/\bbonus\b/i.test(lower) && !/commission[- ]only/i.test(lower)) flags.push({ text: "Ask how the performance bonus is measured", severe: false });
  if (usage && /paid ads/i.test(usage)) flags.push({ text: "They want to run it as ads: that's priced separately", severe: false });
  if (exclusivity && exclusivity !== "None") flags.push({ text: "Exclusivity costs extra: agree the category and how long", severe: false });
  if (/\burgent(?:ly)?\b|\basap\b|within 24 ?(?:h|hrs?|hours?)/i.test(lower)) flags.push({ text: "Tight timeline: rush work is priced higher", severe: false });

  // A message that asks nothing and names nothing ("Perfect, sharing the brief today") has nothing to read:
  // the conversation keeps showing the read of the message before it.
  if (!asks.length && !deliverables.length && budgetMinor === null && !dates.length && !flags.length && !ASK_WORDS.test(lower)) return null;

  const read = {
    summary: summaryOf(text || body, input.subject),
    asks: [...new Set(asks)].slice(0, 8).map((ask) => ask.slice(0, 120)),
    missing: missing.slice(0, 8),
    flags: flags.slice(0, 6),
    deliverables,
    usage: usage?.slice(0, 120) ?? null,
    exclusivity: exclusivity?.slice(0, 120) ?? null,
    budgetMinor,
    giftingOnly,
    dates,
  };
  const parsed = DealReadExtractSchema.safeParse(read);
  return parsed.success ? parsed.data : null;
}

const lines = (max: number, count: number) => z.array(z.string().trim().min(1).max(max)).max(count);
const FIELDS = {
  summary: z.string().trim().min(1).max(160),
  asks: lines(120, 8),
  missing: lines(120, 8),
  flags: DealReadExtractSchema.shape.flags,
  deliverables: DealReadExtractSchema.shape.deliverables,
  usage: DealReadExtractSchema.shape.usage,
  exclusivity: DealReadExtractSchema.shape.exclusivity,
  giftingOnly: z.boolean(),
  dates: DealReadExtractSchema.shape.dates,
} as const;

/** What each red flag is about, so the reader's own isn't added beside the model's wording of it. */
const FLAG_TOPICS = [/forever|perpetu|unlimited|lifetime|all media|own(?:s|ership)?\b/i, /product|gift|barter|unpaid|no (?:fee|budget|pay)/i, /commission|affiliate/i, /exposure/i, /\b\d{2,3} days\b|net ?\d/i];

/** The model's flags plus the severe ones the rules found: a red flag a model misses or plays down is still a red flag. */
function withSevere(flags: DealReadExtract["flags"], found: DealReadExtract["flags"]): DealReadExtract["flags"] {
  const merged = flags.map((flag) => ({ ...flag }));
  const added: DealReadExtract["flags"] = [];
  for (const flag of found.filter((item) => item.severe)) {
    const topic = FLAG_TOPICS.find((pattern) => pattern.test(flag.text));
    const same = merged.find((item) => (topic ? topic.test(item.text) : item.text === flag.text));
    if (same) same.severe = true; else added.push(flag);
  }
  return [...added, ...merged].slice(0, 6);
}

/**
 * A model's deal_read, field by field: a field that fails validation keeps the
 * heuristic reading, and a budget counts only when the message names that
 * amount in the org currency. Null when neither side has a read.
 */
export function mergeDealRead(raw: unknown, fallback: DealReadExtract | null, input: DealReadInput): DealReadExtract | null {
  if (!isReadLabel(input.label)) return null;
  const model = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!model) return fallback;
  const pick = <K extends keyof typeof FIELDS>(key: K, from: string): z.infer<(typeof FIELDS)[K]> | undefined => {
    const parsed = FIELDS[key].safeParse(model[from]);
    return parsed.success ? (parsed.data as z.infer<(typeof FIELDS)[K]>) : undefined;
  };
  const named = new Set(moneyAmounts([input.subject ?? "", input.text].join("\n"), input.currencyCode));
  const major = model.budget_major;
  const minor = typeof major === "number" && Number.isFinite(major) ? Math.round(major * MINOR_PER_MAJOR) : NaN;
  const budgetMinor = major === null ? null : named.has(minor) ? minor : fallback?.budgetMinor ?? null;
  const merged = {
    summary: pick("summary", "summary") ?? fallback?.summary,
    asks: pick("asks", "asks") ?? fallback?.asks ?? [],
    missing: pick("missing", "missing") ?? fallback?.missing ?? [],
    flags: withSevere(pick("flags", "flags") ?? fallback?.flags ?? [], fallback?.flags ?? []),
    deliverables: pick("deliverables", "deliverables") ?? fallback?.deliverables ?? [],
    usage: pick("usage", "usage") ?? fallback?.usage ?? null,
    exclusivity: pick("exclusivity", "exclusivity") ?? fallback?.exclusivity ?? null,
    budgetMinor,
    giftingOnly: fallback?.giftingOnly || (pick("giftingOnly", "gifting_only") ?? false),
    dates: pick("dates", "dates") ?? fallback?.dates ?? [],
  };
  const parsed = DealReadExtractSchema.safeParse(merged);
  return parsed.success ? parsed.data : fallback;
}

/** A classifier's deal_read for its own label, checked field by field against the heuristic reading of the same message. */
export function classifyRead(raw: unknown, label: string, input: ClassifyInput): DealReadExtract | null {
  if (!isReadLabel(label)) return null;
  const read = { text: input.messageText, subject: input.subject ?? null, label, currencyCode: input.creator.currencyCode };
  return mergeDealRead(raw, readDealHeuristically(read), read);
}
