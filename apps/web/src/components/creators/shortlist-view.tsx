"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { dayIn, type MoneyContext, type PublicShortlist, type PublicShortlistCreator } from "@dealdock/core";
import { compactCount, formatDate, pluralize } from "../../lib/format";
import { freeWords } from "../../lib/shortlist";
import { errorMessage } from "../../lib/snapshot";
import { appStore, IS_DEMO_MODE } from "../../lib/use-demo";
import { Logo } from "../kit";
import { Button } from "../ui/button";
import { Skeleton } from "../ui/feedback";
import { MoneyValue } from "../ui/money-value";
import { Avatar } from "../ui/sender";

function Creator({ creator, ctx, locale, today }: { creator: PublicShortlistCreator; ctx: MoneyContext; locale: string; today: string }) {
  const free = freeWords(creator.freeFrom, today, locale);
  const facts = [
    creator.niche,
    creator.city,
    creator.followers !== null ? `${compactCount(creator.followers, locale)} followers` : null,
    creator.engagementPercent !== null ? `${creator.engagementPercent}% engagement` : null,
  ].filter(Boolean).join(" · ");
  return (
    <li className="overflow-hidden rounded-2xl bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4">
        <Avatar handle={creator.handle} size={44} />
        <div className="min-w-[112px] flex-1">
          <a href={`https://www.instagram.com/${encodeURIComponent(creator.handle)}/`} target="_blank" rel="noopener noreferrer" className="text-[16px] font-semibold text-ink hover:underline">@{creator.handle}</a>
          {facts && <p className="text-[14px] leading-5 text-ink-2">{facts}</p>}
        </div>
        {free && <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-inset px-3 text-label font-semibold text-ink">{free}</span>}
      </div>
      <ul aria-label={`Prices for @${creator.handle}`} className="divide-y divide-hairline border-t border-hairline">
        {creator.offers === null ? (
          <li className="flex justify-between gap-3 px-4 py-3 text-[15px]"><span className="text-ink-2">Price</span><span className="font-semibold text-ink">On request</span></li>
        ) : creator.offers.map((offer, index) => (
          <li key={`${offer.name}-${index}`} className="flex items-baseline justify-between gap-3 px-4 py-3 text-[15px]">
            <span className="min-w-0 text-ink-2">{offer.name}</span>
            <span className="shrink-0 font-semibold text-ink">
              {offer.priceMinMinor !== null
                ? <><MoneyValue minor={offer.priceMinMinor} mode="exact" ctx={ctx} />{offer.priceMaxMinor !== null && offer.priceMaxMinor !== offer.priceMinMinor && <>–<MoneyValue minor={offer.priceMaxMinor} mode="exact" ctx={ctx} /></>}</>
                : offer.priceMaxMinor !== null ? <>Up to <MoneyValue minor={offer.priceMaxMinor} mode="exact" ctx={ctx} /></> : "On request"}
            </span>
          </li>
        ))}
      </ul>
    </li>
  );
}

/** The page a brand opens: who it's from, what it's for, and each creator with a date and prices. Also the live preview while it's being made. */
export function ShortlistBody({ page, heading: Title = "h1" }: { page: PublicShortlist; heading?: "h1" | "h2" }) {
  const ctx: MoneyContext = { currency: page.currencyCode, locale: page.locale };
  const today = dayIn(Date.now(), page.timeZone);
  return (
    <div>
      <p className="flex items-center gap-2 text-[14px] text-ink-2"><Logo size={18} />{page.from} · {formatDate(page.createdAt, page.locale, page.timeZone, { day: "numeric", month: "long", year: "numeric" })}</p>
      <Title className="mt-3 text-[26px] font-semibold leading-8 tracking-[-0.03em] text-ink">{page.creators.length} {pluralize(page.creators.length, "creator")} for {page.brandName}</Title>
      {page.note && <p className="mt-1.5 text-[15px] leading-6 text-ink-2">For {page.note}</p>}
      <p className="mt-1 text-[15px] leading-6 text-ink-2">Reply in your chat with {page.from} to book.</p>
      <ul aria-label="Creators" className="mt-5 flex flex-col gap-3">{page.creators.map((creator) => <Creator key={creator.handle} creator={creator} ctx={ctx} locale={page.locale} today={today} />)}</ul>
      {page.creators.some((creator) => creator.offers) && <p className="mt-4 text-center text-caption text-ink-3">{page.currencyCode === "INR" ? "Prices are before GST" : "Prices are before tax"}</p>}
    </div>
  );
}

type Load = { status: "loading" } | { status: "ready"; page: PublicShortlist } | { status: "gone" } | { status: "error"; message: string };

/** The shortlist behind its private link: public, read-only, and gone once it's turned off or runs out. */
export function ShortlistView({ token }: { token: string }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setLoad({ status: "loading" });
    appStore.loadPublicShortlist(token).then(
      (page) => { if (active) setLoad(page ? { status: "ready", page } : { status: "gone" }); },
      (failure: unknown) => { if (active) setLoad({ status: "error", message: errorMessage(failure, "This page didn't load. Try again in a moment.") }); },
    );
    return () => { active = false; };
  }, [token, attempt]);
  return (
    <main id="main-content" className="min-h-dvh bg-canvas px-4 pb-16 pt-[max(env(safe-area-inset-top),24px)] md:pt-12">
      <div className="mx-auto w-full max-w-[560px]">
        {IS_DEMO_MODE && <p role="note" className="mb-4 text-center text-caption text-ink-3">Demo · fictional data</p>}
        {load.status === "loading" ? (
          <div aria-busy="true" aria-label="Loading the page" className="flex flex-col gap-3"><Skeleton className="h-24 rounded-card" /><Skeleton className="h-40 rounded-card" /><Skeleton className="h-40 rounded-card" /></div>
        ) : load.status === "ready" ? <ShortlistBody page={load.page} /> : (
          <section className="flex min-h-[60dvh] flex-col items-center justify-center text-center">
            <Logo size={48} variant="tile" />
            <h1 className="mt-6 text-title text-ink">{load.status === "gone" ? "This page isn't available." : "This page didn't load."}</h1>
            <p className="mt-2 max-w-sm text-body text-ink-2">{load.status === "gone" ? "The link was turned off or has run out. Ask for a new one in your chat." : load.message}</p>
            {load.status === "error" && <Button variant="primary" icon={RefreshCw} className="mt-5" onClick={() => setAttempt((count) => count + 1)}>Try again</Button>}
          </section>
        )}
      </div>
    </main>
  );
}
