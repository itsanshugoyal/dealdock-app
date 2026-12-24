import { afterEach, describe, expect, it, vi } from "vitest";
import { eachAccount } from "../src/graph-maintenance";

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
