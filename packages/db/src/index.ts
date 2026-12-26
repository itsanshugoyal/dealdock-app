/**
 * @dealdock/db — org-scoped repository layer over Prisma (ADR-7).
 *
 * The raw PrismaClient is intentionally NOT exported. Every exported function
 * takes `OrgId` as its first argument — the single tenancy chokepoint.
 * `scripts/check-boundaries.mjs` (CI) bans `@prisma/client` imports elsewhere.
 */

export { asOrgId, type OrgId } from "./org-id";
export * from "./repos/orgs";
export * from "./repos/ingestion";
export * from "./repos/inbox";
export * from "./repos/classifications";
export { estimateForMessage, refreshUnsourcedEstimates } from "./repos/estimates";
export * from "./repos/threads";
export * from "./repos/drafts";
export * from "./repos/ledger";
export * from "./repos/revenue-report";
export * from "./repos/deals";
export * from "./repos/deal-history";
export * from "./repos/lead-sources";
export * from "./repos/invoices";
export * from "./repos/creator-context";
export * from "./repos/system";
export * from "./repos/metrics";
export * from "./repos/voice";
export * from "./repos/voice-rules";
export * from "./repos/ig-accounts";
export * from "./repos/billing";
export * from "./repos/seats";
export * from "./repos/push";
export * from "./repos/settings";
export * from "./repos/retention";
export * from "./repos/speaking-voice";
export * from "./repos/consent-person";
export * from "./repos/offers";
export * from "./repos/insights";
export * from "./repos/audit";
export * from "./repos/media";
export * from "./repos/participants";
export * from "./repos/comment-leads";
export * from "./repos/knowledge";
export * from "./repos/leave-to-me";
export * from "./repos/creators";
export * from "./repos/shortlists";
export * from "./repos/meta-deletion";
export { setOutboxTraceSource, withOutboxTrace } from "./outbox-trace";
