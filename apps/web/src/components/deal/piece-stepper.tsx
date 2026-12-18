import { Check } from "lucide-react";
import type { PieceStage } from "@dealdock/core";
import { stepTone, type PieceStep } from "../../lib/piece-steps";
import { cx } from "../ui/cx";

const RING = { neutral: "border-ink-3 text-ink-2", review: "border-review text-review", info: "border-info text-info", ink: "border-primary text-ink" } as const;
const FILL = { neutral: "bg-ink-3", review: "bg-review", info: "bg-info", ink: "bg-primary" } as const;

/**
 * A piece's steps in a row (08 · B1). Done: an ink check on a solid connector. Current: a ring in the stage's
 * colour. Next: hollow, with a dashed connector (the only place dashes appear: a step that hasn't happened).
 */
export function PieceStepper({ steps, stage, className }: { steps: readonly PieceStep[]; stage: PieceStage; className?: string }) {
  const tone = stepTone(stage);
  return (
    <ol aria-label="Steps" className={cx("grid w-full gap-x-1", className)} style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map((step, index) => (
        <li key={step.id} aria-current={step.state === "current" ? "step" : undefined} className="relative flex min-w-0 flex-col items-start gap-1.5 text-left">
          <span className="relative flex h-5 w-full items-center">
            {index > 0 && <span aria-hidden className={cx("absolute top-1/2 h-0 -translate-y-1/2 border-t-2", steps[index - 1]!.state === "done" ? "border-solid border-primary" : "border-dashed border-edge")} style={{ left: "calc(-100% + 6px)", width: "calc(100% - 6px)" }} />}
            <span
              aria-hidden
              className={cx(
                "relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
                step.state === "done" && "bg-primary text-on-primary",
                step.state === "current" && cx("border-[3px] bg-surface", RING[tone]),
                step.state === "next" && "border-2 border-edge bg-surface",
              )}
            >
              {step.state === "done" && <Check size={12} strokeWidth={3} />}
              {step.state === "current" && <span className={cx("h-1.5 w-1.5 rounded-full", FILL[tone])} />}
            </span>
          </span>
          <span className={cx("max-w-full break-words text-label font-semibold max-sm:text-[11px] max-sm:leading-[14px] sm:truncate", step.state === "current" ? RING[tone].split(" ")[1] : step.state === "next" ? "text-ink-2" : "text-ink")}>{step.label}</span>
          {step.when && <span className="max-w-full break-words text-caption text-ink-3 max-sm:text-[11px] max-sm:leading-[14px] sm:truncate">{step.when}</span>}
          <span className="sr-only">{step.state === "done" ? "done" : step.state === "current" ? "current step" : "not yet"}</span>
        </li>
      ))}
    </ol>
  );
}
