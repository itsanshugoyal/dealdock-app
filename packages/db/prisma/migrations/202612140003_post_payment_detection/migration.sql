-- Post detection (flag postDetection): recent posts matched to deliverables, and when each account was last read.
CREATE TYPE "PostSuggestionStatus" AS ENUM ('suggested', 'confirmed', 'dismissed');

ALTER TABLE "IgAccount" ADD COLUMN "postsScannedAt" TIMESTAMP(3);

CREATE TABLE "PostSuggestion" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "igAccountId" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "permalink" TEXT NOT NULL,
    "caption" TEXT,
    "postedAt" TIMESTAMP(3),
    "mediaType" TEXT,
    "dealId" TEXT NOT NULL,
    "deliverableId" TEXT NOT NULL,
    "reasons" JSONB NOT NULL,
    "checks" JSONB NOT NULL,
    "status" "PostSuggestionStatus" NOT NULL DEFAULT 'suggested',
    "decidedAt" TIMESTAMP(3),
    "decidedBySeatId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PostSuggestion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PostSuggestion_orgId_mediaId_key" ON "PostSuggestion"("orgId", "mediaId");
CREATE INDEX "PostSuggestion_orgId_status_idx" ON "PostSuggestion"("orgId", "status");

ALTER TABLE "PostSuggestion" ADD CONSTRAINT "PostSuggestion_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PostSuggestion" ADD CONSTRAINT "PostSuggestion_igAccountId_fkey" FOREIGN KEY ("igAccountId") REFERENCES "IgAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PostSuggestion" ADD CONSTRAINT "PostSuggestion_decidedBySeatId_fkey" FOREIGN KEY ("decidedBySeatId") REFERENCES "Seat"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Payment detection (flag paymentDetection): the creator said a message isn't a payment.
ALTER TABLE "Message" ADD COLUMN "paymentHintDismissedAt" TIMESTAMP(3);
