import { beforeEach, describe, expect, it, vi } from "vitest";
import { FEATURE_FLAGS } from "@dealdock/core";
import { DEMO_PREVIEWS } from "../src/lib/demo-previews";
import { dockySentence, watching, type WatchInput } from "../src/lib/docky-watch";
import { crumbsFor, dockyHref, railActive, railIdFor } from "../src/lib/frame";
import { SEEN_DAYS, splitPutOff } from "../src/lib/put-off";
import type { ReadyFind } from "../src/lib/today-finds";

// Docky's own page (flag dockyPage): where he opens, what he's watching, and finds put off with "Not now".
const find = (kind: ReadyFind["kind"], key: string) => ({ kind, key }) as unknown as ReadyFind;
const ON: WatchInput["features"] = { paymentDetection: true, postDetection: true, brandReview: true, invoices: true, dealsWorkspace: true };
const OFF: WatchInput["features"] = { paymentDetection: false, postDetection: false, brandReview: false, invoices: false, dealsWorkspace: false };

describe("the dockyPage flag", () => {
  it("is on by default, with its own off switch, and can be switched in the demo", () => {
    expect(FEATURE_FLAGS.dockyPage).toMatchObject({ env: "FEATURE_DOCKY_PAGE_ENABLED", default: true });
    expect(DEMO_PREVIEWS.map((item) => item.name)).toContain("dockyPage");
  });

  it("opens his page when on and his finds on Today when off", () => {
    expect(dockyHref(true)).toBe("/docky");
    expect(dockyHref(false)).toBe("/#finds");
    expect(railIdFor(dockyHref(true))).toBe("docky");
    expect(railIdFor(dockyHref(false))).toBe("today");
    expect(railActive("/docky")).toBe("docky");
    expect(crumbsFor("/docky")).toEqual([{ label: "Docky" }]);
  });
});

describe("what Docky is watching", () => {
  it("lists only what's switched on, each with how many it has open", () => {
    const ready = [find("payment", "p1"), find("payment", "p2"), find("post", "s1")];
    const all = watching({ ready, leads: 4, renewals: 1, features: ON, comments: true });
    expect(all.map((item) => item.id)).toEqual(["agreed", "payment", "post", "brand", "invoice", "usage", "results", "comments", "pitches"]);
    expect(all.filter((item) => item.count > 0).map((item) => [item.id, item.count])).toEqual([["payment", 2], ["post", 1], ["comments", 4], ["pitches", 1]]);
    expect(watching({ ready: [], leads: 0, renewals: 0, features: OFF, comments: false }).map((item) => item.id)).toEqual(["agreed", "usage", "results", "pitches"]);
  });

  it("says what needs a person in one sentence", () => {
    expect(dockySentence({ ready: 3, drafted: 5, teach: 4 })).toBe("I found 3 things to apply, drafted 5 messages for you and need your help with 4 messages.");
    expect(dockySentence({ ready: 1, drafted: 0, teach: 0 })).toBe("I found 1 thing to apply.");
    expect(dockySentence({ ready: 0, drafted: 1, teach: 1 })).toBe("I drafted 1 message for you and need your help with 1 message.");
    // A brand's approval already moved the piece: an update, not something to apply.
    expect(dockySentence({ ready: 0, news: 1, drafted: 0, teach: 0 })).toBe("I have 1 update for you.");
    expect(dockySentence({ ready: 1, news: 2, drafted: 0, teach: 1 })).toBe("I found 1 thing to apply, have 2 updates for you and need your help with 1 message.");
    expect(dockySentence({ ready: 0, drafted: 0, teach: 0 })).toMatch(/^Nothing needs you right now/);
  });
});

describe("finds put off", () => {
  beforeEach(() => { vi.resetModules(); });

  it("leave the list until their time, then come back", () => {
    const finds = [find("invoice", "invoice-a"), find("results", "results-b")];
    expect(splitPutOff(finds, { "invoice-a": 2_000 }, 1_000)).toMatchObject({ ready: [{ key: "results-b" }], later: [{ key: "invoice-a" }] });
    expect(splitPutOff(finds, { "invoice-a": 2_000 }, 2_000).ready).toHaveLength(2);
  });

  it("an approval that was read is gone for good; asked-for changes only wait", () => {
    const answer = (status: string) => ({ kind: "brand", key: `brand-${status}`, link: { status } }) as unknown as ReadyFind;
    const finds = [answer("approved"), answer("changes")];
    expect(splitPutOff(finds, { "brand-approved": 2_000, "brand-changes": 2_000 }, 1_000)).toMatchObject({ ready: [], later: [{ key: "brand-changes" }] });
    // "Got it" outlasts the week an answer stays a find.
    expect(SEEN_DAYS).toBeGreaterThan(7);
  });

  it("are kept in this browser and can be brought back", async () => {
    const kept: Record<string, string> = {};
    vi.stubGlobal("window", { localStorage: { getItem: (key: string) => kept[key] ?? null, setItem: (key: string, value: string) => { kept[key] = value; } } });
    const { putOff } = await import("../src/lib/put-off");
    putOff("invoice-a", 5_000, 1_000);
    putOff("results-b", 9_000, 1_000);
    expect(JSON.parse(kept["dealdock.putOff"]!)).toEqual({ "invoice-a": 5_000, "results-b": 9_000 });
    // Bringing one back also forgets those already back by themselves.
    putOff("results-b", null, 6_000);
    expect(JSON.parse(kept["dealdock.putOff"]!)).toEqual({});
    vi.unstubAllGlobals();
  });
});
