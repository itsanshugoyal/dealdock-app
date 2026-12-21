import type { ReactNode } from "react";
import { Count } from "../ui/card-head";

/** The head every section of the opened deal shares (06): a title, an optional count, one line in words, and a trailing action. */
export function SectionHead({ id, title, count, summary, action }: { id: string; title: string; count?: number | null; summary?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2.5 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 px-1">
      <div className="min-w-0">
        <h2 id={id} className="flex items-center gap-2 text-[18px] font-[650] leading-6 tracking-[-0.02em] text-ink">
          {title}
          {count !== undefined && count !== null && <Count className="!bg-fill">{count}</Count>}
        </h2>
        {summary && <p className="mt-1 text-[13.5px] leading-5 text-ink-2">{summary}</p>}
      </div>
      {action}
    </div>
  );
}
