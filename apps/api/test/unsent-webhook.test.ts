import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  findAccountByPlatformUserId: vi.fn(async (id: string) => (id === "178" ? { id: "ig_1", orgId: "org_1", provider: "instagram_graph" } : null)),
  recordWebhookIngress: vi.fn(async () => ({ webhookEventId: "wh_1", outbox: [], deduplicated: false })),
  markWebhookProcessed: vi.fn(),
  markMessageUnsent: vi.fn(async () => true),
}));

const APP_SECRET = "unsent-webhook-test-secret";
process.env.META_APP_SECRET = APP_SECRET;
const app = buildServer();
app.log.level = "silent";
const post = (messages: Array<{ to?: string; message: Record<string, unknown> }>) => {
  const raw = JSON.stringify({ object: "instagram", entry: messages.map(({ to = "178", message }) => ({ id: to, messaging: [{ sender: { id: "u1" }, recipient: { id: to }, timestamp: Date.now(), message }] })) });
  return app.inject({ method: "POST", url: "/webhooks/instagram", payload: raw, headers: { "content-type": "application/json", "x-hub-signature-256": `sha256=${createHmac("sha256", APP_SECRET).update(raw).digest("hex")}` } });
};

afterEach(() => vi.clearAllMocks());

describe("a message unsent on Instagram", () => {
  it("is erased in its own account, and never queued as a new message", async () => {
    const response = await post([{ message: { mid: "m1", is_deleted: true } }, { message: { mid: "m2", text: "Hi" } }, { to: "999", message: { mid: "m3", is_deleted: true } }]);
    expect(response.statusCode).toBe(200);
    expect(vi.mocked(db.markMessageUnsent).mock.calls).toEqual([["org_1", { igAccountId: "ig_1", igMessageId: "m1", dedupeKey: "instagram:ingestion:ig_1:m1" }]]);
    expect(vi.mocked(db.recordWebhookIngress).mock.calls[0]![2].map((event) => event.dedupeKey)).toEqual(["instagram:ingestion:ig_1:m2"]);
  });
});
