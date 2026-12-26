/** Shown beside every Connect Gmail button: Google wants AI use disclosed in the app, before its consent screen. */
export const GMAIL_AI_NOTICE = "DealDock sends the text of your emails to OpenAI to sort them and draft replies. It isn't used to train AI.";

/** Google's screens until it verifies the app: a warning, then two permissions that start unticked. */
export const GMAIL_WARNING_HINT = "If Google says it hasn't verified the app, choose Go to DealDock (unsafe); it may be under Advanced. Then tick both Gmail boxes, which start empty.";

/**
 * How Settings adds a Gmail inbox, as the API allows it (resolveInboxOwner, connectEmailAccount):
 * a roster names the creator, everyone else connects straight away, and without Instagram
 * the workspace has room for one inbox.
 */
export function addInboxChoice(settings: { tier: string; accounts: Array<{ status: string }> }, liveInboxes: number): "choose" | "connect" | "needs_instagram" | "none" {
  const creators = settings.accounts.filter((account) => account.status !== "disconnected").length;
  if (settings.tier === "roster") return !creators ? "needs_instagram" : settings.accounts.length > 1 ? "choose" : "connect";
  return creators || !liveInboxes ? "connect" : "none";
}
