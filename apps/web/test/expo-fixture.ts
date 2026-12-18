import { normalizeDealTerms, type DealDeliverable, type DealDto, type InvoiceDto, type ReviewLinkDto } from "@dealdock/core";

/** The design guide's Pune Run Expo, for the words tests. Now is Wed 16 Dec 2026, 10:00 in Kolkata. */
export const TZ = "Asia/Kolkata";
export const NOW = Date.parse("2026-12-16T04:30:00Z"); // Wed 16 Dec 2026, 10:00 in Kolkata
export const ist = (date: string, time = "12:00") => new Date(Date.parse(`${date}T${time}:00+05:30`)).toISOString();
export const ctx = { now: NOW, timeZone: TZ, money: { currency: "INR" as const, locale: "en-IN" } };

export const piece = (patch: Partial<DealDeliverable> & { id: string; label: string }): DealDeliverable => ({ dueAt: null, done: false, ...patch });
export const invoice = (patch: Partial<InvoiceDto> & { id: string }): InvoiceDto => ({
  dealId: "expo", kind: "full", number: "DM-2026-27-001", status: "issued", title: "Tax invoice", issuedAt: ist("2026-11-28"), dueAt: ist("2026-12-29"), currencyCode: "INR",
  supplier: {}, billTo: {}, lines: [], subtotalMinor: 0, taxes: [], taxMinor: 0, totalMinor: 0, supplyType: "domestic", placeOfSupply: "27", declaration: null, notes: null,
  paidAt: null, receivedMinor: null, tdsMinor: null, voidedAt: null, voidReason: null, lastRemindedAt: null, payments: [], paidGrossMinor: 0, createdAt: ist("2026-11-28"), updatedAt: ist("2026-11-28"), ...patch,
}) as unknown as InvoiceDto;
export const review = (patch: Partial<ReviewLinkDto> & { id: string }): ReviewLinkDto => ({
  dealId: "expo", deliverableId: "reel2", token: "t".repeat(32), draftUrl: "https://example.com/d", round: 1, status: "open", note: null, decisionNote: null, decidedBy: null, decidedAt: null, createdAt: ist("2026-12-10"), expiresAt: ist("2027-01-10"), ...patch,
});
export function expo(patch: Partial<DealDto> = {}): DealDto {
  return {
    id: "expo", threadId: null, igAccountId: "ig1", counterpartyHandle: "@punerunexpo", counterpartyName: "Pune Run Expo", channel: null, title: "Expo stage session + 2 reels", dealType: "brand",
    amountMinor: 8_000_000, currencyCode: "INR", stage: "invoiced",
    terms: normalizeDealTerms({
      deliverables: [
        piece({ id: "session", label: "Stage session", status: "posted", done: true }),
        piece({ id: "reel1", label: "Reel 1", status: "posted", done: true, postedAt: ist("2026-12-11") }),
        piece({ id: "reel2", label: "Reel 2", status: "approval", dueAt: ist("2026-12-21", "18:00"), goLiveAt: ist("2026-12-19", "18:00"), revisionsUsed: 1 }),
      ],
      advancePercent: 30, paymentDays: 15, collabWith: "@punerunexpo",
    }),
    agreedAt: ist("2026-11-26"), dueAt: ist("2026-12-29"), invoicedAt: ist("2026-12-14"), paidAt: null, receivedMinor: null, tdsMinor: null, createdAt: ist("2026-11-26"), updatedAt: ist("2026-12-15"), paidMinor: 2_400_000,
    invoices: [
      invoice({ id: "adv", kind: "advance", number: "DM-2026-27-002", status: "paid", subtotalMinor: 2_400_000, taxMinor: 432_000, totalMinor: 2_832_000, paidAt: ist("2026-12-01"), receivedMinor: 2_592_000, tdsMinor: 240_000, payments: [{ id: "p1", paidAt: ist("2026-12-01"), receivedMinor: 2_592_000, tdsMinor: 240_000, revenueMinor: 2_400_000, ledgerEntryId: "l1" }], paidGrossMinor: 2_832_000 }),
      invoice({ id: "bal", kind: "balance", number: "DM-2026-27-003", issuedAt: ist("2026-12-14"), dueAt: ist("2026-12-29"), subtotalMinor: 5_600_000, taxMinor: 1_008_000, totalMinor: 6_608_000 }),
    ],
    reviews: [review({ id: "r1", round: 1, status: "changes", decidedBy: "Riya Shah", decidedAt: ist("2026-12-12") }), review({ id: "r2", round: 2, createdAt: ist("2026-12-15"), expiresAt: ist("2026-12-22") })],
    ...patch,
  } as DealDto;
}

