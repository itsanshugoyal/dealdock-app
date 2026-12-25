import { afterEach, describe, expect, it, vi } from "vitest";

const { add } = vi.hoisted(() => ({ add: vi.fn() }));
vi.mock("bullmq", async (original) => ({
  ...(await original<typeof import("bullmq")>()),
  Queue: class { getJob = async () => undefined; add = add; },
}));

import { eachAccount, scheduleLeakScan, settleLeakScan } from "../src/graph-maintenance";

describe("the Instagram sync over every account", () => {
  afterEach(() => vi.restoreAllMocks());

  it("gives every account its turn when one fails, and still fails the run", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const synced: string[] = [];
    const run = eachAccount([{ igAccountId: "a" }, { igAccountId: "b" }, { igAccountId: "c" }], async ({ igAccountId }) => {
      if (igAccountId === "a") throw new Error("Graph said no");
      synced.push(igAccountId);
    });
    await expect(run).rejects.toThrow("Graph said no");
    expect(synced).toEqual(["b", "c"]);
  });
});

describe("the 30-day scan after connecting", () => {
  it("is tried again after a failure, since the regular sync only looks back a day", async () => {
    await scheduleLeakScan("org", "account");
    expect(add).toHaveBeenCalledWith("leak-scan", { orgId: "org", igAccountId: "account" }, expect.objectContaining({
      attempts: 3, backoff: { type: "exponential", delay: 5_000 },
    }));
  });

  it("isn't reported as finished while another try is coming", async () => {
    const settle = vi.fn(async () => undefined);
    await expect(settleLeakScan({ attemptsMade: 0, attempts: 3 }, async () => { throw new Error("timeout"); }, settle)).rejects.toThrow("timeout");
    expect(settle).not.toHaveBeenCalled();
  });

  it("settles after the last try fails, so the reveal doesn't run forever", async () => {
    const settle = vi.fn(async () => undefined);
    await expect(settleLeakScan({ attemptsMade: 2, attempts: 3 }, async () => { throw new Error("timeout"); }, settle)).rejects.toThrow("timeout");
    expect(settle).toHaveBeenCalledOnce();
  });

  it("settles as soon as a try works", async () => {
    const settle = vi.fn(async () => undefined);
    await expect(settleLeakScan({ attemptsMade: 0, attempts: 3 }, async () => 7, settle)).resolves.toBe(7);
    expect(settle).toHaveBeenCalledOnce();
  });
});
