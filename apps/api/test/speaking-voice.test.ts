import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as db from "@dealdock/db";
import { buildServer } from "../src/index";

// The HTTP layer only: repositories are stubbed, the seat and its role change per test.
vi.mock("@dealdock/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dealdock/db")>()),
  isOrgReadOnly: vi.fn(async () => false),
  resolveVoiceAccount: vi.fn(async () => ({ id: "ig_1", handle: "asha" })),
  isConsentSeat: vi.fn(async () => false),
  setVoiceConsent: vi.fn(async () => ({})),
  enqueueVoiceRefresh: vi.fn(async () => undefined),
  revokeSpeakingVoice: vi.fn(async () => null),
  setSpeakingVoiceDisclosure: vi.fn(async () => undefined),
  getSpeakingVoiceSummary: vi.fn(async () => ({ status: "none" })),
  startSpeakingVoice: vi.fn(async () => { throw new Error("must not record"); }),
  getDraftForSend: vi.fn(async () => draft),
  getReadySpeakingVoice: vi.fn(async () => voice),
  claimVoiceNoteClip: vi.fn(),
  fillVoiceNoteClip: vi.fn(async () => true),
  releaseVoiceNoteClip: vi.fn(async () => undefined),
  takeApprovedVoiceNoteClip: vi.fn(async () => ({ text: "This is an AI-generated voice note. Hello there" })),
  findSendIntentForRetry: vi.fn(async () => null),
  getConnectedAccount: vi.fn(async () => ({ accountId: "ig_1", platformUserId: "1784", handle: "asha", accessToken: "token" })),
  createSendIntentClaim: vi.fn(async () => ({ claimed: false, status: "pending", intentId: "intent_1" })),
}));

const draft = { id: "draft_1", body: "Hello there", invoiceId: null, thread: { id: "thread_1", igThreadId: "t", participantIgId: "p", lastInboundAt: new Date(), igAccount: { id: "ig_1", igUserId: "1784", handle: "asha", provider: "mock", status: "active" } } };
const voice = { id: "sv_1", revision: 3, disclosureEnabled: true, externalVoiceId: "mock-voice-1", provider: "mock", status: "ready" };

vi.mock("../src/queues", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/queues")>()),
  enqueueVendorVoiceDeletions: vi.fn(async () => undefined),
}));
import { enqueueVendorVoiceDeletions } from "../src/queues";

const seat = { role: "creator" as "creator" | "assistant" | "manager" };
vi.mock("../src/auth", () => ({
  requireAuth: async (req: { auth?: unknown }) => {
    req.auth = { clerkUserId: "user_1", orgId: "org_1", seatId: "seat_1", role: seat.role };
  },
}));

const app = buildServer();
app.log.level = "silent";

beforeEach(() => {
  vi.clearAllMocks();
  seat.role = "creator";
  vi.mocked(db.isConsentSeat).mockResolvedValue(false);
});

const consent = (consented: boolean) => app.inject({ method: "PUT", url: "/settings/voice/consent", payload: { consented } });

describe("consent ownership", () => {
  it("refuses a grant from a seat that isn't the account's own person, whatever its role", async () => {
    const response = await consent(true);
    expect([response.statusCode, response.json().error]).toEqual([403, "consent_person_required"]);
    expect(db.setVoiceConsent).not.toHaveBeenCalled();
  });

  it("takes a grant from the account's own person, even on a team seat", async () => {
    seat.role = "manager";
    vi.mocked(db.isConsentSeat).mockResolvedValue(true);
    expect((await consent(true)).statusCode).toBe(200);
    expect(db.setVoiceConsent).toHaveBeenCalledWith("org_1", "ig_1", "seat_1", true);
  });

  it("lets the owner withdraw, but not a team seat that isn't the account's person", async () => {
    expect((await consent(false)).statusCode).toBe(200);
    seat.role = "assistant";
    expect((await consent(false)).statusCode).toBe(403);
    expect(db.setVoiceConsent).toHaveBeenCalledTimes(1);
  });

  it("refuses to record a speaking voice for someone else before reading the recordings", async () => {
    vi.stubEnv("SPEECH_PROVIDER", "mock");
    try {
      const response = await app.inject({
        method: "POST",
        url: "/voice/speaking",
        payload: { consentStatement: "I'm over 18 and I consent to an AI copy of my voice.", consentClip: { base64: "AAAA", mimeType: "audio/wav", durationMs: 15_000 }, samples: [{ base64: "AAAA", mimeType: "audio/wav", durationMs: 35_000 }, { base64: "AAAA", mimeType: "audio/wav", durationMs: 35_000 }] },
      });
      expect([response.statusCode, response.json().error]).toEqual([403, "consent_person_required"]);
      expect(db.startSpeakingVoice).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("lets the voice's own person or the owner revoke it, nobody else", async () => {
    seat.role = "assistant";
    expect((await app.inject({ method: "DELETE", url: "/voice/speaking" })).statusCode).toBe(403);
    expect((await app.inject({ method: "PUT", url: "/voice/speaking/settings", payload: { disclosureEnabled: true } })).statusCode).toBe(403);
    vi.mocked(db.isConsentSeat).mockResolvedValue(true);
    expect((await app.inject({ method: "DELETE", url: "/voice/speaking" })).statusCode).toBe(200);
    seat.role = "creator";
    vi.mocked(db.isConsentSeat).mockResolvedValue(false);
    expect((await app.inject({ method: "DELETE", url: "/voice/speaking" })).statusCode).toBe(200);
  });
});

describe("voice-note approval", () => {
  const spoken = "This is an AI-generated voice note. Hello there";
  const binding = { draftId: "draft_1", voiceId: "sv_1", voiceRevision: 3, text: spoken };
  const preview = () => app.inject({ method: "POST", url: "/voice/speaking/preview", payload: { draftId: "draft_1", text: "Hello there" } });
  const send = (body: Record<string, unknown>) => app.inject({
    method: "POST",
    url: "/threads/thread_1/send",
    payload: { draftId: "draft_1", finalText: "Hello there", idempotencyKey: "voice-send-key-0001", asVoice: true, ...body },
  });

  beforeEach(() => vi.stubEnv("SPEECH_PROVIDER", "mock"));
  afterEach(() => vi.unstubAllEnvs());

  it("previews a draft's whole voice note once, bound to the draft, voice revision and spoken words", async () => {
    vi.mocked(db.claimVoiceNoteClip).mockResolvedValueOnce({ status: "claimed", clipId: "clip_1" });
    const response = await preview();
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ clipId: "clip_1", mimeType: "audio/wav" });
    expect(db.claimVoiceNoteClip).toHaveBeenCalledWith("org_1", binding);
    expect(db.fillVoiceNoteClip).toHaveBeenCalledTimes(1);
  });

  it("reuses a clip already made for the same words, and never synthesizes alongside a request making it", async () => {
    vi.mocked(db.claimVoiceNoteClip)
      .mockResolvedValueOnce({ status: "ready", clipId: "clip_1", mimeType: "audio/wav", expiresAt: new Date(Date.now() + 60_000) })
      .mockResolvedValueOnce({ status: "busy" });
    expect((await preview()).json()).toMatchObject({ clipId: "clip_1" });
    const busy = await preview();
    expect([busy.statusCode, busy.json().error]).toEqual([409, "voice_preview_in_progress"]);
    expect(db.fillVoiceNoteClip).not.toHaveBeenCalled();
  });

  it("refuses a voice send nobody listened to", async () => {
    const response = await send({});
    expect([response.statusCode, response.json().error]).toEqual([409, "voice_preview_required"]);
    expect(db.getDraftForSend).not.toHaveBeenCalled();
  });

  it("refuses a clip whose words or voice changed after the preview, before anything is claimed", async () => {
    vi.mocked(db.takeApprovedVoiceNoteClip).mockResolvedValueOnce(null);
    const response = await send({ voiceClipId: "clip_1", finalText: "Hello there!" });
    expect([response.statusCode, response.json().error]).toEqual([409, "voice_preview_stale"]);
    expect(db.takeApprovedVoiceNoteClip).toHaveBeenCalledWith("org_1", "clip_1", { ...binding, text: `${spoken}!` }, expect.any(Date));
    expect(db.createSendIntentClaim).not.toHaveBeenCalled();
  });

  it("sends exactly the approved clip", async () => {
    expect((await send({ voiceClipId: "clip_1" })).statusCode).toBe(202);
    expect(db.takeApprovedVoiceNoteClip).toHaveBeenCalledWith("org_1", "clip_1", binding, expect.any(Date));
    expect(db.createSendIntentClaim).toHaveBeenCalledWith("org_1", expect.objectContaining({ asVoice: true, audioAssetId: "clip_1" }));
  });
});

describe("approval covers what the approver read", () => {
  const at = draft.thread.lastInboundAt.getTime();
  const send = (body: Record<string, unknown>) => app.inject({ method: "POST", url: "/threads/thread_1/send", payload: { draftId: "draft_1", finalText: "Hello there", idempotencyKey: "seen-send-key-00001", ...body } });

  it("sends nothing when they wrote again after the message the approver had on screen", async () => {
    const response = await send({ seenInboundAt: at - 1 });
    expect([response.statusCode, response.json().error]).toEqual([409, "newer_message"]);
    expect(db.createSendIntentClaim).not.toHaveBeenCalled();
  });

  it("sends when that message is still their newest, and for a client from before the check", async () => {
    expect((await send({ seenInboundAt: at })).statusCode).toBe(202);
    expect((await send({})).statusCode).toBe(202);
    expect(db.createSendIntentClaim).toHaveBeenCalledTimes(2);
  });
});

describe("synthetic-audio disclosure", () => {
  beforeEach(() => vi.stubEnv("SPEECH_PROVIDER", "mock"));
  afterEach(() => vi.unstubAllEnvs());

  it("speaks the disclosure in Hindi, in the same take, before a reply written in Hindi", async () => {
    vi.mocked(db.claimVoiceNoteClip).mockResolvedValueOnce({ status: "claimed", clipId: "clip_hi" });
    await app.inject({ method: "POST", url: "/voice/speaking/preview", payload: { draftId: "draft_1", text: "नमस्ते! रेट ₹50,000 है।" } });
    expect(vi.mocked(db.claimVoiceNoteClip).mock.calls[0]![1].text).toBe("यह AI से बनाया गया वॉइस नोट है। नमस्ते! रेट ₹50,000 है।");
  });

  it("fails the send when the approved clip doesn't open with a required disclosure", async () => {
    vi.mocked(db.takeApprovedVoiceNoteClip).mockResolvedValueOnce({ text: "Hello there" });
    const response = await app.inject({
      method: "POST",
      url: "/threads/thread_1/send",
      payload: { draftId: "draft_1", finalText: "Hello there", idempotencyKey: "voice-send-key-0002", asVoice: true, voiceClipId: "clip_1" },
    });
    expect([response.statusCode, response.json().error]).toEqual([409, "voice_disclosure_missing"]);
    expect(db.createSendIntentClaim).not.toHaveBeenCalled();
  });
});

describe("speaking-voice deletion", () => {
  it("revoking starts the durable vendor deletion the revocation queued", async () => {
    vi.mocked(db.revokeSpeakingVoice).mockResolvedValueOnce({ voiceId: "sv_1", deletionId: "vvd_1" });
    const response = await app.inject({ method: "DELETE", url: "/voice/speaking" });
    expect([response.statusCode, response.json()]).toEqual([200, { revoked: true }]);
    expect(enqueueVendorVoiceDeletions).toHaveBeenCalledWith(["vvd_1"], expect.anything());
  });
});
