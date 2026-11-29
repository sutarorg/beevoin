import type { BillingInterval, PlanId } from "@/content/pricing";

/**
 * Customer dashboard contracts. Every path is relative to BEEVO_API_URL and called server-side with
 * `Authorization: Bearer <Supabase access token>`. Responses are wrapped as `{ data }`; errors as
 * `{ message, code?, fieldErrors?, details? }` where `code` is a domain reason (see AutomationIssueCode,
 * DomainReason). The backend MUST scope every query to the token's user and return 404 for records the
 * customer doesn't own (Phase 5).
 */
export const dashboardEndpoints = {
  me: "/v1/me", // GET → Me · PATCH {name} → Profile
  overview: "/v1/dashboard/overview", // GET → Overview
  usage: "/v1/usage", // GET → Usage | null
  instagramAccounts: "/v1/instagram/accounts", // GET → InstagramAccount[]
  instagramOAuthStart: "/v1/instagram/oauth/start", // POST {reconnectAccountId?, returnTo} → {authorizationUrl}
  instagramOAuthCallback: "/v1/instagram/oauth/callback", // POST {state, code?, error?} → {accountId, returnTo, status}
  instagramAccount: (id: string) => `/v1/instagram/accounts/${enc(id)}`, // DELETE → DisconnectResult
  instagramRefresh: (id: string) => `/v1/instagram/accounts/${enc(id)}/refresh`, // POST → InstagramAccount
  instagramMedia: (id: string) => `/v1/instagram/accounts/${enc(id)}/media`, // GET ?cursor → MediaPage
  instagramMediaItem: (id: string, mediaId: string) => `/v1/instagram/accounts/${enc(id)}/media/${enc(mediaId)}`, // GET → MediaEligibility (fresh check; deleted media → eligible:false, reason "unavailable")
  instagramMediaRefresh: (id: string) => `/v1/instagram/accounts/${enc(id)}/media/refresh`, // POST → MediaRefreshResult
  automations: "/v1/automations", // GET ?q&status&sort&page&pageSize → Paged<Automation> · POST AutomationInput → AutomationPublishResult (idempotent per requestKey)
  automation: (id: string) => `/v1/automations/${enc(id)}`, // GET → Automation · PUT AutomationUpdate → AutomationPublishResult · DELETE → null
  automationValidate: "/v1/automations/validate", // POST AutomationValidateRequest → AutomationValidationResult (200 even when invalid)
  automationRequest: (requestKey: string) => `/v1/automations/requests/${enc(requestKey)}`, // GET → AutomationPublishResult · 404 when that request never committed
  automationStatus: (id: string) => `/v1/automations/${enc(id)}/status`, // POST {status, version} → Automation · resume re-validates (422 automation_invalid / 409 automation_conflict with details.validation)
  automationDeliveries: (id: string) => `/v1/automations/${enc(id)}/deliveries`, // GET ?outcome&page&pageSize → Paged<DeliveryEvent>
  automationDeliveriesRetry: (id: string) => `/v1/automations/${enc(id)}/deliveries/retry`, // POST → ReplyRetryResult (D2: ≤20, 7 days, never unconfirmed)
  plans: "/v1/billing/plans", // GET → BillingPlan[] (must equal src/content/pricing.ts)
  subscription: "/v1/billing/subscription", // GET → Subscription | null
  subscriptionRefresh: "/v1/billing/subscription/refresh", // POST → Subscription | null (re-sync from Dodo)
  subscriptionChange: "/v1/billing/subscription/change", // POST {plan, interval} → PlanChangeResult
  subscriptionCancel: "/v1/billing/subscription/cancel", // POST → Subscription (cancelAtPeriodEnd = true)
  subscriptionResume: "/v1/billing/subscription/resume", // POST → Subscription (undo scheduled cancellation)
  paymentMethodUpdate: "/v1/billing/subscription/payment-method", // POST → {url} (provider-hosted page to fix a failed renewal)
  checkout: "/v1/billing/checkout", // POST {plan, interval} → CheckoutSession
  checkoutStatus: (id: string) => `/v1/billing/checkouts/${enc(id)}`, // GET → CheckoutStatus (webhook-verified)
  payments: "/v1/billing/payments", // GET ?page&pageSize → Paged<Payment>
  paymentDocument: (id: string, kind: "invoice" | "receipt") => `/v1/billing/payments/${enc(id)}/${kind}`, // GET → {url}
  exports: "/v1/exports", // GET → DataExport[] · POST → DataExport
  exportItem: (id: string) => `/v1/exports/${enc(id)}`, // GET → DataExport
  exportDownload: (id: string) => `/v1/exports/${enc(id)}/download`, // GET → file stream
  supportTickets: "/v1/support/tickets", // POST DashboardSupportRequest → SupportTicket
  accountDeletion: "/v1/account/deletion", // POST {confirmEmail} → AccountDeletionResult
} as const;

function enc(id: string) {
  return encodeURIComponent(id);
}

/* ───────────── Profile & usage ───────────── */
export interface Profile { id: string; name: string | null; email: string; emailVerified: boolean; createdAt: string }

export interface Entitlements {
  instagramAccounts: number;
  activeAutomations: number;
  successfulRepliesPerMonth: number;
  dataExport: boolean;
  prioritySupport: boolean;
}

export interface Meter { used: number; limit: number }
export interface Usage {
  /** Current billing month: from subscription start, resets monthly (also on annual plans). */
  period: { start: string; end: string };
  /** Only confirmed successful private replies count. */
  successfulReplies: Meter;
  activeAutomations: Meter;
  instagramAccounts: Meter;
}

export interface Me {
  profile: Profile;
  subscription: Subscription | null;
  usage: Usage | null;
  accountHealth: { connected: number; needsAttention: number };
}

/* ───────────── Instagram ───────────── */
export type ConnectionStatus = "connected" | "needs_reconnect" | "disconnected";
export type PermissionStatus = "granted" | "missing" | "expired";
/** `professional`: connected through Meta's Unified Login, which doesn't say whether it is Business or Creator. */
export type AccountType = "business" | "creator" | "professional" | "personal" | "unknown";

export interface AutomationRef { id: string; name: string; status: AutomationStatus }

export interface InstagramAccount {
  id: string;
  username: string;
  displayName: string | null;
  profilePictureUrl: string | null;
  accountType: AccountType;
  /** Professional (business/creator) accounts with the required permissions are eligible. */
  eligible: boolean;
  connectionStatus: ConnectionStatus;
  permissionStatus: PermissionStatus;
  missingPermissions: string[];
  connectedAt: string;
  lastSyncedAt: string | null;
  mediaSyncedAt: string | null;
  /** From the backend's verified capability check — never a frontend flag. */
  capabilities: { reels: boolean };
  /** False when the account is beyond the current plan’s account allowance (e.g. after a downgrade). New automations can’t use it. */
  withinAllowance: boolean;
  automations: { total: number; active: number; items: AutomationRef[] };
}

export interface DisconnectResult { affectedAutomations: AutomationRef[] }
export interface MediaRefreshResult { count: number; syncedAt: string }

export type MediaType = "image" | "carousel" | "video" | "reel";
export type MediaIneligibleReason = "reels_not_supported" | "unsupported_type" | "unavailable" | "comments_disabled";
export interface InstagramMedia {
  id: string;
  accountId: string;
  type: MediaType;
  caption: string | null;
  thumbnailUrl: string | null;
  permalink: string | null;
  postedAt: string;
  eligible: boolean;
  ineligibleReason: MediaIneligibleReason | null;
}
export interface MediaPage { items: InstagramMedia[]; nextCursor: string | null }

/* ───────────── Automations ───────────── */
export type AutomationStatus = "draft" | "active" | "paused";
export type Trigger = { type: "any_comment" } | { type: "keyword"; keywords: string[] };
/** One initial private reply: text plus optional links (sent in the same message, below the text). */
export interface PrivateReply { text: string; links: string[] }

export type AutomationIssueCode =
  | "account_disconnected"
  | "permission_expired"
  | "media_unavailable"
  | "media_unsupported"
  | "subscription_inactive"
  | "automation_limit_reached"
  | "reply_allowance_reached";
export interface AutomationIssue { code: AutomationIssueCode; detectedAt: string }

export interface DeliverySummary { sent: number; skipped: number; notSent: number; lastEventAt: string | null }

export interface Automation {
  id: string;
  name: string;
  status: AutomationStatus;
  account: { id: string; username: string; connectionStatus: ConnectionStatus };
  media: {
    id: string;
    type: MediaType;
    caption: string | null;
    thumbnailUrl: string | null;
    permalink: string | null;
    postedAt: string | null;
    available: boolean;
    eligible: boolean;
  };
  trigger: Trigger;
  reply: PrivateReply;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  /** Optimistic-concurrency token. Updates with a stale version get 409 `version_conflict`. */
  version: number;
  deliverySummary: DeliverySummary | null;
  issues: AutomationIssue[];
}

export interface Paged<T> { items: T[]; page: number; pageSize: number; total: number }
export type AutomationSort = "updated_desc" | "created_desc" | "name_asc";
export interface AutomationQuery { q?: string; status?: AutomationStatus; sort?: AutomationSort; page?: number; pageSize?: number }

export interface AutomationInput {
  name: string;
  accountId: string;
  mediaId: string;
  trigger: Trigger;
  reply: PrivateReply;
  /** true → create/keep the automation active (full validation); false → save as draft / keep current non-active status. */
  publish: boolean;
  /** Client-generated UUID, reused on retries. The backend makes create/update idempotent per key. */
  requestKey: string;
}
export interface AutomationUpdate extends AutomationInput { version: number }

export type DeliveryOutcome = "sent" | "skipped" | "not_sent";
export type DeliveryReason =
  | "keyword_not_matched"
  | "own_comment"
  | "already_replied"
  | "reply_window_expired"
  | "reply_allowance_reached"
  | "automation_paused"
  | "permission_missing"
  | "recipient_unavailable"
  | "instagram_error"
  | "rate_limited"
  | "subscription_inactive"
  | "reels_not_supported"
  | "account_over_allowance"
  /** Instagram didn't answer in time: the reply may or may not have been delivered. Never resent automatically. */
  | "outcome_unknown"
  /** Was outcome_unknown; an admin checked with Instagram and confirmed it wasn't delivered. Never resent; not counted. */
  | "marked_not_delivered";
/** States a retried comment can end in (backend ReplyState). */
export type ReplyRetryState = "SENT" | "FAILED" | "AMBIGUOUS" | "INELIGIBLE" | "NOT_MATCHED" | "IGNORED" | "RECEIVED" | "RESERVED" | "SENDING";
export interface ReplyRetryResult { attempted: number; results: { commentEventId: string; state: ReplyRetryState }[] }
export interface DeliveryEvent {
  id: string;
  automationId: string;
  automationName: string;
  accountUsername: string;
  commenterUsername: string | null;
  commentExcerpt: string | null;
  outcome: DeliveryOutcome;
  reason: DeliveryReason | null;
  occurredAt: string;
}

/* ───────────── Overview ───────────── */
export type AlertKind =
  | "account_disconnected"
  | "permission_expired"
  | "payment_failed"
  | "subscription_inactive"
  | "subscription_ending"
  | "reply_allowance_low"
  | "reply_allowance_reached"
  | "automation_limit_reached"
  | "media_unavailable"
  | "email_unverified";
export interface DashboardAlert {
  id: string;
  kind: AlertKind;
  severity: "critical" | "warning" | "info";
  accountId?: string;
  accountUsername?: string;
  automationId?: string;
  automationName?: string;
  /** e.g. the date a cancelled subscription ends. */
  date?: string;
}
export interface Overview {
  subscription: Subscription | null;
  usage: Usage | null;
  accounts: { total: number; connected: number; needsAttention: number };
  automations: { active: number; paused: number; draft: number; withIssues: number; recent: Automation[] };
  recentActivity: DeliveryEvent[];
  alerts: DashboardAlert[];
}

/* ───────────── Billing (Dodo Payments, server-verified) ───────────── */
/** Mirrors Dodo subscription states. `on_hold` = a renewal payment failed. */
export type SubscriptionStatus = "pending" | "active" | "on_hold" | "cancelled" | "failed" | "expired";
export type PaymentState = "paid" | "failed" | "pending" | "none";

export interface Subscription {
  id: string;
  plan: PlanId;
  interval: BillingInterval;
  status: SubscriptionStatus;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  /** Only set when the payment provider has confirmed the next renewal. */
  renewsAt: string | null;
  cancelAtPeriodEnd: boolean;
  cancelledAt: string | null;
  scheduledChange: { plan: PlanId; interval: BillingInterval; effectiveAt: string } | null;
  lastPaymentStatus: PaymentState;
  entitlements: Entitlements;
  updatedAt: string;
}

export interface BillingPlan { id: PlanId; prices: { monthly: number; annual: number }; currency: "INR"; entitlements: Entitlements }
export interface CheckoutSession { checkoutId: string; checkoutUrl: string }
export interface CheckoutStatus { checkoutId: string; status: "pending" | "succeeded" | "failed" | "expired" | "cancelled"; subscription: Subscription | null }
export interface PlanChangeResult {
  subscription: Subscription;
  effective: "immediate" | "period_end";
  /** Set when the provider needs the customer to authorise a payment for the change. */
  checkoutUrl: string | null;
  checkoutId: string | null;
}

export interface Payment {
  id: string;
  createdAt: string;
  /** Minor units (paise), exactly as charged by the provider (taxes included where applicable). */
  amount: number;
  /** Tax portion in paise when the provider reports it; otherwise null. */
  taxAmount: number | null;
  currency: "INR";
  /** Beevo issues no refunds, so there are no refund states. */
  status: "succeeded" | "failed" | "pending";
  description: string;
  plan: PlanId | null;
  interval: BillingInterval | null;
  invoiceAvailable: boolean;
  receiptAvailable: boolean;
  failureReason: string | null;
}

/* ───────────── Data export, support, account ───────────── */
export type ExportStatus = "queued" | "processing" | "ready" | "failed" | "expired";
export interface DataExport {
  id: string;
  status: ExportStatus;
  createdAt: string;
  completedAt: string | null;
  expiresAt: string | null;
  sizeBytes: number | null;
  failureReason: string | null;
}

export type SupportCategory = "connection" | "automation" | "delivery" | "billing" | "account" | "other";
export interface DashboardSupportRequest { category: SupportCategory; subject: string; message: string; instagramAccountId: string | null }
/** `priority` is decided by the backend from the customer's real entitlement. */
export interface SupportTicket { reference: string; priority: boolean }

export interface AccountDeletionResult { status: "scheduled" | "completed"; scheduledFor: string | null }

/* ───────────── Automation builder (Phase 3) ───────────── */
/** Strict trigger enum: ANY_COMMENT → "any_comment", KEYWORD → "keyword". No other values exist. */
export type TriggerType = Trigger["type"];
/** A keyword in canonical form (normalizeKeyword, algorithm beevo-keyword-v1). */
export type Keyword = string;
export type PrivateReplyConfig = PrivateReply;
/** Media as listed for selection; `eligible`/`ineligibleReason` come from the backend’s capability check. */
export type EligibleMedia = InstagramMedia;
/** Fresh, server-side check of one media item (existence, ownership, type, comments enabled, Reels capability). */
export interface MediaEligibility {
  mediaId: string;
  eligible: boolean;
  reason: MediaIneligibleReason | null;
  checkedAt: string;
  /** Null when the media no longer exists on Instagram. */
  media: InstagramMedia | null;
}

/** Builder state. Nullable fields are not chosen yet. Persisted locally (sessionStorage) — IDs and text only. */
export interface AutomationDraft {
  name: string;
  accountId: string | null;
  mediaId: string | null;
  triggerType: TriggerType | null;
  keywords: Keyword[];
  reply: PrivateReplyConfig;
}

export type ValidationField = "name" | "account" | "media" | "trigger" | "keywords" | "reply_text" | "reply_links" | "plan" | "conflict";
export type ValidationCode =
  | "name_required" | "name_too_long"
  | "account_required" | "account_not_found" | "account_disconnected" | "permission_expired" | "permission_missing" | "not_professional_account" | "account_over_allowance"
  | "media_required" | "media_unavailable" | "media_unsupported" | "reels_not_supported" | "comments_disabled"
  | "trigger_required"
  | "keywords_required" | "keyword_empty" | "keyword_too_long" | "keyword_no_letters" | "keyword_duplicate" | "keywords_too_many" | "keyword_redundant"
  | "reply_text_required" | "reply_too_long" | "link_invalid" | "link_not_https" | "link_too_long" | "link_duplicate" | "links_too_many"
  | "subscription_inactive" | "automation_limit_reached" | "reply_allowance_reached"
  | "automation_conflict" | "meta_sending_unavailable";
export interface ValidationIssue {
  field: ValidationField;
  code: ValidationCode;
  severity: "error" | "warning";
  /** Short customer-facing text (the builder has its own copy per code; this is the fallback). */
  message: string;
  /** Index of the keyword/link the issue refers to, when relevant. */
  index?: number;
}
export interface AutomationConflict {
  automationId: string;
  automationName: string;
  status: AutomationStatus;
  reason: "any_comment_overlap" | "keyword_overlap";
  overlappingKeywords: Keyword[];
}
export interface AutomationValidationResult {
  valid: boolean;
  intent: "draft" | "publish";
  issues: ValidationIssue[];
  conflicts: AutomationConflict[];
  usage: Usage | null;
  plan: { id: PlanId; status: SubscriptionStatus } | null;
  checkedAt: string;
}
/** Validate unsaved input (`input`), or the saved configuration of `automationId` when `input` is null. */
export interface AutomationValidateRequest {
  intent: "draft" | "publish";
  automationId: string | null;
  input: Omit<AutomationInput, "publish" | "requestKey"> | null;
}
export interface AutomationPublishResult {
  automation: Automation;
  outcome: "published" | "updated" | "draft_saved";
  /** True when the backend returned the stored result of an earlier request with the same requestKey. */
  replayed: boolean;
}
/** One entry of an automation’s history (delivery results). */
export type AutomationActivity = DeliveryEvent;

export type { PlanId, BillingInterval };
