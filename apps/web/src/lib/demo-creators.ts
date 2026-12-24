import {
  askFrom, audienceMissing, creatorNumbers, dayIn, EMPTY_KNOWLEDGE, exclusivitiesAgainst, hasPaymentDetails, isQuestion, isShortlistLive, offersForCreator, parseBrandPage, publicBrandPage, SHORTLIST_DAYS,
  termsMissing, TIER_LIMITS, type RawInstagramProfile,
  type BrandPage, type DeliverableMetrics, type CreatorAsk, type CreatorCover, type CreatorKnowledge, type CreatorNoteDto, type CreatorPerson, type CreatorQuestion, type CreatorsResponse, type CreatorSummary, type DealDto,
  type DealReadExtract, type FeatureFlags, type KnowledgeResponse, type OfferDto, type OfferInput, type PaymentDetails, type PublicBrandPage, type PublicShortlist, type ShortlistDto, type ShortlistRequest,
} from "@dealdock/core";
import { DAY, DEMO_ACCOUNT_ID, DEMO_ACCOUNTS, DEMO_INSTAGRAM_PROFILE } from "./demo-data";
import type { DemoThread, SeatView, SettingsView } from "./types";

/**
 * Creators in demo mode: the fictional team's labels, notes and shortlists,
 * and the rows GET /creators would answer with, by the same rules in core.
 * Pure: the demo store keeps the state and checks the previews.
 */

const [DIYA, ROHAN, IRA] = DEMO_ACCOUNTS.map((account) => account.id) as [string, string, string];
const rupees = (amount: number) => amount * 100;

/** A person's labels for one creator: GET /creators' stored half. */
export interface DemoCreatorLabels {
  goalMinor: number | null;
  lookedAfterBySeatId: string | null;
  cover: { seatId: string; from: string; to: string } | null;
}
export interface DemoCreatorNote { id: string; igAccountId: string; body: string; createdAt: string; seatId: string }

const SEED_LABELS: Record<string, DemoCreatorLabels> = {
  [DIYA]: { goalMinor: rupees(250_000), lookedAfterBySeatId: "seat-diya", cover: null },
  [ROHAN]: { goalMinor: rupees(150_000), lookedAfterBySeatId: "seat-kabir", cover: null },
  [IRA]: { goalMinor: null, lookedAfterBySeatId: null, cover: null },
};
const JOINED_DAYS_AGO: Record<string, number> = { [DIYA]: 180, [ROHAN]: 62, [IRA]: 17 };

/** About you for the other two creators. Diya's starts empty, so its page shows what a first visit looks like. */
export const DEMO_KNOWLEDGE: Record<string, CreatorKnowledge> = {
  [ROHAN]: {
    ...EMPTY_KNOWLEDGE,
    you: { niche: "Food", city: "Mumbai", languages: ["Hindi", "English", "Marathi"], bio: "Home-style Indian cooking, 40-second recipes", links: [] },
    audience: { ...EMPTY_KNOWLEDGE.audience, followers: 38_600, avgViews: 52_000, topCities: ["Mumbai", "Pune"], engagementPercent: 5.1 },
    defaults: { ...EMPTY_KNOWLEDGE.defaults, usageIncluded: "Organic, 30 days", revisionsIncluded: 2 },
    wontDo: ["alcohol"],
  },
  [IRA]: {
    ...EMPTY_KNOWLEDGE,
    you: { ...EMPTY_KNOWLEDGE.you, niche: "Travel", languages: ["English", "Hindi"] },
    audience: { ...EMPTY_KNOWLEDGE.audience, followers: 61_200 },
  },
};

/** Rohan and Ira on Instagram, while the Creators preview is on: names and their own numbers, at a smaller size than Diya's. */
export function demoCreatorProfile(igAccountId: string): RawInstagramProfile | null {
  const own = { [ROHAN]: { username: "rohan.cooks", name: "Rohan Chitale", followersCount: 38_600, mediaCount: 204, scale: 0.4 }, [IRA]: { username: "ira.wanders", name: "Ira Wadhwa", followersCount: 61_200, mediaCount: 318, scale: 0.45 } }[igAccountId];
  if (!own) return null;
  const { scale, ...profile } = own;
  return { ...DEMO_INSTAGRAM_PROFILE, ...profile, biography: null, website: null, media: DEMO_INSTAGRAM_PROFILE.media.map((post) => ({ ...post, likeCount: post.likeCount === null ? null : Math.round(post.likeCount * scale), commentsCount: post.commentsCount === null ? null : Math.round(post.commentsCount * scale) })) };
}

/** GlowTonic is Diya's only skincare brand until the 3rd of next month, so Kesar & Clay's first week clashes with it. */
export const DEMO_EXCLUSIVITY = "No other skincare brands";
export function demoExclusivityEnds(now: number, timeZone: string): string {
  const [year, month] = dayIn(now, timeZone).split("-").map(Number) as [number, number];
  // 18:00 UTC on the 3rd: still the 3rd in India.
  return new Date(Date.UTC(year, month, 3, 18)).toISOString();
}

/** Posts that are out, by deal (preview brandPage): fictional links on instagram.com's real shape. */
export const DEMO_POST_LINKS: Record<string, string> = { "deal-glowtonic": "https://www.instagram.com/reel/DEMOGLOW1/", "deal-urbanroots": "https://www.instagram.com/reel/DEMOROOT1/" };
export const DEMO_POST_RESULTS: DeliverableMetrics = { views: 86_400, reach: 71_200, likes: 5_210, comments: 188, shares: 412, saves: 963 };

/** The other creators' own prices for the shared reel package, while a Creators preview is on. */
export function demoCreatorOffers(now: number): OfferDto[] {
  const base: Omit<OfferInput, "igAccountId" | "priceMinMinor" | "priceMaxMinor" | "sortOrder"> & Pick<OfferDto, "currencyCode" | "updatedAt" | "sortOrder"> = {
    name: "Reel + 2 stories", dealType: "brand", link: null, details: "Usage rights +30%.", availability: null, active: true, sortOrder: 0, currencyCode: "INR", updatedAt: new Date(now - 3 * DAY).toISOString(),
  };
  return [
    { ...base, id: "offer-reel-rohan", igAccountId: ROHAN, priceMinMinor: rupees(35_000), priceMaxMinor: rupees(55_000) },
    { ...base, id: "offer-reel-ira", igAccountId: IRA, priceMinMinor: rupees(45_000), priceMaxMinor: rupees(70_000) },
  ];
}

export function seedCreatorNotes(now: number): DemoCreatorNote[] {
  return [
    { id: "cnote-1", igAccountId: ROHAN, body: "Prefers a call over long emails. Shoots on Tuesdays and Thursdays.", createdAt: new Date(now - 6 * DAY).toISOString(), seatId: "seat-kabir" },
    { id: "cnote-2", igAccountId: DIYA, body: "Ask for the advance before the shoot. Two brands paid late this year.", createdAt: new Date(now - 11 * DAY).toISOString(), seatId: "seat-kabir" },
  ];
}

export const demoLabels = (saved: Record<string, DemoCreatorLabels> | undefined, igAccountId: string): DemoCreatorLabels =>
  saved?.[igAccountId] ?? SEED_LABELS[igAccountId] ?? { goalMinor: null, lookedAfterBySeatId: null, cover: null };

const personIn = (seats: readonly SeatView[], seatId: string | null | undefined): CreatorPerson | null => {
  const seat = seats.find((item) => item.id === seatId);
  return seat ? { seatId: seat.id, name: seat.name ?? seat.email } : null;
};

export const demoNotes = (notes: readonly DemoCreatorNote[], igAccountId: string, seats: readonly SeatView[], seatId: string): CreatorNoteDto[] =>
  notes
    .filter((note) => note.igAccountId === igAccountId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
    .map((note) => ({ id: note.id, body: note.body, createdAt: note.createdAt, author: personIn(seats, note.seatId), mine: note.seatId === seatId }));

export interface DemoCreatorsInput {
  settings: SettingsView;
  seats: readonly SeatView[];
  threads: readonly DemoThread[];
  /** Facts a conversation without a draft yet would lack. */
  missingFacts: Record<string, string[]>;
  reads: Record<string, DealReadExtract>;
  deals: readonly DealDto[];
  offers: readonly OfferDto[];
  /** Confirmed money, with the creator it counts for. */
  ledger: ReadonlyArray<{ igAccountId: string | null; amountMinor: number; month: string }>;
  months: readonly string[];
  knowledge: (igAccountId: string) => KnowledgeResponse;
  payment: (igAccountId: string) => Partial<PaymentDetails> | null;
  emailOwners: ReadonlySet<string>;
  voiceOn: (igAccountId: string) => boolean;
  labels: Record<string, DemoCreatorLabels> | undefined;
  features: FeatureFlags;
  joinedAt: number;
  now: number;
}

const inboundText = (thread: DemoThread) => {
  const message = [...thread.messages].reverse().find((item) => item.direction === "inbound");
  return message ? { text: message.text || message.audio?.transcript || "", sentAt: message.sentAt } : null;
};

/** GET /creators on the demo's conversations, deals and money. */
export function demoCreators(input: DemoCreatorsInput): CreatorsResponse {
  const { settings, features, now, seats } = input;
  const timeZone = settings.timezone;
  const today = dayIn(now, timeZone);
  const accounts = settings.accounts;
  const creators = accounts.map((account): CreatorSummary => {
    const about = input.knowledge(account.id);
    const knowledge = features.creatorKnowledge ? about.knowledge : null;
    const profile = features.instagramProfileSync ? about.instagram ?? null : null;
    const labels = demoLabels(input.labels, account.id);
    const numbers = creatorNumbers(knowledge?.audience ?? null, profile);
    const open = input.threads.filter((thread) => (thread.igAccountId ?? DEMO_ACCOUNT_ID) === account.id && thread.state === "open" && thread.routedTo === "inbox");
    const coveredBy = personIn(seats, labels.cover?.seatId);
    const cover: CreatorCover | null = labels.cover && coveredBy && labels.cover.to >= today ? { ...coveredBy, from: labels.cover.from, to: labels.cover.to } : null;
    return {
      id: account.id,
      handle: account.handle,
      name: profile?.name || null,
      connected: account.status === "active",
      since: new Date(Math.max(input.joinedAt, now - (JOINED_DAYS_AGO[account.id] ?? 1) * DAY)).toISOString(),
      niche: knowledge?.you.niche ?? null,
      city: knowledge?.you.city ?? null,
      bio: knowledge?.you.bio ?? (profile?.biography || null),
      numbers,
      goalMinor: accounts.length === 1 ? settings.monthlyGoalMinor : labels.goalMinor,
      earned: input.months.map((month) => ({ month, minor: input.ledger.filter((entry) => entry.igAccountId === account.id && entry.month === month).reduce((sum, entry) => sum + entry.amountMinor, 0) })),
      lookedAfterBy: personIn(seats, labels.lookedAfterBySeatId),
      cover,
      questions: open.flatMap((thread): CreatorQuestion[] => {
        if (!thread.unreplied) return [];
        const facts = thread.draft ? thread.draft.context?.missingFacts ?? [] : input.missingFacts[thread.id] ?? [];
        return facts.filter(isQuestion).slice(0, 5).map((fact) => ({ threadId: thread.id, handle: thread.handle, name: thread.participant.name, fact, askedAt: new Date(thread.lastInboundAt ?? now).toISOString() }));
      }),
      asks: open.flatMap((thread): CreatorAsk[] => {
        const read = features.dealRead ? input.reads[thread.id] : undefined;
        const message = inboundText(thread);
        if (!read || !message || thread.topLabel !== "brand_deal" || input.deals.some((deal) => deal.threadId === thread.id && deal.stage !== "cancelled" && Date.parse(deal.agreedAt) >= message.sentAt)) return [];
        const exclusivities = exclusivitiesAgainst(input.deals, { igAccountId: account.id, counterpartyHandle: thread.handle }, now);
        const ask = askFrom({ threadId: thread.id, handle: thread.handle, name: thread.participant.name, read, text: message.text, askedAt: message.sentAt, exclusivities, timeZone });
        return ask && ask.to >= today ? [ask] : [];
      }),
      busy: (knowledge?.busy ?? []).filter((range) => range.to >= today && range.from <= range.to),
      wontDo: knowledge?.wontDo ?? [],
      setup: {
        instagram: account.status === "active",
        email: input.emailOwners.has(account.id),
        voice: input.voiceOn(account.id),
        offers: offersForCreator(input.offers.filter((offer) => offer.active), account.id).length,
        audienceMissing: knowledge ? audienceMissing(numbers, knowledge.audience.topCities) : null,
        termsMissing: knowledge ? termsMissing(knowledge.defaults) : null,
        payment: features.invoices ? hasPaymentDetails(input.payment(account.id)) : null,
      },
      rateCardToken: account.rateCardToken ?? null,
    };
  });
  return { limit: TIER_LIMITS[settings.tier].igAccounts, creators };
}

/** The public link's new parts for a demo creator, or nothing until something was picked. */
export function demoBrandPage(input: { saved: BrandPage | undefined; about: KnowledgeResponse; deals: readonly DealDto[]; igAccountId: string; features: FeatureFlags; timeZone: string; now: number }): PublicBrandPage | undefined {
  if (!input.saved) return undefined;
  const knowledge = input.features.creatorKnowledge ? input.about.knowledge : null;
  return publicBrandPage({
    page: parseBrandPage(input.saved), deals: input.deals.filter((deal) => deal.igAccountId === input.igAccountId), busy: knowledge?.busy ?? [], niche: knowledge?.you.niche ?? null, city: knowledge?.you.city ?? null,
    today: dayIn(input.now, input.timeZone), timeZone: input.timeZone,
  });
}

export function newDemoShortlist(request: ShortlistRequest, id: string, token: string, now: number): ShortlistDto {
  return { ...request, id, token, createdAt: new Date(now).toISOString(), expiresAt: new Date(now + SHORTLIST_DAYS * DAY).toISOString(), revokedAt: null };
}

/** GET /public/shortlists/:token in the demo: public data only. */
export function demoPublicShortlist(input: { row: ShortlistDto | undefined; settings: SettingsView; offers: readonly OfferDto[]; knowledge: (igAccountId: string) => KnowledgeResponse; features: FeatureFlags; workspace: string; currencyCode: PublicShortlist["currencyCode"]; locale: string; now: number }): PublicShortlist | null {
  const { row, settings, features } = input;
  if (!row || !isShortlistLive(row, input.now)) return null;
  const creators = row.creators.flatMap((entry) => {
    const account = settings.accounts.find((item) => item.id === entry.igAccountId);
    if (!account || account.status === "disconnected") return [];
    const about = input.knowledge(account.id);
    const knowledge = features.creatorKnowledge ? about.knowledge : null;
    const numbers = row.showNumbers && account.rateCardStats ? creatorNumbers(knowledge?.audience ?? null, features.instagramProfileSync ? about.instagram ?? null : null) : null;
    const offers = row.showPrices
      ? offersForCreator(input.offers.filter((offer) => offer.active && offer.dealType === "brand"), account.id)
          .filter((offer) => offer.priceMinMinor !== null || offer.priceMaxMinor !== null)
          .map((offer) => ({ name: offer.name, priceMinMinor: offer.priceMinMinor, priceMaxMinor: offer.priceMaxMinor }))
      : [];
    return [{ handle: account.handle, niche: knowledge?.you.niche ?? null, city: knowledge?.you.city ?? null, followers: numbers?.followers ?? null, engagementPercent: numbers?.engagementPercent ?? null, freeFrom: entry.freeFrom, offers: offers.length ? offers : null }];
  });
  return creators.length ? { brandName: row.brandName, note: row.note, from: input.workspace, createdAt: row.createdAt, currencyCode: input.currencyCode, locale: input.locale, timeZone: settings.timezone, creators } : null;
}
