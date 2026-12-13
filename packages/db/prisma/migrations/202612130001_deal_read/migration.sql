-- Redesign v2, phase 2: Docky's read of a money message (flag dealRead).
-- Only what the message said is stored (core DealReadExtractSchema); the price
-- and exclusivity checks are computed when a conversation is served.

-- AlterTable
ALTER TABLE "Classification" ADD COLUMN     "dealRead" JSONB;
