import type { DealBriefTerms, DealDeliverable, DealDto } from "./api-types";
import { deliverableStage } from "./deal-work";
import type { BriefItemId, DisclosureItemId } from "./deals";

/**
 * Posting noticed from Instagram (flag postDetection): DealDock reads the
 * creator's recent posts (instagram_business_basic, in the API) and asks
 * "Is this the Pune Run Expo reel?". A match is only ever a suggestion: one
 * tap from the creator sets the deliverable live. Pure rules, shared by the
 * API and the demo store.
 */

/** One of the creator's recent posts, as Instagram lists it. Stories can't be listed. */
export interface RecentPost {
  mediaId: string;
  permalink: string;
  caption: string | null;
  postedAt: string | null;
  /** "VIDEO", "IMAGE", "CAROUSEL_ALBUM": a hint only. */
  mediaType: string | null;
  /** "REELS", "FEED": a hint only. */
  productType: string | null;
}

/** The shortcode in an Instagram post link (/p/, /reel/, /reels/, /tv/, with or without the handle first), or null. */
export function postShortcode(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !/(?:^|\.)instagram\.com$/i.test(parsed.hostname)) return null;
    return /^\/(?:[A-Za-z0-9._]+\/)?(?:p|reels?|tv)\/([A-Za-z0-9_-]{5,40})(?:\/|$)/.exec(parsed.pathname)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** Why a post looks like a deliverable, strongest first. */
export const MATCH_REASONS = ["brand_tagged", "promo_code", "hashtag", "disclosure", "date", "format"] as const;
export type MatchReason = (typeof MATCH_REASONS)[number];

export const MATCH_REASON_TEXT: Record<MatchReason, string> = {
  brand_tagged: "tags the brand",
  promo_code: "has their code",
  hashtag: "uses their hashtag",
  disclosure: "says #ad",
  date: "went up when it was due",
  format: "is the right format",
};

/** What the caption shows of the brief and the disclosure checklist: ticked for the creator when they confirm. */
export interface CaptionChecks {
  brief: BriefItemId[];
  disclosure: DisclosureItemId[];
}

/** A post DealDock thinks is a deliverable, waiting for the creator's yes or no. */
export interface PostSuggestionDto {
  id: string;
  igAccountId: string;
  dealId: string;
  deliverableId: string;
  permalink: string;
  /** The caption's start, for recognising the post. */
  caption: string | null;
  postedAt: string | null;
  mediaType: string | null;
  reasons: MatchReason[];
  checks: CaptionChecks;
  createdAt: string;
}

/** How often the API reads an account's recent posts at most: the account's Graph budget is shared with messages. */
export const POST_SCAN_MINUTES = 30;
/** How much caption a suggestion keeps: enough to recognise the post. */
export const SUGGESTION_CAPTION_CHARS = 280;

const DAY_MS = 86_400_000;
/** A post this close to a deliverable's go-live (or due) date counts as on time. */
const DATE_WINDOW_DAYS = 3;
/** How far "at the start" of a caption reaches: about what shows before "more". */
const UPFRONT_CHARS = 100;

const DISCLOSURE = /(^|[^\p{L}\p{N}_])#(ad|ads|collab|sponsored|paidpartnership|partnership)(?![\p{L}\p{N}_])/iu;
const DISCLOSURE_TAG = /^#(ad|ads|collab|sponsored|paidpartnership|partnership)$/i;

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "@glow.co" in the caption, not "@glow.coffee". */
function hasMention(caption: string, handle: string): boolean {
  const bare = handle.trim().replace(/^@/, "");
  if (!bare) return false;
  return new RegExp(`(^|[^\\p{L}\\p{N}_.])@${escape(bare)}(?![\\p{L}\\p{N}_]|\\.[\\p{L}\\p{N}_])`, "iu").test(caption);
}

function hasHashtag(caption: string, tag: string): boolean {
  const bare = tag.trim().replace(/^#/, "");
  if (!bare) return false;
  return new RegExp(`(^|[^\\p{L}\\p{N}_])#${escape(bare)}(?![\\p{L}\\p{N}_])`, "iu").test(caption);
}

/** A promo code as a word of its own, any case. */
function hasCode(caption: string, code: string): boolean {
  const bare = code.trim();
  if (bare.length < 3) return false;
  return new RegExp(`(^|[^\\p{L}\\p{N}_])${escape(bare)}(?![\\p{L}\\p{N}_])`, "iu").test(caption);
}

/** The brand's accounts: the brief's mentions and the handle the deal is with. */
function brandHandles(brief: DealBriefTerms | null | undefined, counterpartyHandle: string | null): string[] {
  const handles = [...(brief?.mentions ?? []), ...(counterpartyHandle ? [counterpartyHandle] : [])].map((value) => value.trim().replace(/^@/, "").toLowerCase()).filter(Boolean);
  return [...new Set(handles)];
}

const campaignTags = (brief: DealBriefTerms | null | undefined) => (brief?.hashtags ?? []).filter((tag) => !DISCLOSURE_TAG.test(tag.trim()));

/**
 * What a caption shows: every campaign hashtag, every account to tag, the
 * code, #ad (or #collab) at the start, the brand tagged. What a caption can't
 * show ("ad" said in the video, the Paid partnership label) stays manual.
 */
export function captionChecks(caption: string | null, brief: DealBriefTerms | null | undefined, counterpartyHandle: string | null): CaptionChecks {
  const text = caption ?? "";
  const checks: CaptionChecks = { brief: [], disclosure: [] };
  if (!text.trim()) return checks;
  const tags = campaignTags(brief);
  if (tags.length > 0 && tags.every((tag) => hasHashtag(text, tag))) checks.brief.push("hashtags");
  const mentions = (brief?.mentions ?? []).filter((value) => value.trim().replace(/^@/, ""));
  if (mentions.length > 0 && mentions.every((handle) => hasMention(text, handle))) checks.brief.push("mentions");
  if (brief?.promoCode && hasCode(text, brief.promoCode)) checks.brief.push("promo_code");
  const firstLine = text.split(/\r?\n/, 1)[0]!.slice(0, UPFRONT_CHARS);
  if (DISCLOSURE.test(firstLine)) checks.disclosure.push("label_upfront");
  if (brandHandles(brief, counterpartyHandle).some((handle) => hasMention(text, handle))) checks.disclosure.push("brand_tagged");
  return checks;
}

/**
 * What kind of post a deliverable is, from its format or else its words; null
 * when it doesn't say. "unlisted" never shows in the account's media list:
 * stories, lives, YouTube, and UGC the brand posts itself.
 */
function deliverableKind(item: Pick<DealDeliverable, "label" | "format">): "reel" | "post" | "unlisted" | null {
  const FORMAT: Record<string, "reel" | "post" | "unlisted" | null> = { reel: "reel", video: "reel", post: "post", carousel: "post", story: "unlisted", live: "unlisted", short: "unlisted", ugc: "unlisted", other: null };
  if (item.format && item.format in FORMAT) return FORMAT[item.format]!;
  const words = item.label.toLowerCase();
  if (/\bstor(y|ies)\b|\blives?\b|\byoutube\b|\bshorts?\b|\bugc\b/.test(words)) return "unlisted";
  if (/\breels?\b|\bvideos?\b/.test(words)) return "reel";
  if (/\bposts?\b|\bcarousels?\b|\bstatic\b|\bphotos?\b/.test(words)) return "post";
  return null;
}

function postKind(post: Pick<RecentPost, "mediaType" | "productType">): "reel" | "post" | null {
  if (post.productType?.toUpperCase() === "REELS") return "reel";
  if (post.productType?.toUpperCase() === "FEED") return post.mediaType?.toUpperCase() === "VIDEO" ? null : "post";
  if (post.mediaType?.toUpperCase() === "VIDEO") return "reel";
  if (post.mediaType) return "post";
  return null;
}

type MatchDeal = Pick<DealDto, "id" | "stage" | "igAccountId" | "counterpartyHandle" | "terms"> & Partial<Pick<DealDto, "agreedAt">>;

/** A post's best deliverable, with why, or null when nothing fits well enough to ask. */
export interface PostMatchResult<D extends MatchDeal> {
  deal: D;
  item: DealDeliverable;
  reasons: MatchReason[];
  score: number;
}

const WEIGHT: Record<MatchReason, number> = { brand_tagged: 3, promo_code: 3, hashtag: 2, disclosure: 1, date: 1, format: 1 };
/** Brand-specific signals: a match needs one, so "#ad on the right day" alone never asks. */
const SPECIFIC: readonly MatchReason[] = ["brand_tagged", "promo_code", "hashtag"];
const THRESHOLD = 3;

/**
 * The deliverable a post most likely is: on the same account, on a deal still
 * running, not live yet and without a post link. Scored on the brand tagged,
 * their code, their hashtags, #ad, the date and the format. Stories can't be
 * listed, so story deliverables never match; neither does a reel for a feed photo.
 */
export function matchPost<D extends MatchDeal>(post: RecentPost, igAccountId: string, deals: readonly D[]): PostMatchResult<D> | null {
  const caption = post.caption ?? "";
  const posted = post.postedAt ? Date.parse(post.postedAt) : NaN;
  const kind = postKind(post);
  let best: (PostMatchResult<D> & { distance: number }) | null = null;
  for (const deal of deals) {
    if (deal.igAccountId !== igAccountId || deal.stage === "cancelled") continue;
    // A post from before the deal was agreed isn't its deliverable (a day's grace for time zones).
    const agreed = deal.agreedAt ? Date.parse(deal.agreedAt) : NaN;
    if (Number.isFinite(posted) && Number.isFinite(agreed) && posted < agreed - DAY_MS) continue;
    const brief = deal.terms.brief ?? null;
    for (const item of deal.terms.deliverables) {
      if (deliverableStage(item) === "live" || item.postUrl) continue;
      const wants = deliverableKind(item);
      if (wants === "unlisted" || (wants && kind && wants !== kind)) continue;
      const reasons: MatchReason[] = [];
      if (caption && brandHandles(brief, deal.counterpartyHandle).some((handle) => hasMention(caption, handle))) reasons.push("brand_tagged");
      if (caption && brief?.promoCode && hasCode(caption, brief.promoCode)) reasons.push("promo_code");
      if (caption && campaignTags(brief).some((tag) => hasHashtag(caption, tag))) reasons.push("hashtag");
      if (!reasons.some((reason) => SPECIFIC.includes(reason))) continue;
      if (DISCLOSURE.test(caption)) reasons.push("disclosure");
      const due = item.goLiveAt ?? item.dueAt ?? null;
      const distance = due && Number.isFinite(posted) ? Math.abs(Date.parse(due) - posted) : Number.POSITIVE_INFINITY;
      if (distance <= DATE_WINDOW_DAYS * DAY_MS) reasons.push("date");
      if (wants && kind && wants === kind) reasons.push("format");
      const score = reasons.reduce((sum, reason) => sum + WEIGHT[reason], 0);
      if (score < THRESHOLD) continue;
      if (!best || score > best.score || (score === best.score && distance < best.distance)) best = { deal, item, reasons, score, distance };
    }
  }
  if (!best) return null;
  const { distance: _distance, ...result } = best;
  return result;
}

/** "Tags the brand, has their code and went up when it was due." */
export function matchReasonText(reasons: readonly MatchReason[]): string {
  const words = MATCH_REASONS.filter((reason) => reasons.includes(reason)).map((reason) => MATCH_REASON_TEXT[reason]);
  if (words.length === 0) return "";
  const sentence = words.length === 1 ? words[0]! : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
  return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`;
}
