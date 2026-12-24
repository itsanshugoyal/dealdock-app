/**
 * @dealdock/ai — configured Groq or Claude pipeline (ARCHITECTURE.md §5).
 * Classification, drafting and style learning are version-stamped. The worker
 * persists results; this package does not access the database or send messages.
 */

export * from "./types";
export { PROMPT_VERSION, buildDraftPrompt, type DraftPrompt } from "./prompts";
export { ClaudePipeline } from "./claude-pipeline";
export { GroqPipeline } from "./groq-pipeline";
export { configuredFallbackProvider, configuredModelProvider, DEFAULT_GROQ_MODEL, DEFAULT_OPENAI_MODEL } from "./provider";
export { AiProviderError, GroqRateLimitError } from "./groq-client";
export { suggestDealHeuristically } from "./deal-suggestion";
export { HeuristicPipeline, HEURISTIC_MODEL_VERSION } from "./heuristic-pipeline";
export {
  distillEditRules,
  extractStyleCard,
  heuristicStyleCard,
  validateDistilledRules,
  type DistillationEdit,
  type DistilledRule,
  type StyleCardResult,
} from "./voice";
export * from "./style-learning";
export * from "./style-retrieval";
export * from "./style-text";
export * from "./draft-context";
export * from "./comment-reply";
export { LEAVE_TO_ME_MODEL, withLeaveToMe } from "./leave-to-me";

import { ClaudePipeline } from "./claude-pipeline";
import { AiProviderError, GroqRateLimitError } from "./groq-client";
import { HeuristicPipeline } from "./heuristic-pipeline";
import { GroqPipeline } from "./groq-pipeline";
import { withLeaveToMe } from "./leave-to-me";
import { configuredFallbackProvider, configuredModelProvider, type ModelProvider } from "./provider";
import type { AiPipeline } from "./types";

function pipelineFor(provider: ModelProvider): AiPipeline {
  return provider === "anthropic" ? new ClaudePipeline() : new GroqPipeline({ vendor: provider });
}

/**
 * The fallback answers only when the primary call fails (outage, rate limit, bad output). Every result
 * carries its own model stamp, so which provider answered stays visible, and each primary failure is
 * logged with its status: a dead key would otherwise go unseen behind the fallback. If both fail, a rate
 * limit wins, because it passes and the job can wait for it; else the primary's error is the one reported.
 */
export function withFallback(primary: AiPipeline, fallback: AiPipeline): AiPipeline {
  const attempt = async <T>(run: (pipeline: AiPipeline) => Promise<T>): Promise<T> => {
    try {
      return await run(primary);
    } catch (error) {
      const failure = error as { name?: string; status?: number | null };
      const status = error instanceof GroqRateLimitError ? 429 : error instanceof AiProviderError ? error.status : failure.status ?? null;
      console.warn(JSON.stringify({ level: "warn", msg: "main AI provider failed, asking the fallback", name: failure.name ?? "Error", status, at: new Date().toISOString() }));
      try {
        return await run(fallback);
      } catch (second) {
        throw second instanceof GroqRateLimitError && !(error instanceof GroqRateLimitError) ? second : error;
      }
    }
  };
  return {
    classify: (input) => attempt((pipeline) => pipeline.classify(input)),
    draft: (input) => attempt((pipeline) => pipeline.draft(input)),
    suggestDeal: (input) => attempt((pipeline) => pipeline.suggestDeal(input)),
  };
}

/**
 * Production may never silently substitute a keyword classifier for the
 * configured model. The fallback is intentionally opt-in for tests and local
 * visual demos, and every fallback result remains version-stamped.
 */
export function createPipeline(options: { allowHeuristic?: boolean } = {}): AiPipeline {
  const provider = configuredModelProvider();
  if (provider) {
    const fallback = configuredFallbackProvider();
    const primary = pipelineFor(provider);
    return withLeaveToMe(fallback && fallback !== provider ? withFallback(primary, pipelineFor(fallback)) : primary);
  }

  const explicitlyAllowed =
    process.env.NODE_ENV !== "production" &&
    (options.allowHeuristic === true || process.env.DEALDOCK_AI_MODE === "heuristic");
  if (explicitlyAllowed) return withLeaveToMe(new HeuristicPipeline());

  throw new Error(
    "AI model is not configured. Set GROQ_API_KEY, OPENAI_API_KEY or ANTHROPIC_API_KEY and model names; " +
      "heuristic mode is development/test-only (DEALDOCK_AI_MODE=heuristic)."
  );
}
export { readDealHeuristically, mergeDealRead, isReadLabel, type DealReadInput } from "./deal-read";
