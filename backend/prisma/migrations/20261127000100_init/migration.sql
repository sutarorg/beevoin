-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "app";

-- CreateEnum
CREATE TYPE "app"."Role" AS ENUM ('admin');

-- CreateEnum
CREATE TYPE "app"."CustomerStatus" AS ENUM ('active', 'suspended', 'deletion_scheduled');

-- CreateEnum
CREATE TYPE "app"."PlanId" AS ENUM ('starter', 'growth', 'pro');

-- CreateEnum
CREATE TYPE "app"."BillingInterval" AS ENUM ('monthly', 'annual');

-- CreateEnum
CREATE TYPE "app"."SubscriptionStatus" AS ENUM ('pending', 'active', 'on_hold', 'cancelled', 'failed', 'expired');

-- CreateEnum
CREATE TYPE "app"."PaymentStatus" AS ENUM ('succeeded', 'failed', 'processing', 'cancelled');

-- CreateEnum
CREATE TYPE "app"."DisputeStatus" AS ENUM ('opened', 'challenged', 'accepted', 'cancelled', 'expired', 'won', 'lost');

-- CreateEnum
CREATE TYPE "app"."CheckoutStatus" AS ENUM ('pending', 'succeeded', 'failed', 'expired', 'cancelled');

-- CreateEnum
CREATE TYPE "app"."CheckoutPurpose" AS ENUM ('new_subscription', 'plan_change');

-- CreateEnum
CREATE TYPE "app"."ConnectionStatus" AS ENUM ('connected', 'needs_reconnect', 'disconnected');

-- CreateEnum
CREATE TYPE "app"."PermissionStatus" AS ENUM ('granted', 'missing', 'expired');

-- CreateEnum
CREATE TYPE "app"."AccountType" AS ENUM ('business', 'creator', 'personal', 'unknown');

-- CreateEnum
CREATE TYPE "app"."MediaType" AS ENUM ('image', 'carousel', 'video', 'reel');

-- CreateEnum
CREATE TYPE "app"."AutomationStatus" AS ENUM ('draft', 'active', 'paused');

-- CreateEnum
CREATE TYPE "app"."TriggerType" AS ENUM ('any_comment', 'keyword');

-- CreateEnum
CREATE TYPE "app"."ReplyState" AS ENUM ('RECEIVED', 'IGNORED', 'NOT_MATCHED', 'INELIGIBLE', 'RESERVED', 'SENDING', 'SENT', 'FAILED', 'AMBIGUOUS');

-- CreateEnum
CREATE TYPE "app"."DeliveryReason" AS ENUM ('keyword_not_matched', 'own_comment', 'already_replied', 'reply_window_expired', 'reply_allowance_reached', 'automation_paused', 'permission_missing', 'recipient_unavailable', 'instagram_error', 'rate_limited', 'subscription_inactive', 'reels_not_supported', 'account_over_allowance', 'no_automation', 'unsupported_event', 'outcome_unknown');

-- CreateEnum
CREATE TYPE "app"."MetaClassification" AS ENUM ('ok', 'rate_limited', 'permission_error', 'token_expired', 'window_expired', 'recipient_unavailable', 'invalid_request', 'platform_error', 'not_attempted', 'timeout');

-- CreateEnum
CREATE TYPE "app"."ExportStatus" AS ENUM ('queued', 'processing', 'ready', 'failed', 'expired');

-- CreateEnum
CREATE TYPE "app"."SupportCategory" AS ENUM ('connection', 'automation', 'delivery', 'billing', 'account', 'other');

-- CreateEnum
CREATE TYPE "app"."ContactTopic" AS ENUM ('sales', 'billing', 'account', 'privacy', 'partnership', 'other');

-- CreateEnum
CREATE TYPE "app"."TestimonialState" AS ENUM ('pending_review', 'evidence_required', 'consent_required', 'approved', 'rejected', 'published', 'unpublished');

-- CreateEnum
CREATE TYPE "app"."TestimonialSource" AS ENUM ('customer_form', 'admin_recorded');

-- CreateEnum
CREATE TYPE "app"."EvidenceKind" AS ENUM ('customer_account', 'screenshot', 'document', 'email', 'note');

-- CreateEnum
CREATE TYPE "app"."PortraitRights" AS ENUM ('none', 'granted', 'withdrawn');

-- CreateEnum
CREATE TYPE "app"."AuditActorType" AS ENUM ('admin', 'system', 'customer');

-- CreateEnum
CREATE TYPE "app"."AuditResult" AS ENUM ('success', 'failure', 'denied');

-- CreateTable
CREATE TABLE "app"."profiles" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "status" "app"."CustomerStatus" NOT NULL DEFAULT 'active',
    "suspended_at" TIMESTAMPTZ(3),
    "suspension_reason" TEXT,
    "signup_plan_intent" "app"."PlanId",
    "signup_interval_intent" "app"."BillingInterval",
    "terms_accepted_at" TIMESTAMPTZ(3),
    "last_active_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."role_assignments" (
    "user_id" UUID NOT NULL,
    "role" "app"."Role" NOT NULL,
    "granted_by" TEXT,
    "granted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_assignments_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "app"."billing_customers" (
    "user_id" UUID NOT NULL,
    "provider_customer_id" TEXT NOT NULL,
    "billing_email" TEXT,
    "country" TEXT,
    "payment_method" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_customers_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "app"."subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "provider_subscription_id" TEXT NOT NULL,
    "plan" "app"."PlanId" NOT NULL,
    "interval" "app"."BillingInterval" NOT NULL,
    "status" "app"."SubscriptionStatus" NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "current_period_start" TIMESTAMPTZ(3),
    "current_period_end" TIMESTAMPTZ(3),
    "renews_at" TIMESTAMPTZ(3),
    "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
    "cancelled_at" TIMESTAMPTZ(3),
    "scheduled_plan" "app"."PlanId",
    "scheduled_interval" "app"."BillingInterval",
    "scheduled_effective_at" TIMESTAMPTZ(3),
    "last_payment_status" TEXT NOT NULL DEFAULT 'none',
    "usage_anchor" TIMESTAMPTZ(3) NOT NULL,
    "provider_updated_at" TIMESTAMPTZ(3) NOT NULL,
    "last_synced_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."checkout_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "purpose" "app"."CheckoutPurpose" NOT NULL DEFAULT 'new_subscription',
    "plan" "app"."PlanId" NOT NULL,
    "interval" "app"."BillingInterval" NOT NULL,
    "status" "app"."CheckoutStatus" NOT NULL DEFAULT 'pending',
    "provider_session_id" TEXT,
    "checkout_url" TEXT,
    "provider_subscription_id" TEXT,
    "request_key" TEXT,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "checkout_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID,
    "subscription_id" UUID,
    "provider_payment_id" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "tax_amount" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "app"."PaymentStatus" NOT NULL,
    "failure_reason" TEXT,
    "plan" "app"."PlanId",
    "interval" "app"."BillingInterval",
    "description" TEXT NOT NULL,
    "invoice_available" BOOLEAN NOT NULL DEFAULT false,
    "provider_created_at" TIMESTAMPTZ(3) NOT NULL,
    "provider_updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."disputes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "payment_id" UUID NOT NULL,
    "provider_dispute_id" TEXT NOT NULL,
    "status" "app"."DisputeStatus" NOT NULL,
    "reason" TEXT,
    "opened_at" TIMESTAMPTZ(3) NOT NULL,
    "provider_updated_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "disputes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."dodo_webhook_events" (
    "webhook_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(3),
    "result" TEXT NOT NULL DEFAULT 'received',
    "error_code" TEXT,
    "body_sha256" TEXT NOT NULL,

    CONSTRAINT "dodo_webhook_events_pkey" PRIMARY KEY ("webhook_id")
);

-- CreateTable
CREATE TABLE "app"."instagram_accounts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "ig_account_id" TEXT NOT NULL,
    "ig_app_scoped_id" TEXT,
    "username" TEXT NOT NULL,
    "display_name" TEXT,
    "profile_picture_url" TEXT,
    "account_type" "app"."AccountType" NOT NULL DEFAULT 'unknown',
    "connection_status" "app"."ConnectionStatus" NOT NULL DEFAULT 'connected',
    "permission_status" "app"."PermissionStatus" NOT NULL DEFAULT 'granted',
    "granted_scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "missing_permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "token_ciphertext" TEXT,
    "token_key_version" INTEGER NOT NULL DEFAULT 1,
    "token_expires_at" TIMESTAMPTZ(3),
    "token_refreshed_at" TIMESTAMPTZ(3),
    "webhook_subscribed" BOOLEAN NOT NULL DEFAULT false,
    "reels_capability" BOOLEAN NOT NULL DEFAULT false,
    "connected_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_synced_at" TIMESTAMPTZ(3),
    "media_synced_at" TIMESTAMPTZ(3),
    "disconnected_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "instagram_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."oauth_states" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "state_hash" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "reconnect_account_id" UUID,
    "return_to" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "consumed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."instagram_media" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "ig_media_id" TEXT NOT NULL,
    "type" "app"."MediaType" NOT NULL,
    "media_product_type" TEXT,
    "caption" TEXT,
    "thumbnail_url" TEXT,
    "permalink" TEXT,
    "posted_at" TIMESTAMPTZ(3) NOT NULL,
    "comments_enabled" BOOLEAN NOT NULL DEFAULT true,
    "available" BOOLEAN NOT NULL DEFAULT true,
    "synced_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "instagram_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."automations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "ig_media_id" TEXT NOT NULL,
    "media_type" "app"."MediaType" NOT NULL,
    "media_caption" TEXT,
    "media_thumbnail" TEXT,
    "media_permalink" TEXT,
    "media_posted_at" TIMESTAMPTZ(3),
    "name" TEXT NOT NULL,
    "status" "app"."AutomationStatus" NOT NULL DEFAULT 'draft',
    "trigger_type" "app"."TriggerType" NOT NULL,
    "keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "reply_text" TEXT NOT NULL,
    "reply_links" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "version" INTEGER NOT NULL DEFAULT 1,
    "published_at" TIMESTAMPTZ(3),
    "paused_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "automations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."automation_requests" (
    "user_id" UUID NOT NULL,
    "request_key" UUID NOT NULL,
    "automation_id" UUID NOT NULL,
    "outcome" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "automation_requests_pkey" PRIMARY KEY ("user_id","request_key")
);

-- CreateTable
CREATE TABLE "app"."meta_webhook_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "body_sha256" TEXT NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "change_count" INTEGER NOT NULL,
    "processed_count" INTEGER NOT NULL DEFAULT 0,
    "correlation_id" TEXT NOT NULL,

    CONSTRAINT "meta_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."comment_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ig_account_id" TEXT NOT NULL,
    "comment_id" TEXT NOT NULL,
    "account_id" UUID,
    "user_id" UUID,
    "automation_id" UUID,
    "ig_media_id" TEXT,
    "media_product_type" TEXT,
    "commenter_ig_id" TEXT,
    "commenter_username" TEXT,
    "text_excerpt" TEXT,
    "pending_text" TEXT,
    "matched_keyword" TEXT,
    "state" "app"."ReplyState" NOT NULL DEFAULT 'RECEIVED',
    "reason" "app"."DeliveryReason",
    "webhook_event_id" UUID,
    "correlation_id" TEXT NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comment_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."reply_attempts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "comment_event_id" UUID NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "state" "app"."ReplyState" NOT NULL,
    "usage_period_id" UUID,
    "reservation_held" BOOLEAN NOT NULL DEFAULT false,
    "classification" "app"."MetaClassification" NOT NULL DEFAULT 'not_attempted',
    "http_status" INTEGER,
    "error_code" INTEGER,
    "error_subcode" INTEGER,
    "error_type" TEXT,
    "error_message" TEXT,
    "fbtrace_id" TEXT,
    "message_id" TEXT,
    "reply_bytes" INTEGER,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),
    "duration_ms" INTEGER,
    "reconciled_at" TIMESTAMPTZ(3),
    "reconciled_by" TEXT,

    CONSTRAINT "reply_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."usage_periods" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "period_start" TIMESTAMPTZ(3) NOT NULL,
    "period_end" TIMESTAMPTZ(3) NOT NULL,
    "reply_limit" INTEGER NOT NULL,
    "reserved" INTEGER NOT NULL DEFAULT 0,
    "confirmed" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usage_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."support_tickets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reference" TEXT NOT NULL,
    "user_id" UUID,
    "name" TEXT,
    "email" TEXT NOT NULL,
    "category" "app"."SupportCategory" NOT NULL,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "instagram_account_id" UUID,
    "instagram_username" TEXT,
    "priority" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'open',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."contact_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reference" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "topic" "app"."ContactTopic" NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."data_exports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "status" "app"."ExportStatus" NOT NULL DEFAULT 'processing',
    "storage_path" TEXT,
    "size_bytes" INTEGER,
    "failure_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(3),
    "expires_at" TIMESTAMPTZ(3),

    CONSTRAINT "data_exports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."consents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "given_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawn_at" TIMESTAMPTZ(3),
    "subject_id" UUID,

    CONSTRAINT "consents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."testimonials" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "state" "app"."TestimonialState" NOT NULL,
    "source" "app"."TestimonialSource" NOT NULL,
    "text" TEXT NOT NULL,
    "public_name" TEXT NOT NULL,
    "public_role" TEXT,
    "material_declared" BOOLEAN NOT NULL DEFAULT false,
    "material_received" BOOLEAN NOT NULL DEFAULT false,
    "material_details" TEXT,
    "portrait_path" TEXT,
    "portrait_rights" "app"."PortraitRights" NOT NULL DEFAULT 'none',
    "portrait_rights_at" TIMESTAMPTZ(3),
    "consent_version" TEXT,
    "consent_given_at" TIMESTAMPTZ(3),
    "consent_withdrawn_at" TIMESTAMPTZ(3),
    "consent_content_hash" TEXT,
    "reviewer" TEXT,
    "reviewed_at" TIMESTAMPTZ(3),
    "review_notes" TEXT,
    "customer_note" TEXT,
    "published_at" TIMESTAMPTZ(3),
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "testimonials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."testimonial_evidence" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "testimonial_id" UUID NOT NULL,
    "kind" "app"."EvidenceKind" NOT NULL,
    "description" TEXT NOT NULL,
    "added_by" TEXT NOT NULL,
    "file_path" TEXT,
    "file_name" TEXT,
    "added_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "testimonial_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."testimonial_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "testimonial_id" UUID NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "note" TEXT,

    CONSTRAINT "testimonial_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_type" "app"."AuditActorType" NOT NULL,
    "actor_id" TEXT,
    "actor_email" TEXT,
    "actor_name" TEXT,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "target_label" TEXT,
    "subject_user_id" UUID,
    "result" "app"."AuditResult" NOT NULL,
    "reason" TEXT,
    "correlation_id" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "changes" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."idempotency_keys" (
    "scope" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("scope","actor_id","key")
);

-- CreateTable
CREATE TABLE "app"."rate_limits" (
    "bucket" TEXT NOT NULL,
    "window_start" TIMESTAMPTZ(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("bucket","window_start")
);

-- CreateTable
CREATE TABLE "app"."integration_records" (
    "key" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "reference" TEXT,
    "summary" TEXT NOT NULL,
    "recorded_by" TEXT NOT NULL,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "integration_records_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "app"."email_log" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "dedupe_key" TEXT NOT NULL,
    "user_id" UUID,
    "template" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "provider_message_id" TEXT,
    "error_code" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "profiles_created_at_idx" ON "app"."profiles"("created_at");

-- CreateIndex
CREATE INDEX "profiles_email_idx" ON "app"."profiles"("email");

-- CreateIndex
CREATE UNIQUE INDEX "billing_customers_provider_customer_id_key" ON "app"."billing_customers"("provider_customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_provider_subscription_id_key" ON "app"."subscriptions"("provider_subscription_id");

-- CreateIndex
CREATE INDEX "subscriptions_user_id_created_at_idx" ON "app"."subscriptions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "subscriptions_status_idx" ON "app"."subscriptions"("status");

-- CreateIndex
CREATE UNIQUE INDEX "checkout_sessions_provider_session_id_key" ON "app"."checkout_sessions"("provider_session_id");

-- CreateIndex
CREATE INDEX "checkout_sessions_user_id_created_at_idx" ON "app"."checkout_sessions"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payments_provider_payment_id_key" ON "app"."payments"("provider_payment_id");

-- CreateIndex
CREATE INDEX "payments_user_id_provider_created_at_idx" ON "app"."payments"("user_id", "provider_created_at");

-- CreateIndex
CREATE INDEX "payments_status_provider_created_at_idx" ON "app"."payments"("status", "provider_created_at");

-- CreateIndex
CREATE UNIQUE INDEX "disputes_provider_dispute_id_key" ON "app"."disputes"("provider_dispute_id");

-- CreateIndex
CREATE INDEX "disputes_status_idx" ON "app"."disputes"("status");

-- CreateIndex
CREATE INDEX "dodo_webhook_events_received_at_idx" ON "app"."dodo_webhook_events"("received_at");

-- CreateIndex
CREATE INDEX "instagram_accounts_ig_account_id_idx" ON "app"."instagram_accounts"("ig_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "instagram_accounts_user_id_ig_account_id_key" ON "app"."instagram_accounts"("user_id", "ig_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_states_state_hash_key" ON "app"."oauth_states"("state_hash");

-- CreateIndex
CREATE INDEX "oauth_states_user_id_created_at_idx" ON "app"."oauth_states"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "instagram_media_account_id_posted_at_idx" ON "app"."instagram_media"("account_id", "posted_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "instagram_media_account_id_ig_media_id_key" ON "app"."instagram_media"("account_id", "ig_media_id");

-- CreateIndex
CREATE INDEX "automations_user_id_updated_at_idx" ON "app"."automations"("user_id", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "automations_account_id_ig_media_id_status_idx" ON "app"."automations"("account_id", "ig_media_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "meta_webhook_events_body_sha256_key" ON "app"."meta_webhook_events"("body_sha256");

-- CreateIndex
CREATE INDEX "meta_webhook_events_received_at_idx" ON "app"."meta_webhook_events"("received_at");

-- CreateIndex
CREATE INDEX "comment_events_automation_id_received_at_idx" ON "app"."comment_events"("automation_id", "received_at" DESC);

-- CreateIndex
CREATE INDEX "comment_events_user_id_received_at_idx" ON "app"."comment_events"("user_id", "received_at" DESC);

-- CreateIndex
CREATE INDEX "comment_events_state_received_at_idx" ON "app"."comment_events"("state", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "comment_events_ig_account_id_comment_id_key" ON "app"."comment_events"("ig_account_id", "comment_id");

-- CreateIndex
CREATE INDEX "reply_attempts_state_started_at_idx" ON "app"."reply_attempts"("state", "started_at");

-- CreateIndex
CREATE UNIQUE INDEX "reply_attempts_comment_event_id_attempt_key" ON "app"."reply_attempts"("comment_event_id", "attempt");

-- CreateIndex
CREATE UNIQUE INDEX "usage_periods_user_id_period_start_key" ON "app"."usage_periods"("user_id", "period_start");

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_reference_key" ON "app"."support_tickets"("reference");

-- CreateIndex
CREATE INDEX "support_tickets_created_at_idx" ON "app"."support_tickets"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "contact_messages_reference_key" ON "app"."contact_messages"("reference");

-- CreateIndex
CREATE INDEX "contact_messages_created_at_idx" ON "app"."contact_messages"("created_at");

-- CreateIndex
CREATE INDEX "data_exports_user_id_created_at_idx" ON "app"."data_exports"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "consents_user_id_kind_idx" ON "app"."consents"("user_id", "kind");

-- CreateIndex
CREATE INDEX "testimonials_state_updated_at_idx" ON "app"."testimonials"("state", "updated_at");

-- CreateIndex
CREATE INDEX "testimonial_events_testimonial_id_at_idx" ON "app"."testimonial_events"("testimonial_id", "at");

-- CreateIndex
CREATE INDEX "audit_logs_occurred_at_idx" ON "app"."audit_logs"("occurred_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_target_type_target_id_idx" ON "app"."audit_logs"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "audit_logs_subject_user_id_occurred_at_idx" ON "app"."audit_logs"("subject_user_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_correlation_id_idx" ON "app"."audit_logs"("correlation_id");

-- CreateIndex
CREATE INDEX "rate_limits_window_start_idx" ON "app"."rate_limits"("window_start");

-- CreateIndex
CREATE UNIQUE INDEX "email_log_dedupe_key_key" ON "app"."email_log"("dedupe_key");

-- CreateIndex
CREATE INDEX "email_log_user_id_created_at_idx" ON "app"."email_log"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "app"."role_assignments" ADD CONSTRAINT "role_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."billing_customers" ADD CONSTRAINT "billing_customers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."subscriptions" ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."checkout_sessions" ADD CONSTRAINT "checkout_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."payments" ADD CONSTRAINT "payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."payments" ADD CONSTRAINT "payments_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "app"."subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."disputes" ADD CONSTRAINT "disputes_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "app"."payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."instagram_accounts" ADD CONSTRAINT "instagram_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."oauth_states" ADD CONSTRAINT "oauth_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."instagram_media" ADD CONSTRAINT "instagram_media_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "app"."instagram_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."automations" ADD CONSTRAINT "automations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."automations" ADD CONSTRAINT "automations_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "app"."instagram_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."automation_requests" ADD CONSTRAINT "automation_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."comment_events" ADD CONSTRAINT "comment_events_automation_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "app"."automations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."reply_attempts" ADD CONSTRAINT "reply_attempts_comment_event_id_fkey" FOREIGN KEY ("comment_event_id") REFERENCES "app"."comment_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."reply_attempts" ADD CONSTRAINT "reply_attempts_usage_period_id_fkey" FOREIGN KEY ("usage_period_id") REFERENCES "app"."usage_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."usage_periods" ADD CONSTRAINT "usage_periods_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."support_tickets" ADD CONSTRAINT "support_tickets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."data_exports" ADD CONSTRAINT "data_exports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."testimonials" ADD CONSTRAINT "testimonials_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app"."profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."testimonial_evidence" ADD CONSTRAINT "testimonial_evidence_testimonial_id_fkey" FOREIGN KEY ("testimonial_id") REFERENCES "app"."testimonials"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."testimonial_events" ADD CONSTRAINT "testimonial_events_testimonial_id_fkey" FOREIGN KEY ("testimonial_id") REFERENCES "app"."testimonials"("id") ON DELETE CASCADE ON UPDATE CASCADE;

