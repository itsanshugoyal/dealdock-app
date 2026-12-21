import { Queue, Worker, type Job } from "bullmq";
import { QUEUES, VOICE_DELETION_JOB, VoiceDeletionJob } from "@dealdock/core";
import {
  getVendorVoiceDeletion,
  hardDeleteOrg,
  listOrgsDueHardDelete,
  listPendingVendorVoiceDeletions,
  processPendingMetaDeletions,
  purgeConfirmedVendorVoiceDeletions,
  purgeExpiredAudioAssets,
  settleVendorVoiceDeletion,
} from "@dealdock/db";
import { SpeechProviderError, createSpeechProvider } from "@dealdock/speech";
import { bullmqOptions } from "../connection";

/**
 * Delete one queued cloned voice at its speech vendor (VendorVoiceDeletion).
 * Only the vendor's confirmation settles it; on any failure the row keeps
 * the vendor id for the next try. True once the vendor no longer holds it.
 */
export async function deleteVendorVoice(deletionId: string, speech = createSpeechProvider): Promise<boolean> {
  const row = await getVendorVoiceDeletion(deletionId);
  if (!row || row.deletedAt) return true;
  // The vendor that holds this voice, even if the deployment has since switched SPEECH_PROVIDER.
  const provider = speech({ kind: row.provider });
  if (!provider) {
    await settleVendorVoiceDeletion(row.id, { error: "provider_unconfigured" });
    return false;
  }
  try {
    await provider.deleteVoice(row.externalVoiceId);
  } catch (error) {
    await settleVendorVoiceDeletion(row.id, { error: error instanceof SpeechProviderError ? error.code : "delete_error" });
    return false;
  }
  await settleVendorVoiceDeletion(row.id, { deleted: true });
  return true;
}

/** The daily sweep: every deletion still pending, then receipts confirmed over 30 days ago. Counts only. */
export async function sweepVendorVoiceDeletions(speech = createSpeechProvider) {
  let deleted = 0;
  let pending = 0;
  for (const { id } of await listPendingVendorVoiceDeletions()) {
    if (await deleteVendorVoice(id, speech)) deleted++;
    else pending++;
  }
  return { deleted, pending, purgedReceipts: await purgeConfirmedVendorVoiceDeletions() };
}

/**
 * Retention consumer (PRD §6.11, §5.7): daily tick hard-deletes orgs past
 * their 7-day deletion grace or 30 days past cancellation, then purges audio
 * clips past their expiresAt, and carries out Meta data-deletion requests (the
 * API also queues a one-off run when one arrives). Irreversible by design — the
 * grace window IS the undo; a Meta request has none, as Meta requires.
 * Cloned voices are deleted at their speech vendor: the API queues one
 * voice-deletion job per voice (retried with backoff), and the tick sweeps
 * whatever is still pending, including voices of the orgs and accounts it
 * just deleted.
 */
export function startRetentionScheduler() {
  const queue = new Queue(QUEUES.retention, { ...bullmqOptions() });
  void queue.upsertJobScheduler("retention-tick", { every: 24 * 60 * 60_000 });

  const worker = new Worker(
    QUEUES.retention,
    async (job: Job) => {
      if (job.name === VOICE_DELETION_JOB) {
        const { deletionId } = VoiceDeletionJob.parse(job.data);
        // Throwing hands the retry and its backoff to BullMQ; the row stays pending meanwhile.
        if (!(await deleteVendorVoice(deletionId))) throw new Error("vendor voice deletion pending");
        return { deleted: true };
      }
      const due = await listOrgsDueHardDelete();
      const results: Array<{ orgId: string; reason: string }> = [];
      for (const d of due) {
        const wiped = await hardDeleteOrg(d.orgId);
        // Org id + counts only — never names or content in logs.
        console.log(
          `retention: hard-deleted org ${d.orgId} (${d.reason}) — ${wiped.deletedMessages} messages, ${wiped.deletedLedgerEntries} ledger entries`
        );
        results.push({ orgId: d.orgId, reason: d.reason });
      }
      // Audio clips past their expiry (e.g. previews, inbound voice notes).
      const { purgedAudioAssets } = await purgeExpiredAudioAssets();
      if (purgedAudioAssets) console.log(`retention: purged ${purgedAudioAssets} expired audio clips`);
      // Meta data-deletion callbacks (apps/api/src/routes/meta-callbacks.ts). Counts only in logs.
      const meta = await processPendingMetaDeletions();
      if (meta.requests) console.log(`retention: completed ${meta.requests} Meta deletion requests, ${meta.accountsDeleted} Instagram accounts deleted`);
      // Last, so voices of the orgs and accounts deleted above go in the same run.
      const voices = await sweepVendorVoiceDeletions();
      if (voices.deleted || voices.pending) console.log(`retention: deleted ${voices.deleted} cloned voices at the vendor, ${voices.pending} still pending`);
      return { deleted: results.length, purgedAudioAssets, metaDeletionRequests: meta.requests, vendorVoices: voices };
    },
    { ...bullmqOptions(), concurrency: 1 }
  );

  worker.on("failed", (job, err) => {
    console.error(`retention job ${job?.name} ${job?.id} failed: ${err.message}`);
  });

  return worker;
}
