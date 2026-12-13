import { claimPostScan, getConnectedAccount, listPostScanAccounts, recordRecentPosts, type OrgId } from "@dealdock/db";
import { MockInstagramAdapter, RateBudgetExceededError, TokenExpiredError, type MessagingProvider } from "@dealdock/messaging";
import { getGraphAdapter } from "./graph";

const mockAdapter = new MockInstagramAdapter();

/**
 * Post detection (flag postDetection): read each of the org's Instagram
 * accounts' recent posts (at most once every 30 minutes per account) and
 * match them to deliverables. API process only: the worker never holds Meta
 * credentials. An account that can't be read now is skipped, never an error.
 */
export async function scanRecentPosts(orgId: OrgId, log: { warn: (detail: object, message: string) => void }, now = new Date()): Promise<{ read: number; found: number }> {
  let read = 0;
  let found = 0;
  for (const igAccountId of await listPostScanAccounts(orgId, now)) {
    const connected = await getConnectedAccount(orgId, igAccountId);
    const provider: MessagingProvider | null = connected?.provider === "mock" ? mockAdapter : connected?.provider === "instagram_graph" ? getGraphAdapter() : null;
    if (!connected || connected.status !== "active" || !provider?.listRecentPosts) continue;
    if (!(await claimPostScan(orgId, igAccountId, now))) continue;
    try {
      const posts = await provider.listRecentPosts(connected);
      read += 1;
      found += await recordRecentPosts(orgId, igAccountId, posts);
    } catch (error) {
      if (error instanceof TokenExpiredError || error instanceof RateBudgetExceededError) continue;
      log.warn({ err: error instanceof Error ? error.name : "unknown" }, "post_scan_failed");
    }
  }
  return { read, found };
}
