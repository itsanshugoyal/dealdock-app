import {
  claimVoiceNoteClip,
  createAudioAsset,
  fillVoiceNoteClip,
  releaseVoiceNoteClip,
  type OrgId,
  type VoiceNoteBinding,
} from "@dealdock/db";
import { withSpokenDisclosure } from "@dealdock/core";
import { SpeechProviderError, type SpeechProvider } from "@dealdock/speech";
import { signMediaPath } from "./media-sign";

export interface VoiceClip {
  assetId: string;
  /** Signed in-app link to play the clip. */
  url: string;
  mimeType: string;
  /** When the stored clip expires. */
  expiresAt: Date;
}

/** A draft's voice-note clip lives a day: long enough to approve it, and for the platform to fetch it once sent. */
export const VOICE_NOTE_KEEP_MS = 24 * 60 * 60_000;

const failureCode = (failure: unknown) => (failure instanceof SpeechProviderError ? failure.code : "synthesize_error");

/**
 * Speak a short text in a creator's cloned voice and keep the clip as a
 * short-lived AudioAsset behind a signed link ("Listen in your voice" in the
 * voice studio). A vendor failure comes back as `{ failed: code }` for the
 * caller to log and answer; the code is safe to log, the text and audio never are.
 */
export async function synthesizeVoiceClip(
  orgId: OrgId,
  speech: SpeechProvider,
  request: { externalVoiceId: string; text: string; keepMs: number; linkTtlSeconds: number },
): Promise<VoiceClip | { failed: string }> {
  let audio;
  try {
    audio = await speech.synthesize({ externalVoiceId: request.externalVoiceId, text: request.text });
  } catch (failure) {
    return { failed: failureCode(failure) };
  }
  const expiresAt = new Date(Date.now() + request.keepMs);
  const asset = await createAudioAsset(orgId, {
    kind: "tts",
    bytes: audio.bytes,
    mimeType: audio.mimeType,
    durationMs: audio.durationMs,
    text: request.text,
    expiresAt,
  });
  return { assetId: asset.id, url: signMediaPath(asset.id, request.linkTtlSeconds), mimeType: audio.mimeType, expiresAt };
}

/**
 * What a voice note for this draft is bound to: the voice at its current
 * revision and the exact words spoken, the disclosure first when the voice
 * carries one (it is part of the audio, so it can't be lost on its own).
 */
export function voiceNoteBinding(
  draftId: string,
  voice: { id: string; revision: number; disclosureEnabled: boolean },
  finalText: string,
): VoiceNoteBinding {
  return { draftId, voiceId: voice.id, voiceRevision: voice.revision, text: voice.disclosureEnabled ? withSpokenDisclosure(finalText) : finalText };
}

/**
 * The clip an approver previews before sending a voice note, made at most
 * once per binding: the same draft, voice revision and words reuse it, and a
 * concurrent request for it gets `{ busy: true }` instead of a second
 * synthesis. The send gate later sends this exact clip (threads.ts).
 */
export async function previewVoiceNote(
  orgId: OrgId,
  speech: SpeechProvider,
  externalVoiceId: string,
  binding: VoiceNoteBinding,
  request: { keepMs: number; linkTtlSeconds: number },
): Promise<VoiceClip | { failed: string } | { busy: true }> {
  const claim = await claimVoiceNoteClip(orgId, binding);
  if (claim.status === "busy") return { busy: true };
  if (claim.status === "ready") {
    return { assetId: claim.clipId, url: signMediaPath(claim.clipId, request.linkTtlSeconds), mimeType: claim.mimeType, expiresAt: claim.expiresAt };
  }
  try {
    const audio = await speech.synthesize({ externalVoiceId, text: binding.text });
    const expiresAt = new Date(Date.now() + request.keepMs);
    if (!(await fillVoiceNoteClip(orgId, claim.clipId, audio, expiresAt))) return { busy: true };
    return { assetId: claim.clipId, url: signMediaPath(claim.clipId, request.linkTtlSeconds), mimeType: audio.mimeType, expiresAt };
  } catch (failure) {
    // Nothing usable was stored: free the claim so the next preview tries again at once.
    await releaseVoiceNoteClip(orgId, claim.clipId);
    return { failed: failureCode(failure) };
  }
}
