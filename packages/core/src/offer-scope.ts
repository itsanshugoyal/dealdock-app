/**
 * Which offers a creator quotes on a Roster plan. A shared offer applies to
 * every creator until one has their own price for it: a creator's offer with
 * the same name and type replaces the shared one for that creator, so a
 * manager can share "Reel + 2 stories" and still price it per creator.
 */

export interface ScopedOffer {
  igAccountId: string | null;
  name: string;
  dealType: string;
}

const offerKey = (offer: ScopedOffer) => `${offer.dealType}:${offer.name.trim().toLowerCase().replace(/\s+/g, " ")}`;

/** The creator's own offers, then the shared ones they haven't priced themselves, in the given order. */
export function offersForCreator<T extends ScopedOffer>(offers: readonly T[], igAccountId: string): T[] {
  const own = new Set(offers.filter((offer) => offer.igAccountId === igAccountId).map(offerKey));
  return offers.filter((offer) => offer.igAccountId === igAccountId || (offer.igAccountId === null && !own.has(offerKey(offer))));
}

/** Creators with their own price for a shared offer, for its card ("@rohan.cooks has their own price"). */
export function creatorPricesFor<T extends ScopedOffer>(shared: ScopedOffer, offers: readonly T[]): T[] {
  if (shared.igAccountId !== null) return [];
  const key = offerKey(shared);
  return offers.filter((offer) => offer.igAccountId !== null && offerKey(offer) === key);
}
