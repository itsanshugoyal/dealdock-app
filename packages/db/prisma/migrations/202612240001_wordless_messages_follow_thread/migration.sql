-- A reel, photo or untranscribed voice note in a money conversation used to wait in Check, which took the whole
-- conversation out of the inbox. The worker now files it with its conversation; this does the same for the ones waiting.
UPDATE "Classification" c
SET "label" = t."topLabel", "confidence" = 1, "routedTo" = 'inbox', "rationale" = 'Part of a conversation you already have.'
FROM "Message" m
JOIN "Thread" t ON t."id" = m."threadId"
WHERE c."messageId" = m."id"
  AND c."modelVersion" = 'content-flag'
  AND c."routedTo" = 'review_queue'
  AND c."reviewOutcome" IS NULL
  AND t."topLabel" IN ('brand_deal', 'coaching_lead', 'course_inquiry', 'other_commerce');

UPDATE "Thread" t
SET "hasPendingReview" = false
WHERE t."hasPendingReview"
  AND NOT EXISTS (
    SELECT 1 FROM "Classification" c
    JOIN "Message" m ON m."id" = c."messageId"
    WHERE m."threadId" = t."id" AND c."routedTo" = 'review_queue' AND c."reviewOutcome" IS NULL
  );
