import { CalendarPlus, ChartNoAxesCombined, ChevronRight, CircleCheck, Copy, FilePlus2, Link2, ListChecks, PenLine, RefreshCw, type LucideIcon } from "lucide-react";
import type { NextUpAction } from "../../lib/next-up-rows";

/** One icon per action, the same on Needs you, the deals table, the board and the deal page. */
export const ACTION_ICON: Record<NextUpAction, LucideIcon> = {
  reminder: PenLine, share: Link2, copy_review_link: Copy, share_next: Link2, checklist: ListChecks, create_invoice: FilePlus2,
  copy_results: Copy, save_numbers: ChartNoAxesCombined, mark_done: CircleCheck, open_piece: ChevronRight, add_dates: CalendarPlus, pitch: RefreshCw, copy_invoice_link: Link2,
};
