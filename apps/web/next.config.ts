import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The dev badge sat on the account menu at the sidebar's foot; compile and runtime errors still show without it.
  devIndicators: false,
  transpilePackages: ["@dealdock/core"],
};

export default nextConfig;
