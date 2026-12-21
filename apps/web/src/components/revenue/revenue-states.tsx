"use client";

import Link from "next/link";
import { CloudOff, Inbox, Plus, RefreshCw } from "lucide-react";
import { Docky } from "../docky";
import { ConnectInstagramButton } from "../needs-instagram";
import { Button, buttonClasses } from "../ui/button";
import { Skeleton } from "../ui/feedback";

/** 02 · A1: the whole page is one card while the workspace has no sales and no deals at all. */
export function FirstRun({ onRecord, canRecord, connect }: { onRecord: () => void; canRecord: boolean; /** No creator to record a deal for yet: connecting Instagram comes first. */ connect: boolean }) {
  return (
    <section aria-labelledby="rev-first" className="mx-4 flex flex-col items-center rounded-card bg-surface px-6 py-14 text-center shadow-card md:mx-8">
      <Docky size={72} mood="happy" />
      <h2 id="rev-first" className="mt-4 text-title text-ink">Your money will show up here</h2>
      <p className="mt-2 max-w-lg text-body text-ink-2">When a deal is agreed, record it. When the brand pays, mark it paid. Revenue then shows what you earned, what&apos;s still owed to you and what to hand your accountant.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {connect ? <ConnectInstagramButton /> : (
          <>
            <Button variant="primary" icon={Plus} disabled={!canRecord} onClick={onRecord}>Record a deal</Button>
            <Link href="/inbox" className={buttonClasses({ variant: "secondary" })}><Inbox aria-hidden size={16} />Open inbox</Link>
          </>
        )}
      </div>
      <p className="mt-4 text-caption text-ink-3">Most people record their first deal from a conversation in Inbox.</p>
    </section>
  );
}

/** 02 · A8: only with no cached copy. */
export function CouldNotLoad({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="mx-4 flex min-h-[50dvh] flex-col items-center justify-center rounded-card bg-surface px-6 py-14 text-center shadow-card md:mx-8">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-inset text-ink-2"><CloudOff aria-hidden size={26} /></span>
      <h2 className="mt-4 text-title text-ink">Couldn&apos;t load Revenue</h2>
      <p className="mt-2 max-w-md text-body text-ink-2">Check your connection, then try again. Your sales and invoices are safe; nothing was changed.</p>
      <Button className="mt-5" variant="primary" size="lg" icon={RefreshCw} onClick={onRetry}>Try again</Button>
    </section>
  );
}

/** A table's loading rows, in the table's own shape (02 · A7). */
export function RowsLoading({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4" aria-label="Loading" role="status">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3"><Skeleton className="h-8 w-8 rounded-full" /><Skeleton className="h-4 flex-1" /><Skeleton className="h-4 w-24" /></div>
      ))}
    </div>
  );
}
