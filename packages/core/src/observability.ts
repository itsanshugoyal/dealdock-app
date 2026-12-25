/**
 * Monitoring privacy rules shared by web, API and worker (ARCHITECTURE.md §8:
 * DM text never reaches logs or error tracking). Structural types only, so
 * core stays free of the Sentry SDK.
 */

/**
 * Sentry's `dataCollection` option: collect nothing that can hold creator or
 * customer content. Headers are an allowlist; bodies, query strings, cookies,
 * database values, AI prompts/replies, queue job arguments and local
 * variables are off at the source.
 */
export const MONITORING_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: { allow: ["user-agent", "content-type", "content-length"] }, response: { allow: ["content-type", "content-length"] } },
  httpBodies: [] as never[],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
};

/** Trace headers that cross a hand-off Sentry can't see (the PostgreSQL outbox). */
export interface TraceHeaders {
  "sentry-trace"?: string;
  baggage?: string;
}

/**
 * What a server fault's log or report records: its type, codes and code
 * location, never its message — Prisma messages echo query arguments, which
 * can hold DM text.
 */
export function faultFields(error: unknown) {
  const e = (error ?? {}) as { name?: unknown; code?: unknown; status?: unknown; meta?: { target?: unknown; modelName?: unknown }; errors?: unknown; stack?: unknown };
  return {
    name: typeof e.name === "string" ? e.name : typeof error,
    code: e.code,
    status: e.status,
    target: e.meta?.target,
    model: e.meta?.modelName,
    // Clerk API errors carry their reasons as codes.
    reasons: Array.isArray(e.errors) ? e.errors.map((r: { code?: unknown }) => r?.code) : undefined,
    at: typeof e.stack === "string" ? e.stack.split("\n").filter((line) => line.trimStart().startsWith("at ")).slice(0, 8).map((line) => line.trim()) : undefined,
  };
}

export interface ScrubbableBreadcrumb {
  category?: string;
  message?: string;
  data?: Record<string, unknown>;
}

export interface ScrubbableEvent {
  message?: unknown;
  logentry?: unknown;
  extra?: unknown;
  contexts?: unknown;
  tags?: unknown;
  transaction?: string;
  request?: { url?: string; method?: string; headers?: Record<string, string>; data?: unknown; cookies?: unknown; query_string?: unknown; env?: unknown };
  exception?: { values?: Array<{ type?: string; value?: string }> };
  breadcrumbs?: ScrubbableBreadcrumb[];
}

/**
 * Path segments that are themselves a secret: the link or webhook token is the
 * access. A new `[token]` page or `/:token` route goes here
 * (apps/web/test/monitoring.test.ts fails until it does).
 */
const SECRET_SEGMENTS = /\/(rates|approve|s|invoice|public\/(?:rate-cards|reviews|shortlists|invoices)|webhooks\/leads)\/[^/?#\s"]+/g;

/** Any text with secret path tokens replaced by `:token`. */
export function redactSecretPaths(text: string): string {
  return text.replace(SECRET_SEGMENTS, "/$1/:token");
}

/** The same for every string inside lists and plain objects; anything else (dates, class instances) is returned as it is. */
export function redactSecretsDeep<T>(value: T): T {
  if (typeof value === "string") return redactSecretPaths(value) as T;
  if (Array.isArray(value)) return value.map(redactSecretsDeep) as T;
  if (value && typeof value === "object" && [Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, redactSecretsDeep(inner)])) as T;
  }
  return value;
}

const SAFE_HEADERS = new Set(["user-agent", "content-type", "content-length"]);
const withoutQuery = (url: unknown) => (typeof url === "string" ? redactSecretPaths(url.split(/[?#]/)[0]!) : undefined);

/** Network breadcrumbs keep method, path and status; console output and every other payload go. */
export function scrubBreadcrumb<T extends ScrubbableBreadcrumb>(crumb: T): T | null {
  const category = crumb.category ?? "";
  if (category === "console") return null;
  if (category === "fetch" || category === "xhr" || category === "http") {
    const data = crumb.data ?? {};
    return { ...crumb, message: undefined, data: { method: data.method, url: withoutQuery(data.url), status_code: data.status_code } };
  }
  if (category === "navigation") return { ...crumb, message: undefined, data: { from: withoutQuery(crumb.data?.from), to: withoutQuery(crumb.data?.to) } };
  // ui.click / ui.input messages are CSS selectors, never text; anything else keeps only its category.
  return category.startsWith("ui.") ? { ...crumb, data: undefined } : { ...crumb, message: undefined, data: undefined };
}

/**
 * Last line of defence before an event leaves the process: exception
 * messages become their type (the stack and `fault` context still locate
 * it), free-text messages and extras go, the request keeps only method, path
 * and safe headers, breadcrumbs are scrubbed, and link tokens are redacted
 * from contexts (Next.js adds the page path), tags and stack file names.
 */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  const scrubbed: T = { ...event, message: undefined, logentry: undefined, extra: undefined };
  if (event.request) {
    const headers = Object.fromEntries(Object.entries(event.request.headers ?? {}).filter(([name]) => SAFE_HEADERS.has(name.toLowerCase())));
    scrubbed.request = { method: event.request.method, url: withoutQuery(event.request.url), headers };
  }
  if (event.exception?.values) {
    scrubbed.exception = { ...event.exception, values: event.exception.values.map((value) => redactSecretsDeep({ ...value, value: value.type ?? "Error" })) };
  }
  if (event.breadcrumbs) scrubbed.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb).filter((crumb): crumb is ScrubbableBreadcrumb => crumb !== null);
  if (event.contexts) scrubbed.contexts = redactSecretsDeep(event.contexts);
  if (event.tags) scrubbed.tags = redactSecretsDeep(event.tags);
  if (event.transaction) scrubbed.transaction = redactSecretPaths(event.transaction);
  return scrubbed;
}

/**
 * Streamed spans (Sentry v11's default trace format) bypass `beforeSend`:
 * redact secret path tokens in the span name and every attribute.
 * Bodies, queries, prompts and job arguments are never collected at all
 * (MONITORING_DATA_COLLECTION).
 */
export function scrubSpan<T extends { name: string; attributes?: Record<string, unknown> }>(span: T): T {
  return { ...span, name: redactSecretPaths(span.name), attributes: redactSecretsDeep(span.attributes) };
}
