import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_KNOWLEDGE, type DraftContextSummary } from "@dealdock/core";
import { aboutSection, countFrom, listFrom } from "../src/lib/about-you";
import { draftNotes } from "../src/lib/draft-notes";
import { setupChecklist } from "../src/lib/setup-checklist";
import { DEMO_ACCOUNT_ID } from "../src/lib/demo-data";
import { demoStore } from "../src/lib/demo-store";
import { previewsOff } from "./previews-off";

function stubStorage(previews: Record<string, boolean>) {
  const storage = new Map<string, string>([["dealdock-demo-previews", JSON.stringify(previewsOff(previews))]]);
  vi.stubGlobal("window", { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } });
}
afterEach(() => vi.unstubAllGlobals());

const context = (patch: Partial<DraftContextSummary> = {}): DraftContextSummary => ({ rules: [], exemplars: [], offers: [], lessons: [], missingFacts: [], ...patch });

describe("About you helpers", () => {
  it("send a missing fact to the section it belongs in", () => {
    expect(aboutSection("your follower count")).toBe("audience");
    expect(aboutSection("your usage rights terms")).toBe("terms");
    expect(aboutSection("your availability in January")).toBe("busy");
    expect(aboutSection("a link to your media kit")).toBe("you");
    expect(aboutSection("whether you travel for shoots")).toBe("faqs");
  });

  it("read lists and counts the way creators type them", () => {
    expect(listFrom("Pune, mumbai,\nMumbai, , Delhi", 5)).toEqual(["Pune", "Mumbai", "Delhi"]);
    expect(countFrom("1,84,000")).toBe(184_000);
    expect(countFrom("18.4k")).toBe(18_400);
    expect(countFrom("2M")).toBe(2_000_000);
    expect(countFrom("")).toBeNull();
    expect(countFrom("lots")).toBeNull();
  });
});

describe("Docky put in, with About you", () => {
  it("links a missing fact to About you while the flag is on, else to Your voice", () => {
    const missing = context({ missingFacts: ["your follower count", "your price for a reel"] });
    expect(draftNotes(missing, "", { igAccountId: "ig 1", aboutYou: true })).toEqual([
      { tone: "missing", text: "No follower count yet", fix: { label: "Add it", href: "/about-you?account=ig%201#audience" } },
      { tone: "missing", text: "No price for a reel yet", fix: { label: "Add price", href: "/offers?account=ig%201" } },
    ]);
    expect(draftNotes(missing, "")[0]?.fix).toEqual({ label: "Add", href: "/voice" });
  });

  it("lists the creator's own answers the draft used", () => {
    expect(draftNotes(context({ knowledge: ["Can you share your media kit?"] }), "")).toEqual([{ tone: "used", text: "Your answer to “Can you share your media kit?”" }]);
  });
});

describe("the setup card's About you step", () => {
  const base = { instagram: true, gmailAvailable: false, gmail: false, offers: 1, pushOn: true, sent: true, sold: true };
  it("appears only while the flag is on, optional, done once a section is filled", () => {
    expect(setupChecklist(base).map((step) => step.id)).not.toContain("about");
    expect(setupChecklist({ ...base, aboutFilled: null }).map((step) => step.id)).not.toContain("about");
    expect(setupChecklist({ ...base, aboutFilled: 0 }).at(-1)).toEqual({ id: "about", label: "Tell Docky about you", detail: "Optional · sharper drafts and rates", cta: "Start", short: "About you", href: "/about-you", done: false, optional: true });
    expect(setupChecklist({ ...base, aboutFilled: 2 }).at(-1)).toMatchObject({ id: "about", done: true });
  });
});

describe("the demo's About you", () => {
  it("refuses to load or save while the preview is off, as the API does", async () => {
    stubStorage({});
    await demoStore.init();
    await expect(demoStore.loadKnowledge()).rejects.toMatchObject({ status: 404 });
    await expect(demoStore.saveKnowledge(DEMO_ACCOUNT_ID, EMPTY_KNOWLEDGE)).rejects.toMatchObject({ status: 404 });
  });

  it("saves answers, refuses bad ones, and drafts with them", async () => {
    stubStorage({ creatorKnowledge: true });
    await demoStore.init();
    const loaded = await demoStore.loadKnowledge();
    expect(loaded).toMatchObject({ igAccountId: DEMO_ACCOUNT_ID, knowledge: EMPTY_KNOWLEDGE, updatedAt: null });
    await expect(demoStore.saveKnowledge(DEMO_ACCOUNT_ID, { ...EMPTY_KNOWLEDGE, you: { ...EMPTY_KNOWLEDGE.you, links: ["http://diya.example"] } })).rejects.toMatchObject({ status: 400 });

    const answer = "Skincare is my favourite to shoot, I'd love to see the brief.";
    const saved = await demoStore.saveKnowledge(DEMO_ACCOUNT_ID, { ...EMPTY_KNOWLEDGE, faqs: [{ question: "Do you do skincare campaigns?", answer }] });
    expect(saved.updatedAt).toEqual(expect.any(String));
    const draft = await demoStore.generateDraft("t-kesar");
    expect(draft.body).toContain(answer);
    expect(draft.context?.knowledge).toEqual(["Do you do skincare campaigns?"]);

    await demoStore.saveKnowledge(DEMO_ACCOUNT_ID, { ...EMPTY_KNOWLEDGE, wontDo: ["skincare"] });
    const flagged = await demoStore.generateDraft("t-kesar");
    expect(flagged.context?.missingFacts).toContain("check this isn't skincare, which you said you don't promote");
  });
});
