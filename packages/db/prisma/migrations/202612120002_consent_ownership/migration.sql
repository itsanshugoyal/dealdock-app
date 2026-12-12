-- Consent ownership: the person a creator account belongs to grants its
-- writing- and speaking-voice consent, never an organization role alone.

-- AlterTable
ALTER TABLE "IgAccount" ADD COLUMN     "consentSeatId" TEXT;

-- AlterTable
ALTER TABLE "VoiceProfile" ADD COLUMN     "consentSeatId" TEXT;

-- AddForeignKey
ALTER TABLE "IgAccount" ADD CONSTRAINT "IgAccount_consentSeatId_fkey" FOREIGN KEY ("consentSeatId") REFERENCES "Seat"("id") ON DELETE SET NULL ON UPDATE CASCADE;
