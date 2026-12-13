/** About you's sections, in page order; each id is the anchor links land on (/about-you#terms). */
export const ABOUT_SECTIONS = [
  { id: "you", title: "You", description: "What you make and where you are." },
  { id: "audience", title: "Your audience", description: "The numbers brands ask for first." },
  { id: "terms", title: "Your usual terms", description: "What you say yes to before anyone asks. Prices stay in Offers." },
  { id: "wont-do", title: "What you won't promote", description: "Docky flags a brand in one of these before you reply." },
  { id: "busy", title: "Busy dates", description: "Shoots, travel and time off, so drafts don't promise those days." },
  { id: "faqs", title: "Questions you get asked", description: "Your answers, used when a message asks the same thing." },
] as const;
export type AboutSectionId = (typeof ABOUT_SECTIONS)[number]["id"];

/** Where a fact a draft couldn't say gets added ("your follower count" → audience). */
export function aboutSection(fact: string): AboutSectionId {
  const text = fact.toLowerCase();
  if (/follower|audience|views|reach|engagement|demographic|\bage\b|gender|cities/.test(text)) return "audience";
  if (/usage|advance|payment|turnaround|revision|barter|minimum|exclusiv/.test(text)) return "terms";
  if (/\bdates?\b|availab|busy|schedule|calendar/.test(text)) return "busy";
  if (/niche|city|based|language|bio|media kit|\blinks?\b/.test(text)) return "you";
  return "faqs";
}

/** Comma- or line-separated text as a clean list (case-insensitive duplicates dropped). */
export function listFrom(text: string, max: number): string[] {
  const items = text.split(/[,\n]/).map((item) => item.trim().replace(/\s+/g, " ")).filter(Boolean);
  return [...new Map(items.map((item) => [item.toLowerCase(), item])).values()].slice(0, max);
}

/** A whole number typed into a field ("1,84,000", "18.4k" → 18400); null when empty or not one. */
export function countFrom(text: string): number | null {
  const clean = text.trim().toLowerCase().replace(/[,\s]/g, "");
  if (!clean) return null;
  const match = /^(\d+(?:\.\d+)?)([km])?$/.exec(clean);
  if (!match) return null;
  const value = Number(match[1]) * (match[2] === "m" ? 1_000_000 : match[2] === "k" ? 1_000 : 1);
  return Number.isSafeInteger(Math.round(value)) ? Math.round(value) : null;
}
