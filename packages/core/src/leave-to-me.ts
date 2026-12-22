import { z } from "zod";
import type { ClassificationLabel } from "./index";

/**
 * "Leave to me" (flag leaveToMe): topics only the creator should answer. When
 * a message asks about one, the draft is just their holding line and the
 * conversation is marked for them. Nothing is sent: a person still approves
 * the line. The rules here decide first, with no model call, so the same
 * message always gets the same treatment in the API, the worker and the demo.
 */

export const LEAVE_TOPICS = [
  // Off to start: brand deals often mention a contract, and those still deserve a real draft.
  { id: "contract", label: "Contracts and agreements", hint: "Signing, NDAs, clauses to check", on: false },
  { id: "payment_dispute", label: "Payment disputes", hint: "Refunds, wrong amounts, charged twice", on: true },
  { id: "legal", label: "Legal notices", hint: "Notices, copyright claims, court", on: true },
  { id: "health", label: "Health and injury advice", hint: "Pain, conditions, medicines", on: true },
  { id: "discount", label: "Discount requests", hint: "“Can you do it for less?”", on: false },
] as const;
export type LeaveTopicId = (typeof LEAVE_TOPICS)[number]["id"];

export const DEFAULT_HOLDING_LINE = "Let me check this properly and get back to you by tomorrow.";
export const HOLDING_LINE_MAX = 300;
export const CUSTOM_TOPICS_MAX = 5;

const Word = z.string().trim().min(2).max(40);
export const LeaveToMeSchema = z.object({
  topics: z.object({ contract: z.boolean(), payment_dispute: z.boolean(), legal: z.boolean(), health: z.boolean(), discount: z.boolean() }).strict(),
  /** The creator's own topics: a name, and the words that mean it. */
  custom: z.array(z.object({ id: z.string().regex(/^own_[a-z0-9]{1,24}$/), label: z.string().trim().min(2).max(60), words: z.array(Word).min(1).max(8), on: z.boolean() }).strict()).max(CUSTOM_TOPICS_MAX),
  holdingLine: z.string().trim().min(1).max(HOLDING_LINE_MAX),
}).strict().refine((value) => new Set(value.custom.map((topic) => topic.id)).size === value.custom.length, { message: "Each topic needs its own id", path: ["custom"] });
export type LeaveToMe = z.infer<typeof LeaveToMeSchema>;

export const DEFAULT_LEAVE_TO_ME: LeaveToMe = Object.freeze({
  topics: Object.fromEntries(LEAVE_TOPICS.map((topic) => [topic.id, topic.on])) as LeaveToMe["topics"],
  custom: [],
  holdingLine: DEFAULT_HOLDING_LINE,
}) as LeaveToMe;

/** Stored JSON read back: nothing saved yet, or a shape that no longer validates, reads as the defaults (the safe side: topics stay on). */
export function parseLeaveToMe(stored: unknown): LeaveToMe {
  const parsed = LeaveToMeSchema.safeParse(stored);
  return parsed.success ? parsed.data : DEFAULT_LEAVE_TO_ME;
}

export interface LeaveTopic { id: string; label: string }

/** The topics switched on, the creator's own last. */
export function activeLeaveTopics(settings: LeaveToMe): LeaveTopic[] {
  return [
    ...LEAVE_TOPICS.filter((topic) => settings.topics[topic.id]).map(({ id, label }) => ({ id, label })),
    ...settings.custom.filter((topic) => topic.on).map(({ id, label }) => ({ id, label })),
  ];
}

/*
 * Patterns. Each stays inside one sentence ([^.!?\n]) so unrelated clauses
 * don't combine, and asks for a sign that the person wants something done
 * about the topic: "loved your contract tips" and "what's your refund
 * policy?" get a normal draft. English and Hinglish.
 */
const S = "[^.!?\\n]";
const rx = (source: string) => new RegExp(source, "iu");
const ASK_DOC = "(?:sign|e-?sign|signed|review|check|read|send|sending|sent|share|sharing|shared|attach(?:ed|ing)?|go\\s+through|bhej\\w*|dekh\\w*|kar\\s?(?:do|dena|dijiye)|padh\\w*|mil\\w*|ready)";

const PATTERNS: Record<LeaveTopicId, RegExp[]> = {
  contract: [
    rx(`\\b(?:contract|agreement|nda|mou|non[- ]disclosure)\\b${S}{0,60}\\b${ASK_DOC}\\b`),
    rx(`\\b${ASK_DOC}\\b${S}{0,60}\\b(?:contract|agreement|nda|mou|non[- ]disclosure)\\b`),
    rx(`\\b(?:clause|section)\\s+\\d+|\\b(?:termination|exclusivity|indemnity|penalty|liability)\\s+clause\\b`),
    rx(`\\bdocusign\\b|\\b(?:legal|contract)\\s+(?:terms|paperwork)\\b`),
  ],
  payment_dispute: [
    // "Refund" on its own asks for one; "what's your refund policy?" is taken out first, and "refundable" and "refunds" are questions.
    rx(`\\brefund\\b|\\b(?:want|need|give|get)\\b${S}{0,30}\\bmoney\\s+back\\b`),
    rx(`\\b(?:paise|paisa|money|amount)\\b${S}{0,30}\\b(?:wapas|vapas|return\\s+kar\\w*|lauta\\w*)\\b|\\bwhere(?:'s|\\s+is)\\s+my\\s+money\\b`),
    rx(`\\b(?:charged|debited|deducted|paid|paise\\s+kat\\w*)\\b${S}{0,30}\\b(?:twice|double|two\\s+times|do\\s+baar|extra|wrong(?:ly)?)\\b|\\bovercharged\\b`),
    rx(`\\bpaid\\b${S}{0,50}\\b(?:access|link|batch|course|login|invite)\\b${S}{0,20}\\b(?:nahi|nahin|not)\\b`),
    rx(`\\bcharge\\s?back\\b|\\b(?:dispute|disputing)\\b${S}{0,40}\\b(?:payment|invoice|charge|amount|transaction)\\b`),
    rx(`\\b(?:payment|invoice|amount|charge)\\b${S}{0,40}\\b(?:is|was|looks|seems)\\s+(?:wrong|incorrect|not\\s+right)\\b`),
    rx(`\\b(?:paid|charged|debited|paise\\s+kat\\w*)\\b${S}{0,60}\\b(?:but|still|lekin|par)\\b${S}{0,60}(?:\\b(?:no|not|nothing|nahi|nahin)\\b|n['’]t\\b)`),
    rx(`\\b(?:scam|fraud|cheat(?:ed|ing)?)\\b${S}{0,40}\\b(?:money|paid|payment|paise)\\b`),
  ],
  legal: [
    rx(`\\blegal\\s+(?:notice|action|proceedings|team|case|complaint)\\b|\\bcease\\s+and\\s+desist\\b|\\bconsumer\\s+(?:court|forum)\\b`),
    rx(`\\b(?:my|our|the\\s+company['’]?s)\\s+(?:lawyer|advocate|attorney|legal\\s+counsel)\\b|\\bhear\\s+from\\s+${S}{0,20}\\b(?:lawyer|advocate|legal)\\b`),
    rx(`\\b(?:take|taking|drag|see)\\s+(?:you|this|it)\\s+(?:to|in)\\s+court\\b|\\b(?:high|supreme|civil)\\s+court\\b|\\bcourt\\s+(?:case|notice|order)\\b`),
    rx(`\\b(?:will|going\\s+to|gonna|can)\\s+sue\\b|\\bsue\\s+you\\b|\\bdefamat(?:ion|ory)\\b`),
    rx(`\\bcopyright\\s+(?:strike|claim|notice|infring\\w*|violation)\\b|\\b(?:infring\\w+|violat\\w+)\\b${S}{0,40}\\b(?:copyright|trademark|rights|brand)\\b|\\bdmca\\b`),
    rx(`\\b(?:police|cyber\\s?(?:cell|crime))\\b${S}{0,30}\\b(?:complain\\w*|report\\w*|case|fir)\\b|\\b(?:report|complain\\w*)\\b${S}{0,25}\\b(?:police|cyber\\s?(?:cell|crime))\\b|\\bfile\\s+an?\\s+fir\\b`),
    rx(`\\b(?:send|sending|serve|issue)\\s+(?:you\\s+)?an?\\s+(?:legal\\s+|formal\\s+)?notice\\b`),
  ],
  health: [
    rx(`\\b(?:my|mere|mera|meri|mujhe)\\b${S}{0,40}\\b(?:hurts?|hurting|pains?|paining|dard|injur\\w+|swollen|swelling|sprain\\w*|torn|fracture\\w*|strain\\w*|ache|aching|numb\\w*)\\b`),
    // Someone in the family counts as much as they do.
    rx(`\\b(?:my|mere|meri)\\s+(?:mother|mom|mummy|father|dad|papa|wife|husband|son|daughter|sister|brother|parents)\\b${S}{0,40}\\b(?:pain|dard|problem|surgery|injur\\w+|diabet\\w+|bp|arthritis)\\b`),
    rx(`\\b(?:knee|back|neck|shoulder|ankle|wrist|hip|elbow|joint|ghutn\\w*|kamar|gardan|chest|lower\\s+back|kandh\\w*)\\s*(?:mein|me|main|ka|ki)?\\s*(?:pain|dard|injury|problem)\\b${S}{0,80}(?:\\b(?:hai|ho\\s+raha|rehta|since|after|when|can|should|what|kya|kaise|safe)\\b|\\?)`),
    rx(`\\b(?:i\\s+have|i['’]?ve\\s+(?:got|had)|i['’]?m\\s+recovering\\s+from|suffering\\s+from|diagnosed\\s+with|mujhe)\\b${S}{0,30}\\b(?:pcos|pcod|thyroid|diabet\\w+|asthma|hypertension|bp|blood\\s+pressure|slip(?:ped)?\\s+dis[ck]|sciatica|arthritis|hernia|migraine|anxiety|depression|surgery|acl|fever|infection)\\b`),
    rx(`\\b(?:is\\s+it\\s+(?:safe|ok(?:ay)?)|can\\s+i|should\\s+i)\\b${S}{0,60}\\b(?:pregnan\\w+|postpartum|after\\s+(?:surgery|delivery|c[- ]section)|with\\s+(?:an?\\s+)?(?:injury|pcos|pcod|thyroid|diabet\\w+|asthma|bp|heart\\s+\\w+|fever))\\b`),
    rx(`\\b(?:i\\s+am|i['’]?m|main)\\b${S}{0,25}\\b(?:pregnant|postpartum|diabetic|injured|recovering)\\b|\\bi\\s+(?:hurt|injured|sprained|twisted|pulled)\\s+my\\b|\\b(?:post|after)[- ]+(?:surgery|delivery|pregnancy|c[- ]section|an?\\s+injury)\\b`),
    rx(`\\b(?:doctor|physio\\w*)\\b${S}{0,50}\\b(?:said|says|told|advised|bola|mana|kaha|rest)\\b`),
    rx(`\\b(?:which|what|koi|any)\\b${S}{0,30}\\b(?:medicines?|medication|tablets?|painkillers?|steroids?|dawai|dava)\\b|\\b(?:medicine|tablet|dawai)\\s+(?:lu|loon|le\\s+sakt\\w*)\\b`),
  ],
  discount: [
    rx(`\\b(?:any|give|get|student|special|some|extra|possible)\\b${S}{0,25}\\bdiscounts?\\b|\\bdiscounts?\\b${S}{0,25}\\b(?:milega|mil\\s+sakta|de\\s*do|possible|available|please|pls|for\\s+me|chahiye)\\b`),
    rx(`\\b(?:thoda|kuch|bit|little)\\b${S}{0,20}\\b(?:kam|less|cheaper)\\b|\\bkam\\s+(?:kar\\w*|ho\\s+sakta|ho\\s+jayega|mein)\\b`),
    rx(`\\b(?:can|could|will)\\s+you\\b${S}{0,40}\\b(?:reduce|lower|bring\\s+down|do\\s+(?:it|this)\\s+for\\s+(?:less|₹?\\s?\\d))`),
    rx(`\\b(?:price|rate|fee|cost|budget)\\b${S}{0,40}\\b(?:too\\s+(?:high|much)|negotiable|kam|reduce|lower)\\b|\\b(?:last|best|final)\\s+price\\b`),
    // A bare "discount?", but not a company's own ("we're running a discount sale").
    /^(?!.*\b(?:we|our|hum|hamare)\b)[^.!?\n]{0,50}\bdiscount\b/iu,
    rx(`\\bstudent\\s+(?:price|rate|fee|offer)\\b|\\bbudget\\b${S}{0,30}\\b(?:limited|tight|low|small|nahi|nahin)\\b`),
    rx(`\\b\\d[\\d,.]*\\s?k?\\s+(?:me|mein|main)\\s+(?:ho|kar|de)\\w*\\b`),
    rx(`\\btoo\\s+expensive\\b|\\b(?:bahut|bohot|zyada)\\s+(?:mehnga|mehngi|expensive)\\b`),
  ],
};

/** Phrases that name a topic without asking about it: they are taken out of the text before it is read. */
const HARMLESS: Partial<Record<LeaveTopicId, RegExp[]>> = {
  contract: [/\b(?:contract|agreement|nda)s?\s+(?:tips?|advice|video|reel|post|story|template|course|guide)\b/giu, /\b(?:tips?|video|reel|post|story|course)\s+(?:on|about)\s+(?:contracts?|agreements?|ndas?)\b/giu, /\bin\s+agreement\b/giu],
  payment_dispute: [/\brefund\s+policy\b/giu],
  // "No pain no gain" and a sore-but-happy follower aren't asking for advice.
  health: [/\bno\s+pain\s*,?\s*no\s+gain\b/giu, /\bhurts?\s+so\s+good\b/giu, /\bmy\s+heart\s+(?:hurts?|aches?)\b/giu],
  // A brand's code for the creator's followers is the brand's discount, not a request for one.
  discount: [/\bdiscount\s+(?:code|coupon|link)s?\b/giu, /\bdiscounts?\b[^.!?\n]{0,30}\b(?:your|the)\s+(?:followers|audience|community|viewers)\b/giu, /\b(?:your|the)\s+(?:followers|audience|community|viewers)\b[^.!?\n]{0,40}\bdiscounts?\b/giu],
};

/** A company writing about a health product isn't asking for advice. */
const NOT_FOR: Partial<Record<LeaveTopicId, readonly ClassificationLabel[]>> = { health: ["brand_deal"] };

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");

/**
 * The first topic switched on that `text` asks about, or null. `text` is what
 * the person wrote since the last reply; `label` is what the conversation is
 * about, when known.
 */
export function leaveTopicOf(text: string | null | undefined, settings: LeaveToMe, label: ClassificationLabel | null = null): LeaveTopic | null {
  const said = text?.trim();
  if (!said) return null;
  for (const topic of LEAVE_TOPICS) {
    if (!settings.topics[topic.id] || (label && NOT_FOR[topic.id]?.includes(label))) continue;
    const read = (HARMLESS[topic.id] ?? []).reduce((rest, harmless) => rest.replace(harmless, " "), said);
    if (PATTERNS[topic.id].some((pattern) => pattern.test(read))) return { id: topic.id, label: topic.label };
  }
  for (const topic of settings.custom) {
    if (topic.on && topic.words.some((word) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(word)}(?![\\p{L}\\p{N}])`, "iu").test(said))) return { id: topic.id, label: topic.label };
  }
  return null;
}

/** GET/PUT /leave-to-me: one creator account's settings. */
export interface LeaveToMeResponse {
  igAccountId: string;
  settings: LeaveToMe;
  /** False until the creator saves once: the defaults are in use. */
  saved: boolean;
}
