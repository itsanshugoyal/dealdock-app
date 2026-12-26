import { nextStep, type InboxRow, type NextStepRead } from "@dealdock/core";
import type { InboxRow as InboxRecord } from "@dealdock/db";
import { isFeatureEnabled } from "../feature-flags";
import { iso, replyWindowOf, toParticipant, toSource } from "./thread";

/**
 * One Revenue Inbox row; the reply window is computed per request (it ticks).
 * `read` is Docky's read of the conversation as the route priced it (flag
 * dealRead; null while it's off, for a likely scam and for anything that isn't
 * money): with the latest draft's missing facts it picks the row's next step.
 */
export function toInboxRow(row: InboxRecord, now: Date, humanAgentEnabled: boolean, read: NextStepRead | null = null): InboxRow {
  const replyWindow = replyWindowOf(row.channel, row.lastInboundAt, now, humanAgentEnabled);
  return {
    threadId: row.threadId,
    igAccountId: row.igAccountId,
    participantHandle: row.participantHandle,
    participant: toParticipant(row.participant),
    state: row.state,
    lastMessageAt: row.lastMessageAt.toISOString(),
    lastInboundAt: iso(row.lastInboundAt),
    topLabel: row.topLabel,
    estValueMinMinor: row.estValueMinMinor,
    estValueMaxMinor: row.estValueMaxMinor,
    estCurrencyCode: row.estCurrencyCode,
    estValueSource: row.estValueSource,
    preview: row.preview,
    previewOutbound: row.previewOutbound,
    messageCount: row.messageCount,
    unreplied: row.unreplied,
    waitingSince: iso(row.waitingSince),
    nudgeDue: row.nudgeDue,
    draftReady: row.draftReady,
    hasAudio: row.hasAudio,
    dealSignal: row.dealSignal,
    source: toSource(row.source),
    replyWindow,
    channel: row.channel,
    subject: row.subject,
    scamReason: row.scamReason,
    leadStage: row.leadStage,
    // A code, never words; the web adds "reconnect", since accounts aren't on the row.
    nextStep: nextStep({
      state: row.state,
      scamReason: row.scamReason,
      dealSignal: row.dealSignal,
      channel: row.channel,
      windowClosed: replyWindow.status === "closed",
      unreplied: row.unreplied,
      draftReady: row.draftReady,
      nudgeDue: row.nudgeDue,
      read: row.scamReason ? null : read,
      missingFacts: row.draftMissingFacts,
      leftToYou: row.draftLeftToYou && isFeatureEnabled("leaveToMe"),
    }),
  };
}
