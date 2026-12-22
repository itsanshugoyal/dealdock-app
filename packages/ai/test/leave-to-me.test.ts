import { describe, expect, it, vi } from "vitest";
import { DEFAULT_HOLDING_LINE, DEFAULT_LEAVE_TO_ME } from "@dealdock/core";
import { HeuristicPipeline, LEAVE_TO_ME_MODEL, withLeaveToMe, type AiPipeline, type CreatorContext, type DraftInput, type DraftResult } from "../src";
import { buildDraftPrompt, DRAFT_TOOL, draftTool, parseDraftToolInput } from "../src/prompts";

const creator: CreatorContext = {
  businessSummary: "Diya coaches strength.", currencyCode: "INR", typicalBrandDealMinor: null, typicalCoachingMinor: null, typicalCourseMinor: null,
  styleCard: null, correctionExamples: [], leaveToMe: DEFAULT_LEAVE_TO_ME,
};
const KNEE = "My knee hurts when I squat. What should I do?";
const ask = (text: string, patch: Partial<DraftInput> = {}): DraftInput => ({ kind: "reply", classificationLabel: "fan", threadHistory: [{ direction: "inbound", text }], creator, ...patch });

function model(answer: Partial<DraftResult> = {}) {
  const draft = vi.fn(async (_input: DraftInput): Promise<DraftResult> => ({ body: "Try half squats first.", modelVersion: "m1", promptVersion: "p1", ...answer }));
  const inner = { classify: vi.fn(), suggestDeal: vi.fn(), draft } as unknown as AiPipeline;
  return { draft, pipeline: withLeaveToMe(inner) };
}

describe("withLeaveToMe", () => {
  it("writes only the holding line on a topic the creator keeps, with no model call", async () => {
    const { pipeline, draft } = model();
    const result = await pipeline.draft(ask(KNEE));
    expect(draft).not.toHaveBeenCalled();
    expect(result.body).toBe(DEFAULT_HOLDING_LINE);
    expect(result.modelVersion).toBe(LEAVE_TO_ME_MODEL);
    expect(result.context?.leftToYou).toEqual({ id: "health", label: "Health and injury advice" });
  });

  it("changes nothing while the flag is off (no settings on the creator)", async () => {
    const { pipeline, draft } = model();
    expect((await pipeline.draft(ask(KNEE, { creator: { ...creator, leaveToMe: undefined } }))).body).toBe("Try half squats first.");
    expect(draft).toHaveBeenCalledOnce();
  });

  it("answers when asked to anyway, or when the person says what to write", async () => {
    for (const patch of [{ answerAnyway: true }, { instruction: "tell them to see a physio" }]) {
      const { pipeline, draft } = model();
      expect((await pipeline.draft(ask(KNEE, patch))).body).toBe("Try half squats first.");
      // The model isn't told about topics it must not act on.
      expect(draft.mock.calls[0]![0].creator.leaveToMe).toBeNull();
    }
  });

  it("keeps the line when only the style is steered", async () => {
    const { pipeline, draft } = model();
    expect((await pipeline.draft(ask(KNEE, { chips: ["shorter"], variants: 3 }))).body).toBe(DEFAULT_HOLDING_LINE);
    expect(draft).not.toHaveBeenCalled();
  });

  it("doesn't apply to follow-ups, deal messages or comment replies", async () => {
    for (const patch of [{ kind: "nudge" as const }, { purpose: "recap" as const }, { comment: { keyword: "PLAN" } }]) {
      const { pipeline, draft } = model();
      await pipeline.draft(ask(KNEE, patch));
      expect(draft).toHaveBeenCalledOnce();
    }
  });

  it("reads everything since the last reply, and nothing once it was answered", async () => {
    const { pipeline, draft } = model();
    const burst: DraftInput["threadHistory"] = [{ direction: "inbound", text: KNEE }, { direction: "inbound", text: "Also love your reels" }];
    expect((await pipeline.draft(ask("", { threadHistory: burst }))).context?.leftToYou?.id).toBe("health");
    await pipeline.draft(ask("", { threadHistory: [...burst, { direction: "outbound", text: "See a physio first" }, { direction: "inbound", text: "Thank you!" }] }));
    expect(draft).toHaveBeenCalledOnce();
  });

  it("reads the subject of a first email, and writes the line as an email", async () => {
    const { pipeline } = model();
    // Contracts start off; this creator turned them on.
    const keepsContracts = { ...creator, leaveToMe: { ...DEFAULT_LEAVE_TO_ME, topics: { ...DEFAULT_LEAVE_TO_ME.topics, contract: true } } };
    const email = ask("Hi Diya, details inside.", { channel: "email", subject: "Please sign the agreement", creator: keepsContracts });
    const result = await pipeline.draft(email);
    expect(result.context?.leftToYou?.id).toBe("contract");
    expect(result.body).toContain(DEFAULT_HOLDING_LINE);
    expect(result.body.startsWith("Hi")).toBe(true);
  });

  it("replaces the model's answer when it names a topic the rules missed, and ignores one that's off or unknown", async () => {
    const text = "Should I stretch before bed if I feel stiff?";
    const missed = await model({ leaveTopic: "health" }).pipeline.draft(ask(text));
    expect(missed).toMatchObject({ body: DEFAULT_HOLDING_LINE, modelVersion: "m1", context: { leftToYou: { id: "health" } } });
    for (const leaveTopic of ["discount", "made_up", null]) {
      expect((await model({ leaveTopic }).pipeline.draft(ask(text))).body).toBe("Try half squats first.");
    }
  });

  it("works in the local pipeline too", async () => {
    const pipeline = withLeaveToMe(new HeuristicPipeline());
    expect((await pipeline.draft(ask(KNEE))).body).toBe(DEFAULT_HOLDING_LINE);
    expect((await pipeline.draft(ask("Love your work!"))).context?.leftToYou).toBeUndefined();
  });

  it("still refuses an ignored handle and a creator without consent", async () => {
    const pipeline = withLeaveToMe(new HeuristicPipeline());
    await expect(pipeline.draft(ask(KNEE, { isIgnoredHandle: true }))).rejects.toThrow(/ignored/);
    await expect(pipeline.draft(ask(KNEE, { voiceConsent: false }))).rejects.toThrow(/consent/);
  });
});

describe("the prompt's share of it", () => {
  it("asks for a topic only with topics on, and lists only those", () => {
    expect(draftTool({ leaveToMe: null })).toBe(DRAFT_TOOL);
    const tool = draftTool(creator) as { input_schema: { properties: { leaveTopic?: { enum: string[] } }; required: string[] } };
    expect(tool.input_schema.properties.leaveTopic?.enum).toEqual(["none", "payment_dispute", "legal", "health"]);
    expect(tool.input_schema.required).toContain("leaveTopic");
    expect(buildDraftPrompt(ask("Hi")).user).toContain("<leave_to_creator>");
    expect(buildDraftPrompt(ask("Hi", { creator: { ...creator, leaveToMe: null } })).user).not.toContain("<leave_to_creator>");
  });

  it("reads the model's answer", () => {
    expect(parseDraftToolInput({ drafts: ["Hi"], missingFacts: [], leaveTopic: "legal" }, 1).leaveTopic).toBe("legal");
    expect(parseDraftToolInput({ drafts: ["Hi"], missingFacts: [], leaveTopic: "none" }, 1).leaveTopic).toBeNull();
    expect(parseDraftToolInput({ drafts: ["Hi"], missingFacts: [] }, 1).leaveTopic).toBeNull();
  });
});
