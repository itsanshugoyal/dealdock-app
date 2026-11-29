import { Queue, type Telemetry } from "bullmq";
import * as Sentry from "@sentry/node";
import { QUEUES, parseRedisConnection } from "@dealdock/core";

/** Queue handles shared by API routes; Graph maintenance is API-owned. */
let ingestionQueue: Queue | null = null;

let telemetry: Sentry.BullMQTelemetry | undefined;

/**
 * Connection plus Sentry's BullMQ telemetry for every Queue and Worker: a
 * job continues the trace that queued it, and failed jobs are reported.
 */
export function bullmqOptions() {
  if (Sentry.isInitialized()) telemetry ??= new Sentry.BullMQTelemetry();
  // BullMQ 5.81 widened its attribute type (arrays may hold null); Sentry drops values it cannot store.
  return { connection: redisConnection(), telemetry: telemetry as Telemetry | undefined };
}

/**
 * Shared Redis parsing keeps TLS, username and database selection intact.
 * Never silently degrade a production URL to a local unauthenticated Redis.
 */
export function redisConnection() {
  const value = process.env.REDIS_URL;
  if (!value) {
    if (process.env.NODE_ENV === "production") throw new Error("REDIS_URL is required");
    return parseRedisConnection("redis://localhost:6379/0");
  }
  return parseRedisConnection(value);
}

export function getIngestionQueue(): Queue {
  if (!ingestionQueue) {
    ingestionQueue = new Queue(QUEUES.ingestion, { ...bullmqOptions() });
  }
  return ingestionQueue;
}

let notificationsQueue: Queue | null = null;

/** Web push goes out from the worker; the API only queues it. */
export function getNotificationsQueue(): Queue {
  if (!notificationsQueue) {
    notificationsQueue = new Queue(QUEUES.notifications, { ...bullmqOptions() });
  }
  return notificationsQueue;
}

let retentionQueue: Queue | null = null;

/** A one-off retention run (e.g. right after a Meta data-deletion request); the daily tick is the fallback. */
export function getRetentionQueue(): Queue {
  if (!retentionQueue) {
    retentionQueue = new Queue(QUEUES.retention, { ...bullmqOptions() });
  }
  return retentionQueue;
}
