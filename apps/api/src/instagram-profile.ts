import { summarizeInstagramProfile, type InstagramProfile } from "@dealdock/core";
import { getConnectedAccount, saveInstagramProfile, type OrgId } from "@dealdock/db";
import { MockInstagramAdapter, RateBudgetExceededError, TokenExpiredError, type MessagingProvider } from "@dealdock/messaging";
import { getGraphAdapter } from "./graph";

const mockAdapter = new MockInstagramAdapter();

export type ProfileSyncResult =
  | { ok: true; profile: InstagramProfile }
  | { ok: false; status: 404 | 409 | 429 | 502; error: "profile_unavailable" | "instagram_reconnect_required" | "instagram_busy" | "profile_not_found" };

/**
 * Instagram profile sync (flag instagramProfileSync): reads a creator
 * account's own profile and recent posts' counts with its token and stores
 * the summary. API process only: the worker never holds Meta credentials.
 */
export async function syncInstagramProfile(orgId: OrgId, igAccountId: string, log: { warn: (detail: object, message: string) => void }): Promise<ProfileSyncResult> {
  const connected = await getConnectedAccount(orgId, igAccountId);
  const provider: MessagingProvider | null = connected?.provider === "mock" ? mockAdapter : connected?.provider === "instagram_graph" ? getGraphAdapter() : null;
  if (!connected || !provider?.getAccountProfile) return { ok: false, status: 409, error: "profile_unavailable" };
  if (connected.status !== "active") return { ok: false, status: 409, error: "instagram_reconnect_required" };
  let raw;
  try {
    raw = await provider.getAccountProfile(connected);
  } catch (error) {
    if (error instanceof TokenExpiredError) return { ok: false, status: 409, error: "instagram_reconnect_required" };
    if (error instanceof RateBudgetExceededError) return { ok: false, status: 429, error: "instagram_busy" };
    log.warn({ err: error instanceof Error ? error.name : "unknown" }, "instagram_profile_failed");
    return { ok: false, status: 502, error: "profile_unavailable" };
  }
  if (!raw) return { ok: false, status: 404, error: "profile_not_found" };
  const profile = summarizeInstagramProfile(raw, new Date());
  await saveInstagramProfile(orgId, igAccountId, profile);
  return { ok: true, profile };
}
