-- B-012 backfill. FAILED + outcome_unknown was written only by PrivateRepliesService.resolveNotSent (every other
-- writer of outcome_unknown sets state AMBIGUOUS), so these rows are exactly the admin-resolved ones.
UPDATE "app"."comment_events" SET "reason" = 'marked_not_delivered' WHERE "state" = 'FAILED' AND "reason" = 'outcome_unknown';
