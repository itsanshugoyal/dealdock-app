"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cx } from "./cx";
import { Menu } from "./menu";
import { Avatar } from "./sender";

export interface PickableCreator {
  id: string;
  handle: string;
  /** Quiet, at the end of the creator's row ("14", "₹99,000"). */
  note?: ReactNode;
  /** Instagram needs reconnecting: said in amber in place of the note. */
  reconnect?: boolean;
}

const Faces = ({ creators, size }: { creators: readonly PickableCreator[]; size: 20 | 22 }) => (
  <span aria-hidden className="flex shrink-0 -space-x-1.5">
    {creators.slice(0, 3).map((item) => <Avatar key={item.id} handle={item.handle} size={size} className="rounded-full ring-2 ring-surface" />)}
  </span>
);

/**
 * Whose page this is, on Roster: faces and a name, opening a short menu of faces with what each creator has waiting.
 * The same control on the Inbox, Deals, Revenue and Docky; `compact` (the Inbox's narrow list) shows faces alone.
 */
export function CreatorPicker({ label, creators, value, onPick, allNote = null, compact = false, short = false, className }: {
  label: string;
  creators: readonly PickableCreator[];
  value: string | null | undefined;
  onPick: (id: string | null) => void;
  /** Beside "All creators" ("16 need you"). */
  allNote?: ReactNode;
  compact?: boolean;
  /** "All" instead of "All creators" on a phone, where it shares its line. */
  short?: boolean;
  className?: string;
}) {
  const picked = creators.find((item) => item.id === value) ?? null;
  if (creators.length < 2) return null;
  return (
    <Menu
      label={label}
      align="end"
      items={[
        { label: "All creators", leading: <span className="inline-flex w-12 shrink-0"><Faces creators={creators} size={20} /></span>, note: allNote, checked: !picked, onSelect: () => onPick(null) },
        ...creators.map((item) => ({
          label: `@${item.handle}`,
          leading: <span className="inline-flex w-12 shrink-0"><Avatar handle={item.handle} size={24} /></span>,
          note: item.reconnect ? <span className="font-semibold text-waiting">Reconnect</span> : item.note,
          checked: picked?.id === item.id,
          onSelect: () => onPick(item.id),
        })),
      ]}
      trigger={(props) => (
        <button type="button" {...props} aria-label={`${label}: ${picked ? `@${picked.handle}` : "All creators"}`} className={cx("dd-press inline-flex h-9 shrink-0 items-center gap-2 rounded-[10px] bg-surface pl-2 pr-2.5 text-[13.5px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--dd-border),var(--dd-shadow-control)] hover:bg-inset max-md:h-11", compact && "max-w-44 gap-1.5 pr-2", className)}>
          <Faces creators={picked ? [picked] : creators} size={22} />
          {(picked || !compact) && <span className="max-w-40 truncate">{picked ? `@${picked.handle}` : <>All<span className={cx(short && "max-sm:sr-only")}> creators</span></>}</span>}
          <ChevronDown aria-hidden size={14} className="shrink-0 text-ink-3" />
        </button>
      )}
    />
  );
}
