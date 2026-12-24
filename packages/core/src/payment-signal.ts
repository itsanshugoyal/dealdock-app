import type { DealDto } from "./api-types";
import type { CurrencyCode } from "./money";
import { dealOwedMinor, isMoneyOpen } from "./deals";

/**
 * Payment noticed from messages (flag paymentDetection): a brand's "payment
 * done, UTR 4102…" or a bank's "INR 66,080.00 credited" reads as a payment,
 * matched to the deal it pays. Only ever a suggestion: the creator confirms
 * what arrived in the usual Mark paid sheet. Pure rules, shared by the API
 * and the demo store.
 */

/** A message that reads like money arrived, matched to the deal it most likely pays. */
export interface PaymentHintDto {
  /** The message's id: a hint is about one message. */
  id: string;
  dealId: string;
  /** The invoice the amount matches, if one does. */
  invoiceId: string | null;
  /**
   * What the amount says the payer withheld as tax: 0 when the whole invoice arrived, the TDS (10% of
   * the invoice's fee) when it arrived net of it, null when no invoice matched. Mark paid pre-fills it.
   */
  tdsMinor: number | null;
  threadId: string | null;
  /** True when the message is in the deal's own conversation. */
  sameThread: boolean;
  amountMinor: number | null;
  currencyCode: CurrencyCode | null;
  /** The sentence that says it, trimmed. */
  excerpt: string;
  at: string;
}

/** How far back the API looks for payment messages. */
export const PAYMENT_HINT_DAYS = 30;
const EXCERPT_CHARS = 160;

const PAID = [
  /\b(payment|amount|invoice|fees?|funds?|transfer|remittance|balance|advance)\b[^.!?\n]{0,40}\b(done|made|sent|processed|released|transferred|credited|cleared|completed|paid|remitted|initiated)\b/i,
  /\b(we|i)\s*(['’]ve|\s+have)?\s*(just\s+)?(paid|transferred|remitted|released|processed|cleared|sent (you )?the (payment|money|amount|transfer))\b/i,
  /\b(credited|received)\b[^.!?\n]{0,40}(₹|\brs\.?|\binr\b|\$|\busd\b|€|\beur\b|£|\bgbp\b|\ba\/c\b|\baccount\b)/i,
  /(₹|\brs\.?|\binr\b|\$|\busd\b|€|\beur\b|£|\bgbp\b)\s?[\d,]+(\.\d{1,2})?[^.!?\n]{0,40}\b(credited|received|deposited)\b/i,
  /\b(utr|neft|imps|rtgs|upi ref(erence)?|transaction id|txn id)\b[^.!?\n]{0,10}[a-z0-9]{6,}/i,
  /\b(remittance advice|payment advice|payment confirmation|payment receipt)\b/i,
];
/** Not paid (yet): a promise, a delay, a failure or a question. */
const NOT_YET = /\b(will|shall|going to|gonna|would|yet to|not yet|pending|once|after|soon|tomorrow|next (week|month)|by (end|eod|monday|tuesday|wednesday|thursday|friday)|haven['’]?t|hasn['’]?t|didn['’]?t|not been|delay(ed)?|failed|reversed|declined|bounced|when|can you|could you|please (share|send))\b|\?/i;

const CURRENCY: Array<[RegExp, CurrencyCode]> = [
  [/^(₹|rs\.?|inr)$/i, "INR"],
  [/^(\$|usd)$/i, "USD"],
  [/^(€|eur)$/i, "EUR"],
  [/^(£|gbp)$/i, "GBP"],
];
const AMOUNT = /(₹|\brs\.?|\binr\b|\$|\busd\b|€|\beur\b|£|\bgbp\b)\s?(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?:\s?\/-)?|(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s?(\/-|\binr\b|\busd\b|\beur\b|\bgbp\b)/i;

/** "66,080.50" → 6608050 minor units; null for anything that isn't a plain amount. */
function minorOf(digits: string): number | null {
  const [whole, fraction = ""] = digits.replace(/,/g, "").split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

function currencyOf(symbol: string | undefined): CurrencyCode | null {
  if (!symbol || symbol === "/-") return null;
  return CURRENCY.find(([pattern]) => pattern.test(symbol.trim()))?.[1] ?? null;
}

/**
 * Whether a message says money arrived (or was sent): a sentence with a
 * payment phrase and no promise, delay or question in it. With the amount it
 * names, if any. Null when it doesn't read like a payment.
 */
export function paymentSignal(text: string | null | undefined): { amountMinor: number | null; currencyCode: CurrencyCode | null; excerpt: string } | null {
  if (!text?.trim()) return null;
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).map((line) => line.trim()).filter(Boolean);
  const said = sentences.find((sentence) => PAID.some((pattern) => pattern.test(sentence)) && !NOT_YET.test(sentence));
  if (!said) return null;
  const found = AMOUNT.exec(said) ?? AMOUNT.exec(text);
  const amountMinor = found ? minorOf(found[2] ?? found[3]!) : null;
  const currencyCode = found ? currencyOf(found[1] ?? found[4]) : null;
  return { amountMinor, currencyCode, excerpt: said.length > EXCERPT_CHARS ? `${said.slice(0, EXCERPT_CHARS - 1)}…` : said };
}

type HintDeal = Pick<DealDto, "id" | "stage" | "threadId" | "amountMinor" | "paidMinor" | "invoices" | "createdAt"> & Partial<Pick<DealDto, "paidAt" | "payments">>;

/** A payment recorded on the deal at or after the message: the message is about that one. */
function paidSince(deal: HintDeal, at: number): boolean {
  const times = [deal.paidAt, ...(deal.invoices ?? []).map((invoice) => invoice.paidAt), ...(deal.payments ?? []).map((payment) => payment.paidAt)].map((value) => (value ? Date.parse(value) : NaN));
  return times.some((time) => Number.isFinite(time) && time >= at);
}

/** TDS on the fee: a brand withholds 10% of the fee part when it pays. */
export const TDS_PERCENT = 10;

/** What is still owed on an open invoice: the whole of it less the parts that arrived (received plus TDS). */
function remainingOf(invoice: HintDeal["invoices"] extends (infer I)[] | undefined ? I : never): { grossMinor: number; subtotalMinor: number } {
  const paid = invoice.payments ?? [];
  const arrived = invoice.paidGrossMinor ?? paid.reduce((sum, part) => sum + part.receivedMinor + (part.tdsMinor ?? 0), 0);
  const revenue = paid.reduce((sum, part) => sum + part.revenueMinor, 0);
  return { grossMinor: Math.max(0, invoice.totalMinor - arrived), subtotalMinor: Math.max(0, invoice.subtotalMinor - revenue) };
}

/**
 * What a payment of `amountMinor` could settle on a deal: an open invoice (its remaining gross, or that less
 * the TDS a brand withholds from the fee), what's owed, or the whole fee.
 */
function settles(deal: HintDeal, amountMinor: number): { invoiceId: string | null; tdsMinor: number | null } | null {
  for (const item of deal.invoices ?? []) {
    if (item.status !== "issued") continue;
    const { grossMinor, subtotalMinor } = remainingOf(item);
    if (grossMinor === amountMinor) return { invoiceId: item.id, tdsMinor: 0 };
    const tdsMinor = Math.round((subtotalMinor * TDS_PERCENT) / 100);
    if (tdsMinor > 0 && grossMinor - tdsMinor === amountMinor) return { invoiceId: item.id, tdsMinor };
  }
  if (dealOwedMinor(deal) === amountMinor || deal.amountMinor === amountMinor) return { invoiceId: null, tdsMinor: null };
  return null;
}

/**
 * The deal a payment message most likely pays. In the deal's own
 * conversation any payment message counts (an amount picks between two open
 * deals there). Anywhere else (a bank's email) the amount must match exactly
 * one open deal's owed amount, fee or open invoice. A message older than the
 * deal, or in another currency, never matches.
 */
export function matchPayment<D extends HintDeal>(
  message: { threadId: string | null; text: string | null; at: string },
  deals: readonly D[],
  currencyCode: CurrencyCode,
): { deal: D; invoiceId: string | null; tdsMinor: number | null; signal: NonNullable<ReturnType<typeof paymentSignal>> } | null {
  const signal = paymentSignal(message.text);
  if (!signal) return null;
  if (signal.currencyCode && signal.currencyCode !== currencyCode) return null;
  const at = Date.parse(message.at);
  const open = deals.filter((deal) => isMoneyOpen(deal) && dealOwedMinor(deal) > 0 && Date.parse(deal.createdAt) <= at && !paidSince(deal, at));
  const own = message.threadId ? open.filter((deal) => deal.threadId === message.threadId) : [];
  if (own.length > 0) {
    if (signal.amountMinor !== null) {
      const paid = own.map((deal) => ({ deal, hit: settles(deal, signal.amountMinor!) })).filter((entry) => entry.hit);
      if (paid.length === 1) return { deal: paid[0]!.deal, invoiceId: paid[0]!.hit!.invoiceId, tdsMinor: paid[0]!.hit!.tdsMinor, signal };
    }
    return own.length === 1 ? { deal: own[0]!, invoiceId: null, tdsMinor: null, signal } : null;
  }
  if (signal.amountMinor === null) return null;
  const paid = open.map((deal) => ({ deal, hit: settles(deal, signal.amountMinor!) })).filter((entry) => entry.hit);
  return paid.length === 1 ? { deal: paid[0]!.deal, invoiceId: paid[0]!.hit!.invoiceId, tdsMinor: paid[0]!.hit!.tdsMinor, signal } : null;
}
