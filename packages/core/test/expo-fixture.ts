import type { DealDeliverable, DealDto, InvoiceDto, ReviewLinkDto } from "../src/index";

/**
 * The design guide's Pune Run Expo deal. Now is Wed 16 Dec 2026, 10:00 IST (04:30 UTC).
 * Fee ₹80,000 (8_000_000 paise), 30% advance, 18% GST.
 */
export const NOW = Date.parse("2026-12-16T04:30:00Z");
export const DAY = 86_400_000;
/** An IST wall-clock time as an ISO string: ist("2026-12-19", "18:00"). */
export const ist = (date: string, time = "12:00") => new Date(Date.parse(`${date}T${time}:00+05:30`)).toISOString();
export const ON = { invoices: true, brandReview: true };

export function piece(patch: Partial<DealDeliverable> & { id: string; label: string }): DealDeliverable {
  return { dueAt: null, done: false, ...patch };
}

export function invoice(patch: Partial<InvoiceDto> & { id: string }): InvoiceDto {
  return {
    dealId: "expo",
    kind: "full",
    number: "DM-2026-27-001",
    status: "issued",
    title: "Tax invoice",
    issuedAt: ist("2026-11-28"),
    dueAt: ist("2026-12-29"),
    currencyCode: "INR",
    supplier: {} as InvoiceDto["supplier"],
    billTo: {} as InvoiceDto["billTo"],
    lines: [],
    subtotalMinor: 0,
    taxes: [],
    taxMinor: 0,
    totalMinor: 0,
    supplyType: "domestic",
    placeOfSupply: "27",
    declaration: null,
    notes: null,
    paidAt: null,
    receivedMinor: null,
    tdsMinor: null,
    voidedAt: null,
    createdAt: ist("2026-11-28"),
    updatedAt: ist("2026-11-28"),
    ...patch,
  } as InvoiceDto;
}

export function review(patch: Partial<ReviewLinkDto> & { id: string; deliverableId: string; round: number }): ReviewLinkDto {
  return {
    dealId: "expo",
    token: "t".repeat(32),
    draftUrl: "https://example.com/draft",
    status: "open",
    note: null,
    decisionNote: null,
    decidedBy: null,
    decidedAt: null,
    createdAt: ist("2026-12-10"),
    expiresAt: ist("2027-01-10"),
    ...patch,
  };
}

export function expoDeal(patch: Partial<DealDto> = {}): DealDto {
  return {
    id: "expo",
    threadId: "t1",
    igAccountId: "ig1",
    counterpartyHandle: "@punerunexpo",
    counterpartyName: "Pune Run Expo",
    channel: "instagram",
    title: "Pune Run Expo",
    dealType: "brand",
    amountMinor: 8_000_000,
    currencyCode: "INR",
    stage: "invoiced",
    terms: {
      deliverables: [
        piece({ id: "session", label: "Stage session", format: "other", status: "posted", done: true, dueAt: ist("2026-12-07") }),
        piece({ id: "reel1", label: "Reel 1", format: "reel", status: "posted", done: true, postedAt: ist("2026-12-11"), dueAt: ist("2026-12-14") }),
        piece({ id: "reel2", label: "Reel 2", format: "reel", status: "approval", goLiveAt: ist("2026-12-19", "18:00"), dueAt: ist("2026-12-21", "18:00") }),
      ],
      usage: null,
      usageEndsAt: null,
      exclusivity: null,
      exclusivityEndsAt: null,
      revisionsIncluded: null,
      advancePercent: 30,
      paymentDays: 30,
      notes: null,
      disclosure: [],
    },
    agreedAt: ist("2026-11-26"),
    dueAt: ist("2026-12-29"),
    invoicedAt: ist("2026-12-14"),
    paidAt: null,
    receivedMinor: null,
    tdsMinor: null,
    createdAt: ist("2026-11-26"),
    updatedAt: ist("2026-12-15"),
    paidMinor: 2_400_000,
    invoices: [
      invoice({ id: "inv-adv", kind: "advance", number: "DM-2026-27-002", status: "paid", subtotalMinor: 2_400_000, taxMinor: 432_000, totalMinor: 2_832_000, paidAt: ist("2026-12-01"), receivedMinor: 2_592_000, tdsMinor: 240_000, dueAt: ist("2026-11-28") }),
      invoice({ id: "inv-bal", kind: "balance", number: "DM-2026-27-003", status: "issued", issuedAt: ist("2026-12-14"), dueAt: ist("2026-12-29"), subtotalMinor: 5_600_000, taxMinor: 1_008_000, totalMinor: 6_608_000 }),
    ],
    reviews: [
      review({ id: "r1", deliverableId: "reel2", round: 1, status: "changes", decidedAt: ist("2026-12-12"), decidedBy: "Riya Shah", decisionNote: "Tighter first 3 seconds" }),
      review({ id: "r2", deliverableId: "reel2", round: 2, status: "open", createdAt: ist("2026-12-15") }),
    ],
    ...patch,
  } as DealDto;
}
