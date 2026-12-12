-- Durable speaking-voice deletion: a vendor voice id is kept until the
-- vendor confirms the deletion.

-- CreateTable
CREATE TABLE "VendorVoiceDeletion" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "externalVoiceId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VendorVoiceDeletion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VendorVoiceDeletion_provider_externalVoiceId_key" ON "VendorVoiceDeletion"("provider", "externalVoiceId");

-- CreateIndex
CREATE INDEX "VendorVoiceDeletion_deletedAt_createdAt_idx" ON "VendorVoiceDeletion"("deletedAt", "createdAt");

-- Revoked voices kept their vendor id until a retried revocation deleted it: hand those to the deletion queue.
INSERT INTO "VendorVoiceDeletion" ("id", "orgId", "provider", "externalVoiceId", "reason", "updatedAt")
SELECT 'vvd_' || "id", "orgId", "provider", "externalVoiceId", 'revoked', CURRENT_TIMESTAMP
FROM "SpeakingVoice"
WHERE "status" = 'revoked' AND "externalVoiceId" IS NOT NULL
ON CONFLICT ("provider", "externalVoiceId") DO NOTHING;

UPDATE "SpeakingVoice" SET "externalVoiceId" = NULL, "lastError" = NULL
WHERE "status" = 'revoked' AND "externalVoiceId" IS NOT NULL;
