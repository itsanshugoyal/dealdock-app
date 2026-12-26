-- Where an estimate came from (core EstimateSource): their budget, the creator's prices, past deals, usual range, or the market guide.
-- Null on estimates saved before this; the worker works those out again (refreshUnsourcedEstimates).

ALTER TABLE "Classification" ADD COLUMN "valueSource" TEXT;
ALTER TABLE "Thread" ADD COLUMN "estValueSource" TEXT;
