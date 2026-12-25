import { Queue, Worker } from "bullmq";
import * as Sentry from "@sentry/node";
import { createHash } from "node:crypto";
import { QUEUES, type IngestionJob } from "@dealdock/core";
import { adoptParticipantHandles, asOrgId, getConnectedAccount, listActiveGraphAccounts, markLeakScanCompleted, markTokenExpired, updateBackfillCheckpoint, enqueueIngestionOutbox, saveRefreshedGraphToken } from "@dealdock/db";
import { MockInstagramAdapter, TokenExpiredError, ingestionContent, ingestionDedupeKey, refreshLongLivedToken, type RemoteMessage, type RemoteThread } from "@dealdock/messaging";
import { syncKeywordComments } from "./comment-sync";
import { syncUnsentMessages } from "./unsent-sync";
import { getGraphAdapter } from "./graph";
import { isUnifiedLoginEnabled } from "./feature-flags";
import { bullmqOptions } from "./queues";
import { scheduleVoiceRefreshAfterScan } from "./routes/voice";

/** A Leak Scan reads the last 30 days of history (PRD §5.1.6). */
const LEAK_SCAN_WINDOW_MS = 30 * 864e5;
/** The backfill re-reads this much before its last run, for messages stamped while it ran. */
const BACKFILL_OVERLAP_MS = 5 * 60_000;
/**
 * Meta sends no webhooks while its app is in Development mode, so this sweep is how DMs arrive then: two
 * minutes keeps them close to live. A quiet run costs one listing call of an account's 180 an hour, and one
 * more for a creator with comment keywords; new messages add a few to notice an unsent one (unsent-sync.ts).
 */
const BACKFILL_EVERY_MINUTES = 2;
/** The scan is the only read of the last 30 days (the sync looks back a day), so one slow answer from Meta mustn't end it. */
const LEAK_SCAN_ATTEMPTS = 3;

let graphQueue: Queue | undefined;
export async function scheduleLeakScan(orgId: string, igAccountId: string) {
  graphQueue ??= new Queue(QUEUES.backfill, { ...bullmqOptions() });
  const jobId = createHash("sha256").update(`leak-scan:${orgId}:${igAccountId}`).digest("hex");
  // A failed scan keeps its id for an hour, and adding that id again would be
  // ignored: remove it so this request really runs a new scan.
  const previous = await graphQueue.getJob(jobId);
  if (previous && (await previous.isFailed())) await previous.remove();
  await graphQueue.add("leak-scan", { orgId, igAccountId }, {
    jobId, attempts: LEAK_SCAN_ATTEMPTS, backoff: { type: "exponential", delay: 5_000 },
    removeOnComplete: true, removeOnFail: { age: 3600 },
  });
}

/** Runs one try of the scan. The reveal settles when a try works or the last one fails, on whatever was found, rather than staying "running". */
export async function settleLeakScan<T>(job: { attemptsMade: number; attempts: number }, scan: () => Promise<T>, settle: () => Promise<unknown>): Promise<T> {
  try {
    const result = await scan();
    await settle();
    return result;
  } catch (error) {
    if (job.attemptsMade + 1 >= job.attempts) await settle();
    throw error;
  }
}

/** API owns all Graph credentials and I/O. Only normalized data reaches workers. */
export async function scanAccountHistory(orgIdValue: string, accountId: string, since: Date, source: "live" | "leak_scan") {
  const orgId = asOrgId(orgIdValue);
  const connected = await getConnectedAccount(orgId, accountId);
  // Instagram accounts only: a Gmail token must never be sent to graph.instagram.com (email syncs in email-sync.ts).
  if (!connected || connected.status !== "active" || (connected.provider !== "instagram_graph" && connected.provider !== "mock")) return 0;
  // Unified Login tokens (no expiry) have no Instagram refresh: calling it would fail every backfill.
  if (connected.provider === "instagram_graph" && !isUnifiedLoginEnabled() && connected.tokenExpiresAt && connected.tokenRefreshedAt && Date.now() - connected.tokenRefreshedAt.getTime() >= 7 * 864e5) {
    const refreshed = await refreshLongLivedToken({}, connected.accessToken);
    await saveRefreshedGraphToken(orgId, accountId, refreshed.accessToken, refreshed.expiresIn);
    connected.accessToken = refreshed.accessToken;
  }
  const mock = connected.provider === "mock";
  const adapter = mock ? new MockInstagramAdapter() : getGraphAdapter();
  const toJob = (thread: RemoteThread, message: RemoteMessage): IngestionJob => ({
    orgId, igAccountId: accountId,
    // Webhooks identify a one-to-one conversation by the counterparty's
    // IGSID. Use that same canonical key for polled Graph history.
    igThreadId: mock ? thread.platformThreadId : thread.participantPlatformId,
    participantHandle: thread.participantHandle, participantIgId: thread.participantPlatformId,
    igMessageId: message.platformMessageId, direction: message.direction,
    // Voice notes → contentType "audio" + their expiring CDN URL (F8).
    ...ingestionContent(message), text: message.text,
    sentAt: message.sentAt.toISOString(), source, raw: message.raw,
  });
  let count = 0;
  const conversations = await adapter.listConversations(connected, since);
  // History shares the webhook's dedupe key, so its deliveries no longer
  // rename a webhook-only thread (still on the sender's IGSID): take the
  // listed username directly. Ignore-list matching relies on it.
  if (!mock) {
    await adoptParticipantHandles(orgId, accountId, conversations.map((thread) => ({ participantIgId: thread.participantPlatformId, handle: thread.participantHandle })));
  }
  for (const thread of conversations) {
    // The listing names the conversation, so reading it costs no lookup.
    const messages = await adapter.fetchMessages(connected, thread.platformThreadId, since, thread.conversationId);
    for (const message of messages) {
      // The webhook's key: a message both deliver is written and ingested once.
      await enqueueIngestionOutbox(orgId, { dedupeKey: ingestionDedupeKey(accountId, message.platformMessageId), payload: toJob(thread, message) });
      count++;
    }
  }
  await updateBackfillCheckpoint(orgId, accountId);
  return count;
}

/** Every account gets its turn: one that fails doesn't keep the rest from syncing. The first failure still fails the run, so it's seen. */
export async function eachAccount<T extends { igAccountId: string }>(accounts: readonly T[], sync: (account: T) => Promise<void>): Promise<void> {
  const failures: unknown[] = [];
  for (const account of accounts) {
    try {
      await sync(account);
    } catch (error) {
      console.error(`Graph sync failed for account ${account.igAccountId}: ${error instanceof Error ? error.message : "unknown"}`);
      failures.push(error);
    }
  }
  if (failures.length > 0) throw failures[0];
}

export function startGraphMaintenance() {
  const queue = new Queue(QUEUES.backfill, { ...bullmqOptions() });
  void queue.upsertJobScheduler("graph-backfill", { every: BACKFILL_EVERY_MINUTES * 60_000 }).catch(error => console.error("Graph scheduler registration failed", error.message));
  const worker = new Worker(QUEUES.backfill, async job => {
    if (job.name === "leak-scan") {
      const orgId = asOrgId(job.data.orgId);
      const enqueued = await settleLeakScan(
        { attemptsMade: job.attemptsMade, attempts: job.opts.attempts ?? 1 },
        () => scanAccountHistory(orgId, job.data.igAccountId, new Date(Date.now() - LEAK_SCAN_WINDOW_MS), "leak_scan"),
        () => markLeakScanCompleted(orgId, job.data.igAccountId),
      );
      // The scanned history (their own replies included) lands through ingestion; re-read the voice once it settles.
      if (enqueued > 0) await scheduleVoiceRefreshAfterScan(orgId, job.data.igAccountId);
      return { enqueued };
    }
    // A cron monitor: Sentry alerts when the backfill safety net fails or stops running.
    return Sentry.withMonitor("graph-backfill", async () => {
      const accounts = await listActiveGraphAccounts();
      await eachAccount(accounts, async (account) => {
        try {
          await scanAccountHistory(account.orgId, account.igAccountId, new Date((account.lastBackfillAt?.getTime() ?? Date.now() - 864e5) - BACKFILL_OVERLAP_MS), "live");
          await syncKeywordComments(account);
          await syncUnsentMessages(account);
        } catch (error) {
          if (error instanceof TokenExpiredError) await markTokenExpired(asOrgId(account.orgId), account.igAccountId);
          else throw error;
        }
      });
      return { accounts: accounts.length };
    }, { schedule: { type: "interval", value: BACKFILL_EVERY_MINUTES, unit: "minute" }, checkinMargin: 10, maxRuntime: 30 });
  }, { ...bullmqOptions(), concurrency: 1 });
  worker.on("failed", (job, error) => console.error(`Graph maintenance ${job?.id} failed: ${error.message}`));
  return { async close() { await worker.close(); await queue.close(); await graphQueue?.close(); graphQueue = undefined; } };
}
