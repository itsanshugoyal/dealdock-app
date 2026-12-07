import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@dealdock/core"],
  // The product app is never indexed: the header also covers non-HTML responses the meta tag can't.
  async headers() {
    return [
      { source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      // The public front page's policy and pricing links stay followable for Paddle's domain review.
      { source: "/welcome", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
    ];
  },
};

// Source maps go to Sentry (readable stack traces) and are never served; without SENTRY_AUTH_TOKEN the upload is skipped.
export default withSentryConfig(nextConfig, {
  org: "delta-3o",
  project: "dealdock-web",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  widenClientFileUpload: true,
  sourcemaps: { deleteSourcemapsAfterUpload: true },
});
