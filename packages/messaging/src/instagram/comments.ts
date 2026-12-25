/**
 * Instagram `comments` webhooks (Instagram API with Instagram Login). Meta's
 * Instagram Login example puts `field`/`value` directly on each entry; its
 * Facebook Login examples nest them in `entry[].changes[]`. Both are read.
 * `entry.id` is the creator's account. Mentions arrive under `comments` too,
 * and nothing documented tells them apart, so they are read like any comment
 * (to confirm on a live account).
 *
 * Meta sends these webhooks only to a Live app with Advanced Access, so the
 * two-minute sync also reads comments from the creator's recent posts
 * (parseMediaComments), in the same shape.
 */

/** One comment by someone else, with text, on the creator's media. */
export interface InboundComment {
  /** The creator's Instagram account id (entry.id). */
  accountPlatformUserId: string;
  commentId: string;
  mediaId: string;
  /** "FEED", "REELS", "AD"…; null when Meta leaves it out. */
  mediaProductType: string | null;
  commenterId: string;
  /** Their username; their id when Meta leaves it out. */
  commenterHandle: string;
  text: string;
  /** The comment's own time when read from a post; for a webhook, when Meta sent it (the closest time it gives). */
  commentedAt: Date;
}

/** Instagram's caption and comment limit. */
const MAX_TEXT = 2_200;
const id = (value: unknown) => (typeof value === "string" && /^[\w:.-]{1,128}$/.test(value) ? value : null);

/** Meta's entry.time: seconds in its Graph webhooks, milliseconds in some; anything missing, unparseable or ahead of now reads as now. */
function sentAt(time: unknown, now: number): Date {
  if (typeof time !== "number" || !Number.isFinite(time) || time <= 0) return new Date(now);
  const ms = time < 1e12 ? time * 1000 : time;
  return new Date(Math.min(ms, now));
}

interface CommentValue {
  id?: unknown;
  /** Unified Login (Facebook Login for Business format) names the comment comment_id. */
  comment_id?: unknown;
  text?: unknown;
  from?: { id?: unknown; username?: unknown };
  media?: { id?: unknown; media_product_type?: unknown };
}
interface CommentChange {
  field?: unknown;
  value?: CommentValue;
}

/** Null for a comment that can't become a lead: no text (a sticker, a GIF) can't name a keyword, and the creator's own never count. */
function toComment(account: string, value: CommentValue, commentedAt: Date): InboundComment | null {
  const commentId = id(value.id ?? value.comment_id);
  const commenterId = id(value.from?.id);
  const mediaId = id(value.media?.id);
  const text = typeof value.text === "string" ? value.text.trim() : "";
  if (!commentId || !commenterId || !mediaId || !text || commenterId === account) return null;
  const username = typeof value.from?.username === "string" ? value.from.username.trim().replace(/^@/, "") : "";
  const product = value.media?.media_product_type;
  return {
    accountPlatformUserId: account,
    commentId,
    mediaId,
    mediaProductType: typeof product === "string" && product.length <= 40 ? product : null,
    commenterId,
    commenterHandle: /^[\w.]{1,64}$/.test(username) ? username : commenterId,
    text: text.slice(0, MAX_TEXT),
    commentedAt,
  };
}

export function parseCommentWebhook(payload: unknown, now: number = Date.now()): InboundComment[] {
  const body = payload as { object?: unknown; entry?: unknown };
  if (body?.object !== "instagram" || !Array.isArray(body.entry)) return [];
  const comments: InboundComment[] = [];
  for (const entry of body.entry as Array<CommentChange & { id?: unknown; time?: unknown; changes?: unknown }>) {
    const account = id(entry?.id);
    if (!account) continue;
    const changes: CommentChange[] = Array.isArray(entry.changes) ? entry.changes : [entry];
    for (const change of changes) {
      if (change?.field !== "comments" || !change.value) continue;
      const comment = toComment(account, change.value, sentAt(entry.time, now));
      if (comment) comments.push(comment);
    }
  }
  return comments;
}

/** The Graph fields parseMediaComments reads: each post's newest comments (50 is Meta's most per read), all in one call. */
export const MEDIA_COMMENT_FIELDS = "id,media_product_type,comments.limit(50){id,text,timestamp,from}";

/** The comments nested in a `/media?fields=…` answer. One without a real time is left out: its 7 days can't be counted. */
export function parseMediaComments(account: string, media: unknown, now: number = Date.now()): InboundComment[] {
  if (!Array.isArray(media)) return [];
  return media.flatMap((post: { id?: unknown; media_product_type?: unknown; comments?: { data?: unknown } } | null) => {
    const rows = post?.comments?.data;
    if (!Array.isArray(rows)) return [];
    return rows.flatMap((row: (CommentValue & { timestamp?: unknown }) | null): InboundComment[] => {
      const at = typeof row?.timestamp === "string" ? Date.parse(row.timestamp) : NaN;
      if (!row || !Number.isFinite(at)) return [];
      const comment = toComment(account, { ...row, media: { id: post!.id, media_product_type: post!.media_product_type } }, new Date(Math.min(at, now)));
      return comment ? [comment] : [];
    });
  });
}
