-- Copy invoice link: a private page for one invoice. Null means there is no link, or it was turned off.

ALTER TABLE "Invoice" ADD COLUMN "linkToken" TEXT;
CREATE UNIQUE INDEX "Invoice_linkToken_key" ON "Invoice"("linkToken");
