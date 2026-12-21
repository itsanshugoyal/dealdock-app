import { afterEach, describe, expect, it, vi } from "vitest";

/** A browser with these keys set (Settings → Previews writes them), enough of one for the demo store. */
function browser(local: Record<string, string>) {
  const store = (data: Map<string, string>) => ({ getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value), removeItem: (key: string) => void data.delete(key) });
  const localStorage = store(new Map(Object.entries(local)));
  const session = new Map<string, string>();
  vi.stubGlobal("window", { localStorage });
  vi.stubGlobal("sessionStorage", store(session));
  return { localStorage, session };
}
async function demo() {
  vi.resetModules();
  const { demoStore } = await import("../src/lib/demo-store");
  await demoStore.init();
  return demoStore;
}
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe("the demo's new account", () => {
  it("opens with nothing connected, earned or found", async () => {
    browser({ "dealdock-demo-start": "new", "dealdock-demo-previews": JSON.stringify({ creatorPages: true, brandPage: true, postDetection: true, paymentDetection: true, creatorKnowledge: true, instagramProfileSync: true }) });
    const store = await demo();
    await Promise.all([store.loadDeals({ status: "all" }), store.loadOffers(), store.loadEmailAccounts(), store.loadPaymentHints(), store.loadPostSuggestions(), store.loadSettings(), store.loadKnowledge(), store.loadInsights(6), store.loadCreators()]);
    const snap = store.getSnapshot();
    expect(snap.threads).toEqual([]);
    expect(snap.ledger).toEqual([]);
    expect(snap.deals.data).toEqual([]);
    expect(snap.offers.data).toEqual([]);
    expect(snap.emailAccounts.data?.accounts).toEqual([]);
    expect(snap.paymentHints.data).toEqual([]);
    expect(snap.postSuggestions.data).toEqual([]);
    expect(snap.settings.data).toMatchObject({ accounts: [], monthlyGoalMinor: null });
    expect(snap.dashboard).toMatchObject({ mtdRecoveredMinor: 0, mtdDealCount: 0 });
    expect(snap.insights.data).toMatchObject({ goal: { monthlyGoalMinor: null }, speed: { medianFirstReplyMinutes: null, sampleSize: 0 }, voice: { voiceMatchPct: null, sentThisWeek: 0 } });
    // Nothing about a creator who isn't there yet.
    expect(snap.knowledge.data?.instagram ?? null).toBeNull();
    expect(snap.knowledge.data?.knowledge.you.niche ?? null).toBeNull();
    // As the API: a voice needs a connected account.
    await store.loadVoice().catch(() => null);
    expect(store.getSnapshot().voice).toMatchObject({ status: "error", errorStatus: 409 });
  });

  it("connecting Instagram brings their DMs, without drafts until they allow Docky to write", async () => {
    browser({ "dealdock-demo-start": "new" });
    const store = await demo();
    expect((await store.connectInstagram()).authorizeUrl).toContain("/onboarding?step=connect&connected=diya.moves");
    await store.loadSettings();
    let snap = store.getSnapshot();
    expect(snap.settings.data?.accounts).toMatchObject([{ handle: "diya.moves", status: "active" }]);
    expect(snap.threads.length).toBeGreaterThan(5);
    expect(snap.threads.every((thread) => (thread.channel ?? "instagram") === "instagram" && !thread.draftReady)).toBe(true);
    await store.setVoiceConsent(snap.settings.data!.accounts[0]!.id, true);
    snap = store.getSnapshot();
    expect(snap.threads.some((thread) => thread.draftReady)).toBe(true);
    // Connecting again adds nobody twice.
    await store.connectInstagram();
    expect(store.getSnapshot().settings.data?.accounts).toHaveLength(1);
  });

  it("keeps the busy month and the new account apart", async () => {
    const { localStorage, session } = browser({});
    const store = await demo();
    const busy = store.getSnapshot().threads.length;
    expect(busy).toBeGreaterThan(10);
    localStorage.setItem("dealdock-demo-start", "new");
    await store.refresh();
    expect(store.getSnapshot().threads).toEqual([]);
    localStorage.setItem("dealdock-demo-start", "busy");
    await store.refresh();
    expect(store.getSnapshot().threads).toHaveLength(busy);
    expect([...session.keys()].sort()).toEqual(["dealdock-demo-new-v1", "dealdock-demo-v2"]);
  });
});
