import { beforeEach, describe, expect, it, vi } from "vitest";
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
}));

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

describe("speaking-voice deletion", () => {
  it("revoking starts the durable vendor deletion the revocation queued", async () => {
    vi.mocked(db.revokeSpeakingVoice).mockResolvedValueOnce({ voiceId: "sv_1", deletionId: "vvd_1" });
    const response = await app.inject({ method: "DELETE", url: "/voice/speaking" });
    expect([response.statusCode, response.json()]).toEqual([200, { revoked: true }]);
    expect(enqueueVendorVoiceDeletions).toHaveBeenCalledWith(["vvd_1"], expect.anything());
  });
});
