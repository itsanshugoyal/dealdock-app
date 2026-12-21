import { Worker, type Queue } from "bullmq";
import { GroqRateLimitError } from "@dealdock/ai";

/** Pause after a provider 429 that names no Retry-After; capped so a bad header can't stall a queue. */
const FALLBACK_MS = 15_000;
const MAX_MS = 5 * 60_000;

/**
 * An AI provider rate limit (HTTP 429) isn't the job's fault, and one API key
 * serves every org: pause the whole queue for the provider's Retry-After and
 * throw BullMQ's RateLimitError, which puts the job back without spending one
 * of its attempts. A burst (a busy hour, a leak scan) then finishes once the
 * window reopens instead of failing. Any other error returns for the caller.
 */
export async function rethrowAsProviderRateLimit(queue: Queue, err: unknown): Promise<void> {
  if (!(err instanceof GroqRateLimitError)) return;
  await queue.rateLimit(Math.min(Math.max(err.retryAfterMs ?? FALLBACK_MS, 1_000), MAX_MS));
  throw Worker.RateLimitError();
}
