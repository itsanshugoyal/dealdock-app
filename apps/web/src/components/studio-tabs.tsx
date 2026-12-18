"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { studioTab, studioTabs } from "../lib/frame";
import { useFeature } from "../lib/use-demo";
import { cx } from "./ui/cx";

/**
 * Studio's tabs (frame, 16 Dec): Voice · Offers · About you, the last only while `creatorKnowledge`
 * is on. Each keeps its own address (/voice, /offers, /about-you), so links, the palette and
 * shortcuts still land on their tab; the rail lights Studio on all three. The creator picked on
 * Roster carries between Voice and About you.
 */
export function StudioTabs() {
  return <Suspense fallback={<Tabs account={null} />}><WithAccount /></Suspense>;
}

function WithAccount() {
  const params = useSearchParams();
  return <Tabs account={params?.get("account") ?? null} />;
}

function Tabs({ account }: { account: string | null }) {
  const pathname = usePathname() ?? "";
  const aboutYou = useFeature("creatorKnowledge");
  const current = studioTab(pathname);
  // The tab just clicked lights at once, until its page arrives.
  const [pending, setPending] = useState<{ id: string; from: string } | null>(null);
  const lit = pending && pending.from === pathname ? pending.id : current;
  return (
    <nav aria-label="Studio" className="border-b border-hairline">
      <ul className="-mb-px flex gap-6">
        {studioTabs(aboutYou).map((tab) => {
          const active = lit === tab.id;
          const href = account && tab.id !== "offers" ? `${tab.href}?account=${encodeURIComponent(account)}` : tab.href;
          return (
            <li key={tab.id}>
              <Link
                href={href}
                onNavigate={() => setPending({ id: tab.id, from: pathname })}
                aria-current={current === tab.id ? "page" : undefined}
                className={cx("dd-press relative inline-flex h-11 items-center text-[14px] font-semibold md:h-10", active ? "text-ink" : "text-ink-3 hover:text-ink")}
              >
                {tab.label}
                <span aria-hidden className={cx("absolute inset-x-0 bottom-0 h-0.5 rounded-full", active ? "bg-ink" : "bg-transparent")} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
