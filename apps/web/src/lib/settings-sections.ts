/**
 * The Settings page sections in page order, each in one of four groups that
 * Settings shows one at a time: `id` is the section's anchor
 * (/settings#id), `label` its name in the page index and the command palette,
 * `feature` the registry flag that hides it everywhere while off, and
 * `requires` a provider the API reports as set up (Email, Comment leads):
 * those sections render nothing while it isn't, so their index entries go too.
 * `demo` sections exist in demo mode only (Previews: try off-by-default features).
 * Kept out of the page module because app-router page files may not export
 * anything but the page.
 */
import type { FeatureFlags } from "@dealdock/core";

/** Settings' four pages. A link to a group (/settings#selling) or to any of its sections opens it. */
export const SETTINGS_GROUPS = [
  { id: "connections", label: "Connections", description: "Instagram, Gmail, comments and the tools that report back" },
  { id: "selling", label: "Your business", description: "What you sell, invoices, your goal and region" },
  { id: "preferences", label: "Preferences", description: "Notifications, people to skip and how the app looks" },
  { id: "workspace", label: "Workspace", description: "You, your team, your plan and your data" },
] as const;

export type SettingsGroupId = (typeof SETTINGS_GROUPS)[number]["id"];

export const SETTINGS_SECTIONS = [
  { id: "instagram", group: "connections", label: "Instagram" },
  { id: "email", group: "connections", label: "Email", requires: "email" },
  { id: "comment-leads", group: "connections", label: "Comment leads", requires: "commentLeads" },
  { id: "tools", group: "connections", label: "Booking and payment links" },
  { id: "business", group: "selling", label: "What you sell" },
  { id: "billing", group: "selling", label: "Billing details", feature: "invoices" },
  { id: "region", group: "selling", label: "Follow-ups & region" },
  { id: "goal", group: "selling", label: "Monthly goal" },
  { id: "notifications", group: "preferences", label: "Notifications" },
  { id: "skip", group: "preferences", label: "People to skip" },
  { id: "appearance", group: "preferences", label: "Appearance" },
  { id: "previews", group: "preferences", label: "Previews", demo: true },
  { id: "team", group: "workspace", label: "Team" },
  { id: "plan", group: "workspace", label: "Plan" },
  { id: "data", group: "workspace", label: "Your data" },
] as const;

/** What the API says is set up; unknown (not loaded yet) keeps the section listed. */
export type SectionAvailability = Partial<Record<"email" | "commentLeads", boolean>>;

/** The sections this workspace has: the page, its index and the palette all list these. */
export function visibleSettingsSections(features: FeatureFlags, available: SectionAvailability = {}, demo = false) {
  return SETTINGS_SECTIONS.filter((section) =>
    (!("demo" in section) || demo) &&
    (!("feature" in section) || features[section.feature]) &&
    (!("requires" in section) || available[section.requires] !== false));
}

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]["id"];

/** The group a hash names: a group id, or the group of a section id; null for anything else. */
export function settingsGroupFor(hash: string): SettingsGroupId | null {
  const group = SETTINGS_GROUPS.find((item) => item.id === hash);
  if (group) return group.id;
  return SETTINGS_SECTIONS.find((section) => section.id === hash)?.group ?? null;
}
