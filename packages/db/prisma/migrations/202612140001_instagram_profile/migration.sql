-- Instagram profile sync (flag instagramProfileSync): the creator account's own profile and recent engagement, read with its token by the API.
ALTER TABLE "IgAccount" ADD COLUMN "instagramProfile" JSONB;
ALTER TABLE "IgAccount" ADD COLUMN "instagramProfileFetchedAt" TIMESTAMP(3);
-- The creator chose to show Instagram's numbers (followers, engagement) on their public rate card.
ALTER TABLE "IgAccount" ADD COLUMN "rateCardStats" BOOLEAN NOT NULL DEFAULT false;
