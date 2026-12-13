/** One first step on Today's setup checklist. */
export interface SetupStep {
  id: "instagram" | "gmail" | "offers" | "push" | "reply" | "sale" | "about";
  label: string;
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
    { id: "instagram" as const, label: "Connect Instagram", href: "/settings#instagram", done: input.instagram },
    ...(input.gmailAvailable ? [{ id: "gmail" as const, label: "Connect Gmail", href: "/settings#email", done: input.gmail }] : []),
    { id: "offers" as const, label: "Add your prices", href: "/offers", done: input.offers > 0 },
    { id: "push" as const, label: "Get told when a big one arrives", href: "/settings#notifications", done: input.pushOn },
    { id: "reply" as const, label: "Send your first reply", href: "/inbox", done: input.sent },
    { id: "sale" as const, label: "Record your first sale", href: "/ledger", done: input.sold },
    ...(input.aboutFilled === undefined || input.aboutFilled === null ? [] : [{ id: "about" as const, label: "Tell Docky about you", href: "/about-you", done: input.aboutFilled > 0, optional: true }]),
  ];
}
