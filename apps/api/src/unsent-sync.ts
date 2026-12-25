import { asOrgId, getConnectedAccount, listRecentInboundIds, markMessageUnsent } from "@dealdock/db";
import { TokenExpiredError, ingestionDedupeKey } from "@dealdock/messaging";
import { getGraphAdapter } from "./graph";

/** How long after a message arrives the sync keeps checking it's still there. Later than this, only Meta's webhook tells. */
const LOOKBACK_MS = 2 * 60 * 60_000;
/** A message this new may not be listed yet. */
const SETTLE_MS = 60_000;
/** Conversations and missing messages read in one run: an account has 180 Graph calls an hour, shared with sending. */
const MAX_CONVERSATIONS = 2;
const MAX_LOOKUPS = 2;

/** Messages missing from the list that Instagram still has: not asked about again. */
const stillThere = new Set<string>();

/**
 * Notices messages people unsent, for as long as Meta sends no webhooks (its app isn't Live) and for any it misses
 * after. Erasing can't be undone, so a message counts as unsent only when its conversation can be read, still lists
 * other messages, no longer lists this one, and Instagram says the message itself is gone. A refused read waits for
 * the next run and never fails the DM sync; an expired token is the caller's.
 */
export async function syncUnsentMessages(account: { orgId: string; igAccountId: string }, now = Date.now()): Promise<number> {
  const orgId = asOrgId(account.orgId);
  const connected = await getConnectedAccount(orgId, account.igAccountId);
  if (!connected || connected.status !== "active" || connected.provider !== "instagram_graph") return 0;
  // A new token (a reconnect) may not open ids an earlier one brought, which would read as gone.
  const since = new Date(Math.max(now - LOOKBACK_MS, connected.tokenRefreshedAt?.getTime() ?? 0));
  const recent = await listRecentInboundIds(orgId, account.igAccountId, since);
  const conversations = new Map<string, typeof recent>();
  for (const message of recent) conversations.set(message.participantIgId, [...(conversations.get(message.participantIgId) ?? []), message]);

  const adapter = getGraphAdapter();
  let erased = 0;
  let lookups = 0;
  try {
    for (const [participantIgId, messages] of [...conversations].slice(0, MAX_CONVERSATIONS)) {
      const listed = await adapter.listedMessages(connected, participantIgId, messages.find((message) => message.conversationId)?.conversationId);
      if (!listed.messages.length) continue;
      const ids = new Set(listed.messages.map((message) => message.id));
      const oldest = Math.min(...listed.messages.map((message) => message.sentAt.getTime()));
      for (const { igMessageId, sentAt } of messages) {
        if (ids.has(igMessageId) || stillThere.has(igMessageId) || sentAt.getTime() > now - SETTLE_MS) continue;
        if (!listed.complete && sentAt.getTime() <= oldest) continue;
        if (lookups++ >= MAX_LOOKUPS) return erased;
        if (await adapter.isMessageGone(connected, igMessageId)) {
          await markMessageUnsent(orgId, { igAccountId: account.igAccountId, igMessageId, dedupeKey: ingestionDedupeKey(account.igAccountId, igMessageId) });
          erased++;
        } else {
          if (stillThere.size >= 1_000) stillThere.clear();
          stillThere.add(igMessageId);
        }
      }
    }
  } catch (error) {
    if (error instanceof TokenExpiredError) throw error;
    console.warn(`Unsend check skipped for account ${account.igAccountId}: ${error instanceof Error ? error.message : "unknown"}`);
  }
  return erased;
}
