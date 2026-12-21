import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { BillingProfileInput, InvoiceParty } from "@dealdock/core";

const enabled = process.env.RUN_DB_INTEGRATION === "1" && Boolean(process.env.TEST_DATABASE_URL);
describe.runIf(enabled)("a deal's history and notes", () => {
  let db: typeof import("../src/index");
  let prisma: typeof import("../src/client").prisma;
  const orgs: string[] = [];
  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    vi.resetModules();
    db = await import("../src/index");
    ({ prisma } = await import("../src/client"));
  }, 60000);
  afterAll(async () => {
    for (const id of orgs) await db.hardDeleteOrg(id);
    await prisma?.$disconnect();
  });

  const profile: BillingProfileInput = {
    legalName: "Riya Sharma", addressLines: ["12 Carter Road"], city: "Mumbai", state: "27", country: "IN", email: "riya@example.test", phone: null,
    tax: { kind: "gst_in", number: "27AAPFU0939F1ZV", ratePercent: null, lutArn: null }, pan: "AAPFU0939F", udyamNumber: null, sacCode: "998361",
    payment: { upiId: "riya@okhdfcbank", bankName: null, accountName: null, accountNumber: null, ifsc: null, swift: null, iban: null, paymentLink: null },
    invoicePrefix: "RIYA",
  };
  const brand: InvoiceParty = { name: "Pune Run Expo", addressLines: [], city: "Pune", state: "27", country: "IN", taxNumber: "27AAACR5055K1Z7" };
  const all = { brandReview: true, invoices: true, paymentDetection: true, postDetection: true };

  async function setup(suffix: string) {
    const nonce = crypto.randomUUID();
    const created = await db.createOrganizationWithCreator({ name: suffix, tier: "solo", currencyCode: "INR", timezone: "Asia/Kolkata", creator: { clerkUserId: `${nonce}-${suffix}`, email: `${nonce}-${suffix}@example.test` }, igAccount: { igUserId: `${nonce}-${suffix}`, handle: suffix, accountType: "creator" } });
    orgs.push(created.org.id);
    const org = db.asOrgId(created.org.id);
    const seatId = created.seat.id;
    const deal = await db.createDeal(org, {
      seatId, igAccountId: created.igAccount.id, counterpartyHandle: "punerunexpo", title: "Pune Run Expo", dealType: "brand", amountMinor: 8_000_000,
      terms: { deliverables: [{ id: "reel2", label: "Reel 2", dueAt: null, done: false }] }, idempotencyKey: `${nonce}-deal`,
    });
    return { org, seatId, nonce, deal };
  }

  it("shows a paid invoice as invoice.paid with its amount, newest first", async () => {
    const { org, seatId, nonce, deal } = await setup("history-a");
    await db.upsertBillingProfile(org, seatId, undefined, profile);
    const invoice = await db.createInvoice(org, deal.id, seatId, { kind: "full", billTo: brand });
    await db.markInvoicePaid(org, invoice.id, seatId, { idempotencyKey: `${nonce}-paid`, tdsMinor: 800_000 });
    const entries = await db.getDealHistory(org, deal.id, seatId, all);
    const kinds = entries.map((entry) => entry.kind);
    expect(kinds).toEqual(expect.arrayContaining(["deal.created", "invoice.created", "invoice.paid", "deal.paid"]));
    expect(entries.find((entry) => entry.kind === "invoice.paid")).toMatchObject({ actor: "you", data: { number: invoice.number, receivedMinor: 8_640_000 + 0, tdsMinor: 800_000 } });
    expect(entries.map((entry) => Date.parse(entry.at))).toEqual([...entries.map((entry) => Date.parse(entry.at))].sort((a, b) => b - a));
    // Money entries need invoices; deal.paid stays.
    const without = (await db.getDealHistory(org, deal.id, seatId, { ...all, invoices: false })).map((entry) => entry.kind);
    expect(without).toContain("deal.paid");
    expect(without.some((kind) => kind.startsWith("invoice."))).toBe(false);
  });

  it("tells a piece's moves, a cancel with its reason, and hides brand entries without brandReview", async () => {
    const { org, seatId, deal } = await setup("history-b");
    await db.createReviewLink(org, seatId, deal.id, "reel2", { draftUrl: "https://example.com/draft", note: null }, "a".repeat(32));
    await db.updateDeliverable(org, deal.id, seatId, "reel2", { status: "posted", done: true });
    const entries = await db.getDealHistory(org, deal.id, seatId, all);
    expect(entries.find((entry) => entry.kind === "piece.posted")).toMatchObject({ data: { label: "Reel 2", status: "posted" } });
    expect(entries.find((entry) => entry.kind === "review.link_created")).toMatchObject({ data: { label: "Reel 2", round: 1 } });
    expect((await db.getDealHistory(org, deal.id, seatId, { ...all, brandReview: false })).some((entry) => entry.kind.startsWith("review."))).toBe(false);
    await db.updateDeal(org, deal.id, seatId, { stage: "cancelled", cancelReason: "Brand paused it" });
    expect((await db.getDealHistory(org, deal.id, seatId, all)).find((entry) => entry.kind === "deal.cancelled")).toMatchObject({ data: { reason: "Brand paused it" } });
  });

  it("keeps dated notes: add, retry, edit, delete, and nobody else's deal", async () => {
    const { org, seatId, nonce, deal } = await setup("history-c");
    const key = `${nonce}-note-1`;
    const note = await db.addDealNote(org, deal.id, seatId, { body: " Riya said the contract comes Monday ", idempotencyKey: key });
    expect(note).toMatchObject({ kind: "note", actor: "you", data: { body: "Riya said the contract comes Monday" }, noteId: expect.any(String) });
    expect((await db.exportOrgArchive(org) as { dealNotes: unknown[] }).dealNotes).toMatchObject([{ dealId: deal.id, body: "Riya said the contract comes Monday" }]);
    expect(await db.addDealNote(org, deal.id, seatId, { body: "Riya said the contract comes Monday", idempotencyKey: key })).toEqual(note);
    await expect(db.addDealNote(org, deal.id, seatId, { body: "Something else", idempotencyKey: key })).rejects.toMatchObject({ status: 409 });
    await expect(db.addDealNote(org, deal.id, seatId, { body: "x".repeat(2001), idempotencyKey: `${nonce}-n2` })).rejects.toMatchObject({ status: 400 });
    await expect(db.addDealNote(org, deal.id, seatId, { body: "  ", idempotencyKey: `${nonce}-n3` })).rejects.toMatchObject({ status: 400 });
    expect((await db.updateDealNote(org, deal.id, note.noteId!, seatId, { body: "Contract came Tuesday" })).data).toEqual({ body: "Contract came Tuesday" });
    expect((await db.getDealHistory(org, deal.id, seatId, all)).filter((entry) => entry.kind === "note")).toHaveLength(1);

    const other = await setup("history-other");
    await expect(db.getDealHistory(other.org, deal.id, other.seatId, all)).rejects.toMatchObject({ status: 404 });
    await expect(db.addDealNote(other.org, deal.id, other.seatId, { body: "mine now", idempotencyKey: `${nonce}-n4` })).rejects.toMatchObject({ status: 404 });
    await expect(db.updateDealNote(other.org, deal.id, note.noteId!, other.seatId, { body: "hijack" })).rejects.toMatchObject({ status: 404 });
    await expect(db.deleteDealNote(other.org, deal.id, note.noteId!, other.seatId)).rejects.toMatchObject({ status: 404 });

    await db.deleteDealNote(org, deal.id, note.noteId!, seatId);
    expect((await db.getDealHistory(org, deal.id, seatId, all)).some((entry) => entry.kind === "note")).toBe(false);
    await expect(db.deleteDealNote(org, deal.id, note.noteId!, seatId)).rejects.toMatchObject({ status: 404 });
  });
});
