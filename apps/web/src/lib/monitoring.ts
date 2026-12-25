import * as Sentry from "@sentry/nextjs";
import posthog from "posthog-js";
import { MONITORING_DATA_COLLECTION, redactSecretPaths, redactSecretsDeep, scrubBreadcrumb, scrubEvent, scrubSpan } from "@dealdock/core";

/**
 * Browser error tracking (Sentry) and product analytics (PostHog). Each starts
 * only when its key is set, so local runs and tests send nothing. Neither may
 * carry DM text or a secret link token (ARCHITECTURE.md §8): Sentry collects
 * no bodies or headers and scrubs every event; PostHog masks all text, inputs
 * and attributes (autocapture and replay) and redacts token paths, also in the
 * links on a creator's own pages. Session Replay in Sentry stays off.
 */

/** Pages people open without an account (a brand's or a payer's private link): no analytics there. */
const PUBLIC_PAGE = /^\/(rates|approve|s|invoice|pay)(\/|$)/;

/** Replay data arrives already compressed (`cv`); its link addresses were masked before that, and editing it would break it. */
const redactReplay = (data: unknown) => (Array.isArray(data) ? data.map((item) => (item && typeof item === "object" && "cv" in item ? item : redactSecretsDeep(item))) : redactSecretsDeep(data));

export function startBrowserMonitoring() {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (dsn) {
    const api = process.env.NEXT_PUBLIC_API_URL;
    Sentry.init({
      dsn,
      environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
      dataCollection: MONITORING_DATA_COLLECTION,
      tracesSampleRate: 0.2,
      // Trace headers go to our API only, so one trace runs from the click to the worker.
      tracePropagationTargets: api ? [api] : [],
      beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
      beforeSend: (event) => scrubEvent(event),
      beforeSendSpan: (span) => scrubSpan(span),
    });
  }

  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (key && !PUBLIC_PAGE.test(window.location.pathname)) {
    posthog.init(key, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
      person_profiles: "identified_only",
      capture_pageview: "history_change",
      mask_all_text: true,
      mask_all_element_attributes: true,
      session_recording: { maskAllInputs: true, maskTextSelector: "*", maskAttributeFn: (_name, value) => redactSecretPaths(value) },
      before_send: (event) => {
        if (!event) return null;
        const { $snapshot_data: replay, ...rest } = event.properties ?? {};
        const properties = redactSecretsDeep(rest);
        if (replay !== undefined) properties.$snapshot_data = redactReplay(replay);
        return { ...event, properties, $set: redactSecretsDeep(event.$set), $set_once: redactSecretsDeep(event.$set_once) };
      },
    });
  }
}

/** Ties errors and analytics to the Clerk user and workspace (ids only, never an email). */
export function identifyViewer(userId: string | null, orgId: string | null) {
  if (userId && orgId) {
    Sentry.setUser({ id: userId });
    Sentry.setTag("org", orgId);
    if (posthog.__loaded) {
      posthog.identify(userId);
      posthog.group("organization", orgId);
    }
  } else {
    Sentry.setUser(null);
    if (posthog.__loaded) posthog.reset();
  }
}
