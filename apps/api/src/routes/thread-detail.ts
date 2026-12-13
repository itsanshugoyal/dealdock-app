import type { FastifyInstance } from "fastify";
import { buildDealRead, HIGH_INTENT_LABELS, isFeatureEnabled, type ClassificationLabel } from "@dealdock/core";
import { getThreadDetail, isSpeakingVoiceReady, listActiveExclusivities, listOffers, listVoiceRules, resolveDraftContext } from "@dealdock/db";
import { requireAuth } from "../auth";
import { toThreadDetail } from "../dto/thread";
import { isHumanAgentEnabled, isSpeechConfigured, speechProviderKind } from "../feature-flags";
import { isProfileStale, refreshParticipantProfileInBackground } from "../profile";

export async function threadDetailRoutes(app: FastifyInstance) {
  /** Conversation view: v1 fields plus sender, reply window, audio, draft context and close-out signal. */
  app.get("/threads/:id", { preHandler: requireAuth }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { orgId } = req.auth!;

    const detail = await getThreadDetail(orgId, id);
    if (!detail) return reply.code(404).send({ error: "not_found" });
    // Sender context is best-effort (F5): a stale card refreshes after this
    // response and shows on the next read, so it never stalls the conversation.
    if (isProfileStale(detail.participant.fetchedAt)) refreshParticipantProfileInBackground(orgId, id, req.log);
    // Docky's read (flag dealRead): money only, never for a likely scam.
    const read = isFeatureEnabled("dealRead") && detail.dealRead && !detail.scamReason && detail.topLabel && HIGH_INTENT_LABELS.includes(detail.topLabel) ? detail.dealRead : null;
    const [draftContext, voiceReady, exclusivities, offers, rules] = await Promise.all([
      detail.currentDraft ? resolveDraftContext(orgId, detail.currentDraft.generationContext) : null,
      // Voice notes are an Instagram message type; an email thread never offers one.
      detail.channel === "instagram" && isSpeechConfigured() ? isSpeakingVoiceReady(orgId, detail.igAccountId, speechProviderKind()) : false,
      // A brand conversation shows the exclusivities this creator agreed with other brands that are still running.
      detail.topLabel === "brand_deal" ? listActiveExclusivities(orgId, detail.igAccountId, detail.participantHandle) : [],
      read ? listOffers(orgId) : [],
      // The creator's rules in use: "never quote first" holds the read's price back.
      read ? listVoiceRules(orgId, detail.igAccountId, { statuses: ["active", "pinned"] }) : [],
    ]);
    return {
      ...toThreadDetail(detail, {
        now: new Date(),
        humanAgentEnabled: isHumanAgentEnabled(),
        canSendVoice: voiceReady,
        draftContext,
      }),
      exclusivities,
      ...(isFeatureEnabled("dealRead")
        ? {
            dealRead: read
              ? buildDealRead(read.extract, {
                  messageId: read.messageId,
                  modelVersion: read.modelVersion,
                  generatedAt: read.generatedAt,
                  label: (HIGH_INTENT_LABELS.includes(read.label as ClassificationLabel) ? read.label : detail.topLabel) as ClassificationLabel,
                  // This creator's active offers, in their order: the price comes from these, never the model.
                  offers: offers.filter((offer) => offer.active && (offer.igAccountId === null || offer.igAccountId === detail.igAccountId)),
                  exclusivities,
                  rules,
                  firstReply: detail.lastOutboundAt === null,
                })
              : null,
          }
        : {}),
    };
  });
}
