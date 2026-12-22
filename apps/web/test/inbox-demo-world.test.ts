import { afterEach, describe, expect, it, vi } from "vitest";
import { approvalSignalFor } from "@dealdock/core";
import { accountBigOneThreshold, isBigOne, needsYou } from "../src/lib/format";
import { demoStore } from "../src/lib/demo-store";
import { inboxGroups } from "../src/lib/inbox-rules";
import { previewsOff } from "./previews-off";

// The demo world the Inbox guide draws (README "Data the design needs").
afterEach(() => { vi.unstubAllGlobals(); });

describe("the Inbox demo world", () => {
  it("groups Needs you into the guide's eight Big ones worth ₹6.3L+", async () => {
    // The guide drew the world before the previews' own conversations join it.
    vi.stubGlobal("window", { localStorage: { getItem: () => JSON.stringify(previewsOff()), setItem: () => undefined } });
    await demoStore.init();
    const threads = (demoStore as unknown as { s: { threads: Parameters<typeof needsYou>[0][] } }).s.threads as never[];
    const offers = (await demoStore.loadOffers()) ?? [];
    const groups = inboxGroups(threads, (thread) => isBigOne(thread, accountBigOneThreshold("INR", offers, thread.igAccountId)), "INR");
    expect(groups[0]).toMatchObject({ id: "big", worthText: "₹6.3L+" });
    expect(groups[0]!.threads).toHaveLength(8);
  });

  it("has TeaLeaf's payment message with a hint that holds the TDS back, and Riya's approval of Reel 2", async () => {
    await demoStore.init();
    vi.stubGlobal("window", { localStorage: { getItem: () => JSON.stringify({ paymentDetection: true }), setItem: () => undefined } });
    await demoStore.loadDeals({ status: "all" });
    const hints = (await demoStore.loadPaymentHints()) ?? [];
    const tea = hints.find((hint) => hint.dealId === "deal-tealeaf");
    expect(tea).toMatchObject({ sameThread: true, tdsMinor: 600_000 });
    const expo = (await demoStore.loadDeals({ status: "all" }))!.find((deal) => deal.id === "deal-expo")!;
    const thread = await demoStore.loadThread("t-expo");
    const last = thread!.messages[thread!.messages.length - 1]!;
    expect(last.text).toBe("Reel 2 looks great! Go ahead and post it on Saturday 🙌");
    expect(approvalSignalFor(last, expo)).toMatchObject({ dealId: "deal-expo", pieceId: "d2" });
  });

  it("writes dates in demo messages relative to the demo clock", async () => {
    await demoStore.init();
    const lumen = await demoStore.loadThread("e-lumen");
    expect(lumen!.messages[0]!.text).not.toContain("{");
    expect(lumen!.messages[0]!.text).toContain("₹1,50,000");
    expect(lumen!.messages[0]!.text).not.toMatch(/December/);
  });
});
