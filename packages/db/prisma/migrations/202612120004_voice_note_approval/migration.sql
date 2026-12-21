-- Voice-note approval: a sent voice note is the exact clip the approver
-- previewed, bound to its draft, voice revision and spoken text.

-- AlterTable
ALTER TABLE "AudioAsset" ADD COLUMN     "bindingKey" TEXT;

-- AlterTable
ALTER TABLE "SpeakingVoice" ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE UNIQUE INDEX "AudioAsset_bindingKey_key" ON "AudioAsset"("bindingKey");
