import { afterEach, describe, expect, it, vi } from "vitest";
import { FEATURE_FLAGS, featureFlags, type DealDto, type FeatureFlags, type InvoiceDto } from "@dealdock/core";
import { dealPrimaryAction, owedAction } from "../src/lib/deals";
import { visibleSettingsSections } from "../src/lib/settings-sections";
import { demoStore } from "../src/lib/demo-store";
import { ApiStore } from "../src/lib/api-store";

const DAY = 86_400_000;
const NOW = Date.parse("2026-11-04T06:30:00Z");
const iso = (at: number) => new Date(at).toISOString();
const deal = (patch: Partial<DealDto> = {}) => ({ stage: "agreed", dueAt: null, createdAt: iso(NOW - 3 * DAY), invoices: [], ...patch }) as Pick<DealDto, "stage" | "dueAt" | "createdAt" | "invoices">;
const issued = { id: "inv-1", status: "issued", issuedAt: iso(NOW - DAY), dueAt: iso(NOW + 5 * DAY), subtotalMinor: 1 } as InvoiceDto;
const wrote = () => true;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Invoices off hides every invoice step", () => {
  it("deal cards lead with Request payment, then Mark paid, never an invoice action", () => {
    expect(dealPrimaryAction(deal(), NOW, wrote)).toBe("invoice");
    expect(dealPrimaryAction(deal(), NOW, wrote, false)).toBe("request");
    expect(dealPrimaryAction(deal(), NOW, undefined, false)).toBe("request");
    expect(dealPrimaryAction(deal(), NOW, () => false, false)).toBe("recap");
    expect(dealPrimaryAction(deal({ stage: "invoiced", invoices: [issued] }), NOW, wrote, false)).toBe("paid");
    expect(dealPrimaryAction(deal({ stage: "invoiced", invoices: [{ ...issued, status: "paid" }] }), NOW, wrote, false)).toBe("paid");
  });

  it("Revenue's owed rows invoice first, then mark the invoice paid", () => {
    expect(owedAction({ invoices: [] })).toBe("invoice");
    expect(owedAction({ invoices: [{ ...issued, status: "paid" }] })).toBe("balance");
    expect(owedAction({ invoices: [issued] })).toBe("invoice_paid");
    expect(owedAction({ invoices: [] }, false)).toBe("paid");
    expect(owedAction({ invoices: [issued] }, false)).toBe("paid");
    expect(owedAction({ invoices: [{ ...issued, status: "paid" }] }, false)).toBe("paid");
  });

  it("drops Billing details from the settings page, its index and the palette", () => {
    const on = featureFlags({});
    expect(visibleSettingsSections(on).map((section) => section.id)).toContain("billing");
    const off = visibleSettingsSections({ ...on, invoices: false }).map((section) => section.id);
    expect(off).not.toContain("billing");
    expect(off).toContain("plan");
  });

  it("lists Email and Comment leads only while the API hasn't said they're off", () => {
    const on = featureFlags({});
    const ids = (available = {}) => visibleSettingsSections(on, available).map((section) => section.id);
    // Not loaded yet: keep them, so the index doesn't jump.
    expect(ids()).toEqual(expect.arrayContaining(["email", "comment-leads"]));
    // Not set up: those sections render nothing, so no dead index or palette entries.
    expect(ids({ email: false, commentLeads: false })).not.toContain("email");
    expect(ids({ email: false, commentLeads: false })).not.toContain("comment-leads");
    expect(ids({ email: true, commentLeads: false })).toContain("email");
  });
});

describe("where the web reads features", () => {
  it("demo mode uses the registry defaults, before and after it loads", async () => {
    expect(demoStore.getSnapshot().features).toEqual(featureFlags({}));
    expect(demoStore.getSnapshot().features.invoices).toBe(true);
    await demoStore.init();
    expect(demoStore.getSnapshot().features).toEqual(featureFlags({}));
  });

  it("the API store reads every flag as off until GET /dashboard answers, so nothing shows and then vanishes", async () => {
    // Every flag in the registry, off: a new flag joins this list without editing the test.
    const allOff = Object.fromEntries(Object.keys(FEATURE_FLAGS).map((name) => [name, false])) as FeatureFlags;
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.test");
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => { answer = resolve; });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const { pathname } = new URL(url);
      if (pathname === "/dashboard") {
        await answered;
        return Response.json({ org: { currencyCode: "INR", locale: "en-IN" }, mtdRecoveredMinor: 0, biggestMinor: 0, avgMinor: 0, mtdDealCount: 0, features: { ...allOff, invoices: true, insights: true } });
      }
      if (pathname === "/onboarding") return Response.json({ complete: true });
      return Response.json({ rows: [], entries: [] });
    }));
    const store = new ApiStore();
    expect(store.getSnapshot().features).toEqual(allOff);
    store.authenticate("actor", async () => "actor");
    expect(store.getSnapshot().state).toBe("loading");
    expect(store.getSnapshot().features).toEqual(allOff);
    answer();
    await vi.waitFor(() => expect(store.getSnapshot().state).toBe("ready"));
    expect(store.getSnapshot().features).toEqual({ ...allOff, invoices: true, insights: true });
  });

  it("the API store takes them from GET /dashboard, keeping defaults for any left out", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.test");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const { pathname } = new URL(url);
      if (pathname === "/dashboard") return Response.json({ org: { currencyCode: "INR", locale: "en-IN" }, mtdRecoveredMinor: 0, biggestMinor: 0, avgMinor: 0, mtdDealCount: 0, features: { invoices: false, commentLeads: "yes" } });
      if (pathname === "/onboarding") return Response.json({ complete: true });
      return Response.json({ rows: [], entries: [] });
    }));
    const store = new ApiStore();
    store.authenticate("actor", async () => "actor");
    await vi.waitFor(() => expect(store.getSnapshot().state).toBe("ready"));
    expect(store.getSnapshot().features).toEqual({ invoices: false, humanAgent: false, insights: false, commentLeads: false, unifiedLogin: false, instagramOpenAccess: false, dealRead: false, dealsWorkspace: false, creatorKnowledge: false, instagramProfileSync: false, brandReview: false, postDetection: false, paymentDetection: false, draftQueue: false, revenueReports: false, leaveToMe: false, creatorPages: false, brandPage: false, brandShortlist: false, dockyPage: false, invoiceLinks: false });
  });
});
