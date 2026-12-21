"use client";

import { useEffect, useState } from "react";
import { dayIn, LABEL_FOR_DEAL_TYPE, OFFER_ADD_ONS, type MoneyContext, type PublicBrandPage, type PublicRateCard, type PublicRateCardOffer } from "@dealdock/core";
import { CalendarCheck, ExternalLink, RefreshCw } from "lucide-react";
import { dayLong } from "../lib/creators";
import { shortPieceName } from "../lib/deal-words";
import { compactCount, dealTypeText } from "../lib/format";
import { errorMessage } from "../lib/snapshot";
import { appStore, IS_DEMO_MODE } from "../lib/use-demo";
import { CoverArt, CoverBand } from "./creators/parts";
import { HeroCard, Logo } from "./kit";
import { MediaKitStats } from "./instagram-profile";
import { Button, buttonClasses } from "./ui/button";
import { ChannelMark } from "./ui/channel-mark";
import { cx } from "./ui/cx";
import { Skeleton } from "./ui/feedback";
import { LABEL_META } from "./ui/label-chip";
import { MoneyValue } from "./ui/money-value";
import { Avatar } from "./ui/sender";

type Load = { status: "loading" } | { status: "ready"; card: PublicRateCard } | { status: "gone" } | { status: "error"; message: string };

/**
 * A creator's rate card behind their private link, as a brand sees it: the
 * creator, then each active offer with its price, what's included, when it's
 * available, its add-on prices and its link. Nothing internal, and a plain
 * "not available" once the link is turned off or replaced.
 */
export function RateCardView({ token }: { token: string }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setLoad({ status: "loading" });
    appStore.loadPublicRateCard(token).then(
      (card) => { if (active) setLoad(card ? { status: "ready", card } : { status: "gone" }); },
      (failure: unknown) => { if (active) setLoad({ status: "error", message: errorMessage(failure, "This rate card didn't load. Try again in a moment.") }); },
    );
    return () => { active = false; };
  }, [token, attempt]);

  return (
    <main id="main-content" className="min-h-dvh bg-canvas px-4 pb-16 pt-[max(env(safe-area-inset-top),24px)] md:pt-12">
      <div className="mx-auto w-full max-w-[640px]">
        {IS_DEMO_MODE && <p role="note" className="mb-4 text-center text-caption text-ink-3">Demo · fictional data</p>}
        {load.status === "loading" ? (
          <div aria-busy="true" aria-label="Loading the rate card" className="flex flex-col gap-3">
            <Skeleton className="h-[148px] rounded-card" />
            <Skeleton className="h-[180px] rounded-card" />
            <Skeleton className="h-[180px] rounded-card" />
          </div>
        ) : load.status === "gone" ? (
          <section className="flex min-h-[60dvh] flex-col items-center justify-center text-center">
            <Logo size={48} variant="tile" />
            <h1 className="mt-6 text-title text-ink">This rate card isn&apos;t available.</h1>
            <p className="mt-2 max-w-sm text-body text-ink-2">The link was turned off or replaced. Ask the creator for their current rate card.</p>
          </section>
        ) : load.status === "error" ? (
          <section className="flex min-h-[60dvh] flex-col items-center justify-center text-center">
            <h1 className="text-title text-ink">This rate card didn&apos;t load.</h1>
            <p className="mt-2 max-w-sm text-body text-ink-2">{load.message}</p>
            <Button className="mt-5" variant="primary" icon={RefreshCw} onClick={() => setAttempt((count) => count + 1)}>Try again</Button>
          </section>
        ) : (
          <RateCardBody card={load.card} />
        )}
      </div>
    </main>
  );
}

/** The card itself: the plain rate card, or the fuller page once the creator picked parts for it. `compact` is the preview beside the choices. */
export function RateCardBody({ card, compact = false }: { card: PublicRateCard; compact?: boolean }) {
  const ctx: MoneyContext = { currency: card.currencyCode, locale: card.locale };
  if (card.page) return <BrandPageCard card={card} page={card.page} ctx={ctx} compact={compact} />;
  return <div className={compact ? "p-3" : undefined}><PlainCard card={card} ctx={ctx} /></div>;
}

/** The public page with the parts a creator picked (flag brandPage): posts, what they do, numbers, prices, the first free day and brands. */
function BrandPageCard({ card, page, ctx, compact }: { card: PublicRateCard; page: PublicBrandPage; ctx: MoneyContext; compact: boolean }) {
  const pieces = page.posts.map((post, index) => ({ key: `${post.url}-${index}`, label: post.label, format: post.format, brand: post.brand }));
  const numbers = [
    ...(card.stats?.followers != null ? [["Followers", compactCount(card.stats.followers, card.locale)]] : []),
    ...(card.stats?.engagementPercent != null ? [["Engagement", `${card.stats.engagementPercent}%`]] : []),
    ...(card.stats?.avgLikes != null ? [["Average likes", compactCount(card.stats.avgLikes, card.locale)]] : []),
  ];
  const line = [page.niche, page.city].filter(Boolean).join(" · ");
  const free = page.freeFrom === null ? null : page.freeFrom <= dayIn(Date.now(), "Asia/Kolkata") ? "Free to book now" : `Free from ${dayLong(page.freeFrom, card.locale)}`;
  return (
    <>
      <section aria-label={`@${card.handle}`} className={cx("overflow-hidden bg-surface", !compact && "rounded-card shadow-card")}>
        <CoverBand handle={card.handle} pieces={pieces} count={4} className="h-[104px]" />
        <div className="px-4 pb-5 sm:px-5">
          <Avatar handle={card.handle} size={72} className="-mt-9 rounded-full bg-surface ring-4 ring-surface" />
          <h1 className={cx("mt-2 truncate font-semibold tracking-[-0.02em] text-ink", compact ? "text-[19px] leading-6" : "text-[24px] leading-8")}>@{card.handle}</h1>
          {line && <p className="mt-0.5 text-[14px] text-ink-2">{line}</p>}
          {numbers.length > 0 && <dl className="mt-4 flex gap-7">{numbers.map(([label, value]) => <div key={label}><dd className="text-[18px] font-semibold leading-6 tracking-[-0.02em] text-ink">{value}</dd><dt className="text-caption text-ink-3">{label}</dt></div>)}</dl>}
          {free && <p className="mt-4 flex items-center gap-2 rounded-xl bg-inset px-3.5 py-3 text-[15px] font-semibold text-ink"><CalendarCheck aria-hidden size={18} className="text-ink-2" />{free}</p>}
          {compact && card.offers.length > 0 && (
            <ul aria-label="Offers" className="mt-4 divide-y divide-hairline border-t border-hairline">
              {card.offers.slice(0, 3).map((offer, index) => <li key={`${offer.name}-${index}`} className="flex items-baseline justify-between gap-3 py-2.5 text-[14px]"><span className="min-w-0 truncate text-ink">{offer.name}</span><span className="shrink-0 font-semibold text-ink"><OfferPrice offer={offer} ctx={ctx} /></span></li>)}
              {card.offers.length > 3 && <li className="py-2.5 text-[14px] text-ink-3">{card.offers.length - 3} more</li>}
            </ul>
          )}
          {compact && <Brands brands={page.brands} />}
        </div>
      </section>
      {!compact && (
        <>
          {page.posts.length > 0 && (
            <section aria-label="Posts" className="mt-5 rounded-card bg-surface p-4 shadow-card sm:p-5">
              <h2 className="text-heading text-ink">Recent work</h2>
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {page.posts.map((post, index) => (
                  <li key={`${post.url}-${index}`}>
                    <a href={post.url} target="_blank" rel="noopener noreferrer" className="dd-press block rounded-xl">
                      <CoverArt piece={post} index={index} iconSize={36} className="h-36 rounded-xl"><ExternalLink aria-hidden size={15} className="absolute right-2.5 top-2.5 opacity-80" /></CoverArt>
                      <span className="mt-2 block truncate text-label font-semibold text-ink">{shortPieceName(post.label)}</span>
                      <span className="block truncate text-caption text-ink-3">{post.brand}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {card.offers.length > 0 && (
            <>
              <h2 className="mt-7 text-heading text-ink">Prices</h2>
              <p className="mt-0.5 text-caption text-ink-3">In {card.currencyCode}, before any tax</p>
              <ul aria-label="Offers" className="mt-3 flex flex-col gap-3">{card.offers.map((offer, index) => <OfferItem key={`${offer.name}-${index}`} offer={offer} ctx={ctx} />)}</ul>
            </>
          )}
          {page.brands.length > 0 && <section aria-label="Brands" className="mt-5 rounded-card bg-surface p-4 pt-0 shadow-card sm:p-5 sm:pt-1"><Brands brands={page.brands} /></section>}
          <a href={`https://ig.me/m/${encodeURIComponent(card.handle)}`} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "primary", size: "lg", fullWidth: true, className: "mt-6" })}><ChannelMark channel="instagram" size={18} />Message @{card.handle} on Instagram</a>
          <p className="mt-6 text-center text-caption text-ink-3">Shared by @{card.handle} with DealDock.</p>
        </>
      )}
    </>
  );
}

function Brands({ brands }: { brands: readonly string[] }) {
  if (!brands.length) return null;
  return (
    <div className="mt-4">
      <h2 className="text-[14px] font-semibold text-ink">Worked with</h2>
      <ul className="mt-2 flex flex-wrap gap-2">{brands.map((name) => <li key={name} className="inline-flex h-8 items-center gap-2 rounded-full bg-inset pl-1.5 pr-3 text-[14px] font-semibold text-ink"><Avatar handle={name} name={name} size={20} />{name}</li>)}</ul>
    </div>
  );
}

function PlainCard({ card, ctx }: { card: PublicRateCard; ctx: MoneyContext }) {
  return (
    <>
      <HeroCard glow="money" className="p-5 md:p-7">
        <div className="flex items-center gap-3">
          <Avatar handle={card.handle} size={52} />
          <div className="min-w-0">
            <p className="text-label font-semibold text-on-hero/60">Rate card</p>
            <h1 className="truncate text-title text-on-hero">@{card.handle}</h1>
          </div>
        </div>
        <p className="mt-4 text-body text-on-hero/70">
          {card.offers.length ? `${card.offers.length} ${card.offers.length === 1 ? "offer" : "offers"} · prices in ${card.currencyCode}, before any tax` : "No offers are listed right now."}
        </p>
      </HeroCard>
      {card.stats && <MediaKitStats stats={card.stats} locale={card.locale} />}
      {card.offers.length > 0 && (
        <ul aria-label="Offers" className="mt-5 flex flex-col gap-3">
          {card.offers.map((offer, index) => <OfferItem key={`${offer.name}-${index}`} offer={offer} ctx={ctx} />)}
        </ul>
      )}
      <p className="mt-8 text-center text-caption text-ink-3">Shared by @{card.handle}. To book, reply in your chat with them.</p>
    </>
  );
}

/** A brand sees exact amounts, never the compact "₹60K" the creator's own screens use. */
export function OfferPrice({ offer, ctx }: { offer: Pick<PublicRateCardOffer, "priceMinMinor" | "priceMaxMinor">; ctx: MoneyContext }) {
  if (offer.priceMinMinor === null) return <span className="text-[max(14px,0.67em)] text-ink-2">Price on request</span>;
  return <><MoneyValue minor={offer.priceMinMinor} mode="exact" ctx={ctx} />{offer.priceMaxMinor !== null && offer.priceMaxMinor !== offer.priceMinMinor && <>–<MoneyValue minor={offer.priceMaxMinor} mode="exact" ctx={ctx} /></>}</>;
}

function OfferItem({ offer, ctx }: { offer: PublicRateCardOffer; ctx: MoneyContext }) {
  const style = LABEL_META[LABEL_FOR_DEAL_TYPE[offer.dealType]];
  const addOns = OFFER_ADD_ONS.flatMap((addOn) => {
    const price = offer.addOns?.[addOn.key];
    return price === null || price === undefined ? [] : [{ ...addOn, price }];
  });
  return (
    <li className="rounded-card bg-surface p-4 shadow-card sm:p-5">
      <p className="inline-flex items-center gap-2 text-caption font-semibold text-ink-2"><span aria-hidden className={cx("h-2 w-2 rounded-full", style.dot)} />{dealTypeText(offer.dealType)}</p>
      <h2 className="mt-2 break-words text-[17px] font-semibold leading-6 tracking-[-0.015em] text-ink">{offer.name}</h2>
      <p className="mt-1 text-[24px] font-semibold leading-8 tracking-[-0.03em] text-ink">
        <OfferPrice offer={offer} ctx={ctx} />
      </p>
      {offer.availability && <p className="mt-2 text-[14px] font-medium leading-5 text-ink-2">{offer.availability}</p>}
      {offer.details && <p className="mt-2 whitespace-pre-line break-words text-[14px] leading-5 text-ink-2">{offer.details}</p>}
      {addOns.length > 0 && (
        <div className="mt-3 rounded-2xl bg-inset px-3 py-2.5">
          <h3 className="text-caption font-semibold text-ink-3">Add-ons</h3>
          <dl className="mt-1 flex flex-col gap-1">
            {addOns.map((addOn) => (
              <div key={addOn.key} className="flex items-baseline justify-between gap-3 text-[14px]">
                <dt className="min-w-0 text-ink">{addOn.label}</dt>
                <dd className="shrink-0 text-ink"><MoneyValue minor={addOn.price} mode="exact" ctx={ctx} className="font-semibold" />{addOn.unit && <span className="text-ink-3"> {addOn.unit}</span>}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {offer.link && (
        <a href={offer.link} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-ink underline underline-offset-4">
          More details<ExternalLink aria-hidden size={14} />
        </a>
      )}
    </li>
  );
}
