import type { TraceHeaders } from "@dealdock/core";

/**
 * The PostgreSQL outbox breaks automatic trace propagation: the worker
 * publishes the row later, outside the request that wrote it. Each outbox
 * row therefore carries the writer's trace headers, which the dispatcher
 * resumes. The process's monitoring registers the source; without one (tests,
 * no DSN) payloads are unchanged.
 */
let traceSource: (() => TraceHeaders) | undefined;

export function setOutboxTraceSource(source: (() => TraceHeaders) | undefined) {
  traceSource = source;
}

/** The payload plus `trace` when a trace is active. Consumers' schemas ignore the extra key. */
export function withOutboxTrace<T extends object>(payload: T): T {
  const headers = traceSource?.();
  if (!headers?.["sentry-trace"]) return payload;
  return { ...payload, trace: { "sentry-trace": headers["sentry-trace"], ...(headers.baggage ? { baggage: headers.baggage } : {}) } };
}
