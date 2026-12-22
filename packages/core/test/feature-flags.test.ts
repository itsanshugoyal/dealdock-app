import { expect, it } from "vitest";
import { FEATURE_FLAGS, featureFlags, isFeatureEnabled } from "../src/feature-flags";

it("uses each flag's default when its env var is unset", () => {
  expect(featureFlags({})).toEqual({ invoices: true, humanAgent: false, insights: false, commentLeads: false, unifiedLogin: false, instagramOpenAccess: false, dealRead: true, dealsWorkspace: true, creatorKnowledge: true, instagramProfileSync: true, brandReview: true, postDetection: true, paymentDetection: true, draftQueue: true, revenueReports: false, leaveToMe: true, creatorPages: true, brandPage: true, brandShortlist: true, dockyPage: true, invoiceLinks: false });
});

it("switches only on exactly \"true\" or \"false\"", () => {
  expect(isFeatureEnabled("invoices", { FEATURE_INVOICES_ENABLED: "false" })).toBe(false);
  expect(isFeatureEnabled("invoices", { FEATURE_INVOICES_ENABLED: "true" })).toBe(true);
  expect(isFeatureEnabled("commentLeads", { META_COMMENTS_ENABLED: "true" })).toBe(true);
  expect(isFeatureEnabled("commentLeads", { META_COMMENTS_ENABLED: "false" })).toBe(false);
});

it("keeps the default for junk values", () => {
  for (const junk of ["", "1", "0", "TRUE", "yes", " true", "off"]) {
    expect(isFeatureEnabled("invoices", { FEATURE_INVOICES_ENABLED: junk }), junk).toBe(true);
    expect(isFeatureEnabled("humanAgent", { META_HUMAN_AGENT_ENABLED: junk }), junk).toBe(false);
  }
});

it("keeps the Meta flags on their original env vars", () => {
  expect([FEATURE_FLAGS.humanAgent.env, FEATURE_FLAGS.insights.env, FEATURE_FLAGS.commentLeads.env]).toEqual(["META_HUMAN_AGENT_ENABLED", "META_INSIGHTS_ENABLED", "META_COMMENTS_ENABLED"]);
});

it("switches Unified Login on its own env var, off by default", () => {
  expect(FEATURE_FLAGS.unifiedLogin.env).toBe("META_UNIFIED_LOGIN_ENABLED");
  expect(isFeatureEnabled("unifiedLogin", {})).toBe(false);
  expect(isFeatureEnabled("unifiedLogin", { META_UNIFIED_LOGIN_ENABLED: "true" })).toBe(true);
});

it("switches Instagram open access on its own env var, off until Meta grants Advanced Access", () => {
  expect(FEATURE_FLAGS.instagramOpenAccess.env).toBe("META_ADVANCED_ACCESS_ENABLED");
  expect(isFeatureEnabled("instagramOpenAccess", {})).toBe(false);
  expect(isFeatureEnabled("instagramOpenAccess", { META_ADVANCED_ACCESS_ENABLED: "true" })).toBe(true);
});

it("turns the redesign v2 features on by default, each with its own off switch", () => {
  expect([FEATURE_FLAGS.dealRead.env, FEATURE_FLAGS.dealsWorkspace.env, FEATURE_FLAGS.creatorKnowledge.env]).toEqual(["FEATURE_DEAL_READ_ENABLED", "FEATURE_DEALS_WORKSPACE_ENABLED", "FEATURE_CREATOR_KNOWLEDGE_ENABLED"]);
  for (const name of ["dealRead", "dealsWorkspace", "creatorKnowledge", "instagramProfileSync", "brandReview", "postDetection", "paymentDetection", "draftQueue", "leaveToMe", "creatorPages", "brandPage", "brandShortlist", "dockyPage"] as const) {
    expect(isFeatureEnabled(name, {}), name).toBe(true);
    expect(isFeatureEnabled(name, { [FEATURE_FLAGS[name].env]: "false" }), name).toBe(false);
  }
});

it("keeps the features waiting on an accountant off", () => {
  for (const name of ["revenueReports", "invoiceLinks"] as const) {
    expect(isFeatureEnabled(name, {}), name).toBe(false);
    expect(isFeatureEnabled(name, { [FEATURE_FLAGS[name].env]: "true" }), name).toBe(true);
  }
});
