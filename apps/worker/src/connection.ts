import { Queue, type ConnectionOptions, type DefaultJobOptions, type Telemetry } from "bullmq";
import * as Sentry from "@sentry/node";
import { parseRedisConnection } from "@dealdock/core";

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

export function redisConnection(): ConnectionOptions {
  const value = process.env.REDIS_URL;
  if (!value) {
    if (process.env.NODE_ENV === "production") throw new Error("REDIS_URL is required");
    return parseRedisConnection("redis://localhost:6379/0");
  }
  return parseRedisConnection(value);
}

/**
 * Pipeline jobs retry transient failures (Claude/DB blips) with backoff before
 * giving up — so a momentary error doesn't immediately park a DM in the review
 * queue (F2). Completed/failed jobs are trimmed so Redis doesn't grow unbounded.
 */
export const PIPELINE_JOB_OPTIONS: DefaultJobOptions = {
  attempts: 3,
  backoff: { type: "exponential", delay: 5_000 },
  removeOnComplete: true,
  removeOnFail: {age:3600,count:1000},
};

/** Queue factory with the shared retry/backoff defaults applied. */
export function pipelineQueue(name: string): Queue {
  return new Queue(name, {
    ...bullmqOptions(),
    defaultJobOptions: PIPELINE_JOB_OPTIONS,
  });
}
