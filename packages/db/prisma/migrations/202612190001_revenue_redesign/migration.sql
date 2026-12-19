-- Revenue redesign: invoice drafts (no number until issued), when an invoice went out, and how often it was chased.

ALTER TYPE "InvoiceStatus" ADD VALUE 'draft' BEFORE 'issued';

CREATE TYPE "ReminderVia" AS ENUM ('sent', 'copied');

-- A draft has no number; the unique (orgId, number) index allows many nulls.
ALTER TABLE "Invoice" ALTER COLUMN "number" DROP NOT NULL;
ALTER TABLE "Invoice" ADD COLUMN "sentAt" TIMESTAMP(3);
ALTER TABLE "Invoice" ADD COLUMN "remindCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Invoice" ADD COLUMN "lastRemindedVia" "ReminderVia";

-- Every invoice issued before this change went out when it was issued.
UPDATE "Invoice" SET "sentAt" = "issuedAt";
-- A reminder marked before this change counts once.
UPDATE "Invoice" SET "remindCount" = 1, "lastRemindedVia" = 'sent' WHERE "lastRemindedAt" IS NOT NULL;
