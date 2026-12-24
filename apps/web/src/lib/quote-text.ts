import { formatMoneyCompact, formatMoneyExact, type DealReadQuote, type MoneyContext } from "@dealdock/core";

type AddOns = DealReadQuote["addOns"];

/** The API takes a steer of at most this many characters. */
export const STEER_MAX = 200;

/** Beside the price on Docky's read: "usage rights +₹9K/mo", or "add-ons +₹19K/mo" when they ask for more than one. */
export function addOnsShort(addOns: AddOns, ctx: MoneyContext): string | null {
  if (addOns.length === 0) return null;
  const total = addOns.reduce((sum, item) => sum + item.minor, 0);
  return `${addOns.length === 1 ? addOns[0]!.label.toLowerCase() : "add-ons"} +${formatMoneyCompact(total, ctx)}/mo`;
}

/** "usage rights ₹9,000 per month, exclusivity ₹10,000 per month" */
export function addOnsFull(addOns: AddOns, ctx: MoneyContext): string {
  return addOns.map((item) => `${item.label.toLowerCase()} ${formatMoneyExact(item.minor, ctx)} ${item.unit}`).join(", ");
}

/**
 * What "Use in reply" tells Docky: the rate, then a sentence per add-on they asked for, so the draft has to state each
 * price. An add-on that would make it longer than the API takes is left out.
 */
export function quoteInstruction(quote: Pick<DealReadQuote, "offerName" | "addOns">, price: string, ctx: MoneyContext): string {
  const start = " is ".length + "Say my rate for ".length + price.length + 1;
  const room = STEER_MAX - start;
  let text = `Say my rate for ${quote.offerName.length > room ? "this" : quote.offerName} is ${price}.`;
  for (const item of quote.addOns) {
    const next = `${text} My ${item.label.toLowerCase()} price is ${formatMoneyExact(item.minor, ctx)} ${item.unit}.`;
    if (next.length <= STEER_MAX) text = next;
  }
  return text;
}
