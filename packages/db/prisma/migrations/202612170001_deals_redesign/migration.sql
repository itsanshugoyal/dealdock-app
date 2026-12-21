-- Deals redesign (flag dealsWorkspace): part payments on an invoice, private void and cancel reasons,
-- a "reminded" mark on invoices, and dated notes in a deal's History.

-- An invoice can hold several payments, so a ledger entry no longer owns its invoice alone.
DROP INDEX "LedgerEntry_invoiceId_key";
CREATE INDEX "LedgerEntry_invoiceId_idx" ON "LedgerEntry"("invoiceId");

CREATE TABLE "InvoicePayment" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "receivedMinor" BIGINT NOT NULL,
    "tdsMinor" BIGINT,
    "revenueMinor" BIGINT NOT NULL,
    "ledgerEntryId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "createdBySeatId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvoicePayment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InvoicePayment_ledgerEntryId_key" ON "InvoicePayment"("ledgerEntryId");
CREATE UNIQUE INDEX "InvoicePayment_orgId_idempotencyKey_key" ON "InvoicePayment"("orgId", "idempotencyKey");
CREATE INDEX "InvoicePayment_invoiceId_idx" ON "InvoicePayment"("invoiceId");

ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_ledgerEntryId_fkey" FOREIGN KEY ("ledgerEntryId") REFERENCES "LedgerEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_receivedMinor_safe" CHECK ("receivedMinor" >= 0 AND "receivedMinor" <= 9007199254740991);
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_tdsMinor_safe" CHECK ("tdsMinor" IS NULL OR ("tdsMinor" >= 0 AND "tdsMinor" <= 9007199254740991));
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_revenueMinor_positive" CHECK ("revenueMinor" > 0 AND "revenueMinor" <= 9007199254740991);

-- Every invoice paid before this change has exactly one payment: its ledger entry.
INSERT INTO "InvoicePayment" ("id", "orgId", "invoiceId", "dealId", "paidAt", "receivedMinor", "tdsMinor", "revenueMinor", "ledgerEntryId", "idempotencyKey", "createdBySeatId", "createdAt")
SELECT 'ip_' || l."id", i."orgId", i."id", i."dealId", COALESCE(i."paidAt", l."closedAt"), COALESCE(i."receivedMinor", 0), i."tdsMinor", l."amountMinor", l."id", l."idempotencyKey", l."createdBySeatId", l."createdAt"
FROM "Invoice" i
JOIN "LedgerEntry" l ON l."invoiceId" = i."id" AND l."deletedAt" IS NULL
WHERE i."status" = 'paid';

-- Private reasons, and the "reminded" mark.
ALTER TABLE "Invoice" ADD COLUMN "voidReason" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "lastRemindedAt" TIMESTAMP(3);
ALTER TABLE "Deal" ADD COLUMN "cancelReason" TEXT;
ALTER TABLE "Deal" ADD COLUMN "cancelledAt" TIMESTAMP(3);

-- Dated notes in a deal's History.
CREATE TABLE "DealNote" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "createdBySeatId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "DealNote_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DealNote_orgId_idempotencyKey_key" ON "DealNote"("orgId", "idempotencyKey");
CREATE INDEX "DealNote_orgId_dealId_createdAt_idx" ON "DealNote"("orgId", "dealId", "createdAt");

ALTER TABLE "DealNote" ADD CONSTRAINT "DealNote_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DealNote" ADD CONSTRAINT "DealNote_body_length" CHECK (char_length("body") BETWEEN 1 AND 2000);
