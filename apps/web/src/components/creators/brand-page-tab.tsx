"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ExternalLink, Eye, EyeOff } from "lucide-react";
import { BRAND_PAGE_POSTS, creatorPosts, EMPTY_BRAND_PAGE, type BrandPage, type CreatorPost, type PublicRateCard } from "@dealdock/core";
import { dayLong, type CreatorView, type WordsContext } from "../../lib/creators";
import { shortPieceName } from "../../lib/deal-words";
import { pluralize } from "../../lib/format";
import { errorMessage } from "../../lib/snapshot";
import { appStore, useBrandPage, useCan, useFeature, useOffers, useSettings } from "../../lib/use-demo";
import { RateCardBody } from "../rate-card-view";
import { buttonClasses } from "../ui/button";
import { cx } from "../ui/cx";
import { ErrorState, Skeleton } from "../ui/feedback";
import { Switch } from "../ui/field";
import { Avatar } from "../ui/sender";
import { toast } from "../ui/toast";
import { CopyLinkButton, rateCardUrl } from "./hero";
import { CoverArt, Panel } from "./parts";

/** The saved choices, changed at once on screen and saved in order behind. */
function useBrandChoices(id: string) {
  const slice = useBrandPage(id);
  const saved = slice.data?.igAccountId === id ? slice.data.page : null;
  const [local, setLocal] = useState<BrandPage | null>(null);
  const [version, setVersion] = useState(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef<BrandPage | null>(null);
  useEffect(() => { setLocal(null); latest.current = null; }, [id]);
  const page = local ?? saved;
  const change = (next: BrandPage) => {
    setLocal(next);
    latest.current = next;
    queue.current = queue.current.then(async () => {
      // Only the newest choice is worth sending when several were made quickly.
      if (latest.current !== next) return;
      try {
        await appStore.saveBrandPage(id, next);
        setVersion((count) => count + 1);
      } catch (failure) {
        toast(errorMessage(failure, "That didn't save. Try again."), { tone: "error" });
      }
      if (latest.current === next) { latest.current = null; setLocal(null); }
    });
  };
  return { slice, page, change, version };
}

/** Which parts of the public page have something on them. */
export function pageParts(input: { page: BrandPage; posts: readonly CreatorPost[]; offers: number; numbers: boolean; stats: boolean; freeFrom: string | null; brands: number }) {
  const keys = new Set(input.posts.map((post) => post.key));
  return {
    posts: input.page.posts.filter((key) => keys.has(key)).length,
    numbers: input.numbers && input.stats,
    prices: input.offers > 0,
    freeDates: input.page.freeDates && input.freeFrom !== null,
    brands: Math.min(input.page.brands.length, input.brands),
  };
}

function usePublicCard(token: string | null, version: unknown): { card: PublicRateCard | null; loading: boolean } {
  const [state, setState] = useState<{ card: PublicRateCard | null; loading: boolean }>({ card: null, loading: token !== null });
  useEffect(() => {
    if (!token) { setState({ card: null, loading: false }); return; }
    let active = true;
    appStore.loadPublicRateCard(token).then((card) => { if (active) setState({ card, loading: false }); }, () => { if (active) setState((now) => ({ card: now.card, loading: false })); });
    return () => { active = false; };
  }, [token, version]);
  return state;
}

/** The page brands open, as they see it, refreshed after every change. */
export function BrandPreview({ view, version, className }: { view: CreatorView; version: unknown; className?: string }) {
  const token = view.creator.rateCardToken;
  const { card, loading } = usePublicCard(token, version);
  return (
    <section aria-label="What brands see" className={cx("rounded-card bg-inset p-3 md:p-4", className)}>
      <div className="mb-3 flex items-center justify-between gap-3 px-1">
        <p className="flex items-center gap-2 text-label font-semibold text-ink-2"><Eye aria-hidden size={16} />What brands see</p>
        {token && <a href={rateCardUrl(token)} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "secondary", size: "sm" })}><ExternalLink aria-hidden size={15} />Open it</a>}
      </div>
      {token === null ? (
        <div className="rounded-2xl bg-surface p-6 text-center shadow-card">
          <p className="text-[15px] font-semibold text-ink">No link yet</p>
          <p className="mx-auto mt-1 max-w-[34ch] text-[14px] text-ink-2">Once there&apos;s a link, the page shows here exactly as a brand sees it.</p>
        </div>
      ) : loading && !card ? <Skeleton className="h-[420px] rounded-2xl" />
        : !card ? <p className="rounded-2xl bg-surface p-6 text-center text-[14px] text-ink-2 shadow-card">{view.creator.connected ? "The preview didn't load." : "The page is off while Instagram is disconnected."}</p>
        // Read-only here: the links work on the page itself.
        : <div inert className="max-h-[680px] overflow-hidden rounded-2xl bg-canvas shadow-card"><RateCardBody card={card} compact /></div>}
    </section>
  );
}

/**
 * What brands see on the public link (flag brandPage): posts, numbers,
 * prices, free dates and brands, each off until picked. Amounts from past
 * deals are never a choice.
 */
export function BrandPageTab({ view, ctx, who }: { view: CreatorView; ctx: WordsContext; who: string | null }) {
  const { creator } = view;
  const { slice, page: chosen, change, version } = useBrandChoices(creator.id);
  const offers = useOffers();
  const settings = useSettings();
  const canEdit = useCan("view_roster") === true;
  const canStats = useCan("manage_settings") === true;
  const mediaKit = useFeature("instagramProfileSync");
  const account = settings.data?.accounts.find((item) => item.id === creator.id);
  const posts = creatorPosts(view.deals);
  const mine = who ? `${who}'s` : "your";
  if (slice.status === "error" && !chosen) return <ErrorState thing="what brands see" reason={slice.error} onRetry={() => void appStore.loadBrandPage(creator.id)} />;
  const page = chosen ?? EMPTY_BRAND_PAGE;
  const priced = (offers.data ?? []).filter((offer) => offer.active && (offer.igAccountId === creator.id || offer.igAccountId === null)).length;
  const full = page.posts.length >= BRAND_PAGE_POSTS;
  const pickPost = (key: string) => change({ ...page, posts: page.posts.includes(key) ? page.posts.filter((item) => item !== key) : [...page.posts, key] });
  const pickBrand = (name: string) => change({ ...page, brands: page.brands.includes(name) ? page.brands.filter((item) => item !== name) : [...page.brands, name] });
  const token = creator.rateCardToken;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
      <div className="flex min-w-0 flex-col gap-5">
        <Panel id="brand-link" title={who ? `${who}'s page for brands` : "Your page for brands"}>
          <p className="mt-1 text-[14px] leading-5 text-ink-2">It&apos;s {mine} rate card link, with more on it. Anyone with the link sees what you turn on here, including people who have it already.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <CopyLinkButton view={view} variant="primary" label="Copy link" />
            {token && <a href={rateCardUrl(token)} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "secondary" })}><Eye aria-hidden size={18} />See it</a>}
          </div>
        </Panel>

        {!chosen ? <Skeleton className="h-72 rounded-card" /> : (
          <>
            <Panel id="brand-posts" title="Posts" note={`${page.posts.length} of ${BRAND_PAGE_POSTS} picked`}>
              {posts.length === 0 ? <p className="mt-2 text-[14px] text-ink-2">Posts come from deals. Add the post&apos;s link when a piece goes live, and you can show it here.</p> : (
                <ul className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                  {posts.slice(0, 12).map((post, index) => {
                    const on = page.posts.includes(post.key);
                    return (
                      <li key={post.key}>
                        <button type="button" role="checkbox" aria-checked={on} aria-label={`${shortPieceName(post.label)} for ${post.brand}`} disabled={!canEdit || (!on && full)} onClick={() => pickPost(post.key)} className="dd-press block w-full rounded-xl text-left disabled:opacity-45">
                          <CoverArt piece={post} index={index} iconSize={30} className={cx("h-24 rounded-xl", on ? "ring-2 ring-ink ring-offset-2 ring-offset-surface" : "opacity-60")}>
                            <span aria-hidden className={cx("absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full", on ? "bg-white text-black" : "bg-black/25 ring-[1.5px] ring-inset ring-white/80")}>{on && <Check size={14} strokeWidth={2.8} />}</span>
                          </CoverArt>
                          <span className="mt-1.5 block truncate text-label font-semibold text-ink">{shortPieceName(post.label)}</span>
                          <span className="block truncate text-caption text-ink-3">{post.brand}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            <Panel id="brand-parts" title="Also on the page">
              <div className="mt-1 divide-y divide-hairline">
                <Switch className="py-3.5" checked={page.freeDates} disabled={!canEdit} onChange={(on) => change({ ...page, freeDates: on })} label={<span className="font-semibold">First free date</span>}
                  description={view.freeFrom ? `Shows "Free from ${dayLong(view.freeFrom, ctx.locale)}". It never says why.` : "No free week in the next six months, so nothing shows."} />
                {mediaKit && (
                  <Switch className="py-3.5" checked={Boolean(account?.rateCardStats)} disabled={!canStats} label={<span className="font-semibold">Instagram numbers</span>} description="Followers, engagement and average likes, as Instagram last reported them."
                    onChange={(on) => void appStore.setRateCardStats(creator.id, on).catch((failure: unknown) => toast(errorMessage(failure, "That didn't save. Try again."), { tone: "error" }))} />
                )}
                <Row title="Prices" note={priced ? `${priced} ${pluralize(priced, "offer")}, from Offers` : "No offers yet"} action={<Link href={`/offers?account=${encodeURIComponent(creator.id)}`} className="text-label font-semibold text-brand hover:text-brand-strong">{priced ? "Edit prices" : "Add prices"}</Link>} />
                <Row title={who ? "What they make" : "What you make"} note={creator.niche || creator.city ? `"${[creator.niche, creator.city].filter(Boolean).join(" · ")}", from About you. It shows once you pick anything above.` : `Add a niche and city, so a brand knows what ${who ?? "you"} ${who ? "makes" : "make"}.`} action={<Link href={`/about-you?account=${encodeURIComponent(creator.id)}`} className="text-label font-semibold text-brand hover:text-brand-strong">Edit</Link>} />
              </div>
            </Panel>

            <Panel id="brand-brands" title="Worked with" note={view.worked.length ? `${page.brands.length} shown` : undefined}>
              {view.worked.length === 0 ? <p className="mt-2 text-[14px] text-ink-2">Brands can show here once they&apos;ve paid.</p> : (
                <>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {view.worked.map((brand) => {
                      const on = page.brands.includes(brand.name);
                      return (
                        <li key={brand.name}>
                          <button type="button" role="checkbox" aria-checked={on} disabled={!canEdit} onClick={() => pickBrand(brand.name)} className={cx("dd-press inline-flex h-9 items-center gap-2 rounded-full pl-1.5 pr-3 text-[14px] font-semibold", on ? "bg-primary text-on-primary" : "bg-inset text-ink-2 hover:text-ink")}>
                            {on ? <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full bg-on-primary text-ink"><Check size={14} strokeWidth={2.8} /></span> : <Avatar handle={brand.handle} name={brand.name} size={24} />}
                            {brand.name}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-3 flex items-center gap-1.5 text-caption text-ink-3"><EyeOff aria-hidden size={14} />You choose which brands show. Amounts never do.</p>
                </>
              )}
            </Panel>
          </>
        )}
      </div>
      <BrandPreview view={view} version={`${version}-${account?.rateCardStats ?? ""}-${token ?? ""}`} className="lg:sticky lg:top-20" />
    </div>
  );
}

function Row({ title, note, action }: { title: string; note: ReactNode; action: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5">
      <div className="min-w-0"><p className="text-body font-semibold text-ink">{title}</p><p className="mt-0.5 text-caption text-ink-3">{note}</p></div>
      <span className="shrink-0 pt-0.5">{action}</span>
    </div>
  );
}
