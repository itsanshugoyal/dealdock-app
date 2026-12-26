import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const shouldRun = process.env.RUN_DB_INTEGRATION === "1";
if (shouldRun && !process.env.TEST_DATABASE_URL) {
  throw new Error("RUN_DB_INTEGRATION=1 requires TEST_DATABASE_URL");
}

/** F5/F8/F9 persistence: voice notes in, voice notes out, provenance, sender context, speaking voices. */
describe.runIf(shouldRun && Boolean(process.env.TEST_DATABASE_URL))("Voice notes, provenance and speaking voices", () => {
  let db: typeof import("../src/index");
  let prisma: typeof import("../src/client").prisma;

  async function createFixtureDraft(orgId: Parameters<typeof db.createDraft>[0], input: Omit<Parameters<typeof db.createDraft>[1], "expectedVoiceVersion">) {
    const thread = await prisma.thread.findUniqueOrThrow({ where: { id: input.threadId }, select: { igAccountId: true } });
    const { version } = await db.getVoiceProfileState(orgId, thread.igAccountId);
    return db.createDraft(orgId, { ...input, expectedVoiceVersion: version });
  }

  const organizations: string[] = [];
  const clip = (size = 4) => new Uint8Array(size).fill(7);

  async function organization() {
    const nonce = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const created = await db.createOrganizationWithCreator({
      name: `Media ${nonce}`,
      currencyCode: "INR",
      timezone: "Asia/Kolkata",
      creator: { clerkUserId: `media-creator-${nonce}`, email: `media-${nonce}@example.test` },
      igAccount: { igUserId: `media-ig-${nonce}`, handle: `creator_${nonce}`, accountType: "creator" },
    });
    organizations.push(created.org.id);
    return { ...created, orgId: db.asOrgId(created.org.id) };
  }

  /** A write that must create a new message (narrows the repo's result union). */
  async function created(orgId: import("../src/index").OrgId, input: Parameters<typeof db.upsertInboundMessage>[1]) {
    const result = await db.upsertInboundMessage(orgId, input);
    if (!result.messageId || !result.threadId) throw new Error(`message not created: ${JSON.stringify(result)}`);
    return { ...result, messageId: result.messageId, threadId: result.threadId };
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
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

  it("erases an unsent message everywhere, and keeps its place in the conversation", async () => {
    const { orgId, igAccount } = await organization();
    const other = await organization();
    const igMessageId = `unsent-${orgId}`;
    const dedupeKey = `instagram:ingestion:${igAccount.id}:${igMessageId}`;
    const sent = { igAccountId: igAccount.id, igThreadId: "u9", participantHandle: "u9", participantIgId: "u9", igMessageId, direction: "inbound" as const, text: "My number is 98765", sentAt: new Date() };
    await db.enqueueIngestionOutbox(orgId, { dedupeKey, payload: { ...sent, contentType: "text", sentAt: sent.sentAt.toISOString(), mediaUrl: "https://cdn.example/a", raw: { message: { text: sent.text } } } });
    const message = await created(orgId, { ...sent, raw: { message: { text: sent.text } } });
    await prisma.classification.create({ data: { orgId, messageId: message.messageId, label: "brand_deal", confidence: 0.9, language: "en", currencyCode: "INR", rationale: "Gave a number", dealRead: { ask: "call 98765" }, modelVersion: "t", promptVersion: "t", routedTo: "inbox" } });

    // Another workspace can't erase it.
    expect(await db.markMessageUnsent(other.orgId, { igAccountId: other.igAccount.id, igMessageId, dedupeKey: "instagram:ingestion:x:y" })).toBe(false);
    expect((await prisma.message.findUniqueOrThrow({ where: { id: message.messageId } })).text).toBe(sent.text);

    expect(await db.markMessageUnsent(orgId, { igAccountId: igAccount.id, igMessageId, dedupeKey })).toBe(true);
    const [stored, classification, queued] = await Promise.all([
      prisma.message.findUniqueOrThrow({ where: { id: message.messageId } }),
      prisma.classification.findUniqueOrThrow({ where: { messageId: message.messageId } }),
      prisma.outboxEvent.findUniqueOrThrow({ where: { dedupeKey } }),
    ]);
    expect(stored).toMatchObject({ text: "", contentType: "attachment", raw: { unsent: true } });
    expect(classification).toMatchObject({ label: "brand_deal", rationale: null, dealRead: null });
    expect(JSON.stringify([stored, classification, queued])).not.toContain("98765");
    expect(queued.payload).not.toHaveProperty("mediaUrl");
    const detail = await db.getThreadDetail(orgId, message.threadId);
    expect(detail!.messages.map((m) => m.shared)).toEqual([{ label: "Unsent a message", url: null, unsent: true }]);

    // Unsent before the worker stored it: it is written already erased.
    const early = { ...sent, igMessageId: `${igMessageId}-2` };
    const earlyKey = `${dedupeKey}-2`;
    await db.enqueueIngestionOutbox(orgId, { dedupeKey: earlyKey, payload: { ...early, contentType: "text", sentAt: early.sentAt.toISOString(), raw: {} } });
    expect(await db.markMessageUnsent(orgId, { igAccountId: igAccount.id, igMessageId: early.igMessageId, dedupeKey: earlyKey })).toBe(true);
    expect((await prisma.outboxEvent.findUniqueOrThrow({ where: { dedupeKey: earlyKey } })).payload).toMatchObject({ text: "", contentType: "attachment", raw: { unsent: true } });
  });

  it("erases what Docky drafted from an unsent message, and keeps the creator's own words", async () => {
    const { orgId, igAccount } = await organization();
    const base = { igAccountId: igAccount.id, igThreadId: "u6", participantHandle: "u6", participantIgId: "u6", direction: "inbound" as const };
    const first = await created(orgId, { ...base, igMessageId: `draft-${orgId}-1`, text: "Hi", sentAt: new Date(Date.now() - 60_000) });
    const draft = { orgId, threadId: first.threadId, kind: "reply" as const, modelVersion: "t", promptVersion: "t" };
    const before = await prisma.draft.create({ data: { ...draft, body: "Hello", status: "discarded", version: 1, replyToMessageId: first.messageId, createdAt: new Date(Date.now() - 30_000) } });
    const unsent = await created(orgId, { ...base, igMessageId: `draft-${orgId}-2`, text: "Our budget is 60,000", sentAt: new Date() });
    const replaced = await prisma.draft.create({ data: { ...draft, body: "60,000 works", status: "discarded", version: 2, replyToMessageId: unsent.messageId } });
    const edited = await prisma.draft.create({ data: { ...draft, body: "My own 60,000", status: "edited", version: 3, replyToMessageId: unsent.messageId } });
    const live = await prisma.draft.create({ data: { ...draft, body: "Noted on 60,000", alternatives: ["60,000 it is"], status: "ready", version: 4, replyToMessageId: unsent.messageId } });

    await db.markMessageUnsent(orgId, { igAccountId: igAccount.id, igMessageId: `draft-${orgId}-2`, dedupeKey: "none" });
    const rows = await prisma.draft.findMany({ where: { orgId }, orderBy: { version: "asc" }, select: { id: true, status: true, body: true, alternatives: true } });
    expect(rows).toEqual([
      { id: before.id, status: "discarded", body: "Hello", alternatives: [] },
      { id: replaced.id, status: "discarded", body: "", alternatives: [] },
      { id: edited.id, status: "edited", body: "My own 60,000", alternatives: [] },
      { id: live.id, status: "discarded", body: "", alternatives: [] },
    ]);
  });

  it("leaves an unsent message out of what Docky reads to draft", async () => {
    const { orgId, igAccount } = await organization();
    const base = { igAccountId: igAccount.id, igThreadId: "u9", participantHandle: "u9", participantIgId: "u9", direction: "inbound" as const };
    const kept = await created(orgId, { ...base, igMessageId: `read-${orgId}-1`, text: "One Reel in January?", sentAt: new Date(Date.now() - 60_000) });
    await created(orgId, { ...base, igMessageId: `read-${orgId}-photo`, contentType: "attachment", text: "", raw: { message: { attachments: [{ type: "image" }] } }, sentAt: new Date(Date.now() - 40_000) });
    await created(orgId, { ...base, igMessageId: `read-${orgId}-2`, text: "Our budget is 60,000", sentAt: new Date(Date.now() - 20_000) });
    await db.markMessageUnsent(orgId, { igAccountId: igAccount.id, igMessageId: `read-${orgId}-2`, dedupeKey: "none" });

    // A real photo still reads as an attachment; the erased message isn't there at all.
    const expected = [["text", "One Reel in January?"], ["attachment", ""]];
    const draft = await db.getDraftThreadContext(orgId, kept.threadId);
    expect(draft!.messages.map((m) => [m.contentType, m.text])).toEqual(expected);
    const deal = await db.getDealConversation(orgId, kept.threadId);
    expect(deal!.threadHistory.map((m) => [m.contentType, m.text])).toEqual(expected);
  });

  it("lists what people sent lately for the unsend check, without what's already unsent or the creator's own", async () => {
    const { orgId, igAccount } = await organization();
    const now = Date.now();
    const base = { igAccountId: igAccount.id, igThreadId: "u7", participantHandle: "u7", participantIgId: "u7", direction: "inbound" as const, text: "hi", sentAt: new Date(now - 60_000) };
    await created(orgId, { ...base, igMessageId: `list-${orgId}-a`, raw: { conversationId: "conv" } });
    await created(orgId, { ...base, igMessageId: `list-${orgId}-b`, sentAt: new Date(now - 30_000) });
    await created(orgId, { ...base, igMessageId: `list-${orgId}-old`, sentAt: new Date(now - 3 * 3_600_000) });
    await created(orgId, { ...base, igMessageId: `list-${orgId}-mine`, direction: "outbound" });
    await created(orgId, { ...base, igMessageId: `list-${orgId}-gone` });
    await db.markMessageUnsent(orgId, { igAccountId: igAccount.id, igMessageId: `list-${orgId}-gone`, dedupeKey: "none" });
    expect(await db.listRecentInboundIds(orgId, igAccount.id, new Date(now - 2 * 3_600_000))).toEqual([
      { igMessageId: `list-${orgId}-b`, sentAt: new Date(now - 30_000), participantIgId: "u7", conversationId: null },
      { igMessageId: `list-${orgId}-a`, sentAt: new Date(now - 60_000), participantIgId: "u7", conversationId: "conv" },
    ]);
    const other = await organization();
    expect(await db.listRecentInboundIds(other.orgId, igAccount.id, new Date(0))).toEqual([]);
  });

  it("erases an unsent voice note's audio and transcript", async () => {
    const { orgId, igAccount } = await organization();
    const igMessageId = `unsent-voice-${orgId}`;
    const note = await created(orgId, { igAccountId: igAccount.id, igThreadId: "u8", participantHandle: "u8", participantIgId: "u8", igMessageId, direction: "inbound", contentType: "audio", text: "", sentAt: new Date(), mediaUrl: "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=2" });
    await db.completeInboundMedia(orgId, note.messageId, { status: "ready", audio: { bytes: clip(), mimeType: "audio/mp4", durationMs: 900 }, transcript: "secret", transcriptLanguage: "en" });
    expect(await db.markMessageUnsent(orgId, { igAccountId: igAccount.id, igMessageId, dedupeKey: "none" })).toBe(true);
    expect(await prisma.message.findUniqueOrThrow({ where: { id: note.messageId } })).toMatchObject({ audioAssetId: null, transcript: null, mediaStatus: null, durationMs: null });
    expect(await prisma.audioAsset.count({ where: { orgId } })).toBe(0);
  });

  it("queues a keyword comment under its own kind", async () => {
    const { orgId } = await organization();
    const dedupeKey = `instagram:comment:${orgId}:c1`;
    await db.enqueueIngestionOutbox(orgId, { kind: db.COMMENT_LEAD_OUTBOX_KIND, dedupeKey, payload: { commentId: "c1" } });
    expect(await prisma.outboxEvent.findUniqueOrThrow({ where: { dedupeKey } })).toMatchObject({ kind: "comment_lead" });
  });

  it("holds a voice note's classification until its transcript is stored", async () => {
    const { orgId, igAccount } = await organization();
    const note = await created(orgId, {
      igAccountId: igAccount.id, igThreadId: "17841", participantHandle: "17841", participantIgId: "17841",
      igMessageId: `voice-${orgId}`, direction: "inbound", contentType: "audio", text: "", sentAt: new Date(),
      mediaUrl: "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=1", threadSource: "story",
    });
    expect(note.mediaPending).toBe(true);
    expect(await prisma.message.findUniqueOrThrow({ where: { id: note.messageId } })).toMatchObject({ contentType: "audio", mediaStatus: "pending", origin: null });
    expect(await prisma.thread.findUniqueOrThrow({ where: { id: note.threadId } })).toMatchObject({ source: "story" });
    const held = await prisma.outboxEvent.findUniqueOrThrow({ where: { id: note.classificationOutboxId! } });
    expect(held.leaseExpiresAt!.getTime()).toBeGreaterThan(Date.now());

    const settled = await db.completeInboundMedia(orgId, note.messageId, {
      status: "ready",
      audio: { bytes: clip(), mimeType: "audio/mp4", durationMs: 4_200 },
      transcript: "  Collab rate kya hai?  ",
      transcriptLanguage: "hi",
    });
    expect(settled.settled).toBe(true);
    const ready = await prisma.message.findUniqueOrThrow({ where: { id: note.messageId }, include: { audioAsset: true } });
    expect(ready).toMatchObject({ mediaStatus: "ready", transcript: "Collab rate kya hai?", transcriptLanguage: "hi", durationMs: 4_200 });
    expect(ready.audioAsset).toMatchObject({ kind: "inbound", mimeType: "audio/mp4", sizeBytes: 4, expiresAt: null });
    expect((await prisma.outboxEvent.findUniqueOrThrow({ where: { id: held.id } })).leaseExpiresAt).toBeNull();
    expect(await db.getMessageForClassification(orgId, note.messageId)).toMatchObject({ contentType: "audio", transcript: "Collab rate kya hai?" });

    expect((await db.completeInboundMedia(orgId, note.messageId, { status: "failed" })).settled).toBe(false);
    const other = await organization();
    await expect(db.completeInboundMedia(other.orgId, note.messageId, { status: "failed" })).rejects.toThrow("message_not_in_org");
  });

  it("never fetches an ignored sender's voice note and marks unfetchable notes unavailable", async () => {
    const { orgId, igAccount, seat } = await organization();
    await db.setIgnoreList(orgId, seat.id, ["blocked.user"]);
    const ignored = await db.upsertInboundMessage(orgId, {
      igAccountId: igAccount.id, igThreadId: "t-ignored", participantHandle: "blocked.user", participantIgId: "999",
      igMessageId: `ignored-voice-${orgId}`, direction: "inbound", contentType: "audio", text: "", sentAt: new Date(),
      mediaUrl: "https://lookaside.fbsbx.com/x",
    });
    expect(ignored).toMatchObject({ skipped: "ignored" });
    expect(await prisma.message.findUniqueOrThrow({ where: { igMessageId: `ignored-voice-${orgId}` } })).toMatchObject({ mediaStatus: "unavailable" });
    expect(await prisma.outboxEvent.count({ where: { dedupeKey: `classification:ignored-voice-${orgId}` } })).toBe(0);

    const noUrl = await created(orgId, {
      igAccountId: igAccount.id, igThreadId: "t-nourl", participantHandle: "buyer", participantIgId: "998",
      igMessageId: `nourl-voice-${orgId}`, direction: "inbound", contentType: "audio", text: "", sentAt: new Date(),
    });
    expect(noUrl.mediaPending).toBe(false);
    expect(await prisma.message.findUniqueOrThrow({ where: { id: noUrl.messageId } })).toMatchObject({ mediaStatus: "unavailable" });
    expect((await prisma.outboxEvent.findUniqueOrThrow({ where: { id: noUrl.classificationOutboxId! } })).leaseExpiresAt).toBeNull();
  });

  it("decides outbound provenance once, on create, and reconciles an early voice-note echo", async () => {
    const { orgId, igAccount, seat } = await organization();
    const base = { igAccountId: igAccount.id, igThreadId: "t-prov", participantHandle: "buyer", participantIgId: "buyer-1" };
    const inbound = await created(orgId, { ...base, igMessageId: `in-${orgId}`, direction: "inbound", text: "Rates?", sentAt: new Date(Date.now() - 60_000) });

    const native = await created(orgId, { ...base, igMessageId: `native-${orgId}`, direction: "outbound", text: "Typed in Instagram", sentAt: new Date() });
    expect(await prisma.message.findUniqueOrThrow({ where: { id: native.messageId } })).toMatchObject({ origin: "native" });

    await db.setVoiceConsent(orgId, igAccount.id, seat.id, true);
    const draft = await createFixtureDraft(orgId, { threadId: inbound.threadId, body: "Sharing my rates now!", modelVersion: "test", promptVersion: "test" });
    const tts = await db.createAudioAsset(orgId, { kind: "tts", bytes: clip(8), mimeType: "audio/wav", durationMs: 1_500, text: "Sharing my rates now!", expiresAt: new Date(Date.now() + 86_400_000) });
    const intent = await db.createSendIntentClaim(orgId, {
      draftId: draft.id, seatId: seat.id, finalText: "Sharing my rates now!", idempotencyKey: `voice-intent-${orgId}`, asVoice: true, audioAssetId: tts.id,
    });
    await db.markSendIntentRemoteAccepted(orgId, intent.intentId, `mid.voice.${orgId}`, new Date());

    // Meta's echo of our audio has no text; it lands before the send response is persisted.
    const echo = await created(orgId, { ...base, igMessageId: `mid.voice.${orgId}`, direction: "outbound", contentType: "audio", text: "", sentAt: new Date() });
    expect(await prisma.message.findUniqueOrThrow({ where: { id: echo.messageId } })).toMatchObject({
      origin: "dealdock", contentType: "audio", text: "Sharing my rates now!", audioAssetId: tts.id, mediaStatus: "ready",
    });
    expect(echo.mediaPending).toBe(false);
    const persisted = await db.persistSendIntent(orgId, { intentId: intent.intentId, platformMessageId: `mid.voice.${orgId}`, sentAt: new Date() });
    expect(persisted.messageId).toBe(echo.messageId);
    await db.attachVoiceNoteToMessage(orgId, echo.messageId, tts.id); // already linked: no-op

    // A replayed echo never rewrites provenance.
    expect(await db.upsertInboundMessage(orgId, { ...base, igMessageId: `native-${orgId}`, direction: "outbound", text: "Typed in Instagram", sentAt: new Date() })).toMatchObject({ skipped: "duplicate" });
    expect(await prisma.message.findUniqueOrThrow({ where: { id: native.messageId } })).toMatchObject({ origin: "native" });

    // The disclosure's own echo may also win the race; its origin is corrected, not duplicated.
    await db.upsertInboundMessage(orgId, { ...base, igMessageId: `mid.disclosure.${orgId}`, direction: "outbound", text: "AI voice note in my voice", sentAt: new Date() });
    const disclosure = await db.recordVoiceNoteDisclosure(orgId, { threadId: inbound.threadId, platformMessageId: `mid.disclosure.${orgId}`, text: "AI voice note in my voice", sentAt: new Date() });
    expect(await prisma.message.findUniqueOrThrow({ where: { id: disclosure.messageId } })).toMatchObject({ origin: "dealdock", direction: "outbound" });
    const other = await organization();
    await expect(db.recordVoiceNoteDisclosure(other.orgId, { threadId: inbound.threadId, platformMessageId: "x", text: "x", sentAt: new Date() })).rejects.toThrow("thread_not_in_org");
  });

  it("replaces the IGSID handle with the real username and keeps the first known source", async () => {
    const { orgId, igAccount } = await organization();
    const webhook = { igAccountId: igAccount.id, igThreadId: "1789", participantHandle: "1789", participantIgId: "1789" };
    const first = await created(orgId, { ...webhook, igMessageId: `h1-${orgId}`, direction: "inbound", text: "Hi", sentAt: new Date(Date.now() - 5_000) });
    expect(await prisma.thread.findUniqueOrThrow({ where: { id: first.threadId } })).toMatchObject({ participantHandle: "1789", source: null });

    // The backfill re-reads the same message with the conversation's username.
    expect(await db.upsertInboundMessage(orgId, { ...webhook, participantHandle: "glowherbals.in", igMessageId: `h1-${orgId}`, direction: "inbound", text: "Hi", sentAt: new Date() })).toMatchObject({ skipped: "duplicate" });
    await db.upsertInboundMessage(orgId, { ...webhook, igMessageId: `h2-${orgId}`, direction: "inbound", text: "From your ad", sentAt: new Date(), threadSource: "ad" });
    await db.upsertInboundMessage(orgId, { ...webhook, igMessageId: `h3-${orgId}`, direction: "inbound", text: "Story reply", sentAt: new Date(), threadSource: "story" });
    expect(await prisma.thread.findUniqueOrThrow({ where: { id: first.threadId } })).toMatchObject({ participantHandle: "glowherbals.in", source: "ad" });

    expect(await db.getParticipantForRefresh(orgId, first.threadId)).toMatchObject({ participantIgId: "1789", profileFetchedAt: null, igAccount: { status: "active" } });
    await db.saveParticipantProfile(orgId, first.threadId, { name: "Glow Herbals", username: "glow.herbals", avatarUrl: "http://insecure.test/a.jpg", followerCount: 48_200, verified: true, followsYou: false });
    expect(await prisma.thread.findUniqueOrThrow({ where: { id: first.threadId } })).toMatchObject({
      participantHandle: "glow.herbals", participantName: "Glow Herbals", participantAvatarUrl: null,
      participantFollowerCount: 48_200, participantVerified: true, participantFollowsYou: false,
    });
    await db.saveParticipantProfile(orgId, first.threadId, { name: null, username: "not a username!", avatarUrl: null, followerCount: null, verified: null, followsYou: null });
    expect((await prisma.thread.findUniqueOrThrow({ where: { id: first.threadId } })).participantHandle).toBe("glow.herbals");
    const other = await organization();
    await expect(db.saveParticipantProfile(other.orgId, first.threadId, { name: "x", username: null, avatarUrl: null, followerCount: null, verified: null, followsYou: null })).rejects.toThrow("thread_not_in_org");
  });

  it("runs the speaking-voice lifecycle: consent, races, disclosure and revocation", async () => {
    const { orgId, igAccount, seat } = await organization();
    const take = (durationMs: number) => ({ bytes: clip(16), mimeType: "audio/wav", durationMs });
    const start = () => db.startSpeakingVoice(orgId, {
      igAccountId: igAccount.id, seatId: seat.id, provider: "mock",
      consentStatement: "I'm Asha, I'm over 18, and I consent to DealDock creating an AI copy of my voice.",
      consentTake: take(15_000), sampleTakes: [take(35_000), take(35_000)],
    });

    const first = await start();
    expect(first.replacedDeletionId).toBeNull();
    expect(await db.getSpeakingVoiceSummary(orgId, igAccount.id)).toMatchObject({ status: "pending", sampleSeconds: 85, disclosureEnabled: true });
    expect(await db.completeSpeakingVoice(orgId, { voiceId: first.voiceId, seatId: seat.id, assetIds: first.assetIds, provider: "mock", externalVoiceId: `mock-voice-1-${orgId}` })).toEqual({ applied: true, deletionId: null });
    expect(await db.isSpeakingVoiceReady(orgId, igAccount.id)).toBe(true);
    expect(await db.isSpeakingVoiceReady(orgId, igAccount.id, "mock")).toBe(true);
    expect(await db.isSpeakingVoiceReady(orgId, igAccount.id, "elevenlabs")).toBe(false);
    expect(await db.getReadySpeakingVoice(orgId, igAccount.id, "mock")).toMatchObject({ status: "ready", provider: "mock", externalVoiceId: `mock-voice-1-${orgId}` });
    expect(await db.getReadySpeakingVoice(orgId, igAccount.id, null)).toBeNull();
    const deletion = (id: string | null) => prisma.vendorVoiceDeletion.findUniqueOrThrow({ where: { id: id! } });

    // Re-recording replaces the recordings and queues the old vendor voice for deletion in the same transaction.
    const second = await start();
    expect(await deletion(second.replacedDeletionId)).toMatchObject({ orgId, provider: "mock", externalVoiceId: `mock-voice-1-${orgId}`, reason: "replaced", deletedAt: null });
    expect(await prisma.audioAsset.count({ where: { id: { in: first.assetIds } } })).toBe(0);
    // A new revision, so voice notes approved in the old voice can't be sent.
    expect(await prisma.speakingVoice.findUniqueOrThrow({ where: { id: second.voiceId } })).toMatchObject({ revision: 2 });
    // A late answer for the superseded attempt is ignored, and its vendor voice is queued for deletion, not forgotten.
    const stale = await db.completeSpeakingVoice(orgId, { voiceId: first.voiceId, seatId: seat.id, assetIds: first.assetIds, provider: "mock", externalVoiceId: `stale-${orgId}` });
    expect(stale.applied).toBe(false);
    expect(await deletion(stale.deletionId)).toMatchObject({ externalVoiceId: `stale-${orgId}`, reason: "discarded" });
    await db.completeSpeakingVoice(orgId, { voiceId: second.voiceId, seatId: seat.id, assetIds: second.assetIds, provider: "mock", externalVoiceId: `mock-voice-2-${orgId}` });

    // This org is INR: India's IT Rules require the spoken AI disclosure, so it can't be switched off.
    await expect(db.setSpeakingVoiceDisclosure(orgId, igAccount.id, seat.id, false)).rejects.toMatchObject({ message: "disclosure_required" });
    await db.setSpeakingVoiceDisclosure(orgId, igAccount.id, seat.id, true);
    expect(await db.getSpeakingVoiceSummary(orgId, igAccount.id)).toMatchObject({ status: "ready", disclosureEnabled: true });

    const revoked = await db.revokeSpeakingVoice(orgId, igAccount.id, seat.id);
    expect(await deletion(revoked!.deletionId)).toMatchObject({ externalVoiceId: `mock-voice-2-${orgId}`, reason: "revoked", deletedAt: null });
    expect(await prisma.speakingVoice.findUniqueOrThrow({ where: { id: revoked!.voiceId } })).toMatchObject({ status: "revoked", externalVoiceId: null });
    expect(await prisma.audioAsset.count({ where: { id: { in: second.assetIds } } })).toBe(0);
    expect(await db.isSpeakingVoiceReady(orgId, igAccount.id)).toBe(false);
    expect(await db.getReadySpeakingVoice(orgId, igAccount.id)).toBeNull();
    expect(await db.listSpeakingVoicesToRevoke(orgId)).toHaveLength(0);
    expect((await db.revokeSpeakingVoice(orgId, igAccount.id, seat.id))?.deletionId).toBeNull(); // idempotent
    // A failed vendor call keeps the vendor id; only the vendor's confirmation settles it.
    await db.settleVendorVoiceDeletion(revoked!.deletionId!, { error: "server_error" });
    expect(await deletion(revoked!.deletionId)).toMatchObject({ externalVoiceId: `mock-voice-2-${orgId}`, attempts: 1, lastError: "server_error", deletedAt: null });
    expect((await db.listPendingVendorVoiceDeletions(10_000)).map((row) => row.id)).toContain(revoked!.deletionId);
    await db.settleVendorVoiceDeletion(revoked!.deletionId!, { deleted: true });
    expect(await deletion(revoked!.deletionId)).toMatchObject({ attempts: 2, lastError: null, deletedAt: expect.any(Date) });
    expect((await db.listPendingVendorVoiceDeletions(10_000)).map((row) => row.id)).not.toContain(revoked!.deletionId);
    const actions = (await prisma.auditLog.findMany({ where: { orgId, entityType: "speaking_voice" } })).map((row) => row.action);
    expect(actions).toEqual(expect.arrayContaining(["voice.clone_created", "voice.disclosure_enabled", "voice.clone_revoked"]));
    expect(actions).not.toContain("voice.disclosure_disabled");

    // Team seats can never record a creator's voice.
    const user = await prisma.user.create({ data: { clerkUserId: `assistant-${orgId}`, email: `assistant-${orgId}@example.test` } });
    const assistant = await prisma.seat.create({ data: { orgId, userId: user.id, role: "assistant" } });
    await expect(db.startSpeakingVoice(orgId, {
      igAccountId: igAccount.id, seatId: assistant.id, provider: "mock", consentStatement: "x".repeat(30),
      consentTake: take(15_000), sampleTakes: [take(35_000)],
    })).rejects.toThrow("consent_person_required");
  }, 60_000);

  it("queues a cloned voice for vendor deletion before an account or workspace delete cascades it away", async () => {
    const take = (durationMs: number) => ({ bytes: clip(16), mimeType: "audio/wav", durationMs });
    async function readyVoice(created: Awaited<ReturnType<typeof organization>>, externalVoiceId: string) {
      const started = await db.startSpeakingVoice(created.orgId, {
        igAccountId: created.igAccount.id, seatId: created.seat.id, provider: "mock",
        consentStatement: "I'm over 18 and I consent to an AI copy of my voice.",
        consentTake: take(15_000), sampleTakes: [take(35_000), take(35_000)],
      });
      await db.completeSpeakingVoice(created.orgId, { voiceId: started.voiceId, seatId: created.seat.id, assetIds: started.assetIds, provider: "mock", externalVoiceId });
    }

    const workspace = await organization();
    await readyVoice(workspace, `org-voice-${workspace.orgId}`);
    expect((await db.hardDeleteOrg(workspace.orgId)).queuedVendorVoiceDeletions).toBe(1);
    expect(await prisma.organization.count({ where: { id: workspace.orgId } })).toBe(0);
    expect(await prisma.vendorVoiceDeletion.findFirstOrThrow({ where: { externalVoiceId: `org-voice-${workspace.orgId}` } }))
      .toMatchObject({ orgId: workspace.orgId, reason: "org_deleted", deletedAt: null });

    const account = await organization();
    await readyVoice(account, `account-voice-${account.orgId}`);
    await db.deleteInstagramAccountData(account.igAccount.id);
    expect(await prisma.speakingVoice.count({ where: { igAccountId: account.igAccount.id } })).toBe(0);
    expect(await prisma.vendorVoiceDeletion.findFirstOrThrow({ where: { externalVoiceId: `account-voice-${account.orgId}` } }))
      .toMatchObject({ orgId: account.orgId, reason: "account_deleted", deletedAt: null });
  }, 60_000);

  it("takes writing and speaking consent only from the person the creator account belongs to", async () => {
    const solo = await organization();
    // One creator per solo workspace: the creator seat is the account's person by default, and the grant records it.
    expect(await db.consentSeatOf(solo.orgId, solo.igAccount.id, "writing")).toBe(solo.seat.id);
    expect(await db.consentSeatOf(solo.orgId, solo.igAccount.id, "speaking")).toBe(solo.seat.id);
    await db.setVoiceConsent(solo.orgId, solo.igAccount.id, solo.seat.id, true);
    expect(await prisma.voiceProfile.findUniqueOrThrow({ where: { igAccountId: solo.igAccount.id } })).toMatchObject({ enabled: true, consentSeatId: solo.seat.id });

    // An agency: the owner seat manages two creators and is neither of them.
    const agency = await organization();
    await prisma.organization.update({ where: { id: agency.orgId }, data: { tier: "roster" } });
    const other = await prisma.igAccount.create({ data: { orgId: agency.orgId, igUserId: `other-${agency.orgId}`, handle: `other_${agency.orgId}`, accountType: "creator" } });
    const inbox = await prisma.igAccount.create({ data: { orgId: agency.orgId, platform: "email", provider: "gmail", igUserId: `inbox-${agency.orgId}@example.test`, handle: "inbox", accountType: "creator", ownerAccountId: other.id } });
    const user = await prisma.user.create({ data: { clerkUserId: `talent-${agency.orgId}`, email: `talent-${agency.orgId}@example.test` } });
    const talent = await prisma.seat.create({ data: { orgId: agency.orgId, userId: user.id, role: "manager" } });
    const take = (durationMs: number) => ({ bytes: clip(16), mimeType: "audio/wav", durationMs });
    const record = (seatId: string) => db.startSpeakingVoice(agency.orgId, {
      igAccountId: other.id, seatId, provider: "mock", consentStatement: "I'm over 18 and I consent to an AI copy of my voice.",
      consentTake: take(15_000), sampleTakes: [take(35_000), take(35_000)],
    });

    // Unmapped: writing consent stays the agency owner's call (as before), but nobody may
    // clone a voice by org role alone until the account's person is set.
    expect(await db.consentSeatOf(agency.orgId, agency.igAccount.id, "writing")).toBe(agency.seat.id);
    expect(await db.consentSeatOf(agency.orgId, agency.igAccount.id, "speaking")).toBeNull();
    await db.setVoiceConsent(agency.orgId, other.id, agency.seat.id, true);
    await expect(record(agency.seat.id)).rejects.toMatchObject({ code: "consent_person_required", status: 403 });
    await db.setVoiceConsent(agency.orgId, other.id, agency.seat.id, false);

    await db.setAccountConsentSeat(agency.orgId, other.id, talent.id);
    expect(await db.consentSeatOf(agency.orgId, inbox.id, "speaking")).toBe(talent.id); // a channel inbox answers to its creator account
    await expect(db.setAccountConsentSeat(agency.orgId, inbox.id, talent.id)).rejects.toThrow("consent_person_on_creator_account");
    // Once mapped, only that person may grant either consent.
    expect(await db.isConsentSeat(agency.orgId, other.id, agency.seat.id, "writing")).toBe(false);
    await expect(db.setVoiceConsent(agency.orgId, other.id, agency.seat.id, true)).rejects.toThrow("consent_person_required");
    await db.setVoiceConsent(agency.orgId, other.id, talent.id, true);
    expect(await prisma.voiceProfile.findUniqueOrThrow({ where: { igAccountId: other.id } })).toMatchObject({ enabled: true, consentSeatId: talent.id });
    const started = await record(talent.id);
    expect(await prisma.speakingVoice.findUniqueOrThrow({ where: { id: started.voiceId } })).toMatchObject({ consentSeatId: talent.id });
    // The owner can still withdraw; withdrawing is never blocked.
    await db.setVoiceConsent(agency.orgId, other.id, agency.seat.id, false);
    // A seat of another workspace can't be named, and the change is audited.
    await expect(db.setAccountConsentSeat(agency.orgId, other.id, solo.seat.id)).rejects.toThrow("seat_not_in_org");
    expect(await prisma.auditLog.count({ where: { orgId: agency.orgId, action: "voice.consent_person_set", entityId: other.id } })).toBe(1);
  }, 60_000);

  it("binds a voice-note clip to its draft, voice revision and words, and makes it once", async () => {
    const { orgId } = await organization();
    const binding = { draftId: `draft-${orgId}`, voiceId: `voice-${orgId}`, voiceRevision: 1, text: "This is an AI-generated voice note. Sharing my rates now!" };
    const keep = () => new Date(Date.now() + 60_000);
    const claimedId = (claim: Awaited<ReturnType<typeof db.claimVoiceNoteClip>>) => {
      if (claim.status !== "claimed") throw new Error(`not claimed: ${claim.status}`);
      return claim.clipId;
    };

    // Two concurrent previews: exactly one makes the clip, the other is told it's in progress.
    const claims = await Promise.all([db.claimVoiceNoteClip(orgId, binding), db.claimVoiceNoteClip(orgId, binding)]);
    expect(claims.map((claim) => claim.status).sort()).toEqual(["busy", "claimed"]);
    const clipId = claimedId(claims.find((claim) => claim.status === "claimed")!);
    // Nothing is sendable or served before its audio is stored.
    expect(await db.takeApprovedVoiceNoteClip(orgId, clipId, binding, keep())).toBeNull();
    expect(await db.getAudioAssetForDelivery(clipId)).toBeNull();
    expect(await db.fillVoiceNoteClip(orgId, clipId, { bytes: clip(), mimeType: "audio/wav", durationMs: 900 }, keep())).toBe(true);
    // The same draft, revision and words reuse the clip: nothing is synthesized again.
    expect(await db.claimVoiceNoteClip(orgId, binding)).toMatchObject({ status: "ready", clipId, mimeType: "audio/wav" });

    // Any change since the preview voids the approval.
    expect(await db.takeApprovedVoiceNoteClip(orgId, clipId, { ...binding, text: `${binding.text}!` }, keep())).toBeNull();
    expect(await db.takeApprovedVoiceNoteClip(orgId, clipId, { ...binding, voiceRevision: 2 }, keep())).toBeNull();
    expect(await db.takeApprovedVoiceNoteClip(orgId, clipId, { ...binding, draftId: `other-${orgId}` }, keep())).toBeNull();
    expect(await db.takeApprovedVoiceNoteClip((await organization()).orgId, clipId, binding, keep())).toBeNull();
    expect(await db.takeApprovedVoiceNoteClip(orgId, clipId, binding, keep())).toEqual({ text: binding.text });

    // A failed synthesis frees its claim at once, and an expired clip is made again.
    const edited = { ...binding, text: "This is an AI-generated voice note. Rates attached." };
    await db.releaseVoiceNoteClip(orgId, claimedId(await db.claimVoiceNoteClip(orgId, edited)));
    expect((await db.claimVoiceNoteClip(orgId, edited)).status).toBe("claimed");
    await prisma.audioAsset.update({ where: { id: clipId }, data: { expiresAt: new Date(Date.now() - 1_000) } });
    expect(await db.takeApprovedVoiceNoteClip(orgId, clipId, binding, keep())).toBeNull();
    expect(await db.claimVoiceNoteClip(orgId, binding)).toEqual({ status: "claimed", clipId });
  }, 60_000);

  it("serves only unexpired clips through the signed-link read", async () => {
    const { orgId } = await organization();
    const live = await db.createAudioAsset(orgId, { kind: "tts", bytes: clip(), mimeType: "audio/wav", expiresAt: new Date(Date.now() + 60_000) });
    const expired = await db.createAudioAsset(orgId, { kind: "tts", bytes: clip(), mimeType: "audio/wav", expiresAt: new Date(Date.now() - 1_000) });
    expect(live.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(await db.getAudioAssetForDelivery(live.id)).toMatchObject({ mimeType: "audio/wav", sizeBytes: 4 });
    expect(await db.getAudioAssetForDelivery(expired.id)).toBeNull();
    await expect(db.createAudioAsset(orgId, { kind: "tts", bytes: new Uint8Array(0), mimeType: "audio/wav" })).rejects.toThrow("audio_size_out_of_bounds");
  });
});
