"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, Copy, Link2 } from "lucide-react";
import { copyText } from "../../lib/clipboard";
import type { CoverPiece, CreatorView } from "../../lib/creators";
import { errorMessage } from "../../lib/snapshot";
import { appStore, useCan } from "../../lib/use-demo";
import { Button, type ButtonVariant } from "../ui/button";
import { cx } from "../ui/cx";
import { Avatar } from "../ui/sender";
import { toast } from "../ui/toast";
import { CoverBand } from "./parts";

export interface PageTab<T extends string> { id: T; label: string; note?: string }

/** A creator's page top: their work across it, the face over that, who they are, what to do, then the tabs. */
export function CreatorHero<T extends string>({ view, title, line, pieces, actions, tabs, tab, onTab, label, back, phoneTabs = true, className }: {
  view: CreatorView;
  title: string;
  line: ReactNode;
  pieces: readonly CoverPiece[];
  actions: ReactNode;
  tabs: ReadonlyArray<PageTab<T>>;
  tab: T;
  onTab: (tab: T) => void;
  /** The tab list's name: "Diya's page". */
  label: string;
  /** The way back on a phone, where there are no breadcrumbs. */
  back?: { href: string; label: string };
  /** Your page lists its parts as links on a phone instead. */
  phoneTabs?: boolean;
  className?: string;
}) {
  const { creator } = view;
  return (
    <header className={cx("relative overflow-hidden rounded-card bg-surface shadow-card max-md:rounded-none", className)}>
      <CoverBand handle={creator.handle} pieces={pieces} muted={!creator.connected} className="h-[110px] md:h-[150px]" />
      {back && <Link href={back.href} className="dd-press dd-hit absolute left-3 top-3 inline-flex h-8 items-center gap-0.5 rounded-full bg-surface pl-1.5 pr-3 text-label font-semibold text-ink shadow-card md:hidden"><ChevronLeft aria-hidden size={18} />{back.label}</Link>}
      <div className="flex flex-col gap-3 px-4 pb-4 md:flex-row md:items-end md:gap-5 md:px-6 md:pb-5">
        <Avatar handle={creator.handle} name={creator.name} size={104} channel="instagram" className="-mt-12 rounded-full bg-surface ring-4 ring-surface max-md:scale-[0.88] max-md:-ml-1.5 max-md:-mb-2" />
        <div className="min-w-0 flex-1 md:pt-3">
          <h1 className="truncate text-[24px] font-semibold leading-8 tracking-[-0.025em] text-ink md:text-[26px]">{title}</h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-ink-2">{line}</div>
        </div>
        <div className="flex shrink-0 gap-2 max-md:mt-1 max-md:flex-wrap max-md:[&>*]:flex-1 max-md:[&>*]:px-2.5 max-md:[&>*]:text-[14px]">{actions}</div>
      </div>
      <Tabs tabs={tabs} tab={tab} onTab={onTab} label={label} className={phoneTabs ? undefined : "max-md:hidden"} />
    </header>
  );
}

function Tabs<T extends string>({ tabs, tab, onTab, label, className }: { tabs: ReadonlyArray<PageTab<T>>; tab: T; onTab: (tab: T) => void; label: string; className?: string }) {
  // Six tabs don't fit on a phone: the open one is always in view.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = list.current;
    const open = row?.querySelector<HTMLElement>(`#tab-${tab}`);
    if (row && open) row.scrollLeft = open.offsetLeft - (row.clientWidth - open.offsetWidth) / 2;
  }, [tab]);
  return (
    <div ref={list} role="tablist" aria-label={label} className={cx("dd-scroll-x relative flex gap-1 border-t border-hairline px-2 md:px-4", className)}
      onKeyDown={(event) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        const index = tabs.findIndex((item) => item.id === tab);
        const next = tabs[(index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length]!;
        onTab(next.id);
        event.currentTarget.querySelector<HTMLElement>(`#tab-${next.id}`)?.focus();
      }}>
      {tabs.map((item) => {
        const on = item.id === tab;
        return (
          <button key={item.id} id={`tab-${item.id}`} type="button" role="tab" aria-selected={on} aria-controls={`panel-${item.id}`} tabIndex={on ? 0 : -1} onClick={() => onTab(item.id)}
            className={cx("dd-press relative h-12 shrink-0 whitespace-nowrap px-3 text-[14px] font-semibold outline-offset-[-3px]", on ? "text-ink" : "text-ink-2 hover:text-ink")}>
            {item.label}{item.note && <>{" "}<span className="ml-0.5 text-caption font-medium text-ink-3">{item.note}</span></>}
            {on && <span aria-hidden className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-brand" />}
          </button>
        );
      })}
    </div>
  );
}

/** The tab in the address, so Back and links keep it; an unknown one opens the first. */
export function tabFrom<T extends string>(search: URLSearchParams | null, tabs: ReadonlyArray<PageTab<T>>): T {
  const asked = search?.get("tab");
  return tabs.find((item) => item.id === asked)?.id ?? tabs[0]!.id;
}
export function useTabSetter(base: string, first: string): (tab: string) => void {
  const router = useRouter();
  return (tab) => router.replace(tab === first ? base : `${base}?tab=${tab}`, { scroll: false });
}

export const rateCardUrl = (token: string): string => `${window.location.origin}/rates/${encodeURIComponent(token)}`;

/** Copies the creator's public link, making it first when there's none (the owner only). */
export function CopyLinkButton({ view, variant = "secondary", label = "Copy rate card link", makeLabel = "Make a rate card link", size = "md" }: { view: CreatorView; variant?: ButtonVariant; label?: string; makeLabel?: string; size?: "sm" | "md" }) {
  const canManage = useCan("manage_settings") === true;
  const [busy, setBusy] = useState(false);
  const token = view.creator.rateCardToken;
  if (token) return <Button variant={variant} size={size} icon={Copy} onClick={() => void copyText(rateCardUrl(token), "Link copied.")}>{label}</Button>;
  if (!canManage) return null;
  const make = async () => {
    setBusy(true);
    try {
      const made = await appStore.setRateCardLink(view.creator.id, true);
      if (made) toast("Link ready. Copy it into any chat.", { tone: "success", action: { label: "Copy", onClick: () => void copyText(rateCardUrl(made), "Link copied.") } });
    } catch (failure) {
      toast(errorMessage(failure, "That didn't work. Try again."), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return <Button variant={variant} size={size} icon={Link2} loading={busy} loadingLabel="Making it…" onClick={() => void make()}>{makeLabel}</Button>;
}
