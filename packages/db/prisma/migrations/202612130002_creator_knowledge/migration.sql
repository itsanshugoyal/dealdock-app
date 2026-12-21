-- About you (flag creatorKnowledge): what drafts know about a creator, per creator account.
ALTER TABLE "IgAccount" ADD COLUMN "knowledge" JSONB;
ALTER TABLE "IgAccount" ADD COLUMN "knowledgeUpdatedAt" TIMESTAMP(3);
