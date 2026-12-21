import { z } from "zod";
import type { CreatorKnowledge } from "./creator-knowledge";

/**
 * Instagram profile sync (flag instagramProfileSync): what Instagram already
 * knows about a creator account, read by the API with the account's own token
 * (instagram_business_basic) so About you never asks for it. The creator's
 * own answers always win over these numbers.
 */

const Count = z.number().int().nonnegative().safe().nullable();

export const InstagramProfileSchema = z.object({
  username: z.string().trim().min(1).max(64),
  name: z.string().trim().max(120).nullable(),
  biography: z.string().trim().max(400).nullable(),
  /** The profile's website, https only. */
  website: z.string().trim().max(500).nullable(),
  followers: Count,
  mediaCount: Count,
  pictureUrl: z.string().trim().max(2000).nullable(),
  /** Recent feed posts the averages below are taken over. */
  sampleSize: z.number().int().min(0).max(50),
  avgLikes: Count,
  avgComments: Count,
  /** Likes and comments per recent post over followers, in %, one decimal. */
  engagementPercent: z.number().min(0).max(100).nullable(),
  /** Feed posts a week over the recent posts' span, one decimal. */
  postsPerWeek: z.number().min(0).max(100).nullable(),
  lastPostAt: z.string().datetime().nullable(),
  fetchedAt: z.string().datetime(),
});
export type InstagramProfile = z.infer<typeof InstagramProfileSchema>;

/** Stored JSON read back: anything that no longer validates reads as none. */
export function parseInstagramProfile(stored: unknown): InstagramProfile | null {
  const parsed = InstagramProfileSchema.safeParse(stored);
  return parsed.success ? parsed.data : null;
}

/** A refresh at most this often per account: the numbers move slowly and every read spends the account's Graph budget. */
export const PROFILE_REFRESH_MS = 10 * 60_000;

/** What the Graph returned for the account and its recent media, before it is summarised. */
export interface RawInstagramProfile {
  username: string;
  name: string | null;
  biography: string | null;
  website: string | null;
  followersCount: number | null;
  mediaCount: number | null;
  profilePictureUrl: string | null;
  media: Array<{ timestamp: string | null; likeCount: number | null; commentsCount: number | null }>;
}

const count = (value: number | null | undefined) => (typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null);
const httpsOrNull = (value: string | null) => {
  if (!value) return null;
  const trimmed = value.trim();
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol === "http:") url.protocol = "https:";
    return url.protocol === "https:" && url.hostname.includes(".") ? url.toString().slice(0, 500) : null;
  } catch {
    return null;
  }
};
const round1 = (value: number) => Math.round(value * 10) / 10;

/** The snapshot About you shows: the account's own fields plus engagement averaged over its recent posts. */
export function summarizeInstagramProfile(raw: RawInstagramProfile, now: Date): InstagramProfile {
  const followers = count(raw.followersCount);
  // Posts whose counts Instagram hid (likes hidden by the creator) don't count towards the average.
  const counted = raw.media.filter((item) => count(item.likeCount) !== null).slice(0, 25);
  const avg = (pick: (item: RawInstagramProfile["media"][number]) => number | null) =>
    counted.length ? Math.round(counted.reduce((sum, item) => sum + (count(pick(item)) ?? 0), 0) / counted.length) : null;
  const avgLikes = avg((item) => item.likeCount);
  const avgComments = avg((item) => item.commentsCount);
  const engagementPercent = followers && avgLikes !== null ? Math.min(100, round1(((avgLikes + (avgComments ?? 0)) / followers) * 100)) : null;
  const times = raw.media.map((item) => (item.timestamp ? Date.parse(item.timestamp) : NaN)).filter(Number.isFinite).sort((a, b) => b - a);
  const spanWeeks = times.length >= 2 ? (times[0]! - times[times.length - 1]!) / (7 * 86_400_000) : 0;
  return InstagramProfileSchema.parse({
    username: raw.username.replace(/^@/, "").slice(0, 64),
    name: raw.name?.trim().slice(0, 120) || null,
    biography: raw.biography?.trim().slice(0, 400) || null,
    website: httpsOrNull(raw.website),
    followers,
    mediaCount: count(raw.mediaCount),
    pictureUrl: raw.profilePictureUrl?.startsWith("https://") ? raw.profilePictureUrl.slice(0, 2000) : null,
    sampleSize: counted.length,
    avgLikes,
    avgComments,
    engagementPercent,
    postsPerWeek: spanWeeks > 0 ? Math.min(100, round1((times.length - 1) / spanWeeks)) : null,
    lastPostAt: times.length ? new Date(times[0]!).toISOString() : null,
    fetchedAt: now.toISOString(),
  });
}

/** About you fields Instagram can fill. */
export type ProfileField = "bio" | "links" | "followers" | "engagementPercent";

/** The fields Instagram fills right now: the ones the creator left empty that the profile has. */
export function instagramFills(knowledge: CreatorKnowledge, profile: InstagramProfile | null): ProfileField[] {
  if (!profile) return [];
  const fills: ProfileField[] = [];
  if (!knowledge.you.bio && profile.biography) fills.push("bio");
  if (!knowledge.you.links.length && profile.website) fills.push("links");
  if (knowledge.audience.followers === null && profile.followers !== null) fills.push("followers");
  if (knowledge.audience.engagementPercent === null && profile.engagementPercent !== null) fills.push("engagementPercent");
  return fills;
}

/** About you as drafts and the page read it: Instagram's numbers where the creator left a field empty; what they typed always wins. */
export function withInstagramProfile(knowledge: CreatorKnowledge, profile: InstagramProfile | null): CreatorKnowledge {
  const fills = new Set(instagramFills(knowledge, profile));
  if (!profile || fills.size === 0) return knowledge;
  return {
    ...knowledge,
    you: {
      ...knowledge.you,
      bio: fills.has("bio") ? profile.biography!.slice(0, 200) : knowledge.you.bio,
      links: fills.has("links") ? [profile.website!] : knowledge.you.links,
    },
    audience: {
      ...knowledge.audience,
      followers: fills.has("followers") ? profile.followers : knowledge.audience.followers,
      engagementPercent: fills.has("engagementPercent") ? profile.engagementPercent : knowledge.audience.engagementPercent,
    },
  };
}

/* ── Suggestions from the creator's own deals ─────────────────────────── */

/** A deal as the suggestions read it. */
export interface SuggestionDeal {
  stage: string;
  counterpartyName: string | null;
  counterpartyHandle: string;
  terms: { advancePercent: number | null; paymentDays: number | null; revisionsIncluded: number | null; deliverables: Array<{ label: string; goLiveAt?: string | null; dueAt?: string | null; done?: boolean }> };
}

/** One About you answer worked out from past deals, for the creator to accept with a tap. */
export type KnowledgeSuggestion =
  | { field: "advancePercent" | "paymentDays" | "revisionsIncluded"; value: number; basis: number }
  | { field: "busy"; value: { from: string; to: string; note: string }; basis: number };

/** The value most deals agree on, when at least two do and it is the clear majority. */
function agreed(values: number[]): { value: number; basis: number } | null {
  const tally = new Map<number, number>();
  for (const value of values) tally.set(value, (tally.get(value) ?? 0) + 1);
  const [best] = [...tally.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return best && best[1] >= 2 && best[1] * 2 > values.length ? { value: best[0], basis: best[1] } : null;
}

const dayIn = (at: string, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(at));

/**
 * What About you could say, from the creator's own deals: the advance, payment
 * days and revisions most of them agreed, and the go-live days coming up in
 * the next 45 days as busy dates. Only for fields still empty; never a guess
 * from one deal.
 */
export function knowledgeSuggestions(knowledge: CreatorKnowledge, deals: readonly SuggestionDeal[], now: number, timeZone = "UTC"): KnowledgeSuggestion[] {
  const out: KnowledgeSuggestion[] = [];
  const settled = deals.filter((deal) => deal.stage !== "cancelled");
  for (const field of ["advancePercent", "paymentDays", "revisionsIncluded"] as const) {
    if (knowledge.defaults[field] !== null) continue;
    const found = agreed(settled.map((deal) => deal.terms[field]).filter((value): value is number => value !== null));
    if (found) out.push({ field, ...found });
  }
  const busyDays = new Set(knowledge.busy.flatMap((entry) => [entry.from, entry.to]));
  const upcoming = settled
    .filter((deal) => deal.stage !== "paid")
    .flatMap((deal) => deal.terms.deliverables.filter((item) => !item.done && item.goLiveAt).map((item) => ({ at: item.goLiveAt!, note: `${item.label}, ${deal.counterpartyName ?? `@${deal.counterpartyHandle}`}` })))
    .filter((entry) => Date.parse(entry.at) >= now && Date.parse(entry.at) <= now + 45 * 86_400_000)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  for (const entry of upcoming) {
    const day = dayIn(entry.at, timeZone);
    if (busyDays.has(day) || out.filter((item) => item.field === "busy").length >= 3) continue;
    busyDays.add(day);
    out.push({ field: "busy", value: { from: day, to: day, note: `Goes live: ${entry.note}`.slice(0, 60) }, basis: 1 });
  }
  return out;
}
