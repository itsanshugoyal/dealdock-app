import { describe, expect, it, vi } from "vitest";
import type { Queue } from "bullmq";
import { GroqRateLimitError } from "@dealdock/ai";
import { rethrowAsProviderRateLimit } from "../src/provider-rate-limit";

function fakeQueue() {
  const rateLimit = vi.fn(async (_ms: number) => {});
  return { queue: { rateLimit } as unknown as Queue, rateLimit };
}

describe("AI provider rate limits in the worker", () => {
  it("pauses the queue for the provider's Retry-After and requeues without spending an attempt", async () => {
    const { queue, rateLimit } = fakeQueue();
    await expect(rethrowAsProviderRateLimit(queue, new GroqRateLimitError("12"))).rejects.toThrow("bullmq:rateLimitExceeded");
    expect(rateLimit).toHaveBeenCalledWith(12_000);
  });

  it("waits a default without a Retry-After and caps a huge one", async () => {
    const { queue, rateLimit } = fakeQueue();
    await expect(rethrowAsProviderRateLimit(queue, new GroqRateLimitError(null))).rejects.toThrow();
    await expect(rethrowAsProviderRateLimit(queue, new GroqRateLimitError("86400"))).rejects.toThrow();
    expect(rateLimit.mock.calls.map(([ms]) => ms)).toEqual([15_000, 300_000]);
  });

  it("leaves every other failure to the job's normal retries", async () => {
    const { queue, rateLimit } = fakeQueue();
    await expect(rethrowAsProviderRateLimit(queue, new Error("Groq request failed (HTTP 500)"))).resolves.toBeUndefined();
    expect(rateLimit).not.toHaveBeenCalled();
  });
});
