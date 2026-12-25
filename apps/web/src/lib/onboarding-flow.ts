/**
 * First-run onboarding: which steps a person walks, in what order, and when
 * the app sends a new user there. Pure, so both paths are unit-tested.
 */

import type { CurrencyCode } from "@dealdock/core";
import type { AccountStatus } from "./types";

export type Step = "welcome" | "connect" | "business" | "voice" | "scan" | "reveal" | "done";

/** Every step, in walking order. */
export const STEPS: Step[] = ["welcome", "connect", "business", "voice", "scan", "reveal", "done"];

const LABELS: Partial<Record<Step, string>> = { connect: "Connect", business: "Business", voice: "Voice", scan: "Scan" };

/** `connected`: Instagram or Gmail is connected (or on its way back from signing in). */
export interface FlowContext { connected: boolean }

/**
 * The steps this person walks. Region sits on the welcome screen; Instagram
 * and Gmail share the Connect step, and either one is enough for voice and
 * the Leak Scan. Prices come before the scan because its estimates read
 * them. Without a connection, setup ends on "done".
 */
export function flowSteps({ connected }: FlowContext): Step[] {
  if (!connected) return ["welcome", "connect", "business", "done"];
  return ["welcome", "connect", "business", "voice", "scan", "reveal"];
}

/** What the progress bar counts and labels (welcome and the final screen sit outside it). */
export function progressSteps(context: FlowContext): Array<{ step: Step; label: string }> {
  return flowSteps(context).flatMap((step) => (LABELS[step] ? [{ step, label: LABELS[step] }] : []));
}

/** Where a step sits on the progress bar (-1: off the bar). */
export function progressIndex(step: Step, context: FlowContext): number {
  return progressSteps(context).findIndex((item) => item.step === step);
}

/** The step after this one on this person's path. */
export function nextStep(step: Step, context: FlowContext): Step {
  const path = flowSteps(context);
  return STEPS.slice(STEPS.indexOf(step) + 1).find((candidate) => path.includes(candidate)) ?? step;
}

/** Steps from earlier versions of setup, still in links and in Google's return address. */
const RENAMED: Record<string, Step> = { email: "connect", region: "welcome" };

/** The `step` query param; Instagram's callback returns with only `connected` or `error`, which means the Connect step. */
export function stepFromQuery(requested: string | null | undefined, fromInstagram: boolean): Step {
  if (requested && (STEPS as string[]).includes(requested)) return requested as Step;
  if (requested && RENAMED[requested]) return RENAMED[requested];
  return fromInstagram ? "connect" : "welcome";
}

/** Signing in, and Settings (where a workspace is managed), keep the setup card instead of redirecting. */
const NO_SETUP_REDIRECT = ["/onboarding", "/sign-in", "/sign-up", "/settings"];

/** A signed-in person with no workspace yet goes straight to onboarding; demo mode always has one. */
export function shouldRedirectToSetup({ demo, setupNeeded, pathname }: { demo: boolean; setupNeeded: boolean; pathname: string }): boolean {
  return !demo && setupNeeded && !NO_SETUP_REDIRECT.some((prefix) => pathname.startsWith(prefix));
}

/** The Instagram account the connect step shows as connected. A disconnected one is history: the step offers to connect instead. */
export function connectedCreator<T extends { platform: "instagram" | "email"; status: AccountStatus; ownerAccountId: string | null }>(accounts: readonly T[]): T | null {
  return accounts.find((account) => account.platform === "instagram" && !account.ownerAccountId && account.status !== "disconnected") ?? null;
}

export const PILOT_CONTACT = "hello@dealdock.io";

/**
 * Until Meta grants Advanced Access (`instagramOpenAccess`), only accounts
 * added as Instagram Testers can connect, and Meta's screen doesn't say why
 * others fail. One sentence, behind "How do I get the invite?".
 */
export function pilotInviteHelp(openAccess: boolean): string | null {
  if (openAccess) return null;
  return `Email your Instagram username to ${PILOT_CONTACT}. We'll send an invite within a day: accept it in Instagram → Settings → Apps and websites → Tester invites, then connect here.`;
}

/** Instagram connection failures (the callback's `error`, or POST /ig/connect's code) in plain words. */
export function friendlyConnectError(code: string): string {
  if (/meta_app_not_configured/.test(code)) return "Instagram connections open soon. You can finish setup and connect later.";
  if (/no_instagram_account/.test(code)) return "No Instagram account was shared. Reconnect and choose your professional account.";
  if (/personal/i.test(code)) return "That's a personal account. Switch it to Creator or Business, then try again.";
  if (/denied|cancel/i.test(code)) return "Instagram didn't give access. Try again when you're ready.";
  if (/ig_account_limit/.test(code)) return "Your plan's Instagram accounts are all connected. Disconnect one in Settings, or change plan, to add another.";
  if (/invalid_state/.test(code)) return "That connection link expired. Start again here.";
  if (/account_connected_to_other_org/.test(code)) return "This Instagram account is connected to another DealDock workspace. Disconnect it there in Settings → Instagram, then connect it here.";
  if (/instagram_subscribe_failed/.test(code)) return "Instagram didn't let DealDock receive this account's messages just now. Try again in a minute.";
  if (/org_not_found/.test(code)) return "This workspace couldn't be found. Sign in again, then connect Instagram.";
  return "Instagram didn't finish connecting. Try again.";
}

/** Google sends people back with ?email_error=<code>; each gets a plain sentence (Settings and onboarding). */
export const EMAIL_ERRORS: Record<string, string> = {
  access_denied: "Google access wasn't allowed, so no inbox was connected.",
  oauth_failed: "Google couldn't finish connecting. Try again.",
  invalid_state: "That connection link expired. Start again here.",
  scopes_missing: "DealDock needs permission to read and send email. Connect again and keep both boxes ticked.",
  connection_failed: "Gmail couldn't be connected. Try again.",
  email_account_limit: "Your plan can't connect another inbox. Disconnect one first.",
  email_connected_to_other_creator: "That inbox is already connected for another creator.",
  account_connected_to_other_org: "That inbox is connected to another DealDock workspace. Disconnect it there in Settings → Email, then connect it here.",
  ig_account_not_in_org: "That creator isn't in this workspace any more.",
  ig_account_required: "Choose which creator this inbox is for, then connect it.",
};

/**
 * The currency a creator in this time zone is most likely paid in, as the
 * welcome screen's first guess (they can change it before continuing).
 * India and anything unknown: rupees; elsewhere outside the supported
 * regions, US dollars, the usual currency of brand deals abroad.
 */
export function currencyForTimeZone(timeZone: string): CurrencyCode {
  if (!timeZone || timeZone === "Asia/Kolkata" || timeZone === "Asia/Calcutta") return "INR";
  if (timeZone === "Europe/London" || timeZone === "Europe/Belfast") return "GBP";
  if (timeZone === "Asia/Dubai" || timeZone === "Asia/Muscat") return "AED";
  if (timeZone.startsWith("Europe/")) return "EUR";
  return "USD";
}
