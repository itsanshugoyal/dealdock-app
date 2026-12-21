-- Brand review (flag brandReview): private approval links for a deal's deliverables.
CREATE TYPE "ReviewStatus" AS ENUM ('open', 'approved', 'changes', 'revoked');

CREATE TABLE "DeliverableReview" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "deliverableId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "draftUrl" TEXT NOT NULL,
    "note" TEXT,
    "round" INTEGER NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'open',
    "decisionNote" TEXT,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdBySeatId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliverableReview_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DeliverableReview_token_key" ON "DeliverableReview"("token");
CREATE INDEX "DeliverableReview_orgId_dealId_idx" ON "DeliverableReview"("orgId", "dealId");

ALTER TABLE "DeliverableReview" ADD CONSTRAINT "DeliverableReview_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DeliverableReview" ADD CONSTRAINT "DeliverableReview_createdBySeatId_fkey" FOREIGN KEY ("createdBySeatId") REFERENCES "Seat"("id") ON DELETE SET NULL ON UPDATE CASCADE;
