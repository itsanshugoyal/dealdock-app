import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeDealTerms, type DealDeliverable, type DealDto } from "@dealdock/core";
import { dealChip, deliverableWhen, nextStep } from "../src/lib/deal-work";
import { demoStore } from "../src/lib/demo-store";
import { previewsOff } from "./previews-off";

const tz = "Asia/Kolkata";
const now = Date.parse("2026-12-13T06:00:00Z"); // a Sunday
const day = 86_400_000;
const iso = (days: number) => new Date(now + days * day).toISOString();
const item = (patch: Partial<DealDeliverable> = {}): DealDeliverable => ({ id: "d1", label: "1 reel", dueAt: null, done: false, ...patch });
const deal = (deliverables: DealDeliverable[], patch: Partial<DealDto> = {}) => ({ id: "deal", stage: "agreed", invoices: [], terms: normalizeDealTerms({ deliverables }), ...patch }) as DealDto;

function stubStorage(previews: Record<string, boolean>) {
  const storage = new Map<string, string>([["dealdock-demo-previews", JSON.stringify(previewsOff(previews))]]);
  vi.stubGlobal("window", { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } });
}
afterEach(() => vi.unstubAllGlobals());

describe("deliverable words", () => {
  it("say what's next and when, and flag what's late", () => {
    expect(deliverableWhen(item({ draftDueAt: iso(1) }), now, "en-IN", tz)).toEqual({ text: "Draft due tomorrow", late: false });
    expect(deliverableWhen(item({ status: "approval", goLiveAt: iso(3) }), now, "en-IN", tz)).toEqual({ text: "Goes live Wed", late: false });
    expect(deliverableWhen(item({ dueAt: iso(-2) }), now, "en-IN", tz)).toMatchObject({ text: "Was due 11 Dec", late: true });
    expect(deliverableWhen(item({ done: true, dueAt: iso(1) }), now, "en-IN", tz)).toBeNull();
    expect(nextStep(item())).toEqual({ status: "approval", label: "Sent to the brand" });
    expect(nextStep(item({ status: "drafting" }))).toEqual({ status: "approval", label: "Sent to the brand" });
    expect(nextStep(item({ status: "approved" }))).toEqual({ status: "posted", label: "Posted" });
    expect(nextStep(item({ status: "posted" }))).toBeNull();
    expect(nextStep(item({ label: "45-minute session" }))).toEqual({ status: "posted", label: "Mark done" });
    expect(nextStep(item({ status: "approval" }))).toEqual({ status: "approved", label: "Brand approved" });
    expect(nextStep(item({ status: "results" }))).toBeNull();
  });

  it("give an inbox row the soonest dated item, else progress, else nothing", () => {
    expect(dealChip([deal([item({ dueAt: iso(5) }), item({ id: "d2", label: "2 stories", draftDueAt: iso(1) })])], now, "en-IN", tz)).toEqual({ text: "2 stories draft due tomorrow", late: false });
    expect(dealChip([deal([item({ done: true }), item({ id: "d2" })])], now, "en-IN", tz)).toEqual({ text: "1/2 delivered", late: false });
    expect(dealChip([deal([item({ dueAt: iso(1) })], { stage: "paid" })], now, "en-IN", tz)).toBeNull();
    expect(dealChip([deal([])], now, "en-IN", tz)).toBeNull();
  });
});

describe("the demo's deals workspace", () => {
  it("refuses deliverable and brief changes while the flag is off, as the API does", async () => {
    stubStorage({});
    await demoStore.init();
    await expect(demoStore.updateDeliverable("deal-expo", "d2", { status: "approved", approvedVia: "chat" })).rejects.toMatchObject({ status: 404 });
  });

  it("asks how an approval arrived when marking it by hand, and forgets it when the piece moves back", async () => {
    stubStorage({ dealsWorkspace: true });
    await demoStore.init();
    await expect(demoStore.updateDeliverable("deal-expo", "d2", { status: "approved" })).rejects.toMatchObject({ status: 400 });
    await expect(demoStore.updateDeliverable("deal-expo", "d2", { status: "approved", approvedVia: "link" as never })).rejects.toMatchObject({ status: 400 });
    await expect(demoStore.updateDeliverable("deal-expo", "d2", { status: "drafting", approvedVia: "chat" })).rejects.toMatchObject({ status: 400 });
    const approved = await demoStore.updateDeliverable("deal-expo", "d2", { status: "approved", approvedVia: "call" });
    expect(approved.terms.deliverables.find((entry) => entry.id === "d2")).toMatchObject({ status: "approved", approvedVia: "call", approvedAt: expect.any(String) });
    const back = await demoStore.updateDeliverable("deal-expo", "d2", { status: "drafting" });
    expect(back.terms.deliverables.find((entry) => entry.id === "d2")).toMatchObject({ status: "drafting", approvedVia: null, approvedAt: null });
    await expect(demoStore.updateDeliverable("deal-expo", "d2", { checked: ["not-a-brief-item"] })).rejects.toMatchObject({ status: 400 });
    const ticked = await demoStore.updateDeliverable("deal-expo", "d2", { checked: ["hashtags"] });
    expect(ticked.terms.deliverables.find((entry) => entry.id === "d2")?.checked).toEqual(["hashtags"]);
    await demoStore.updateDeliverable("deal-expo", "d2", { status: "approval" });
  });

  it("moves a deliverable along and saves the brief with the preview on", async () => {
    stubStorage({ dealsWorkspace: true });
    await demoStore.init();
    const moved = await demoStore.updateDeliverable("deal-expo", "d2", { status: "posted" });
    expect(moved.terms.deliverables.find((entry) => entry.id === "d2")).toMatchObject({ status: "posted", done: true, postedAt: expect.any(String) });
    const briefed = await demoStore.saveDealBrief("deal-expo", { mustInclude: [], hashtags: ["ad"], mentions: [], links: [], promoCode: null, avoid: [], productShipped: false, productReceived: false, checked: ["hashtags"] });
    expect(briefed.terms.brief).toMatchObject({ hashtags: ["#ad"], checked: ["hashtags"] });
  });
});
