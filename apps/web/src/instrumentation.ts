import * as Sentry from "@sentry/nextjs";
import { MONITORING_DATA_COLLECTION, scrubBreadcrumb, scrubEvent, scrubSpan } from "@dealdock/core";

/** Server-side errors in the web app (rendering, the proxy). Starts only with the DSN set. */
export function register() {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
    dataCollection: MONITORING_DATA_COLLECTION,
    tracesSampleRate: 0.2,
    beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
    beforeSend: (event) => scrubEvent(event),
    beforeSendSpan: (span) => scrubSpan(span),
  });
}

export const onRequestError = Sentry.captureRequestError;
