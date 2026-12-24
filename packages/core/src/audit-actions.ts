/**
 * Every action string the backend writes to the audit log (AuditLog.action),
 * so the Activity screen can describe each one and the demo store records
 * the same names. AuditRow.action stays a plain string on the wire: rows
 * written before an action was renamed, or by a newer API, must still render.
 */
export const AUDIT_ACTIONS = [
  // Replies and sorting
  "message.sent",
  "classification.reviewed",
  "thread.state_changed",
  // "I sent it in Instagram": the creator answered outside DealDock; nothing was sent
  "thread.sent_elsewhere",
  "nudge.dismissed",
  // Coach pipeline: a stage set by hand (or moved by a tool that reported back), a reported payment matched or dismissed
  "thread.lead_stage_changed",
  "lead_event.matched",
  "lead_event.dismissed",
  // Comment leads: a private reply sent or skipped, expired leads cleared
  "comment_lead.sent",
  "comment_lead.skipped",
  "comment_lead.cleared",
  // Sales
  "ledger.created",
  "ledger.updated",
  "ledger.deleted",
  // Deals
  "deal.created",
  "deal.updated",
  "deal.paid",
  // An advance or another part of the fee arrived without an invoice: the deal stays open
  "deal.part_paid",
  "deal.deleted",
  // A cancelled deal (with its private reason), and the dated notes a creator keeps in a deal's History
  "deal.cancelled",
  "deal.note_added",
  "deal.note_edited",
  "deal.note_deleted",
  // Renewal prompts: "Not now" on pitching a brand again, or the pitch copied to send outside DealDock
  "deal.renewal_dismissed",
  "deal.renewal_copied",
  // A post read from Instagram (flag postDetection): confirmed as a deliverable, or not
  "post.confirmed",
  "post.dismissed",
  "post.restored",
  // A payment read from a message (flag paymentDetection) that wasn't one
  "payment_hint.dismissed",
  "payment_hint.restored",
  // Invoices
  "invoice.created",
  "invoice.voided",
  "invoice.paid",
  // "Only part arrived": a payment that left the invoice open; and "Mark reminded", a reminder the creator sent themselves
  "invoice.part_paid",
  "invoice.reminded",
  // Revenue redesign: an invoice saved as a draft (no number), issued from it, a draft thrown away, and Mark as sent
  "invoice.drafted",
  "invoice.issued",
  "invoice.draft_deleted",
  "invoice.sent",
  // The invoice's private page (flag invoiceLinks): made, and turned off
  "invoice.link_created",
  "invoice.link_turned_off",
  "billing.updated",
  // Offers
  "offer.created",
  "offer.updated",
  "knowledge.updated",
  // Leave to me (flag leaveToMe): the topics the creator answers themselves
  "leave_to_me.updated",
  // Creators (flag creatorPages): the team's labels, goal and notes for one creator
  "creator.goal_changed",
  "creator.looked_after_changed",
  "creator.cover_changed",
  "creator.note_added",
  "creator.note_deleted",
  // What brands see (flags brandPage and brandShortlist)
  "brand_page.updated",
  "shortlist.created",
  "shortlist.turned_off",
  "offer.deleted",
  // The private rate-card link: made (or replaced, which ends the old one) and turned off
  "rate_card.link_created",
  "rate_card.link_turned_off",
  // Its Instagram numbers (flag instagramProfileSync), shown or hidden by the creator
  "rate_card.stats_shown",
  "rate_card.stats_hidden",
  // Brand review links (flag brandReview): made or turned off by the creator, answered by the brand
  "review.link_created",
  "review.link_revoked",
  "review.approved",
  "review.changes_requested",
  // Writing voice
  "voice.consent_granted",
  "voice.consent_revoked",
  "voice.learning_paused",
  "voice.learning_resumed",
  "voice.style_overridden",
  "voice.sample_excluded",
  "voice.sample_included",
  "voice.style_rebuilt",
  "voice.rule_created",
  "voice.rule_updated",
  "voice.rule_pinned",
  "voice.rule_muted",
  "voice.rule_deleted",
  // Speaking voice
  "voice.clone_created",
  "voice.clone_failed",
  "voice.clone_revoked",
  "voice.disclosure_enabled",
  "voice.disclosure_disabled",
  // Who may grant voice consent for a creator account (set by DealDock on agency workspaces)
  "voice.consent_person_set",
  // Settings, team and account
  "organization.created",
  "onboarding.profile_saved",
  "settings.region_changed",
  "settings.follow_up_changed",
  "settings.goal_changed",
  "settings.ignore_list_changed",
  "settings.comment_keywords_changed",
  "settings.voice_enabled",
  "settings.voice_disabled",
  "seat.invited",
  "seat.removed",
  "ig.disconnected",
  "email.disconnected",
  "lead_source.connected",
  "lead_source.removed",
  "billing.cancel_requested",
  "account.deletion_requested",
  "account.deletion_cancelled",
  // System (no seat): scheduler bookkeeping
  "nudge.due",
  "digest.weekly_sent",
  // System (no seat): Meta's deauthorize and data-deletion callbacks
  "ig.deauthorized",
  "ig.data_deleted",
  // System (no seat): the account was connected in another workspace that could take it over
  "ig.released",
  "email.released",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export function isAuditAction(value: string): value is AuditAction {
  return (AUDIT_ACTIONS as readonly string[]).includes(value);
}

/** The name for a saved region form: the follow-up delay has its own, so Activity doesn't call it a region change. */
export function regionAuditAction(input: { currencyCode?: unknown; locale?: unknown; timezone?: unknown; nudgeDelayDays?: unknown }): AuditAction {
  const region = input.currencyCode !== undefined || input.locale !== undefined || input.timezone !== undefined;
  return !region && input.nudgeDelayDays !== undefined ? "settings.follow_up_changed" : "settings.region_changed";
}
