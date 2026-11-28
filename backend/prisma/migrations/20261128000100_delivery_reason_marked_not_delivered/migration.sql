-- B-012: an AMBIGUOUS reply that an admin resolved as not delivered must no longer read as "outcome unknown".
-- Postgres cannot use a newly added enum value in the transaction that adds it, so the backfill is a separate migration.
ALTER TYPE "app"."DeliveryReason" ADD VALUE IF NOT EXISTS 'marked_not_delivered';
