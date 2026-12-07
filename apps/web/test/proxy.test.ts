import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// clerkMiddleware returns our handler (with the options it got), so the test drives it with a fake auth.
vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware: (handler: object, options: unknown) => Object.assign(handler, { options }),
  createRouteMatcher: (patterns: string[]) => (req: NextRequest) => patterns.some((p) => new RegExp(`^${p}$`).test(req.nextUrl.pathname)),
}));

type Handler = (auth: unknown, req: NextRequest) => Promise<Response | undefined>;
const fakeAuth = (userId: string | null) => Object.assign(async () => ({ userId }), { protect: vi.fn(async () => {}) });
const run = async (auth: ReturnType<typeof fakeAuth>, path: string) => ((await import("../src/proxy")).default as unknown as Handler)(auth, new NextRequest(`https://app.dealdock.io${path}`));

describe("proxy (Paddle domain review)", () => {
  it("sends Clerk's redirects to our own sign-in and sign-up pages, not accounts.dealdock.io", async () => {
    expect(((await import("../src/proxy")).default as unknown as { options: unknown }).options).toEqual({ signInUrl: "/sign-in", signUpUrl: "/sign-up" });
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
