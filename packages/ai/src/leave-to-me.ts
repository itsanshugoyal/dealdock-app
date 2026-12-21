import { activeLeaveTopics, leaveTopicOf, ClassificationLabel, type LeaveToMe, type LeaveTopic } from "@dealdock/core";
import { buildDraftPrompt, messageText, PROMPT_VERSION } from "./prompts";
import type { AiPipeline, DraftInput, DraftResult } from "./types";

/**
 * Leave to me (flag leaveToMe): on a topic the creator keeps, a reply draft is
 * only their holding line. The rules in core decide first and no model is
 * called. The model can also name a topic the rules missed (`leaveTopic`);
 * its answer is then thrown away for the same line. Either way the draft says
 * which topic it was (context.leftToYou), so the conversation is marked.
 */

/** Stamped as the model of a draft no model wrote. */
export const LEAVE_TO_ME_MODEL = "rule:leave-to-me";

/** Everything they wrote since the creator's last message; nothing once it was answered. */
export function unansweredText(input: Pick<DraftInput, "threadHistory" | "channel" | "subject">): string {
  const lastOut = input.threadHistory.map((message) => message.direction).lastIndexOf("outbound");
  const waiting = input.threadHistory.slice(lastOut + 1).filter((message) => message.direction === "inbound").map(messageText);
  // A subject speaks for the first email only: "Re: contract" stays on a thread long after it was dealt with.
  const subject = waiting.length && lastOut === -1 && input.channel === "email" ? input.subject?.trim() : null;
  return [...(subject ? [subject] : []), ...waiting].join("\n");
}

/** Whether this draft is one the topics apply to: a fresh reply nobody has steered with words or asked for anyway. */
function applies(input: DraftInput): input is DraftInput & { creator: { leaveToMe: LeaveToMe } } {
  return Boolean(input.creator.leaveToMe) && input.kind === "reply" && !input.purpose && !input.comment && !input.answerAnyway && !input.instruction?.trim();
}

function holdingDraft(input: DraftInput, settings: LeaveToMe, topic: LeaveTopic, stamp: Pick<DraftResult, "modelVersion" | "promptVersion">): DraftResult {
  const { email, context } = buildDraftPrompt(input);
  const line = settings.holdingLine;
  return {
    // The creator's words, exactly. An email only gets its greeting and their name around them.
    body: email ? [`Hi${email.theirName ? ` ${email.theirName}` : ""},`, line, ...(email.creatorName ? [email.creatorName] : [])].join("\n\n") : line,
    alternatives: [],
    context: { ...context, rules: [], exemplars: [], offers: [], lessons: [], missingFacts: [], leftToYou: topic },
    lintViolations: [],
    ...stamp,
  };
}

/** Every configured pipeline goes through this; without settings on the creator (the flag is off) it changes nothing. */
export function withLeaveToMe(pipeline: AiPipeline): AiPipeline {
  // Only drafting changes: everything else, and what kind of pipeline this is, comes from the one it wraps.
  return Object.assign(Object.create(pipeline) as AiPipeline, {
    draft: async (input: DraftInput): Promise<DraftResult> => {
      if (!input.creator.leaveToMe) return pipeline.draft(input);
      if (!applies(input)) return pipeline.draft({ ...input, creator: { ...input.creator, leaveToMe: null } });
      // The pipelines' own refusals (ignored handle, no consent) still come first.
      const blocked = input.isIgnoredHandle || input.voiceConsent === false;
      const settings = input.creator.leaveToMe;
      const label = ClassificationLabel.safeParse(input.classificationLabel).data ?? null;
      const said = unansweredText(input);
      const topic = blocked ? null : leaveTopicOf(said, settings, label);
      if (topic) return holdingDraft(input, settings, topic, { modelVersion: LEAVE_TO_ME_MODEL, promptVersion: PROMPT_VERSION });
      const result = await pipeline.draft(input);
      const named = said ? activeLeaveTopics(settings).find((item) => item.id === result.leaveTopic) : undefined;
      return named ? holdingDraft(input, settings, named, { modelVersion: result.modelVersion, promptVersion: result.promptVersion }) : result;
    },
  });
}
