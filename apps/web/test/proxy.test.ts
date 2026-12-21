import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest, type NextFetchEvent } from "next/server";

// clerkMiddleware runs our handler with a fake auth, or answers with Clerk's own response (a handshake redirect) when a test sets one.
const clerk = vi.hoisted(() => ({ options: undefined as unknown, auth: undefined as unknown, response: undefined as Response | undefined }));
vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware: (handler: (auth: unknown, req: NextRequest) => Promise<Response | undefined>, options: unknown) => {
    clerk.options = options;
    return async (req: NextRequest) => clerk.response ?? handler(clerk.auth, req);
  },
  createRouteMatcher: (patterns: string[]) => (req: NextRequest) => patterns.some((p) => new RegExp(`^${p}$`).test(req.nextUrl.pathname)),
}));

type Proxy = (req: NextRequest, event: NextFetchEvent) => Promise<Response | undefined>;
const fakeAuth = (userId: string | null) => Object.assign(async () => ({ userId }), { protect: vi.fn(async () => {}) });
const run = async (auth: ReturnType<typeof fakeAuth>, path: string) => {
  clerk.auth = auth;
  return ((await import("../src/proxy")).default as unknown as Proxy)(new NextRequest(`https://app.dealdock.io${path}`), {} as NextFetchEvent);
};

afterEach(() => {
  clerk.response = undefined;
  vi.restoreAllMocks();
});

describe("proxy (Paddle domain review)", () => {
  it("sends Clerk's redirects to our own sign-in and sign-up pages, not accounts.dealdock.io", async () => {
    await import("../src/proxy");
    expect(clerk.options).toEqual({ signInUrl: "/sign-in", signUpUrl: "/sign-up" });
  });

  it("signed out at the root: the public front page at / itself (a 200, no redirect), for any client", async () => {
    const res = await run(fakeAuth(null), "/");
    expect(res?.status).toBe(200);
    expect(res?.headers.get("location")).toBeNull();
    expect(res?.headers.get("x-middleware-rewrite")).toBe("https://app.dealdock.io/welcome");
  });

  it("signed in at the root, and every other private page, still go through Clerk's protect; public pages skip it", async () => {
    for (const [userId, path] of [["user_1", "/"], [null, "/inbox"]] as const) {
      const auth = fakeAuth(userId);
      expect(await run(auth, path)).toBeUndefined();
      expect(auth.protect, path).toHaveBeenCalled();
    }
    for (const path of ["/pay", "/welcome"]) {
      const auth = fakeAuth(null);
      expect(await run(auth, path)).toBeUndefined();
      expect(auth.protect, path).not.toHaveBeenCalled();
    }
  });
});

describe("proxy (Clerk redirect diagnostics)", () => {
  it("logs Clerk's auth status, reason and the path of a redirect, and nothing else", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    clerk.response = new Response(null, {
      status: 307,
      headers: {
        location: "https://clerk.dealdock.io/v1/client/handshake?redirect_url=x&__clerk_session=secret-session-token",
        "x-clerk-auth-status": "handshake",
        "x-clerk-auth-reason": "session-token-expired-refresh-non-eligible-no-refresh-cookie",
        "x-clerk-auth-message": "JWT is expired",
      },
    });
    const res = await run(fakeAuth(null), "/rates/secret-link-token?connected=handle");
    expect(res?.status).toBe(307);
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      "clerk auth redirect status=handshake reason=session-token-expired-refresh-non-eligible-no-refresh-cookie path=/rates/:token",
    );
  });

  it("doesn't log a response that isn't a redirect", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    clerk.response = new Response(null, { headers: { "x-clerk-auth-status": "signed-in" } });
    await run(fakeAuth("user_1"), "/inbox");
    expect(warn).not.toHaveBeenCalled();
  });
});
