import net from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RedisGraphRateBudget } from "../src/instagram/graph-rate-budget";

/** Just enough Redis: the ready check's INFO, and an allowed token for the budget's script. */
function fakeRedis(port: number): Promise<net.Server> {
  const server = net.createServer((socket) => {
    socket.on("error", () => undefined);
    socket.on("data", (data) => {
      for (const name of data.toString().toLowerCase().match(/\r\n(info|eval|client|quit)\r\n/g) ?? []) {
        const command = name.trim();
        socket.write(command === "info" ? "$9\r\nloading:0\r\n" : command === "eval" ? "*2\r\n:1\r\n:0\r\n" : "+OK\r\n");
      }
    });
  });
  return new Promise((done) => server.listen(port, "127.0.0.1", () => done(server)));
}
async function freePort(): Promise<number> {
  const server = await fakeRedis(0);
  const { port } = server.address() as net.AddressInfo;
  await new Promise((done) => server.close(done));
  return port;
}

describe("the Graph budget's Redis connection", () => {
  let server: net.Server | null = null;
  let budget: RedisGraphRateBudget | null = null;
  afterEach(async () => { await budget?.close().catch(() => undefined); server?.close(); vi.restoreAllMocks(); });

  it("comes back after an outage longer than a few attempts", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const port = await freePort();
    budget = new RedisGraphRateBudget({ host: "127.0.0.1", port } as never, 2);
    await expect(budget.consume("account")).rejects.toThrow();
    // Long enough for a client that stops after three attempts to have given up.
    await new Promise((done) => setTimeout(done, 2_500));
    server = await fakeRedis(port);
    await vi.waitFor(() => budget!.consume("account"), { timeout: 8_000, interval: 250 });
    expect(logged).toHaveBeenCalledTimes(1);
  }, 20_000);
});
