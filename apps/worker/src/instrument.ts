import * as Sentry from "@sentry/node";
import { faultFields, MONITORING_DATA_COLLECTION, scrubBreadcrumb, scrubEvent, scrubSpan } from "@dealdock/core";

/**
 * Error and trace monitoring (see apps/api/src/instrument.ts). Loads right
 * after refuse-api-secrets so Prisma, BullMQ and the AI SDKs are instrumented.
 * Starts only with SENTRY_DSN set. Jobs inherit the sampling decision of the
 * request that queued them; scheduled jobs start a fifth of their traces.
 */
const dsn = process.env.SENTRY_DSN?.trim();
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV ?? "development",
    release: process.env.RAILWAY_GIT_COMMIT_SHA,
    serverName: "worker",
    dataCollection: MONITORING_DATA_COLLECTION,
    tracesSampler: ({ inheritOrSampleWith }) => inheritOrSampleWith(0.2),
    beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
    beforeSend: (event, hint) => {
      const scrubbed = scrubEvent(event);
      return { ...scrubbed, contexts: { ...scrubbed.contexts, fault: faultFields(hint.originalException) } };
    },
    beforeSendSpan: (span) => scrubSpan(span),
  });
}
