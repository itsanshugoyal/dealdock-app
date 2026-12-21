import {
  addDays, clashFor, dayIn, freeFrom, offersForCreator, shortlistLine,
  type CreatorAsk, type CreatorClash, type MoneyContext, type OfferDto, type PublicShortlist, type ShortlistRequest,
} from "@dealdock/core";
import { dayLong, daysText, type CreatorView } from "./creators";

/**
 * Shortlist for a brand (flag brandShortlist), no React: who could take the
 * work, what the person making it should know (never shown to the brand), and
 * the page exactly as the brand will see it.
 */

export interface ShortlistAsk {
  ask: CreatorAsk;
  /** Whose inbox it arrived in. */
  accountId: string;
  /** What the category check reads: their message, and the promise it already ran into. */
  text: string;
}

/** Every conversation that names days, the newest first. */
export function shortlistAsks(views: readonly CreatorView[]): ShortlistAsk[] {
  return views
    .flatMap((view) => view.creator.asks.map((ask) => {
      const thread = view.asking.find((item) => item.id === ask.threadId);
      return { ask, accountId: view.creator.id, text: [thread?.preview, ask.what, ask.clash?.exclusivity].filter(Boolean).join(" ") };
    }))
    .sort((a, b) => b.ask.askedAt.localeCompare(a.ask.askedAt));
}

/** "2 reels + 3 stories, 1 – 7 Jan": what the page says it's for. A person can change it. */
export const askNote = (ask: Pick<CreatorAsk, "what" | "from" | "to">, locale: string): string => [ask.what, daysText(ask, locale)].filter(Boolean).join(", ");

export interface ShortlistRow {
  view: CreatorView;
  /** A promise in the way of this ask, for the team only. */
  clash: CreatorClash | null;
  freeFrom: string | null;
  priced: Array<Pick<OfferDto, "name" | "priceMinMinor" | "priceMaxMinor">>;
}

/** The creators who could be on it, whoever the brand wrote to first at the top. */
export function shortlistRows(input: { views: readonly CreatorView[]; ask: ShortlistAsk | null; offers: readonly OfferDto[]; now: number; timeZone: string }): ShortlistRow[] {
  const { ask, timeZone } = input;
  const today = dayIn(input.now, timeZone);
  const rows = input.views.filter((view) => view.creator.connected).map((view) => {
    const asked = ask?.accountId === view.creator.id;
    const clash = !ask ? null : asked ? ask.ask.clash : clashFor({ from: ask.ask.from, to: ask.ask.to, text: ask.text }, view.promises, timeZone);
    return {
      view,
      clash,
      freeFrom: freeFrom({ today, live: view.live.map((item) => item.day), busy: view.creator.busy, notBefore: clash ? addDays(clash.until, 1) : null }),
      priced: offersForCreator(input.offers.filter((offer) => offer.active && offer.dealType === "brand"), view.creator.id)
        .filter((offer) => offer.priceMinMinor !== null || offer.priceMaxMinor !== null)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .slice(0, 8)
        .map((offer) => ({ name: offer.name, priceMinMinor: offer.priceMinMinor, priceMaxMinor: offer.priceMaxMinor })),
    };
  });
  return rows.sort((a, b) => Number(b.view.creator.id === ask?.accountId) - Number(a.view.creator.id === ask?.accountId) || a.view.creator.handle.localeCompare(b.view.creator.handle));
}

/** "Free now", "Free from Mon 4 Jan"; null when there's no clear week to offer. */
export const freeWords = (day: string | null, today: string, locale: string): string | null => (day === null ? null : day <= today ? "Free now" : `Free from ${dayLong(day, locale)}`);

/** Why, for the person making it: the brand only ever reads the date. */
export function privateNote(row: Pick<ShortlistRow, "clash" | "freeFrom">, today: string, locale: string): { text: string; warn: boolean; page: string | null } {
  const page = freeWords(row.freeFrom, today, locale);
  if (row.clash) return { text: `${row.clash.exclusivity} until ${dayLong(row.clash.until, locale)}, for ${row.clash.brand}`, warn: true, page };
  return { text: page ?? "No free week in the next six months", warn: false, page: null };
}

/** The same data the API answers with for the link, from what's on screen: the live preview. */
export function previewShortlist(input: {
  request: ShortlistRequest;
  rows: readonly ShortlistRow[];
  /** Creators who turned their Instagram numbers on for brands. */
  statsOn: ReadonlySet<string>;
  from: string;
  money: MoneyContext;
  timeZone: string;
  now: number;
}): PublicShortlist {
  const { request, rows, money } = input;
  return {
    brandName: request.brandName, note: request.note, from: input.from, createdAt: new Date(input.now).toISOString(), currencyCode: money.currency, locale: money.locale ?? "en-IN", timeZone: input.timeZone,
    creators: request.creators.flatMap((entry) => {
      const row = rows.find((item) => item.view.creator.id === entry.igAccountId);
      if (!row) return [];
      const { creator } = row.view;
      const numbers = request.showNumbers && input.statsOn.has(creator.id) ? creator.numbers : null;
      return [{
        handle: creator.handle, niche: creator.niche, city: creator.city, followers: numbers?.followers ?? null, engagementPercent: numbers?.engagementPercent ?? null, freeFrom: entry.freeFrom,
        offers: request.showPrices && row.priced.length ? row.priced : null,
      }];
    }),
  };
}

/** The shortlist's line added under a draft, once. */
export function withShortlist(text: string, count: number, url: string): string {
  if (text.includes(url)) return text;
  return `${text.trimEnd()}${text.trim() ? "\n\n" : ""}${shortlistLine(count, url)}`;
}
