/** One first step on Today's setup checklist. */
export interface SetupStep {
  id: "instagram" | "gmail" | "offers" | "push" | "reply" | "sale" | "about";
  label: string;
  /** What it gets the creator, one quiet line. */
  detail: string;
  /** The button's word. */
  cta: string;
  /** The tick's word once it's done ("Your prices"). */
  short: string;
  href: string;
  done: boolean;
  /** Worth doing, never needed: it doesn't count toward "x of y done". */
  optional?: boolean;
}

/**
 * The first things worth doing, in order. Today shows them until they are
 * all done or the creator hides the list. Gmail only where this deployment
 * has it; About you (optional) only while creatorKnowledge is on, passed as
 * how many of its sections are filled.
 */
export function setupChecklist(input: { instagram: boolean; gmailAvailable: boolean; gmail: boolean; offers: number; pushOn: boolean; sent: boolean; sold: boolean; aboutFilled?: number | null }): SetupStep[] {
  return [
    { id: "instagram" as const, label: "Connect Instagram", detail: "So Docky can read your money DMs", cta: "Connect", short: "Instagram", href: "/settings#instagram", done: input.instagram },
    ...(input.gmailAvailable ? [{ id: "gmail" as const, label: "Connect Gmail", detail: "Brand emails land here too", cta: "Connect", short: "Gmail", href: "/settings#email", done: input.gmail }] : []),
    { id: "offers" as const, label: "Add your prices", detail: "Drafts quote from your rate card", cta: "Add prices", short: "Your prices", href: "/offers", done: input.offers > 0 },
    { id: "push" as const, label: "Get told when a big one arrives", detail: "A push when a DM could be worth ₹60K+", cta: "Turn on", short: "Alerts", href: "/settings#notifications", done: input.pushOn },
    { id: "reply" as const, label: "Send your first reply", detail: "Approve a draft in your voice", cta: "Open inbox", short: "First reply", href: "/inbox", done: input.sent },
    { id: "sale" as const, label: "Record your first sale", detail: "So Revenue counts it", cta: "Record a deal", short: "First sale", href: "/ledger", done: input.sold },
    ...(input.aboutFilled === undefined || input.aboutFilled === null ? [] : [{ id: "about" as const, label: "Tell Docky about you", detail: "Optional · sharper drafts and rates", cta: "Start", short: "About you", href: "/about-you", done: input.aboutFilled > 0, optional: true }]),
  ];
}

/** The card's state: the next needed step, the rest still to do, the optional ones left, and what's done. */
export function setupProgress(steps: readonly SetupStep[]): { done: number; total: number; next: SetupStep | null; rest: SetupStep[]; optional: SetupStep[]; finished: SetupStep[] } {
  const needed = steps.filter((step) => !step.optional);
  const left = needed.filter((step) => !step.done);
  return {
    done: needed.length - left.length,
    total: needed.length,
    next: left[0] ?? null,
    rest: left.slice(1),
    optional: steps.filter((step) => step.optional && !step.done),
    finished: steps.filter((step) => step.done),
  };
}
