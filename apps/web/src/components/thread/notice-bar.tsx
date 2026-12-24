import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cx } from "../ui/cx";

export type NoticeTone = "money" | "waiting" | "review";
const TONE: Record<NoticeTone, { box: string; icon: string }> = {
  money: { box: "bg-money-tint shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-money)_26%,transparent)]", icon: "bg-money text-on-money" },
  waiting: { box: "bg-waiting-tint shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-waiting)_28%,transparent)]", icon: "bg-surface text-waiting shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-waiting)_28%,transparent)]" },
  review: { box: "bg-review-tint shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--dd-review)_24%,transparent)]", icon: "bg-review text-white" },
};

/**
 * One thing Docky noticed, above the composer (Inbox guide 08 · A): an icon, what it is, the words it read, then one
 * action and a way to say no. On a phone the buttons take a row of their own and the main one fills it;
 * in a short window they stay beside the words when they fit, so the conversation keeps the height.
 */
export function NoticeBar({ tone, icon: Icon, title, detail, children, label }: { tone: NoticeTone; icon: LucideIcon; title: ReactNode; detail?: ReactNode; children?: ReactNode; label: string }) {
  const t = TONE[tone];
  return (
    <section aria-label={label} className={cx("flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-2xl py-2.5 pl-3.5 pr-3", t.box)}>
      <span aria-hidden className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", t.icon)}><Icon size={17} /></span>
      <div className="min-w-0 flex-1 basis-56 [@media(max-height:820px)]:basis-44">
        <p className="text-label font-semibold text-ink">{title}</p>
        {detail && <p className="truncate text-[13px] leading-5 text-ink-2">{detail}</p>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-1.5 max-sm:w-full max-sm:[&>button:first-child:not(:only-child)]:flex-1">{children}</div>}
    </section>
  );
}
