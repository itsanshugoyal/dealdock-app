import { afterEach, describe, expect, it, vi } from "vitest";
import { featureFlags } from "@dealdock/core";
import { connectedCreator, currencyForTimeZone, flowSteps, pilotInviteHelp, progressIndex, friendlyConnectError, nextStep, progressSteps, shouldRedirectToSetup, stepFromQuery, type FlowContext, type Step } from "../src/lib/onboarding-flow";
import { demoStore } from "../src/lib/demo-store";
import { ApiStore } from "../src/lib/api-store";

/** Every step from welcome to the end, following nextStep. */
const walk = (context: FlowContext) => {
  const seen: Step[] = ["welcome"];
  for (let step: Step = "welcome"; nextStep(step, context) !== step;) seen.push((step = nextStep(step, context)));
  return seen;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("onboarding steps", () => {
  it("with Instagram or Gmail connected: prices, voice, then the scan ends on the reveal", () => {
    const context = { connected: true };
    expect(walk(context)).toEqual(["welcome", "connect", "business", "voice", "scan", "reveal"]);
    expect(progressSteps(context).map((item) => item.label)).toEqual(["Connect", "Business", "Voice", "Scan"]);
    expect(progressIndex("welcome", context)).toBe(-1);
  });

  it("connecting later skips voice and the scan, and ends on You're in", () => {
    const context = { connected: false };
    expect(walk(context)).toEqual(["welcome", "connect", "business", "done"]);
    expect(progressSteps(context).map((item) => item.label)).toEqual(["Connect", "Business"]);
    expect(progressIndex("done", context)).toBe(-1);
    expect(nextStep("connect", context)).toBe("business");
  });

  it("Instagram's and Google's returns, and old links, land on a step that exists", () => {
    expect(stepFromQuery(null, true)).toBe("connect");
    expect(stepFromQuery(null, false)).toBe("welcome");
    expect(stepFromQuery("nonsense", false)).toBe("welcome");
    // Google returns to ?step=email; the region step now lives on the welcome screen.
    expect(stepFromQuery("email", false)).toBe("connect");
    expect(stepFromQuery("region", false)).toBe("welcome");
    expect(stepFromQuery("done", false)).toBe("done");
    expect(flowSteps({ connected: true })).not.toContain("email");
  });
});

describe("the account the connect step shows as connected", () => {
  const account = (id: string, status: "active" | "disconnected" | "token_expired", over: { platform?: "instagram" | "email"; ownerAccountId?: string | null } = {}) => ({ id, status, platform: "instagram" as const, ownerAccountId: null, ...over });
  it("is the one in use, and none when every account was disconnected", () => {
    expect(connectedCreator([account("old", "disconnected"), account("new", "active")])?.id).toBe("new");
    expect(connectedCreator([account("expired", "token_expired")])?.id).toBe("expired");
    expect(connectedCreator([account("old", "disconnected"), account("mail", "active", { platform: "email" })])).toBeNull();
  });
});

describe("pilot Instagram guidance (instagramOpenAccess)", () => {
  it("off: one sentence with the address and where to accept the invite", () => {
    const help = pilotInviteHelp(false)!;
    expect(help).toContain("hello@dealdock.io");
    expect(help).toContain("Tester invites");
  });

  it("on: no tester content at all", () => {
    expect(pilotInviteHelp(true)).toBeNull();
  });

  it("is off by default in demo mode and comes from GET /dashboard otherwise", async () => {
    expect(demoStore.getSnapshot().features.instagramOpenAccess).toBe(false);
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.test");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const { pathname } = new URL(url);
      if (pathname === "/dashboard") return Response.json({ org: { currencyCode: "INR", locale: "en-IN" }, mtdRecoveredMinor: 0, biggestMinor: 0, avgMinor: 0, mtdDealCount: 0, features: { ...featureFlags({}), instagramOpenAccess: true } });
      if (pathname === "/onboarding") return Response.json({ complete: true });
      return Response.json({ rows: [], entries: [] });
    }));
    const store = new ApiStore();
    store.authenticate("actor", async () => "actor");
    await vi.waitFor(() => expect(store.getSnapshot().state).toBe("ready"));
    expect(store.getSnapshot().features.instagramOpenAccess).toBe(true);
  });
});

describe("Instagram connection errors", () => {
  it("explain an unconfigured Meta app and an empty share, and keep the existing cases", () => {
    expect(friendlyConnectError("meta_app_not_configured")).toBe("Instagram connections open soon. You can finish setup and connect later.");
    expect(friendlyConnectError("no_instagram_account")).toBe("No Instagram account was shared. Reconnect and choose your professional account.");
    expect(friendlyConnectError("ig_account_limit")).toMatch(/plan.s Instagram accounts are all connected/);
    expect(friendlyConnectError("invalid_state_or_code")).toBe("That connection link expired. Start again here.");
    expect(friendlyConnectError("personal_account")).toMatch(/personal account/);
    expect(friendlyConnectError("access_denied")).toMatch(/didn't give access/);
    expect(friendlyConnectError("instagram_connection_failed")).toBe("Instagram didn't finish connecting. Try again.");
  });

  it("say what to do when the account is in another workspace, a subscription fails or the workspace is gone", () => {
    expect(friendlyConnectError("account_connected_to_other_org")).toBe("This Instagram account is connected to another DealDock workspace. Disconnect it there in Settings → Instagram, then connect it here.");
    expect(friendlyConnectError("instagram_subscribe_failed")).toMatch(/receive this account's messages/);
    expect(friendlyConnectError("org_not_found")).toMatch(/workspace couldn't be found/);
  });

  it("give every code the callback can send its own sentence; only an unknown failure stays generic", () => {
    const generic = friendlyConnectError("instagram_connection_failed");
    const codes = ["meta_app_not_configured", "oauth_denied", "invalid_state_or_code", "org_not_found", "no_instagram_account", "personal_account", "ig_account_limit", "account_connected_to_other_org", "instagram_subscribe_failed"];
    for (const code of codes) expect(friendlyConnectError(code), code).not.toBe(generic);
  });
});

describe("new users go to onboarding", () => {
  it("redirects only a signed-in person with no workspace, outside onboarding, sign-in and Settings", () => {
    expect(shouldRedirectToSetup({ demo: false, setupNeeded: true, pathname: "/" })).toBe(true);
    expect(shouldRedirectToSetup({ demo: false, setupNeeded: true, pathname: "/inbox" })).toBe(true);
    expect(shouldRedirectToSetup({ demo: false, setupNeeded: false, pathname: "/" })).toBe(false);
    expect(shouldRedirectToSetup({ demo: true, setupNeeded: true, pathname: "/" })).toBe(false);
    for (const pathname of ["/onboarding", "/sign-in", "/sign-in/sso-callback", "/sign-up", "/settings"]) {
      expect(shouldRedirectToSetup({ demo: false, setupNeeded: true, pathname }), pathname).toBe(false);
    }
  });
});

describe("Gmail from onboarding", () => {
  it("the demo consent screen returns to Connect, still naming the Instagram account it joined; Settings keeps its own return", async () => {
    expect((await demoStore.connectEmail("ig-demo-rohan", "onboarding")).authorizeUrl).toMatch(/^\/onboarding\?step=connect&email=connected&connected=[^&]+$/);
    // Gmail first: nothing says Instagram is connected.
    expect(await demoStore.connectEmail(undefined, "onboarding")).toEqual({ authorizeUrl: "/onboarding?step=connect&email=connected" });
    expect(await demoStore.connectEmail("ig-demo-rohan")).toEqual({ authorizeUrl: "/settings?email=connected#email" });
  });
});

describe("currency guessed from the time zone", () => {
  it("picks the currency people there are usually paid in, rupees otherwise", () => {
    expect(currencyForTimeZone("Asia/Kolkata")).toBe("INR");
    expect(currencyForTimeZone("Asia/Calcutta")).toBe("INR");
    expect(currencyForTimeZone("America/New_York")).toBe("USD");
    expect(currencyForTimeZone("Europe/London")).toBe("GBP");
    expect(currencyForTimeZone("Europe/Berlin")).toBe("EUR");
    expect(currencyForTimeZone("Asia/Dubai")).toBe("AED");
    expect(currencyForTimeZone("Australia/Sydney")).toBe("USD");
    expect(currencyForTimeZone("")).toBe("INR");
  });
});
