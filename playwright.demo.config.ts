import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Demo UI checks use fictional data and do not seed or exercise the real API gate.
export default defineConfig(base, {
  globalSetup: undefined,
  // The demo runs on a dev server that compiles each page on its first visit, which can outlast 10 seconds in CI.
  expect: { timeout: 20_000 },
  testMatch: ["**/demo-ux.spec.ts", "**/visual-polish.spec.ts", "**/deals.spec.ts", "**/email-and-safety.spec.ts", "**/invoices.spec.ts", "**/renewals-and-pipeline.spec.ts", "**/comment-leads.spec.ts", "**/rates-rights-proof.spec.ts", "**/redesign-v2.spec.ts", "**/instagram-profile.spec.ts", "**/brand-review.spec.ts", "**/detection.spec.ts", "**/desk-and-reports.spec.ts", "**/frame.spec.ts", "**/palette-actions.spec.ts", "**/inbox.spec.ts", "**/today-redesign.spec.ts", "**/creators.spec.ts", "**/studio-workbench.spec.ts", "**/docky-page.spec.ts", "**/default-world.spec.ts"],
});
