import { describe, expect, it } from "vitest";
import { AiProviderError, GroqRateLimitError } from "@dealdock/ai";
import { buildServer } from "../src/index";

// The global error handler only: a throwing route stands in for any handler.
async function serverThrowing(error: unknown) {
  const app = buildServer();
  app.get("/__throws", async () => { throw error; });
  await app.ready();
  return app;
}

describe("API error handler", () => {
  it("answers an AI provider rate limit with 429 ai_busy and when to retry, not a bare 500", async () => {
    const app = await serverThrowing(new GroqRateLimitError("7"));
    const response = await app.inject({ method: "GET", url: "/__throws" });
    expect(response.statusCode).toBe(429);
    expect(response.json()).toEqual({ error: "ai_busy" });
    expect(response.headers["retry-after"]).toBe("7");
    await app.close();
  });

  it("omits Retry-After when the provider didn't give one", async () => {
    const app = await serverThrowing(new GroqRateLimitError(null));
    const response = await app.inject({ method: "GET", url: "/__throws" });
    expect(response.statusCode).toBe(429);
    expect(response.headers["retry-after"]).toBeUndefined();
    await app.close();
  });

  it("says Docky can't write when the provider fails, without its status or message", async () => {
    const app = await serverThrowing(new AiProviderError("OpenAI request failed (HTTP 401)", 401));
    const response = await app.inject({ method: "GET", url: "/__throws" });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ error: "ai_unavailable" });
    await app.close();
  });

  it("still hides an unexpected fault behind request_failed", async () => {
    const app = await serverThrowing(new Error("something internal"));
    const response = await app.inject({ method: "GET", url: "/__throws" });
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ error: "request_failed" });
    await app.close();
  });
});
