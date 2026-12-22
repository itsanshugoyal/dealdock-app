import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_HOLDING_LINE, DEFAULT_LEAVE_TO_ME } from "@dealdock/core";
import { DEMO_ACCOUNT_ID } from "../src/lib/demo-data";
import { demoStore } from "../src/lib/demo-store";
import { NEXT_STEP_TEXT, suggestionText } from "../src/lib/next-step";
import { previewsOff } from "./previews-off";

function stubStorage(previews: Record<string, boolean>) {
  const storage = new Map<string, string>([["dealdock-demo-previews", JSON.stringify(previewsOff(previews))]]);
  vi.stubGlobal("window", { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } });
}
afterEach(() => vi.unstubAllGlobals());

const row = () => demoStore.getSnapshot().threads.find((thread) => thread.id === "t-tidal");

describe("Leave to me in the demo", () => {
  it("refuses everything and shows no marked conversation while the preview is off", async () => {
    stubStorage({});
    await demoStore.refresh();
    expect(row()).toBeUndefined();
    await expect(demoStore.loadLeaveToMe()).rejects.toMatchObject({ status: 404, code: "feature_disabled" });
    await expect(demoStore.saveLeaveToMe(DEMO_ACCOUNT_ID, DEFAULT_LEAVE_TO_ME)).rejects.toMatchObject({ code: "feature_disabled" });
  });

  it("drafts only the holding line for a contract, marks the row, and answers only when asked to", async () => {
    stubStorage({ leaveToMe: true });
    await demoStore.refresh();
    expect(row()).toMatchObject({ draftReady: true, nextStep: "answer_yourself" });
    expect(NEXT_STEP_TEXT.answer_yourself).toBe("Answer this yourself");
    // The composer has a strip for it, so its header doesn't repeat it.
    expect(suggestionText("answer_yourself")).toBeNull();

    const detail = await demoStore.loadThread("t-tidal");
    expect(detail?.draft).toMatchObject({ body: DEFAULT_HOLDING_LINE, context: { leftToYou: { id: "contract" } } });

    // A style chip on the line keeps the line.
    expect((await demoStore.generateDraft("t-tidal", { chips: ["warmer"] })).body).toBe(DEFAULT_HOLDING_LINE);
    const answered = await demoStore.generateDraft("t-tidal", { answerAnyway: true });
    expect(answered.body).not.toBe(DEFAULT_HOLDING_LINE);
    expect(answered.context?.leftToYou).toBeUndefined();
    expect(row()?.nextStep).not.toBe("answer_yourself");

    // Typing what to say also writes a real answer, never the line with words stuck on.
    await demoStore.generateDraft("t-tidal", {});
    const typed = await demoStore.generateDraft("t-tidal", { instruction: "say I'll read section 4 tonight" });
    expect(typed.body).not.toContain(DEFAULT_HOLDING_LINE);
  });

  it("leaves every other conversation alone", async () => {
    stubStorage({ leaveToMe: true });
    await demoStore.refresh();
    const draft = await demoStore.generateDraft("t-kesar", {});
    expect(draft.body).toMatch(/^Heyy!/);
    expect(draft.context?.leftToYou).toBeUndefined();
  });

  it("uses what the creator saved from the next draft on, and the conversation goes with the preview", async () => {
    stubStorage({ leaveToMe: true });
    await demoStore.refresh();
    const settings = { ...DEFAULT_LEAVE_TO_ME, topics: { ...DEFAULT_LEAVE_TO_ME.topics, contract: false }, custom: [{ id: "own_press", label: "Press", words: ["rates"], on: true }], holdingLine: "Give me a day on this." };
    expect(await demoStore.saveLeaveToMe(DEMO_ACCOUNT_ID, settings)).toEqual({ igAccountId: DEMO_ACCOUNT_ID, settings, saved: true });
    expect((await demoStore.generateDraft("t-kesar", {}))).toMatchObject({ body: "Give me a day on this.", context: { leftToYou: { id: "own_press", label: "Press" } } });
    expect((await demoStore.generateDraft("t-tidal", {})).context?.leftToYou).toBeUndefined();
    await demoStore.saveLeaveToMe(DEMO_ACCOUNT_ID, DEFAULT_LEAVE_TO_ME);
    await demoStore.generateDraft("t-kesar", {});

    stubStorage({});
    await demoStore.refresh();
    expect(row()).toBeUndefined();
  });
});
