import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import { z } from "zod";
import { VOICE_CLIP_LIMITS, acknowledgesVoiceConsent, type AudioPreviewResponse, type SpeakingVoiceDto } from "@dealdock/core";
import {
  completeSpeakingVoice,
  getDraftForSend,
  getReadySpeakingVoice,
  getSpeakingVoiceSummary,
  isConsentSeat,
  revokeSpeakingVoice,
  setSpeakingVoiceDisclosure,
  startSpeakingVoice,
  type OrgId,
} from "@dealdock/db";
import { SpeechProviderError, createSpeechProvider, validateVoiceClip } from "@dealdock/speech";
import { requireAuth, type AuthContext } from "../auth";
import { AccountRef, IgAccountId, requireIgAccount, requirePermission, requireWritable } from "../guards";
import { can } from "../permissions";
import { enqueueVendorVoiceDeletions } from "../queues";
import { VOICE_NOTE_KEEP_MS, previewVoiceNote, synthesizeVoiceClip, voiceNoteBinding } from "../voice-clip";

/**
 * Speaking voice (F9): the creator's cloned voice for voice-note replies.
 * Consent is its own record — the creator reads a consent statement aloud
 * as take 1 — and only the person the account belongs to may record it
 * (consent-person.ts; an org role alone is not enough). That person or the
 * workspace owner (manage_voice) may change or revoke it. Sending a voice
 * note stays behind the human send gate (threads.ts). Audio and text never
 * enter logs; vendor failures log their code only.
 */

/** Three base64 WAV takes (~90 s) fit comfortably; nothing larger is accepted. */
const MAX_BODY_BYTES = 25 * 1024 * 1024;
const TAKE_BOUNDS = { minMs: VOICE_CLIP_LIMITS.takeMinMs, maxMs: VOICE_CLIP_LIMITS.takeMaxMs };
const PREVIEW_TTL_SECONDS = 60 * 60;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
const WAV_MIME = /^audio\/(?:wav|wave|x-wav|vnd\.wave)$/i;

const Clip = z.object({
  base64: z.string().min(1).max(MAX_BODY_BYTES),
  mimeType: z.string().max(100),
  durationMs: z.number().int().nonnegative().max(10 * 60_000),
});

const CreateBody = z.object({
  igAccountId: IgAccountId.optional(),
  consentStatement: z.string().trim().min(20).max(1000),
  consentClip: Clip,
  /** Takes 2 and 3 (English and Hinglish reads); take 1 is the consent clip. */
  samples: z.array(Clip).length(2),
});

const SettingsBody = z.object({
  igAccountId: IgAccountId.optional(),
  disclosureEnabled: z.boolean(),
});

const PreviewBody = z.object({
  igAccountId: IgAccountId.optional(),
  /** A draft's voice note: the preview is the exact clip a send of this text carries (threads.ts). */
  draftId: z.string().min(1).max(100).optional(),
  text: z.string().trim().min(1).max(VOICE_CLIP_LIMITS.noteMaxChars),
}).refine((body) => body.draftId !== undefined || body.text.length <= VOICE_CLIP_LIMITS.previewMaxChars);

/** Strict base64 (no data: URL, no whitespace) so a malformed upload fails loudly. */
function decodeBase64(value: string): Buffer | null {
  return value.length % 4 === 0 && BASE64.test(value) ? Buffer.from(value, "base64") : null;
}

const CLONE_ERRORS = {
  auth: "provider_auth_failed",
  quota: "provider_quota_exceeded",
  validation: "provider_rejected_samples",
  transient: "provider_unavailable",
} as const;

/**
 * Revoke an account's cloned voice: unusable at once and recordings deleted;
 * the vendor copy is queued for deletion in the same transaction and deleted
 * by the worker, retried until the vendor confirms.
 */
export async function revokeSpeakingVoiceFully(orgId: OrgId, igAccountId: string, seatId: string, log: FastifyBaseLogger) {
  const revoked = await revokeSpeakingVoice(orgId, igAccountId, seatId);
  await enqueueVendorVoiceDeletions([revoked?.deletionId], log);
}

const CONSENT_PERSON_HINT = "Only the creator this account belongs to can record its speaking voice, signed in as themselves.";

/** Revoking and the disclosure setting: the voice's own person, or the workspace owner (manage_voice). */
async function mayManageVoice(auth: AuthContext, igAccountId: string) {
  return can(auth.role, "manage_voice") || isConsentSeat(auth.orgId, igAccountId, auth.seatId, "speaking");
}

export async function speakingRoutes(app: FastifyInstance) {
  // Team seats may not record, change or revoke a creator's voice (research 03 §5) unless it is their own.
  const voiceWrite = { preHandler: [requireAuth, requireWritable] };

  /** Create (or re-record) the voice from in-app takes: take 1 is the spoken consent. */
  app.post("/voice/speaking", { ...voiceWrite, bodyLimit: MAX_BODY_BYTES }, async (req, reply) => {
    const auth = req.auth!;
    const parsed = CreateBody.safeParse(req.body);
    // Never echo validation detail: it would carry recorded audio.
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body" });
    const body = parsed.data;
    if (!acknowledgesVoiceConsent(body.consentStatement)) {
      return reply.code(400).send({
        error: "consent_statement_invalid",
        hint: "Read the consent statement exactly: it must say you are over 18 and consent to an AI copy of your voice.",
      });
    }
    const provider = createSpeechProvider();
    if (!provider) return reply.code(409).send({ error: "speech_unavailable" });
    const account = await requireIgAccount(auth.orgId, body.igAccountId, reply);
    if (!account) return reply;
    const igAccountId = account.id;
    // Checked again under the account lock in startSpeakingVoice.
    if (!(await isConsentSeat(auth.orgId, igAccountId, auth.seatId, "speaking"))) {
      return reply.code(403).send({ error: "consent_person_required", hint: CONSENT_PERSON_HINT });
    }

    const takes: Array<{ bytes: Buffer; mimeType: string; durationMs: number }> = [];
    for (const [index, clip] of [body.consentClip, ...body.samples].entries()) {
      const bytes = WAV_MIME.test(clip.mimeType.split(";")[0]!.trim()) ? decodeBase64(clip.base64) : null;
      const check = bytes ? validateVoiceClip(bytes, TAKE_BOUNDS) : ({ ok: false, problem: "not_wav" } as const);
      if (!check.ok) return reply.code(400).send({ error: "invalid_voice_clip", take: index + 1, problem: check.problem });
      takes.push({ bytes: bytes!, mimeType: "audio/wav", durationMs: check.info.durationMs });
    }
    const totalMs = takes.reduce((sum, take) => sum + take.durationMs, 0);
    if (totalMs < VOICE_CLIP_LIMITS.totalMinMs || totalMs > VOICE_CLIP_LIMITS.totalMaxMs) {
      return reply.code(400).send({ error: "invalid_voice_clip", problem: totalMs < VOICE_CLIP_LIMITS.totalMinMs ? "total_too_short" : "total_too_long" });
    }

    const started = await startSpeakingVoice(auth.orgId, {
      igAccountId,
      seatId: auth.seatId,
      provider: provider.kind,
      consentStatement: body.consentStatement,
      consentTake: takes[0]!,
      sampleTakes: takes.slice(1),
    });

    let externalVoiceId: string | undefined;
    let error: string | undefined;
    try {
      const clone = await provider.cloneVoice({
        name: `dealdock-${started.voiceId}-${Date.now().toString(36)}`,
        description: "DealDock creator voice, recorded in-app with spoken consent",
        clips: takes.map((take, i) => ({ ...take, filename: i === 0 ? "consent.wav" : `sample-${i}.wav` })),
      });
      externalVoiceId = clone.externalVoiceId;
      // No verification flow exists here; completeSpeakingVoice queues the unusable vendor voice for deletion.
      if (clone.requiresVerification) error = "provider_requires_verification";
    } catch (failure) {
      error = failure instanceof SpeechProviderError ? CLONE_ERRORS[failure.kind] : "provider_unavailable";
      req.log.warn({ code: failure instanceof SpeechProviderError ? failure.code : "clone_error" }, "speaking voice clone failed");
    }

    // A vendor voice that isn't kept (a newer recording or a revocation won the race, or it
    // needs verification) is queued for deletion here, like the one this recording replaced.
    const completed = await completeSpeakingVoice(auth.orgId, {
      voiceId: started.voiceId,
      seatId: auth.seatId,
      assetIds: started.assetIds,
      provider: provider.kind,
      externalVoiceId,
      error,
    });
    await enqueueVendorVoiceDeletions([started.replacedDeletionId, completed.deletionId], req.log);
    return (await getSpeakingVoiceSummary(auth.orgId, igAccountId)) satisfies SpeakingVoiceDto;
  });

  /** Revoke: voice off and recordings deleted now; the vendor copy is deleted in the background, retried until it succeeds. Idempotent. */
  app.delete("/voice/speaking", voiceWrite, async (req, reply) => {
    const auth = req.auth!;
    const parsed = AccountRef.safeParse(req.query ?? {});
    if (!parsed.success) return reply.code(400).send({ error: "invalid_query" });
    const account = await requireIgAccount(auth.orgId, parsed.data.igAccountId, reply);
    if (!account) return reply;
    if (!(await mayManageVoice(auth, account.id))) return reply.code(403).send({ error: "forbidden", action: "manage_voice" });
    await revokeSpeakingVoiceFully(auth.orgId, account.id, auth.seatId, req.log);
    return { revoked: true };
  });

  /** AI-voice disclosure text after each voice note (on by default). */
  app.put("/voice/speaking/settings", voiceWrite, async (req, reply) => {
    const auth = req.auth!;
    const parsed = SettingsBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body" });
    const account = await requireIgAccount(auth.orgId, parsed.data.igAccountId, reply);
    if (!account) return reply;
    if (!(await mayManageVoice(auth, account.id))) return reply.code(403).send({ error: "forbidden", action: "manage_voice" });
    await setSpeakingVoiceDisclosure(auth.orgId, account.id, auth.seatId, parsed.data.disclosureEnabled);
    return (await getSpeakingVoiceSummary(auth.orgId, account.id)) satisfies SpeakingVoiceDto;
  });

  /**
   * "Listen in your voice": synthesize a short text for the creator to hear.
   * With a draftId it is the approver's preview of that draft's voice note:
   * the whole note as it will be sent (disclosure included), made once per
   * draft, voice revision and text, and the only clip the send gate accepts
   * (clipId). Nothing is sent here.
   */
  app.post("/voice/speaking/preview", { preHandler: [requireAuth, requireWritable, requirePermission("send")] }, async (req, reply) => {
    const auth = req.auth!;
    const parsed = PreviewBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_body" });
    const provider = createSpeechProvider();
    if (!provider) return reply.code(409).send({ error: "speech_unavailable" });
    const { draftId, text } = parsed.data;
    const draft = draftId ? await getDraftForSend(auth.orgId, draftId) : null;
    if (draftId && !draft) return reply.code(404).send({ error: "draft_not_found_or_already_sent" });
    // Email and invoice notes never go as voice notes (threads.ts), so their audio is never made.
    if (draft && (draft.thread.igAccount.provider === "gmail" || draft.invoiceId)) return reply.code(409).send({ error: "voice_not_supported" });
    const account = draft ? draft.thread.igAccount : await requireIgAccount(auth.orgId, parsed.data.igAccountId, reply);
    if (!account) return reply;
    const voice = await getReadySpeakingVoice(auth.orgId, account.id, provider.kind);
    if (!voice) return reply.code(409).send({ error: "speaking_voice_not_ready" });
    const clip = draft
      ? await previewVoiceNote(auth.orgId, provider, voice.externalVoiceId, voiceNoteBinding(draft.id, voice, text), {
          keepMs: VOICE_NOTE_KEEP_MS,
          linkTtlSeconds: PREVIEW_TTL_SECONDS,
        })
      : await synthesizeVoiceClip(auth.orgId, provider, {
          externalVoiceId: voice.externalVoiceId,
          text,
          keepMs: PREVIEW_TTL_SECONDS * 1000,
          linkTtlSeconds: PREVIEW_TTL_SECONDS,
        });
    if ("busy" in clip) {
      return reply.code(409).send({ error: "voice_preview_in_progress", hint: "This voice note is still being made. Try again in a moment." });
    }
    if ("failed" in clip) {
      req.log.warn({ code: clip.failed }, "voice preview failed");
      return reply.code(502).send({ error: "speech_synthesis_failed" });
    }
    return {
      url: clip.url,
      mimeType: clip.mimeType,
      expiresAt: clip.expiresAt.toISOString(),
      ...(draft ? { clipId: clip.assetId } : {}),
    } satisfies AudioPreviewResponse;
  });
}
