import * as Sentry from "@sentry/node";
import { faultFields, MONITORING_DATA_COLLECTION, scrubBreadcrumb, scrubEvent, scrubSpan } from "@dealdock/core";

/**
 * Error and trace monitoring. Must load before Fastify, Prisma and BullMQ so
 * their instrumentation applies (index.ts imports it first). Starts only with
 * SENTRY_DSN set, so tests and local runs without Doppler send nothing.
 * Rare routes that decide a deal or a workspace are always traced.
 */
const ALWAYS_TRACED = /\/organizations\/bootstrap$|\/send$/;

const dsn = process.env.SENTRY_DSN?.trim();
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV ?? "development",
    release: process.env.RAILWAY_GIT_COMMIT_SHA,
    serverName: "api",
    dataCollection: MONITORING_DATA_COLLECTION,
    tracesSampler: ({ name, inheritOrSampleWith }) => (ALWAYS_TRACED.test(name) ? 1 : inheritOrSampleWith(0.2)),
    beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
    beforeSend: (event, hint) => {
      const scrubbed = scrubEvent(event);
      return { ...scrubbed, contexts: { ...scrubbed.contexts, fault: faultFields(hint.originalException) } };
    },
    beforeSendSpan: (span) => scrubSpan(span),
  });
}
