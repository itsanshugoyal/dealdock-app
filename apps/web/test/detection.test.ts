import { afterEach, describe, expect, it, vi } from "vitest";
import { previewsOff } from "./previews-off";

function stubStorage(previews: Record<string, boolean>) {
  const storage = new Map<string, string>([["dealdock-demo-previews", JSON.stringify(previewsOff(previews))]]);
  vi.stubGlobal("window", { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } });
}
afterEach(() => vi.unstubAllGlobals());

/** A fresh demo for each test: the store keeps its state for the module's life. */
async function freshDemo(previews: Record<string, boolean>) {
  stubStorage(previews);
  vi.resetModules();
  const { demoStore } = await import("../src/lib/demo-store");
  await demoStore.init();
  const expo = async () => (await demoStore.loadDeals())!.find((deal) => deal.id === "deal-expo")!;
  return { demoStore, expo };
}

describe("the demo's posts from Instagram", () => {
  it("refuses everything while the preview is off", async () => {
    const { demoStore } = await freshDemo({ dealsWorkspace: true });
    expect(await demoStore.loadPostSuggestions()).toBeNull();
    expect(demoStore.getSnapshot().postSuggestions.errorStatus).toBe(404);
    await expect(demoStore.scanPosts()).rejects.toMatchObject({ status: 404 });
    await expect(demoStore.confirmPostSuggestion("post-17900000000000301")).rejects.toMatchObject({ status: 404 });
    await expect(demoStore.dismissPostSuggestion("post-17900000000000301")).rejects.toMatchObject({ status: 404 });
  });

  it("asks about the sponsored reel only, and a yes sets the deliverable live with what the caption shows", async () => {
    const { demoStore, expo } = await freshDemo({ dealsWorkspace: true, postDetection: true });
    const suggestions = (await demoStore.scanPosts())!;
    expect(suggestions).toHaveLength(1);
    const [suggestion] = suggestions;
    expect(suggestion).toMatchObject({ dealId: "deal-expo", permalink: "https://www.instagram.com/reel/DEMOEXPO1/", mediaType: "VIDEO" });
    expect(suggestion.reasons).toEqual(expect.arrayContaining(["brand_tagged", "promo_code", "hashtag", "disclosure"]));
    const before = (await expo()).terms.deliverables.find((item) => item.id === suggestion.deliverableId)!;
    expect(before.label).toMatch(/reel/i);

    const deal = await demoStore.confirmPostSuggestion(suggestion.id);
    const live = deal.terms.deliverables.find((item) => item.id === suggestion.deliverableId)!;
    expect(live).toMatchObject({ status: "posted", done: true, postUrl: suggestion.permalink });
    expect(deal.terms.brief?.checked).toEqual(expect.arrayContaining(["hashtags", "mentions", "promo_code"]));
    expect(deal.terms.disclosure).toContain("label_upfront");
    expect(await demoStore.loadPostSuggestions()).toEqual([]);
    await expect(demoStore.confirmPostSuggestion(suggestion.id)).rejects.toMatchObject({ status: 409 });
  });

  it("forgets a post the creator says isn't the deliverable", async () => {
    const { demoStore, expo } = await freshDemo({ dealsWorkspace: true, postDetection: true });
    const [suggestion] = (await demoStore.loadPostSuggestions())!;
    await demoStore.dismissPostSuggestion(suggestion.id);
    expect(await demoStore.loadPostSuggestions()).toEqual([]);
    expect((await expo()).terms.deliverables.find((item) => item.id === suggestion.deliverableId)?.postUrl ?? null).toBeNull();
  });
});

describe("undoing a dismissal", () => {
  it("brings a dismissed post back, and says nothing when it was never dismissed", async () => {
    const { demoStore } = await freshDemo({ dealsWorkspace: true, postDetection: true });
    const [suggestion] = (await demoStore.loadPostSuggestions())!;
    await demoStore.restorePostSuggestion(suggestion.id);
    expect(await demoStore.loadPostSuggestions()).toHaveLength(1);
    await demoStore.dismissPostSuggestion(suggestion.id);
    expect(await demoStore.loadPostSuggestions()).toEqual([]);
    await demoStore.restorePostSuggestion(suggestion.id);
    expect((await demoStore.loadPostSuggestions())!.map((entry) => entry.id)).toEqual([suggestion.id]);
  });

  it("brings a dismissed payment message back, and refuses while the preview is off", async () => {
    const { demoStore } = await freshDemo({ dealsWorkspace: true, paymentDetection: true });
    await demoStore.dismissPaymentHint("demo-bank-alert-1");
    expect((await demoStore.loadPaymentHints())!.some((entry) => entry.id === "demo-bank-alert-1")).toBe(false);
    await demoStore.restorePaymentHint("demo-bank-alert-1");
    expect((await demoStore.loadPaymentHints())!.some((entry) => entry.id === "demo-bank-alert-1")).toBe(true);
    const off = await freshDemo({ dealsWorkspace: true });
    await expect(off.demoStore.restorePaymentHint("demo-bank-alert-1")).rejects.toMatchObject({ status: 404 });
    await expect(off.demoStore.restorePostSuggestion("post-17900000000000301")).rejects.toMatchObject({ status: 404 });
  });
});

describe("the demo's payments from messages", () => {
  it("refuses while the preview is off", async () => {
    const { demoStore } = await freshDemo({ dealsWorkspace: true });
    expect(await demoStore.loadPaymentHints()).toBeNull();
    await expect(demoStore.dismissPaymentHint("demo-bank-alert-1")).rejects.toMatchObject({ status: 404 });
  });

  it("reads the bank alert as the expo balance, and forgets it once dismissed", async () => {
    const { demoStore, expo } = await freshDemo({ dealsWorkspace: true, paymentDetection: true });
    const hints = (await demoStore.loadPaymentHints())!;
    const hint = hints.find((entry) => entry.id === "demo-bank-alert-1")!;
    const balance = (await expo()).invoices?.find((invoice) => invoice.status === "issued");
    expect(hint).toMatchObject({ dealId: "deal-expo", amountMinor: 6_048_000, tdsMinor: 560_000, currencyCode: "INR", threadId: null, sameThread: false, invoiceId: balance?.id ?? null });
    // ₹60,480 is the ₹66,080 balance less the 10% TDS a brand withholds from its ₹56,000 fee.
    expect(hint.excerpt).toMatch(/credited/);
    expect(hints.filter((entry) => entry.dealId === "deal-expo")).toHaveLength(1);

    await demoStore.dismissPaymentHint(hint.id);
    expect((await demoStore.loadPaymentHints())!.some((entry) => entry.id === hint.id)).toBe(false);
  });

  it("stops asking once the payment is recorded", async () => {
    const { demoStore } = await freshDemo({ dealsWorkspace: true, paymentDetection: true, invoices: true });
    const hint = (await demoStore.loadPaymentHints())!.find((entry) => entry.dealId === "deal-expo")!;
    await demoStore.markInvoicePaid(hint.invoiceId!, { idempotencyKey: "detection-test-1" });
    expect((await demoStore.loadPaymentHints())!.some((entry) => entry.dealId === "deal-expo")).toBe(false);
  });
});
