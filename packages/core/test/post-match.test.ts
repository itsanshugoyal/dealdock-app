import { describe, expect, it } from "vitest";
import { normalizeDealTerms, type DealDeliverable, type DealDto } from "../src/index";
import { captionChecks, matchPost, matchReasonText, type RecentPost } from "../src/post-match";

const day = 86_400_000;
const NOW = Date.parse("2026-12-14T10:00:00.000Z");
const iso = (offsetDays: number) => new Date(NOW + offsetDays * day).toISOString();
const brief = { mustInclude: [], hashtags: ["#ad", "#RunPune"], mentions: ["@punerunexpo"], links: [], promoCode: "DIYA15", avoid: [], productShipped: false, productReceived: false, checked: [] };
const deal = (id: string, deliverables: DealDeliverable[], patch: Partial<DealDto> = {}) =>
  ({ id, stage: "agreed", igAccountId: "ig_1", counterpartyHandle: "punerunexpo", terms: normalizeDealTerms({ deliverables, brief }), ...patch }) as DealDto;
const reel = (patch: Partial<DealDeliverable> = {}): DealDeliverable => ({ id: "d1", label: "2 reels", dueAt: null, done: false, goLiveAt: iso(1), ...patch });
const post = (caption: string, patch: Partial<RecentPost> = {}): RecentPost => ({ mediaId: "m1", permalink: "https://www.instagram.com/reel/ABC123/", caption, postedAt: iso(0), mediaType: "VIDEO", productType: "REELS", ...patch });

describe("matching a new post to a deliverable", () => {
  it("matches on the brand's tag, code and hashtag, on time and in the right format", () => {
    const expo = deal("expo", [reel()]);
    const found = matchPost(post("#ad Race day with @punerunexpo! Use DIYA15 for 15% off #RunPune"), "ig_1", [expo]);
    expect(found?.deal.id).toBe("expo");
    expect(found?.item.id).toBe("d1");
    expect(found?.reasons).toEqual(["brand_tagged", "promo_code", "hashtag", "disclosure", "date", "format"]);
    expect(matchReasonText(found!.reasons)).toBe("Tags the brand, has their code, uses their hashtag, says #ad, went up when it was due and is the right format.");
  });

  it("never asks on #ad and the date alone, or for another account, a live deliverable or a cancelled deal", () => {
    expect(matchPost(post("#ad new week, new goals"), "ig_1", [deal("expo", [reel()])])).toBeNull();
    expect(matchPost(post("with @punerunexpo"), "ig_2", [deal("expo", [reel()])])).toBeNull();
    expect(matchPost(post("with @punerunexpo"), "ig_1", [deal("expo", [reel({ status: "posted", done: true })])])).toBeNull();
    expect(matchPost(post("with @punerunexpo"), "ig_1", [deal("expo", [reel({ postUrl: "https://www.instagram.com/reel/OLD/" })])])).toBeNull();
    expect(matchPost(post("with @punerunexpo"), "ig_1", [deal("expo", [reel()], { stage: "cancelled" })])).toBeNull();
    // "@punerunexpo2" is someone else.
    expect(matchPost(post("with @punerunexpo2 and @punerunexpo.fans"), "ig_1", [deal("expo", [reel()])])).toBeNull();
  });

  it("skips a post from before the deal was agreed", () => {
    expect(matchPost(post("with @punerunexpo", { postedAt: iso(-5) }), "ig_1", [deal("expo", [reel()], { agreedAt: iso(-2) })])).toBeNull();
    expect(matchPost(post("with @punerunexpo", { postedAt: iso(-1) }), "ig_1", [deal("expo", [reel()], { agreedAt: iso(-2) })])?.deal.id).toBe("expo");
  });

  it("skips stories, and a reel deliverable for a feed photo", () => {
    expect(matchPost(post("with @punerunexpo DIYA15"), "ig_1", [deal("expo", [reel({ label: "3 stories" })])])).toBeNull();
    expect(matchPost(post("with @punerunexpo DIYA15", { mediaType: "IMAGE", productType: "FEED" }), "ig_1", [deal("expo", [reel()])])).toBeNull();
    expect(matchPost(post("with @punerunexpo DIYA15", { mediaType: "IMAGE", productType: "FEED" }), "ig_1", [deal("expo", [reel({ label: "1 static post" })])])?.item.label).toBe("1 static post");
  });

  it("prefers the stronger match, then the nearer date", () => {
    const early = reel({ id: "early", goLiveAt: iso(-10) });
    const onTime = reel({ id: "on-time", goLiveAt: iso(0) });
    expect(matchPost(post("with @punerunexpo"), "ig_1", [deal("expo", [early, onTime])])?.item.id).toBe("on-time");
    const other = deal("kesar", [reel({ id: "k1", goLiveAt: iso(0) })], { counterpartyHandle: "kesarclay", terms: normalizeDealTerms({ deliverables: [reel({ id: "k1", goLiveAt: iso(0) })], brief: { ...brief, mentions: ["@kesarclay"], promoCode: "KESAR10", hashtags: [] } }) });
    expect(matchPost(post("with @punerunexpo DIYA15"), "ig_1", [other, deal("expo", [reel({ goLiveAt: iso(20) })])])?.deal.id).toBe("expo");
  });
});

describe("what the caption shows of the checklist", () => {
  it("ticks hashtags, mentions, the code, #ad at the start and the brand tagged", () => {
    expect(captionChecks("#ad Race day with @punerunexpo! Code diya15 #runpune", brief, "punerunexpo")).toEqual({ brief: ["hashtags", "mentions", "promo_code"], disclosure: ["label_upfront", "brand_tagged"] });
  });

  it("leaves #ad at the end, a missing hashtag and an empty caption unticked", () => {
    const late = `Race day with @punerunexpo\nSo much fun.\n#RunPune #ad`;
    expect(captionChecks(late, brief, "punerunexpo")).toEqual({ brief: ["hashtags", "mentions"], disclosure: ["brand_tagged"] });
    expect(captionChecks("#ad with @punerunexpo", brief, null).brief).toEqual(["mentions"]);
    expect(captionChecks(null, brief, "punerunexpo")).toEqual({ brief: [], disclosure: [] });
    expect(captionChecks("#collab hello", null, null)).toEqual({ brief: [], disclosure: ["label_upfront"] });
  });
});
