import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The dev badge sat on the account menu at the sidebar's foot; compile and runtime errors still show without it.
  devIndicators: false,
  transpilePackages: ["@dealdock/core"],
  // The product app is never indexed: the header also covers non-HTML responses the meta tag can't. No nofollow: the
  // public front page's policy and pricing links stay followable for Paddle's domain review.
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] }];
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
