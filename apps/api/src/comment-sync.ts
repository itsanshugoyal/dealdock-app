import { COMMENT_REPLY_WINDOW_MS, matchCommentKeyword } from "@dealdock/core";
import { asOrgId, COMMENT_LEAD_OUTBOX_KIND, enqueueIngestionOutbox, getConnectedAccount, type IngestionOutboxInput } from "@dealdock/db";
import { MockInstagramAdapter, TokenExpiredError, type InboundComment } from "@dealdock/messaging";
import { isCommentLeadsEnabled } from "./feature-flags";
import { getGraphAdapter } from "./graph";

/** How far back a read looks: far enough to ride out failed reads, near enough that a new keyword doesn't answer last week's comments. */
const LOOKBACK_MS = 24 * 60 * 60_000;

export interface CommentAccount {
  orgId: string;
  igAccountId: string;
  igUserId: string;
  handle: string;
  commentKeywords: string[];
}

/**
 * The outbox event for a keyword comment: a comment by someone other than the
 * creator that uses one of their keywords. Null for any other comment, before
 * anything about it is stored. The webhook and the sync share it (and its
 * dedupe key), so a comment both bring is one lead.
 */
export function commentLeadEvent(account: CommentAccount, comment: InboundComment): IngestionOutboxInput | null {
  if (comment.commenterId === account.igUserId || comment.commenterHandle.toLowerCase() === account.handle.toLowerCase()) return null;
  const keyword = matchCommentKeyword(comment.text, account.commentKeywords);
  if (!keyword) return null;
  return {
    orgId: asOrgId(account.orgId),
    kind: COMMENT_LEAD_OUTBOX_KIND,
    dedupeKey: `instagram:comment:${account.igAccountId}:${comment.commentId}`,
    payload: {
      igAccountId: account.igAccountId,
      commentId: comment.commentId,
      mediaId: comment.mediaId,
      commenterIgId: comment.commenterId,
      commenterHandle: comment.commenterHandle,
      text: comment.text,
      keyword,
      commentedAt: comment.commentedAt.toISOString(),
    },
  };
}

/** A day back, or back to the last sync after a longer outage; never past the 7 days Instagram allows a reply. */
export function commentsSince(lastSyncAt: Date | null, now: number): Date {
  return new Date(Math.max(Math.min(lastSyncAt?.getTime() ?? now, now - LOOKBACK_MS), now - COMMENT_REPLY_WINDOW_MS));
}

/**
 * Reads new keyword comments from the creator's recent posts, for as long as
 * Meta sends no comment webhooks (it needs Advanced Access and a Live app) and
 * for any it misses after. One Graph read, only for a creator with keywords.
 * A refused read (the permission isn't granted, the budget is spent) waits for
 * the next run and never fails the DM sync; an expired token is the caller's.
 */
export async function syncKeywordComments(account: CommentAccount & { lastBackfillAt: Date | null }, now = Date.now()): Promise<number> {
  if (!isCommentLeadsEnabled() || !account.commentKeywords.length) return 0;
  const orgId = asOrgId(account.orgId);
  const connected = await getConnectedAccount(orgId, account.igAccountId);
  if (!connected || connected.status !== "active" || (connected.provider !== "instagram_graph" && connected.provider !== "mock")) return 0;
  let comments: InboundComment[];
  try {
    comments = await (connected.provider === "mock" ? new MockInstagramAdapter() : getGraphAdapter()).listRecentComments(connected);
  } catch (error) {
    if (error instanceof TokenExpiredError) throw error;
    console.warn(`Comment sync skipped for account ${account.igAccountId}: ${error instanceof Error ? error.message : "unknown"}`);
    return 0;
  }
  const since = commentsSince(account.lastBackfillAt, now);
  let queued = 0;
  for (const comment of comments) {
    if (comment.commentedAt < since) continue;
    const event = commentLeadEvent(account, comment);
    if (!event) continue;
    const { orgId: _orgId, ...input } = event;
    await enqueueIngestionOutbox(orgId, input);
    queued++;
  }
  return queued;
}
