-- Instagram API with Unified Login (the only setup Meta offers to apps created since late October 2026).
-- 1. Accounts shared through a business portfolio are professional, but Graph does not say Business vs Creator.
--    The new value is only used by application code (never in this transaction), so ADD VALUE is safe here.
ALTER TYPE "app"."AccountType" ADD VALUE IF NOT EXISTS 'professional';
-- 2. The client's business portfolio ID, needed for Meta's Business Integration System User token management API.
ALTER TABLE "app"."instagram_accounts" ADD COLUMN IF NOT EXISTS "meta_client_business_id" TEXT;
