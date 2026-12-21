import * as Sentry from "@sentry/nextjs";
import { startBrowserMonitoring } from "./lib/monitoring";

// Runs before the app is interactive (Next.js instrumentation-client convention).
try {
  startBrowserMonitoring();
} catch (error) {
  // Monitoring must never stop the app from loading.
  console.error("monitoring failed to start", error);
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
