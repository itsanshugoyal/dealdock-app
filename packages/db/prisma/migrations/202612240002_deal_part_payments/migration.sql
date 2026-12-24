-- A deal's fee can arrive in parts without an invoice (an advance, then the balance): each payment keeps the TDS held on it.
-- Null on entries made before this, whose TDS is on the deal or the invoice.

ALTER TABLE "LedgerEntry" ADD COLUMN "tdsMinor" BIGINT;
