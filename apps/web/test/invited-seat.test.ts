import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiStore } from "../src/lib/api-store";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** An API that knows this person only once their invitation is claimed (or never, when `invited` is false). */
function serve(invited: boolean) {
  let seated = false;
  const calls: string[] = [];
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.test");
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit = {}) => {
    const { pathname } = new URL(url);
    calls.push(`${init.method ?? "GET"} ${pathname}`);
    if (pathname === "/seats/activate") {
      seated = invited;
      return invited ? Response.json({ activated: true }) : Response.json({ error: "matching_invitation_not_found" }, { status: 404 });
    }
    if (!seated) return Response.json({ error: "no_seat_in_org" }, { status: 403 });
    if (pathname === "/dashboard") return Response.json({ org: { currencyCode: "INR", locale: "en-IN", name: "Studio" }, mtdRecoveredMinor: 0, biggestMinor: 0, avgMinor: 0, mtdDealCount: 0 });
    if (pathname === "/ledger") return Response.json({ entries: [], months: [], selectedMonth: "2026-12", timezone: "Asia/Kolkata" });
    return Response.json({ rows: [] });
  }));
  return calls;
}
const activations = (calls: string[]) => calls.filter((call) => call === "POST /seats/activate").length;

describe("someone's first visit", () => {
  it("claims the seat they were invited to, once, and opens the workspace", async () => {
    const calls = serve(true);
    const store = new ApiStore();
    store.authenticate("asha:org_1", async () => "token");
    await vi.waitFor(() => expect(store.getSnapshot().state).toBe("ready"));
    expect(activations(calls)).toBe(1);
  });

  it("goes on to set up a workspace when nobody invited them, without asking again and again", async () => {
    const calls = serve(false);
    const store = new ApiStore();
    store.authenticate("owner:org_2", async () => "token");
    await vi.waitFor(() => expect(store.getSnapshot().state).toBe("error"));
    await store.refresh();
    expect(store.getSnapshot().error).toContain("Your workspace needs setup");
    expect(activations(calls)).toBe(1);
  });
});
