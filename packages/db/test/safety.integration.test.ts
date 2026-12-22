import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const shouldRun = process.env.RUN_DB_INTEGRATION === "1";
if (shouldRun && !process.env.TEST_DATABASE_URL) {
  throw new Error("RUN_DB_INTEGRATION=1 requires TEST_DATABASE_URL");
}

describe.runIf(shouldRun && Boolean(process.env.TEST_DATABASE_URL))("Postgres safety invariants", () => {
  let db: typeof import("../src/index");
  let prisma: typeof import("../src/client").prisma;

  async function createFixtureDraft(orgId: Parameters<typeof db.createDraft>[0], input: Omit<Parameters<typeof db.createDraft>[1], "expectedVoiceVersion">) {
    const thread = await prisma.thread.findUniqueOrThrow({ where: { id: input.threadId }, select: { igAccountId: true } });
    const { version } = await db.getVoiceProfileState(orgId, thread.igAccountId);
    return db.createDraft(orgId, { ...input, expectedVoiceVersion: version });
  }

  const organizations: string[] = [];

  async function organization(currencyCode = "INR", timezone = "Asia/Kolkata") {
    const nonce = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const created = await db.createOrganizationWithCreator({
      name: `Safety ${nonce}`,
      currencyCode,
      timezone,
      creator: { clerkUserId: `test-creator-${nonce}`, email: `creator-${nonce}@example.test` },
      igAccount: { igUserId: `test-ig-${nonce}`, handle: `creator_${nonce}`, accountType: "creator" },
    });
    organizations.push(created.org.id);
    return created;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    // The gate strips every TOKEN variable, so the Gmail tests bring their own throwaway key.
    process.env.TOKEN_ENCRYPTION_KEY ??= "11".repeat(32);
    vi.resetModules();
    db = await import("../src/index");
    ({ prisma } = await import("../src/client"));
  }, 60_000);

  afterAll(async () => {
    for (const orgId of organizations.splice(0)) {
      await db.hardDeleteOrg(orgId).catch(() => undefined);
    }
    await prisma?.$disconnect();
  });

  it("freezes currency, keeps money safe, deduplicates close-outs, and uses org-local months", async () => {
    const created = await organization("USD", "Pacific/Kiritimati");
    const orgId = db.asOrgId(created.org.id);
    const inbound = await db.upsertInboundMessage(orgId, {
      igAccountId: created.igAccount.id,
      igThreadId: "thread-ledger",
      participantHandle: "buyer",
      participantIgId: "buyer-1",
      igMessageId: `message-ledger-${created.org.id}`,
      direction: "inbound",
      text: "I want to buy",
      sentAt: new Date("2026-01-31T23:30:00.000Z"),
    });
    if (!inbound.threadId) throw new Error("inbound write failed");
    await expect(db.updateRegion(orgId, created.seat.id, { currencyCode: "INR" })).rejects.toThrow("currency_immutable_for_organization");
    const closeInput = {
      threadId: inbound.threadId,
      seatId: created.seat.id,
      amountMinor: 12_345,
      dealType: "coaching" as const,
      idempotencyKey: `close-${created.org.id}`,
    };
    await Promise.all([db.closeDeal(orgId, closeInput), db.closeDeal(orgId, closeInput)]);
    const entry = await prisma.ledgerEntry.findFirstOrThrow({ where: { orgId: created.org.id } });
    await prisma.ledgerEntry.update({ where: { id: entry.id }, data: { closedAt: new Date("2026-01-31T23:30:00.000Z") } });
    const ledger = await db.getLedger(orgId, "2026-02");
    expect(ledger.currencyCode).toBe("USD");
    expect(ledger.totalMinor).toBe(12_345);
    expect(ledger.entries).toHaveLength(1);
    expect(ledger.entries[0]!.currencyCode).toBe("USD");
    await expect(db.updateLedgerEntry(orgId, { entryId: entry.id, seatId: created.seat.id, amountMinor: Number.MAX_SAFE_INTEGER + 1 })).rejects.toThrow("safe_integer");
  });

  it("isolates review items, honors account-specific ignore rules, and preserves a human decision", async () => {
    const created = await organization();
    const orgId = db.asOrgId(created.org.id);
    await db.setIgnoreList(orgId, created.seat.id, ["ignored_sender"], created.igAccount.id);
    const ignored = await db.upsertInboundMessage(orgId, {
      igAccountId: created.igAccount.id, igThreadId: "ignored-thread", participantHandle: "@ignored_sender",
      participantIgId: "ignored", igMessageId: `ignored-${created.org.id}`, direction: "inbound", text: "Paid collab", sentAt: new Date(),
    });
    expect(ignored).toMatchObject({ skipped: "ignored" });

    const incoming = await db.upsertInboundMessage(orgId, {
      igAccountId: created.igAccount.id, igThreadId: "review-thread", participantHandle: "reviewer",
      participantIgId: "reviewer", igMessageId: `review-${created.org.id}`, direction: "inbound", text: "Can we work together?", sentAt: new Date(),
    });
    if (!incoming.messageId) throw new Error("inbound write failed");
    const classification = await db.saveClassification(orgId, {
      messageId: incoming.messageId, label: "uncertain", confidence: 0.2, language: "en",
      valueMinMinor: null, valueMaxMinor: null, rationale: "uncertain", modelVersion: "test", promptVersion: "test", routedTo: "review_queue",
    });
    expect(await db.listInboxThreads(orgId)).toEqual([]);
    await expect(db.saveClassification(orgId, {
      messageId: incoming.messageId, label: "brand_deal", confidence: 0.2, language: "en",
      valueMinMinor: 1, valueMaxMinor: 2, rationale: "bad", modelVersion: "test", promptVersion: "test", routedTo: "inbox",
    })).rejects.toThrow("low_confidence_must_route_to_review_queue");
    // "Not sure" is no answer: confirming it, or overriding to it, would file an unsorted message in the inbox.
    await expect(db.reviewClassification(orgId, { classificationId: classification.id, seatId: created.seat.id, outcome: "confirmed" })).rejects.toMatchObject({ code: "review_needs_a_label", status: 409 });
    await expect(db.reviewClassification(orgId, { classificationId: classification.id, seatId: created.seat.id, outcome: "overridden", overrideLabel: "uncertain" })).rejects.toMatchObject({ code: "review_needs_a_label" });
    expect(await db.listInboxThreads(orgId)).toEqual([]);
    expect((await prisma.classification.findUniqueOrThrow({ where: { id: classification.id } })).reviewOutcome).toBeNull();
    await db.reviewClassification(orgId, { classificationId: classification.id, seatId: created.seat.id, outcome: "overridden", overrideLabel: "brand_deal" });
    const inbox = await db.listInboxThreads(orgId);
    expect(inbox).toHaveLength(1);
    await db.saveClassification(orgId, {
      messageId: incoming.messageId, label: "spam", confidence: 0.99, language: "en",
      valueMinMinor: null, valueMaxMinor: null, rationale: "late retry", modelVersion: "test2", promptVersion: "test2", routedTo: "inbox",
    });
    const persisted = await prisma.classification.findUniqueOrThrow({ where: { id: classification.id } });
    expect(persisted.label).toBe("brand_deal");
  });

  it("keeps ambiguous human-approved sends unretryable and hard-deletes all org residue", async () => {
    const created = await organization();
    const orgId = db.asOrgId(created.org.id);
    await expect(db.setVoiceEnabled(orgId, created.seat.id, true)).rejects.toThrow("voice_consent_required");
    await db.setVoiceConsent(orgId, created.igAccount.id, created.seat.id, true);
    await db.setVoiceEnabled(orgId, created.seat.id, true);
    const incoming = await db.upsertInboundMessage(orgId, {
      igAccountId: created.igAccount.id, igThreadId: "send-thread", participantHandle: "buyer",
      participantIgId: "buyer", igMessageId: `send-${created.org.id}`, direction: "inbound", text: "Hello", sentAt: new Date(),
    });
    if (!incoming.threadId) throw new Error("inbound write failed");
    const draft = await createFixtureDraft(orgId, { threadId: incoming.threadId, body: "Hello!", modelVersion: "test", promptVersion: "test" });
    const claimed = await db.createSendIntentClaim(orgId, { draftId: draft.id, seatId: created.seat.id, finalText: "Hello!", idempotencyKey: `intent-${created.org.id}` });
    expect(claimed.claimed).toBe(true);
    await db.markSendIntentUnknown(orgId, claimed.intentId, "timeout after request body");
    const retry = await db.createSendIntentClaim(orgId, { draftId: draft.id, seatId: created.seat.id, finalText: "Hello!", idempotencyKey: `intent-${created.org.id}` });
    expect(retry).toMatchObject({ claimed: false, status: "unknown" });
    await db.hardDeleteOrg(created.org.id);
    organizations.splice(organizations.indexOf(created.org.id), 1);
    expect(await db.countOrgResidue(created.org.id)).toEqual({
      org: 0, accounts: 0, threads: 0, messages: 0, classifications: 0, drafts: 0, sendIntents: 0,
      ledger: 0, audit: 0, subs: 0, billingEvents: 0, ignores: 0, outbox: 0, webhookScopes: 0, voice: 0, checkpoints: 0, pushes: 0,
      voiceRules: 0, draftFeedback: 0, offers: 0, speakingVoices: 0, audioAssets: 0,
      deals: 0, invoices: 0, billingProfiles: 0, commentLeads: 0, leadSources: 0, leadEvents: 0,
      creatorNotes: 0, shortlists: 0, seats: 0, dealNotes: 0, invoicePayments: 0, deliverableReviews: 0, postSuggestions: 0,
    });
  });
  it("refuses invalid region settings without breaking the existing workspace calendar", async () => {
    const created = await organization();
    const orgId = db.asOrgId(created.org.id);
    await expect(db.updateRegion(orgId, created.seat.id, { timezone: "Mars/Olympus" })).rejects.toMatchObject({ statusCode: 400 });
    await expect(db.updateRegion(orgId, created.seat.id, { locale: "not a locale" })).rejects.toMatchObject({ statusCode: 400 });
    expect(await db.getOrganization(orgId)).toMatchObject({ timezone: "Asia/Kolkata", locale: "en-IN" });
    expect((await db.getLedger(orgId)).timezone).toBe("Asia/Kolkata");
  });
  it("counts one leak-scan opportunity per unanswered thread using its latest qualifying message", async () => {
    const created = await organization();
    const orgId = db.asOrgId(created.org.id);
    async function classified(suffix: string, sentAt: string, min: number, thread = "leak-same-thread", label: "brand_deal" | "coaching_lead" = "brand_deal") {
      const message = await db.upsertInboundMessage(orgId, {
        igAccountId: created.igAccount.id, igThreadId: thread, participantHandle: thread === "leak-same-thread" ? "buyer" : "client",
        participantIgId: thread === "leak-same-thread" ? "buyer" : "client", igMessageId: `leak-${suffix}-${created.org.id}`,
        direction: "inbound", text: "Interested", sentAt: new Date(sentAt),
      });
      if (!message.messageId) throw new Error("leak scan fixture failed");
      await db.saveClassification(orgId, {
        messageId: message.messageId, label, confidence: 0.99, language: "en",
        valueMinMinor: min, valueMaxMinor: min * 2, rationale: "enquiry", modelVersion: "test",
        promptVersion: "test", routedTo: "inbox", source: "leak_scan",
      });
    }
    // Save out of message order to prove selection is by message time.
    await classified("new", "2026-03-02T00:00:00.000Z", 200);
    await classified("old", "2026-03-01T00:00:00.000Z", 100);
    const summary = await db.getLeakScanSummary(orgId);
    expect(summary).toMatchObject({ scannedCount: 2, commerceCount: 1, totalMinMinor: 200 });
    expect(summary.topThreads).toHaveLength(1);
    expect(summary.topThreads[0]).toMatchObject({ handle: "buyer", estValueMaxMinor: 400 });
    expect(summary.byLabel).toEqual([{ label: "brand_deal", count: 1, totalMinMinor: 200 }]);
    // Another kind of lead gets its own line, and the lines add up to the total.
    await classified("coach", "2026-03-03T00:00:00.000Z", 50, "leak-coach-thread", "coaching_lead");
    const both = await db.getLeakScanSummary(orgId);
    expect(both).toMatchObject({ commerceCount: 2, totalMinMinor: 250 });
    expect(both.byLabel).toEqual([{ label: "brand_deal", count: 1, totalMinMinor: 200 }, { label: "coaching_lead", count: 1, totalMinMinor: 50 }]);
  });

  it("stores every message when a new conversation's first messages are ingested at the same time", async () => {
    const created = await organization();
    const orgId = db.asOrgId(created.org.id);
    // A Gmail sync (or two quick DMs) hands the workers several messages of one thread at once.
    const results = await Promise.all(Array.from({ length: 6 }, (_, i) => db.upsertInboundMessage(orgId, {
      igAccountId: created.igAccount.id, igThreadId: "burst-thread", participantHandle: "buyer",
      participantIgId: "buyer", igMessageId: `burst-${i}-${created.org.id}`,
      direction: "inbound", text: `Message ${i}`, sentAt: new Date(Date.UTC(2026, 2, 1, 0, i)),
    })));
    expect(results.every((result) => "messageId" in result && result.messageId)).toBe(true);
    expect(new Set(results.map((result) => result.threadId)).size).toBe(1);
    expect(await prisma.message.count({ where: { orgId: created.org.id } })).toBe(6);
  });

  /** A workspace whose creator started with Gmail: the fixture's Instagram account is removed. */
  async function gmailOnlyOrganization() {
    const created = await organization();
    await prisma.igAccount.delete({ where: { id: created.igAccount.id } });
    const orgId = db.asOrgId(created.org.id);
    const inbox = await db.connectEmailAccount(orgId, {
      ownerAccountId: null, address: `hello-${created.org.id}@example.test`,
      accessToken: "ya29.test", refreshToken: "1//test", expiresIn: 3600,
    });
    return { ...created, orgId, inbox };
  }

  it("connects Gmail with no Instagram account as the creator's own inbox", async () => {
    const { orgId, inbox, seat } = await gmailOnlyOrganization();
    expect(inbox.ownerAccountId).toBeNull();
    expect(await db.resolveInboxOwner(orgId)).toBeNull();
    // Voice consent and the Leak Scan default to this inbox: there is no other creator account.
    expect((await db.resolveVoiceAccount(orgId))?.id).toBe(inbox.id);
    await db.setVoiceConsent(orgId, inbox.id, seat.id, true);
    const profile = await db.getOnboardingProfile(orgId);
    expect(profile?.igAccounts.map((account) => [account.id, account.platform, account.ownerAccountId])).toEqual([[inbox.id, "email", null]]);
    await expect(db.connectEmailAccount(orgId, {
      ownerAccountId: null, address: `second-${orgId}@example.test`, accessToken: "a", refreshToken: "r", expiresIn: 3600,
    })).rejects.toMatchObject({ code: "email_account_limit" });
    // The inbox's first sync already pulled its 30 days: the Leak Scan counts from the connection.
    await db.markLeakScanStarted(orgId, inbox.id);
    const scanned = await prisma.igAccount.findUniqueOrThrow({ where: { id: inbox.id }, select: { leakScanStartedAt: true, connectedAt: true } });
    expect(scanned.leakScanStartedAt?.getTime()).toBe(scanned.connectedAt.getTime());
    // The scan job finishing is not enough: the reveal waits until Gmail has handed over all 30 days.
    await db.markLeakScanCompleted(orgId, inbox.id);
    expect((await db.getLeakScanSummary(orgId)).status).toBe("running");
    await db.updateBackfillCheckpoint(orgId, inbox.id, "history-1");
    expect((await db.getLeakScanSummary(orgId)).status).toBe("done");
  });

  it("refuses an inbox with no owner once the workspace has Instagram", async () => {
    const created = await organization();
    await expect(db.connectEmailAccount(db.asOrgId(created.org.id), {
      ownerAccountId: null, address: `late-${created.org.id}@example.test`, accessToken: "a", refreshToken: "r", expiresIn: 3600,
    })).rejects.toMatchObject({ code: "ig_account_required" });
  });

  it("adopts an ownerless Gmail inbox when Instagram connects, with the deals and offers recorded on it", async () => {
    const { orgId, inbox, seat } = await gmailOnlyOrganization();
    // A Gmail-only creator records deals and offers on the inbox, their only account.
    const deal = await db.createDeal(orgId, {
      igAccountId: inbox.id, counterpartyHandle: "glow@example.test", seatId: seat.id, title: "Reel for Glow",
      dealType: "brand", amountMinor: 5_000_000, idempotencyKey: `adopt-deal-${orgId}`,
    });
    expect(deal.igAccountId).toBe(inbox.id);
    await prisma.offer.create({ data: { orgId, igAccountId: inbox.id, name: "Reel", dealType: "brand", priceMinMinor: 100n, priceMaxMinor: 200n, currencyCode: "INR" } });
    const ig = await db.connectGraphAccount(orgId, { igUserId: `adopt-${orgId}`, handle: "adopter", accountType: "creator", accessToken: "IGQ.test" });
    expect((await prisma.igAccount.findUniqueOrThrow({ where: { id: inbox.id } })).ownerAccountId).toBe(ig.id);
    expect((await db.resolveVoiceAccount(orgId))?.id).toBe(ig.id);
    const profile = await db.getOnboardingProfile(orgId);
    expect(profile?.igAccounts.map((account) => account.id)).toEqual([ig.id, inbox.id]);
    // One creator from here on: what was recorded on the inbox now belongs to the Instagram account.
    expect((await prisma.deal.findUniqueOrThrow({ where: { id: deal.id } })).igAccountId).toBe(ig.id);
    expect(await prisma.offer.count({ where: { orgId, igAccountId: inbox.id } })).toBe(0);
    expect(await prisma.offer.count({ where: { orgId, igAccountId: ig.id } })).toBe(1);
  });

  it("drafts an email enquiry in its creator's voice: consent lives on the creator account, not the inbox", async () => {
    const created = await organization();
    const orgId = db.asOrgId(created.org.id);
    await db.setVoiceConsent(orgId, created.igAccount.id, created.seat.id, true);
    const inbox = await db.connectEmailAccount(orgId, {
      ownerAccountId: created.igAccount.id, address: `brands-${created.org.id}@example.test`,
      accessToken: "ya29.test", refreshToken: "1//test", expiresIn: 3600,
    });
    const message = await db.upsertInboundMessage(orgId, {
      igAccountId: inbox.id, igThreadId: "gmail-thread-1", participantHandle: "brand@example.test",
      participantIgId: "brand@example.test", igMessageId: `gmail-${created.org.id}`,
      direction: "inbound", text: "Would you promote our serum?", sentAt: new Date(), subject: "Brand deal",
    });
    if (!message.threadId) throw new Error("email fixture failed");
    // Callers pass the creator's voice version (getCreatorContext resolves the inbox to its creator).
    const { version } = await db.getVoiceProfileState(orgId, created.igAccount.id);
    const draft = await db.createDraft(orgId, {
      threadId: message.threadId, kind: "reply", body: "Thanks for reaching out!", modelVersion: "test", promptVersion: "test",
      expectedVoiceVersion: version,
    });
    expect(draft.status).toBe("ready");
    const feedback = await db.recordDraftFeedback(orgId, { draftId: draft.id, seatId: created.seat.id, chips: ["too_formal"] });
    // Style rules learned from this feedback belong to the creator, like the voice that wrote the draft.
    expect(feedback.draft.igAccountId).toBe(created.igAccount.id);
    // An approved email reply teaches the creator's voice too.
    expect((await db.getDraftForLearning(orgId, draft.id))?.voiceAccountId).toBe(created.igAccount.id);
  });

});
