-- Leave to me, the Creators pages (a goal, who looks after a creator, the team's notes), the public link's new parts and shortlists for a brand.

ALTER TABLE "IgAccount" ADD COLUMN "leaveToMe" JSONB;
ALTER TABLE "IgAccount" ADD COLUMN "brandPage" JSONB;
ALTER TABLE "IgAccount" ADD COLUMN "monthlyGoalMinor" BIGINT;
ALTER TABLE "IgAccount" ADD COLUMN "lookedAfterBySeatId" TEXT;
ALTER TABLE "IgAccount" ADD COLUMN "coverSeatId" TEXT;
ALTER TABLE "IgAccount" ADD COLUMN "coverFrom" TEXT;
ALTER TABLE "IgAccount" ADD COLUMN "coverTo" TEXT;

ALTER TABLE "IgAccount" ADD CONSTRAINT "IgAccount_lookedAfterBySeatId_fkey" FOREIGN KEY ("lookedAfterBySeatId") REFERENCES "Seat"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "IgAccount" ADD CONSTRAINT "IgAccount_coverSeatId_fkey" FOREIGN KEY ("coverSeatId") REFERENCES "Seat"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "CreatorNote" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "igAccountId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "createdBySeatId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CreatorNote_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CreatorNote_orgId_idempotencyKey_key" ON "CreatorNote"("orgId", "idempotencyKey");
CREATE INDEX "CreatorNote_orgId_igAccountId_createdAt_idx" ON "CreatorNote"("orgId", "igAccountId", "createdAt");
ALTER TABLE "CreatorNote" ADD CONSTRAINT "CreatorNote_igAccountId_fkey" FOREIGN KEY ("igAccountId") REFERENCES "IgAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CreatorNote" ADD CONSTRAINT "CreatorNote_createdBySeatId_fkey" FOREIGN KEY ("createdBySeatId") REFERENCES "Seat"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "Shortlist" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "brandName" TEXT NOT NULL,
    "note" TEXT,
    "creators" JSONB NOT NULL,
    "showPrices" BOOLEAN NOT NULL DEFAULT true,
    "showNumbers" BOOLEAN NOT NULL DEFAULT false,
    "threadId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdBySeatId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Shortlist_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Shortlist_token_key" ON "Shortlist"("token");
CREATE INDEX "Shortlist_orgId_createdAt_idx" ON "Shortlist"("orgId", "createdAt");
ALTER TABLE "Shortlist" ADD CONSTRAINT "Shortlist_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Shortlist" ADD CONSTRAINT "Shortlist_createdBySeatId_fkey" FOREIGN KEY ("createdBySeatId") REFERENCES "Seat"("id") ON DELETE SET NULL ON UPDATE CASCADE;
