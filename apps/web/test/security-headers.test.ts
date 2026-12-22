import { describe, expect, it, vi } from "vitest";

// The real wrapper only adds Sentry's build steps; the headers are the app's own.
vi.mock("@sentry/nextjs/config", () => ({ withSentryConfig: (config: unknown) => config }));

describe("response headers on every page", () => {
  it("keep the app out of other sites' frames and out of search results", async () => {
    const config = (await import("../next.config")).default;
    const rules = await config.headers!();
    const all = rules.find((rule) => rule.source === "/:path*");
    expect(all?.headers).toEqual(expect.arrayContaining([
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      { key: "X-Robots-Tag", value: "noindex" },
    ]));
  });
});
