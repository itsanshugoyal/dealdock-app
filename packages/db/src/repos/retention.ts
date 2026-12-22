import { prisma } from "../client";
import { queueVendorVoiceDeletionsFor } from "./speaking-voice";

/**
 * SYSTEM-CONTEXT retention queries (PRD §6.11, §5.7 — the privacy promises
 * as code, verified by the M5 deletion drill):
 *  - account deletion: 7-day grace after deletionRequestedAt → hard delete
 *  - post-cancellation: ledger read-only 30 days after currentPeriodEnd → hard delete
 * Hard delete = the Organization row cascades through every child table
 * (seats, accounts incl. email inboxes, threads, messages, classifications,
 * drafts, ledger, deals and their invoices, billing profiles, voice profiles,
 * voice rules, draft feedback, offers, speaking voices, audio assets, audit
 * logs, subscriptions, push subscriptions). Deals and ledger entries without
 * a thread go with their creator account, and so do comment leads. Cloned
 * voices held by a speech vendor are queued for deletion there first
 * (VendorVoiceDeletion outlives the org until the vendor confirms).
 *  - audio clips with an expiry: purged by the daily tick once expiresAt passes.
 */

export async function listOrgsDueHardDelete(now = new Date()) {
  const graceCutoff = new Date(now.getTime() - 7 * 864e5);
  const postCancelCutoff = new Date(now.getTime() - 30 * 864e5);

  const [requested, expired] = await Promise.all([
    prisma.organization.findMany({
      where: { deletionRequestedAt: { lte: graceCutoff } },
      select: { id: true, name: true, deletionRequestedAt: true },
    }),
    prisma.organization.findMany({
      where: {
        deletionRequestedAt: null,
        subscription: {
          status: "cancelled",
          currentPeriodEnd: { lte: postCancelCutoff },
        },
      },
      select: { id: true, name: true },
    }),
  ]);

  return [
    ...requested.map((o) => ({ orgId: o.id, reason: "deletion_requested" as const })),
    ...expired.map((o) => ({ orgId: o.id, reason: "post_cancel_expiry" as const })),
  ];
}

/** Irreversible. Cascades wipe every org-scoped row. */
export async function hardDeleteOrg(orgId: string) {
  return prisma.$transaction(async (tx) => {
    const [messageCount, ledgerCount, seats, webhookScopes] = await Promise.all([
      tx.message.count({ where: { orgId } }),
      tx.ledgerEntry.count({ where: { orgId } }),
      tx.seat.findMany({ where: { orgId }, select: { userId: true } }),
      tx.webhookEventOrg.findMany({ where: { orgId }, select: { webhookEventId: true } }),
    ]);
    // The cascade can't reach a cloned voice at the speech vendor: queue it first, in this transaction.
    const vendorVoices = await queueVendorVoiceDeletionsFor(tx, { orgId }, "org_deleted");
    await tx.organization.delete({ where: { id: orgId } });

    // A user can be a manager in another organization. Delete only identities
    // left without any seats, never a shared collaborator's account.
    const formerUserIds = [...new Set(seats.map((seat) => seat.userId))];
    const users = formerUserIds.length
      ? await tx.user.deleteMany({ where: { id: { in: formerUserIds }, seats: { none: {} } } })
      : { count: 0 };

    // Raw webhooks are deliberately global because a single provider payload
    // can fan out to multiple orgs. Remove only events that were scoped solely
    // to this deleted org; shared payloads remain for the surviving orgs.
    const formerWebhookIds = [...new Set(webhookScopes.map((scope) => scope.webhookEventId))];
    if (formerWebhookIds.length) {
      await tx.webhookEvent.deleteMany({
        where: { id: { in: formerWebhookIds }, orgScopes: { none: {} } },
      });
    }
    return {
      deletedMessages: messageCount,
      deletedLedgerEntries: ledgerCount,
      deletedUsers: users.count,
      queuedVendorVoiceDeletions: vendorVoices,
    };
  });
}

/**
 * SYSTEM-CONTEXT: delete audio clips whose expiresAt has passed, in bounded
 * batches. Messages that pointed at a purged clip lose the link via the
 * SetNull foreign key and are marked mediaStatus "unavailable" in the same
 * transaction, so the UI never offers a player for bytes that are gone.
 * Returns the number of clips removed (counts only; never content in logs).
 */
export async function purgeExpiredAudioAssets(now = new Date(), batchSize = 200) {
  let purged = 0;
  for (;;) {
    const deleted = await prisma.$transaction(async (tx) => {
      const expired = await tx.audioAsset.findMany({
        where: { expiresAt: { lt: now } },
        select: { id: true },
        orderBy: { expiresAt: "asc" },
        take: batchSize,
      });
      if (!expired.length) return 0;
      const ids = expired.map((asset) => asset.id);
      await tx.message.updateMany({
        where: { audioAssetId: { in: ids } },
        data: { mediaStatus: "unavailable" },
      });
      const result = await tx.audioAsset.deleteMany({ where: { id: { in: ids } } });
      return result.count;
    });
    purged += deleted;
    if (deleted < batchSize) return { purgedAudioAssets: purged };
  }
}

/** DRILL-ONLY: backdate a deletion request to simulate the grace elapsing. */
export async function backdateDeletionRequest(orgId: string, daysAgo: number) {
  await prisma.organization.update({
    where: { id: orgId },
    data: { deletionRequestedAt: new Date(Date.now() - daysAgo * 864e5) },
  });
}

/**
 * DRILL-ONLY: put one row in every redesign table (voice rule, draft +
 * feedback, offer, speaking voice, audio clips incl. one already expired) and
 * in the money tables (billing profile, a deal agreed outside DealDock with
 * its invoice and payment, an email inbox) so the deletion drill proves they
 * are exported (without audio bytes or inbox tokens), purged on expiry and
 * removed by the org cascade. Needs an org with a message. Returns the inbox
 * token, which must never appear in the export.
 */
export async function seedDrillCoverageRows(orgId: string, igAccountId: string, seatId: string) {
  const inboxToken = `drill-token-${orgId}`;
  const invoiceToken = `drill-invoice-${orgId}`;
  const reviewToken = `drill-review-${orgId}`;
  await prisma.$transaction(async (tx) => {
    const message = await tx.message.findFirst({ where: { orgId }, orderBy: { sentAt: "asc" } });
    if (!message) throw new Error("drill_needs_a_message");
    const org = await tx.organization.findUniqueOrThrow({ where: { id: orgId }, select: { currencyCode: true } });
    const clip = { mimeType: "audio/mp4", bytes: new Uint8Array([0, 1, 2, 3]), sizeBytes: 4, sha256: "0".repeat(64) };
    const voiceNote = await tx.audioAsset.create({ data: { orgId, kind: "inbound", durationMs: 1000, ...clip } });
    await tx.audioAsset.create({
      data: { orgId, kind: "tts", text: "drill preview", expiresAt: new Date(Date.now() - 60_000), ...clip },
    });
    await tx.message.update({
      where: { id: message.id },
      data: { audioAssetId: voiceNote.id, mediaStatus: "ready", transcript: "drill transcript", durationMs: 1000 },
    });
    const draft = await tx.draft.create({
      data: {
        orgId, threadId: message.threadId, replyToMessageId: message.id, body: "drill draft",
        modelVersion: "drill", promptVersion: "drill", chips: ["too_long"],
      },
    });
    await tx.draftFeedback.create({ data: { orgId, draftId: draft.id, seatId, chips: ["too_long"], note: "drill" } });
    await tx.voiceRule.create({
      data: { orgId, igAccountId, key: "drill", text: "drill rule", source: "user", status: "pinned" },
    });
    await tx.offer.create({
      data: {
        orgId, igAccountId, name: "drill offer", dealType: "coaching",
        priceMinMinor: 100n, priceMaxMinor: 200n, currencyCode: org.currencyCode,
      },
    });
    await tx.speakingVoice.create({
      data: {
        orgId, igAccountId, provider: "mock", status: "ready", consentStatement: "drill consent",
        consentedAt: new Date(), consentSeatId: seatId, sampleSeconds: 1, sampleAssetIds: [voiceNote.id],
      },
    });
    await tx.igAccount.create({
      data: {
        orgId, platform: "email", provider: "gmail", igUserId: `drill-${orgId}@dealdock.local`, handle: `drill-${orgId}@dealdock.local`,
        accountType: "creator", ownerAccountId: igAccountId, accessTokenEnc: inboxToken, refreshTokenEnc: inboxToken,
      },
    });
    const tax = { kind: "none", number: null, ratePercent: null, lutArn: null };
    const payment = { upiId: "drill@upi", bankName: null, accountName: null, accountNumber: null, ifsc: null, swift: null, iban: null, paymentLink: null };
    await tx.billingProfile.create({ data: { orgId, legalName: "Drill Creator", country: "IN", tax, payment } });
    const deal = await tx.deal.create({
      data: {
        orgId, igAccountId, counterpartyHandle: "drill.brand", counterpartyName: "Drill Brand", title: "drill deal", dealType: "brand",
        amountMinor: 100n, currencyCode: org.currencyCode, terms: {}, stage: "paid", paidAt: new Date(),
        idempotencyKey: `drill-deal-${orgId}`, createdBySeatId: seatId,
      },
    });
    const invoice = await tx.invoice.create({
      data: {
        orgId, dealId: deal.id, kind: "full", number: "DRILL-1", dueAt: new Date(), currencyCode: org.currencyCode,
        supplier: { legalName: "Drill Creator", addressLines: [], city: null, state: null, country: "IN", email: null, phone: null, tax, pan: null, udyamNumber: null, sacCode: null, payment, timezone: "Asia/Kolkata", locale: "en-IN" },
        billTo: { name: "Drill Brand", addressLines: [], city: null, state: null, country: "IN", taxNumber: null },
        lines: [{ description: "drill deal", sacCode: null, quantity: 1, amountMinor: 100 }], taxes: [],
        subtotalMinor: 100n, taxMinor: 0n, totalMinor: 100n, supplyType: "untaxed", status: "paid", paidAt: new Date(), linkToken: invoiceToken, createdBySeatId: seatId,
      },
    });
    const ledger = await tx.ledgerEntry.create({
      data: {
        orgId, igAccountId, counterpartyHandle: "drill.brand", dealType: "brand", amountMinor: 100n, currencyCode: org.currencyCode,
        idempotencyKey: `drill-ledger-${orgId}`, dealId: deal.id, invoiceId: invoice.id, createdBySeatId: seatId,
      },
    });
    // The payment as it arrived, a note on the deal, a brand's review of a draft and a post Docky asked about.
    await tx.invoicePayment.create({
      data: {
        orgId, invoiceId: invoice.id, dealId: deal.id, paidAt: new Date(), receivedMinor: 100n, revenueMinor: 100n,
        ledgerEntryId: ledger.id, idempotencyKey: `drill-payment-${orgId}`, createdBySeatId: seatId,
      },
    });
    await tx.dealNote.create({ data: { orgId, dealId: deal.id, body: "drill deal note", idempotencyKey: `drill-deal-note-${orgId}`, createdBySeatId: seatId } });
    await tx.deliverableReview.create({
      data: {
        orgId, dealId: deal.id, deliverableId: "drill-piece", token: reviewToken, draftUrl: "https://example.com/drill-draft", round: 1,
        status: "approved", decidedBy: "Drill Brand", decidedAt: new Date(), expiresAt: new Date(Date.now() + 864e5), createdBySeatId: seatId,
      },
    });
    await tx.postSuggestion.create({
      data: {
        orgId, igAccountId, mediaId: `drill-post-${orgId}`, permalink: "https://www.instagram.com/p/drill/", caption: "drill post",
        dealId: deal.id, deliverableId: "drill-piece", reasons: [], checks: {}, status: "confirmed", decidedAt: new Date(), decidedBySeatId: seatId,
      },
    });
  });
  // A keyword comment and its sent private reply: exported, then removed with the account.
  await prisma.commentLead.create({
    data: {
      orgId, igAccountId, commentId: `drill-comment-${orgId}`, mediaId: "drill-media", commenterIgId: "drill-commenter", commenterHandle: "drill.fan",
      text: "drill PRICE", keyword: "PRICE", commentedAt: new Date(), status: "sent", draftBody: "drill reply", sentAt: new Date(), sentBySeatId: seatId,
    },
  });
  // A payment tool and the payment it reported: exported (without its secrets), then removed with the account.
  const source = await prisma.leadSource.create({ data: { orgId, provider: "razorpay", tokenHash: `drill-${orgId}`, secretEnc: null } });
  await prisma.leadEvent.create({
    data: { orgId, sourceId: source.id, externalId: "drill-payment", kind: "paid", amountMinor: 100n, currencyCode: "INR", payerName: "Drill Payer", occurredAt: new Date() },
  });
  // The team's note about a creator and a shortlist made for a brand: exported (without the link's token), then removed with the account.
  await prisma.creatorNote.create({ data: { orgId, igAccountId, body: "drill note", idempotencyKey: `drill-note-${orgId}`, createdBySeatId: seatId } });
  const shortlistToken = `drill-shortlist-${orgId}`;
  await prisma.shortlist.create({ data: { orgId, token: shortlistToken, brandName: "Drill Brand", creators: [{ igAccountId, freeFrom: null }], expiresAt: new Date(Date.now() + 864e5), createdBySeatId: seatId } });
  return { inboxToken, shortlistToken, invoiceToken, reviewToken };
}

/** Drill support: prove-it's-gone check after a hard delete. */
export async function countOrgResidue(orgId: string) {
  const [
    org, accounts, threads, messages, classifications, drafts, sendIntents, ledger, audit, subs, ignores, outbox,
    webhookScopes, voice, checkpoints, pushes, billingEvents,
    voiceRules, draftFeedback, offers, speakingVoices, audioAssets,
    deals, invoices, billingProfiles,
  ] =
    await Promise.all([
      prisma.organization.count({ where: { id: orgId } }),
      prisma.igAccount.count({ where: { orgId } }),
      prisma.thread.count({ where: { orgId } }),
      prisma.message.count({ where: { orgId } }),
      prisma.classification.count({ where: { orgId } }),
      prisma.draft.count({ where: { orgId } }),
      prisma.sendIntent.count({ where: { orgId } }),
      prisma.ledgerEntry.count({ where: { orgId } }),
      prisma.auditLog.count({ where: { orgId } }),
      prisma.subscription.count({ where: { orgId } }),
      prisma.ignoreListEntry.count({ where: { orgId } }),
      prisma.outboxEvent.count({ where: { orgId } }),
      prisma.webhookEventOrg.count({ where: { orgId } }),
      prisma.voiceProfile.count({ where: { orgId } }),
      prisma.ingestionCheckpoint.count({ where: { orgId } }),
      prisma.pushSubscription.count({ where: { orgId } }),
      prisma.billingEventReceipt.count({where:{orgId}}),
      prisma.voiceRule.count({ where: { orgId } }),
      prisma.draftFeedback.count({ where: { orgId } }),
      prisma.offer.count({ where: { orgId } }),
      prisma.speakingVoice.count({ where: { orgId } }),
      prisma.audioAsset.count({ where: { orgId } }),
      prisma.deal.count({ where: { orgId } }),
      prisma.invoice.count({ where: { orgId } }),
      prisma.billingProfile.count({ where: { orgId } }),
    ]);
  return {
    org, accounts, threads, messages, classifications, drafts, sendIntents, ledger, audit, subs, ignores, outbox,
    webhookScopes, voice, checkpoints, pushes, billingEvents,
    voiceRules, draftFeedback, offers, speakingVoices, audioAssets,
    deals, invoices, billingProfiles,
    commentLeads: await prisma.commentLead.count({ where: { orgId } }),
    leadSources: await prisma.leadSource.count({ where: { orgId } }),
    leadEvents: await prisma.leadEvent.count({ where: { orgId } }),
    creatorNotes: await prisma.creatorNote.count({ where: { orgId } }),
    shortlists: await prisma.shortlist.count({ where: { orgId } }),
    seats: await prisma.seat.count({ where: { orgId } }),
    dealNotes: await prisma.dealNote.count({ where: { orgId } }),
    invoicePayments: await prisma.invoicePayment.count({ where: { orgId } }),
    deliverableReviews: await prisma.deliverableReview.count({ where: { orgId } }),
    postSuggestions: await prisma.postSuggestion.count({ where: { orgId } }),
  };
}
