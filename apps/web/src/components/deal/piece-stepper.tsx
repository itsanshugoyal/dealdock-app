import { Check } from "lucide-react";
import type { PieceStage } from "@dealdock/core";
import { stepTone, type PieceStep } from "../../lib/piece-steps";
import { cx } from "../ui/cx";

const TEXT = { neutral: "text-ink", review: "text-review", info: "text-info", ink: "text-ink" } as const;
const FILL = {
  neutral: "bg-ink-2 shadow-[0_0_0_4px_var(--dd-inset)]",
  review: "bg-review shadow-[0_0_0_4px_var(--dd-review-tint)]",
  info: "bg-info shadow-[0_0_0_4px_var(--dd-info-tint)]",
  ink: "bg-primary shadow-[0_0_0_4px_var(--dd-inset)]",
} as const;

/**
 * A piece's steps in a row (08 · B1). Done: an ink check on a solid connector. Current: filled in the stage's
 * colour, with a soft ring. Next: hollow, with a dashed connector (the only place dashes appear: a step that hasn't happened).
 */
export function PieceStepper({ steps, stage, className }: { steps: readonly PieceStep[]; stage: PieceStage; className?: string }) {
  const tone = stepTone(stage);
  return (
    <ol aria-label="Steps" className={cx("grid w-full gap-x-1", className)} style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map((step, index) => (
        <li key={step.id} aria-current={step.state === "current" ? "step" : undefined} className="relative flex min-w-0 flex-col items-start gap-0.5 text-left">
          <span className="relative mb-1.5 flex h-5 w-full items-center">
            {index > 0 && <span aria-hidden className={cx("absolute top-1/2 h-0 -translate-y-1/2 border-t-2", steps[index - 1]!.state === "done" ? "border-solid border-primary" : "border-dashed border-edge")} style={{ left: "calc(-100% + 18px)", width: "calc(100% - 24px)" }} />}
            <span
              aria-hidden
              className={cx(
                "relative z-10 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full",
                step.state === "done" && "bg-primary text-on-primary",
                step.state === "current" && FILL[tone],
                step.state === "next" && "border-2 border-edge bg-surface",
              )}
            >
              {step.state === "done" && <Check size={11} strokeWidth={3} />}
            </span>
          </span>
          <span className={cx("max-w-full break-words text-[12.5px] font-semibold leading-[18px] max-sm:text-[11px] max-sm:leading-[14px] sm:truncate", step.state === "current" ? TEXT[tone] : step.state === "next" ? "text-ink-2" : "text-ink")}>{step.label}</span>
          {step.when && <span className="max-w-full break-words text-[11.5px] leading-4 text-ink-3 max-sm:text-[11px] max-sm:leading-[14px] sm:truncate">{step.when}</span>}
          <span className="sr-only">{step.state === "done" ? "done" : step.state === "current" ? "current step" : "not yet"}</span>
        </li>
      ))}
    </ol>
  );
}
