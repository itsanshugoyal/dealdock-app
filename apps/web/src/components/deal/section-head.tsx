import type { ReactNode } from "react";

/** The head every section of the opened deal shares (06): a title, an optional count, one line in words, and a trailing action. */
export function SectionHead({ id, title, count, summary, action }: { id: string; title: string; count?: number | null; summary?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 px-1">
      <div className="min-w-0">
        <h2 id={id} className="flex items-center gap-2 text-[19px] font-semibold leading-6 tracking-[-0.01em] text-ink">
          {title}
          {count !== undefined && count !== null && <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-inset px-1.5 text-label font-semibold text-ink-2">{count}</span>}
        </h2>
        {summary && <p className="mt-1 text-[14px] leading-5 text-ink-2">{summary}</p>}
      </div>
      {action}
    </div>
  );
}
