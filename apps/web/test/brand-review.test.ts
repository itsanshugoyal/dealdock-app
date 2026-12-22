import { afterEach, describe, expect, it, vi } from "vitest";
import type { DealDto } from "@dealdock/core";
import { latestReview, openReviewFor } from "../src/components/brand-review";
import { demoStore } from "../src/lib/demo-store";
import { previewsOff } from "./previews-off";

function stubStorage(previews: Record<string, boolean>) {
  const storage = new Map<string, string>([["dealdock-demo-previews", JSON.stringify(previewsOff(previews))]]);
  vi.stubGlobal("window", { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } });
}
afterEach(() => vi.unstubAllGlobals());

const DRAFT = "https://drive.example/reel-v1";
const firstOpen = async () => {
  const deals = (await demoStore.loadDeals()) ?? [];
  // The gifted Nomad Loop reel: a piece nobody has shared yet, so round counting starts at 1.
  const deal = deals.find((item) => item.id === "deal-nomadloop")!;
  return { deal, item: deal.terms.deliverables.find((entry) => !entry.done)! };
};

describe("the demo's brand review", () => {
  it("refuses links while the preview is off, and deals carry none", async () => {
    stubStorage({ dealsWorkspace: true });
    await demoStore.init();
    const { deal, item } = await firstOpen();
    expect(deal).not.toHaveProperty("reviews");
    await expect(demoStore.createReviewLink(deal.id, item.id, { draftUrl: DRAFT })).rejects.toMatchObject({ status: 404 });
    expect(await demoStore.loadPublicReview("x".repeat(32))).toBeNull();
  });

  it("makes a link, ends the older one, and records the brand's change request then approval", async () => {
    stubStorage({ dealsWorkspace: true, brandReview: true });
    await demoStore.init();
    const { deal, item } = await firstOpen();
    await expect(demoStore.createReviewLink(deal.id, item.id, { draftUrl: "http://drive.example/x" })).rejects.toMatchObject({ status: 400 });

    const first = await demoStore.createReviewLink(deal.id, item.id, { draftUrl: DRAFT, note: "Cut 1" });
    expect(first.link).toMatchObject({ round: 1, status: "open", note: "Cut 1" });
    expect(first.link.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(first.deal.terms.deliverables.find((entry) => entry.id === item.id)?.status).toBe("approval");
    const second = await demoStore.createReviewLink(deal.id, item.id, { draftUrl: DRAFT });
    expect(await demoStore.loadPublicReview(first.link.token)).toBeNull();

    const page = await demoStore.loadPublicReview(second.link.token);
    expect(page).toMatchObject({ creatorHandle: "diya.moves", deliverable: item.label, draftUrl: DRAFT, status: "open" });
    expect(JSON.stringify(page)).not.toMatch(/amountMinor|email/);

    await expect(demoStore.decideReview(second.link.token, { decision: "changes", note: "" } as never)).rejects.toMatchObject({ status: 400 });
    const changes = await demoStore.decideReview(second.link.token, { decision: "changes", note: "Show the label in the first 3 seconds" });
    expect(changes).toMatchObject({ status: "changes", revisionsUsed: (item.revisionsUsed ?? 0) + 1 });
    await expect(demoStore.decideReview(second.link.token, { decision: "approved" })).rejects.toMatchObject({ status: 409 });

    const third = await demoStore.createReviewLink(deal.id, item.id, { draftUrl: DRAFT });
    expect(third.link.round).toBe(2);
    await demoStore.decideReview(third.link.token, { decision: "approved", name: "Meera" });
    const saved = (await demoStore.loadDeals())!.find((entry) => entry.id === deal.id)!;
    expect(saved.terms.deliverables.find((entry) => entry.id === item.id)?.status).toBe("approved");
    expect(latestReview(saved, item.id)).toMatchObject({ status: "approved", decidedBy: "Meera", round: 2 });
  });
});

describe("the reply's approval link", () => {
  const link = (patch: object) => ({ id: "r", dealId: "d", deliverableId: "a", token: "t".repeat(32), draftUrl: DRAFT, round: 1, status: "open", note: null, decisionNote: null, decidedBy: null, decidedAt: null, createdAt: "2026-12-10T00:00:00.000Z", expiresAt: "2027-01-09T00:00:00.000Z", ...patch });
  const deal = { id: "d", terms: { deliverables: [{ id: "a", label: "2 reels", dueAt: null, done: false }, { id: "b", label: "1 story", dueAt: null, done: false }] } } as unknown as DealDto;
  const NOW = Date.parse("2026-12-14T00:00:00.000Z");

  it("picks the newest open link, never an answered, revoked or expired one", () => {
    expect(openReviewFor([{ ...deal, reviews: [link({}), link({ id: "r2", deliverableId: "b", createdAt: "2026-12-12T00:00:00.000Z" })] } as DealDto], NOW)?.item.id).toBe("b");
    expect(openReviewFor([{ ...deal, reviews: [link({ status: "approved" }), link({ status: "revoked" }), link({ expiresAt: "2026-12-13T00:00:00.000Z" })] } as DealDto], NOW)).toBeNull();
    expect(openReviewFor([deal], NOW)).toBeNull();
  });
});
