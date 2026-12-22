import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The dev badge sat on the account menu at the sidebar's foot; compile and runtime errors still show without it.
  devIndicators: false,
  transpilePackages: ["@dealdock/core"],
  // The product app is never indexed: the header also covers non-HTML responses the meta tag can't. No nofollow: the
  // public front page's policy and pricing links stay followable for Paddle's domain review.
  // No other site may show the app inside a frame, so a hidden frame can't trick a click on Approve & Send (clickjacking).
  // The app frames nothing of its own; X-Frame-Options covers browsers that ignore frame-ancestors.
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Robots-Tag", value: "noindex" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      ],
    }];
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
