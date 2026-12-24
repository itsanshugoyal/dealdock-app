/**
 * Who is writing, next to what they wrote (core scam.ts checks the words).
 * A brand deal from a personal mail address, or from a tiny account that calls
 * itself an agency, is worth a second look before replying. Each signal is a
 * note for the creator, never a block: small real brands exist.
 */

import type { Channel } from "./api-types";

export type SenderSignal = "free_mail" | "small_account" | "unverified_brand_claim";

export interface SenderNote {
  signal: SenderSignal;
  text: string;
}

/** Personal mail services: a company usually writes from its own domain. */
const FREE_MAIL = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "yahoo.co.in", "yahoo.in", "ymail.com", "outlook.com", "hotmail.com", "live.com", "msn.com",
  "rediffmail.com", "icloud.com", "me.com", "aol.com", "proton.me", "protonmail.com", "zoho.com", "gmx.com", "mail.com", "yandex.com",
]);

/** Below this many followers, an account that says it's a brand or an agency is worth checking. */
export const SMALL_ACCOUNT_FOLLOWERS = 1_000;

/** Words a sender uses to present as a company. */
const CLAIMS = /\b(?:brand|company|agency|agencies|pvt\.?\s*ltd|private\s+limited|llp|inc\.?|marketing\s+team|pr\s+team|talent\s+(?:team|manager)|campaign\s+manager|on\s+behalf\s+of)\b/i;
/** Writing for a company without calling it one: "I'm Riya from Brightleaf", "Brightleaf Co.", "our new face serum", "our campaign". Capitals matter here. */
const SPEAKS_FOR = /\b(?:[Ii]['’]?m|[Ii] am|[Tt]his is|[Mm]yself)\s+\p{Lu}[\p{L}.'’-]*\s+from\s+\p{Lu}|\p{Lu}[\p{L}\p{N}&'’-]*\s+(?:Co\.|Ltd\b|Pvt\b|LLC\b|Labs\b|Studios?\b)|\b[Oo]ur\s+(?:new\s+)?(?:[\p{L}-]+\s+){0,2}(?:product|launch|campaign|collection|range|serum|app|store|website)\b/u;
/** Well-known brands a scammer borrows; a personal address or tiny account naming one is a strong hint. */
const BORROWED = /\b(?:nike|adidas|flipkart|myntra|nykaa|samsung|coca[- ]?cola|pepsi|l'or[eé]al|loreal|unilever|zomato|swiggy|mamaearth|lakm[eé]|tanishq)\b/i;

function domainOf(address: string): string | null {
  const at = address.lastIndexOf("@");
  return at > 0 ? address.slice(at + 1).trim().toLowerCase() : null;
}

/**
 * Notes about the sender of a brand message. `handle` is the email address
 * for email, the Instagram username otherwise.
 */
export function senderNotes(input: { channel: Channel; handle: string; text: string | null | undefined; followerCount?: number | null; verified?: boolean | null }): SenderNote[] {
  const text = (input.text ?? "").slice(0, 4000);
  const claims = CLAIMS.test(text) || SPEAKS_FOR.test(text);
  const borrowed = text.match(BORROWED)?.[0] ?? null;
  const notes: SenderNote[] = [];
  if (input.channel === "email") {
    const domain = domainOf(input.handle);
    if (domain && FREE_MAIL.has(domain) && claims) {
      notes.push({ signal: "free_mail", text: `Sent from a personal ${domain} address, not a company domain. Check their brand account before you share details.` });
    }
    return notes;
  }
  if (input.verified) return notes;
  const followers = input.followerCount ?? null;
  if (followers !== null && followers < SMALL_ACCOUNT_FOLLOWERS && claims) {
    notes.push({ signal: "small_account", text: `@${input.handle} has ${followers.toLocaleString("en-US")} followers. Check the brand's own account before you share anything.` });
  } else if (borrowed && claims && !input.handle.toLowerCase().includes(borrowed.toLowerCase().replace(/[^a-z]/g, ""))) {
    notes.push({ signal: "unverified_brand_claim", text: `They mention ${borrowed}, but write from @${input.handle}. Check it on ${borrowed}'s official account.` });
  }
  return notes;
}
