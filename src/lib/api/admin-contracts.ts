/**
 * Beevo admin API contract (Phase 4). Server-side only. The backend enforces the admin role on EVERY
 * `/v1/admin/**` endpoint (403 for customers); these types describe what it returns.
 * Money is in the smallest unit (paise for INR) exactly as charged by Dodo. No refund states exist: Beevo does not issue refunds.
 */
import type {
  AccountType,
  AutomationStatus,
  BillingInterval,
  ConnectionStatus,
  DeliveryOutcome,
  DeliveryReason,
  MediaType,
  Paged,
  PermissionStatus,
  PlanId,
  SubscriptionStatus,
  Trigger,
  Usage,
} from "./dashboard-contracts";

const enc = encodeURIComponent;

export const adminEndpoints = {
  session: "/v1/admin/session", // GET → AdminSession · 403 for non-admins
  overview: "/v1/admin/overview", // GET → AdminOverview
  customers: "/v1/admin/customers", // GET CustomerQuery → Paged<AdminCustomer>
  customer: (id: string) => `/v1/admin/customers/${enc(id)}`, // GET → AdminCustomerDetail (backend writes customer.viewed)
  customerOperation: (id: string) => `/v1/admin/customers/${enc(id)}/operations`, // POST AdminOperationRequest → AdminOperationResult
  subscriptions: "/v1/admin/subscriptions", // GET SubscriptionQuery → Paged<AdminSubscription>
  payments: "/v1/admin/payments", // GET PaymentQuery → Paged<AdminPayment>
  automationLogs: "/v1/admin/automation-logs", // GET LogQuery → Paged<AutomationLogEvent>
  automationLog: (id: string) => `/v1/admin/automation-logs/${enc(id)}`, // GET → AutomationLogDetail
  automationLogReconcile: (id: string) => `/v1/admin/automation-logs/${enc(id)}/reconcile`, // POST → ReconcileResult (checks Meta Conversations; never resends)
  automationLogResolve: (id: string) => `/v1/admin/automation-logs/${enc(id)}/resolve-not-sent`, // POST {reason 10–500} → { commentEventId, state: "FAILED" }
  integrations: "/v1/admin/integrations", // GET → IntegrationReport
  integrationCheck: (key: string) => `/v1/admin/integrations/${enc(key)}/check`, // POST {requestKey} → IntegrationCheck
  testimonials: "/v1/admin/testimonials", // GET TestimonialQuery → Paged<TestimonialSummary> · POST multipart AdminTestimonialIntake → Testimonial (state consent_required)
  testimonial: (id: string) => `/v1/admin/testimonials/${enc(id)}`, // GET → Testimonial
  testimonialTransition: (id: string) => `/v1/admin/testimonials/${enc(id)}/transitions`, // POST TestimonialTransitionRequest → Testimonial
  testimonialEvidence: (id: string) => `/v1/admin/testimonials/${enc(id)}/evidence`, // POST multipart {kind, description, file?, version, requestKey} → Testimonial
  auditLogs: "/v1/admin/audit-logs", // GET AuditQuery → Paged<AuditEntry>
  auditLog: (id: string) => `/v1/admin/audit-logs/${enc(id)}`, // GET → AuditEntry
  /* Customer side (dashboard) */
  myTestimonials: "/v1/testimonials", // GET → CustomerTestimonial[] · POST multipart TestimonialSubmission → CustomerTestimonial
  myTestimonialConsent: (id: string) => `/v1/testimonials/${enc(id)}/consent`, // POST TestimonialConsentRequest → CustomerTestimonial
} as const;

/* ───────────── Session ───────────── */
export interface AdminSession {
  adminId: string;
  name: string | null;
  email: string;
  role: "admin";
  /** Whether the admin's Supabase session used MFA (aal2). The backend may require it for mutations. */
  mfa: boolean;
}

/* ───────────── Shared ───────────── */
export type SortDir = "asc" | "desc";
export interface MaskedRef {
  /** Display form only, e.g. "sub_…4f2a". Full provider references are never sent to the browser. */
  display: string;
  /** Link to the provider dashboard, when the backend allows it (https only). */
  url: string | null;
}
export interface CustomerRef { id: string; name: string | null; email: string }

/* ───────────── Overview ───────────── */
export interface AdminOverview {
  generatedAt: string;
  customers: { total: number; verified: number; suspended: number; newLast7Days: number };
  subscriptions: { active: number; onHold: number; cancelling: number };
  paymentProblems: { failedLast30Days: number; onHold: number; openDisputes: number };
  instagram: { connected: number; needsReconnect: number };
  automations: { active: number };
  /** Confirmed `sent` private replies since `since` (start of the current calendar month, IST). */
  replies: { confirmed: number; since: string };
  recentSignups: AdminCustomer[];
  recentPaymentEvents: AdminPayment[];
  automationFailures: { last24h: number; recent: AutomationLogEvent[] };
  integrations: IntegrationCheck[];
}

/* ───────────── Customers ───────────── */
export type CustomerStatus = "active" | "suspended" | "deletion_scheduled";
export type CustomerSort = "created_desc" | "created_asc" | "name_asc" | "last_active_desc";
export interface CustomerQuery {
  q?: string;
  status?: CustomerStatus;
  plan?: PlanId | "none";
  subscription?: SubscriptionStatus;
  verified?: "yes" | "no";
  sort?: CustomerSort;
  page?: number;
  pageSize?: number;
}
export interface AdminCustomer {
  id: string;
  name: string | null;
  email: string;
  emailVerified: boolean;
  createdAt: string;
  lastActiveAt: string | null;
  status: CustomerStatus;
  plan: PlanId | null;
  subscriptionStatus: SubscriptionStatus | null;
  accounts: { connected: number; limit: number | null };
  automations: { active: number; limit: number | null; total: number };
}

export interface AdminInstagramAccount {
  id: string;
  username: string;
  accountType: AccountType;
  connectionStatus: ConnectionStatus;
  permissionStatus: PermissionStatus;
  connectedAt: string;
  lastSyncedAt: string | null;
  /** Token expiry only — never the token. */
  tokenExpiresAt: string | null;
  reelsCapability: boolean;
  automations: { active: number; total: number };
}
export interface AdminAutomation {
  id: string;
  name: string;
  status: AutomationStatus;
  accountId: string;
  accountUsername: string;
  media: { id: string; type: MediaType; available: boolean };
  trigger: Trigger;
  updatedAt: string;
  issues: string[];
  sent: number;
  notSent: number;
}
export interface AdminCustomerDetail {
  customer: AdminCustomer;
  profile: { signupPlanIntent: PlanId | null; termsAcceptedAt: string | null; deletionScheduledFor: string | null; suspendedAt: string | null; suspensionReason: string | null };
  subscription: AdminSubscription | null;
  /** As held by Dodo. No card numbers; payment method is type + last 4 at most. */
  billing: { providerCustomer: MaskedRef | null; billingEmail: string | null; country: string | null; paymentMethod: string | null } | null;
  instagramAccounts: AdminInstagramAccount[];
  automations: AdminAutomation[];
  usage: Usage | null;
  payments: AdminPayment[];
  deliveryFailures: AutomationLogEvent[];
  recentAudit: AuditEntry[];
}

export type AdminOperation =
  | { type: "suspend"; confirmEmail: string }
  | { type: "reactivate" }
  | { type: "resend_verification" }
  | { type: "sync_subscription" }
  | { type: "disconnect_instagram"; accountId: string; confirmUsername: string }
  | { type: "pause_automation"; automationId: string }
  /** D2 "Retry eligible failed replies" (never AMBIGUOUS; ≤20; last 7 days). Result message is the backend's summary. */
  | { type: "retry_replies"; automationId?: string };
export type AdminOperationType = AdminOperation["type"];
export interface AdminOperationRequest {
  operation: AdminOperation;
  /** 10–500 characters; stored in the audit entry. */
  reason: string;
  /** UUID per attempt; the backend applies each key once. */
  requestKey: string;
}
export interface AdminOperationResult {
  operation: AdminOperationType;
  status: "completed" | "queued";
  message: string;
  auditId: string;
  correlationId: string;
}

/* ───────────── Subscriptions ───────────── */
export type SubscriptionSort = "created_desc" | "period_end_asc" | "amount_desc";
export interface SubscriptionQuery {
  q?: string;
  status?: SubscriptionStatus;
  plan?: PlanId;
  interval?: BillingInterval;
  cancelling?: "yes" | "no";
  customerId?: string;
  sort?: SubscriptionSort;
  page?: number;
  pageSize?: number;
}
export interface AdminSubscription {
  id: string;
  customer: CustomerRef;
  plan: PlanId;
  interval: BillingInterval;
  amount: number;
  currency: string;
  status: SubscriptionStatus;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  /** Only when Dodo has confirmed the next renewal. */
  renewsAt: string | null;
  cancelAtPeriodEnd: boolean;
  cancelledAt: string | null;
  providerRef: MaskedRef;
  createdAt: string;
  lastSyncedAt: string | null;
}

/* ───────────── Payments ───────────── */
/** Dodo payment lifecycle. There is deliberately no refunded state. */
export type AdminPaymentStatus = "succeeded" | "failed" | "processing" | "cancelled";
/** Card-network dispute (chargeback) raised by the cardholder's bank, as reported by Dodo webhooks. */
export type DisputeStatus = "opened" | "challenged" | "accepted" | "cancelled" | "expired" | "won" | "lost";
export type PaymentSort = "date_desc" | "date_asc" | "amount_desc";
export interface PaymentQuery {
  q?: string;
  status?: AdminPaymentStatus;
  dispute?: "any" | "open" | "none";
  plan?: PlanId;
  customerId?: string;
  from?: string; // YYYY-MM-DD
  to?: string;
  sort?: PaymentSort;
  page?: number;
  pageSize?: number;
}
export interface AdminPayment {
  id: string;
  customer: CustomerRef;
  amount: number;
  currency: string;
  /** Tax only when the provider reports it. */
  taxAmount: number | null;
  plan: PlanId | null;
  interval: BillingInterval | null;
  status: AdminPaymentStatus;
  failureReason: string | null;
  createdAt: string;
  providerRef: MaskedRef;
  dispute: { status: DisputeStatus; openedAt: string; updatedAt: string; reason: string | null } | null;
}

/* ───────────── Automation logs ───────────── */
export type LogStage = "webhook_received" | "matched" | "skipped" | "reply_attempted" | "reply_sent" | "reply_unconfirmed" | "reply_failed";
/** Classification of Meta's response for a reply attempt — never the raw payload. */
export type MetaClassification =
  | "ok"
  | "rate_limited"
  | "permission_error"
  | "token_expired"
  | "window_expired"
  | "recipient_unavailable"
  | "invalid_request"
  | "platform_error"
  | "not_attempted";
export interface LogQuery {
  q?: string; // correlation ID, event ID, automation ID, customer email
  outcome?: DeliveryOutcome;
  classification?: MetaClassification;
  customerId?: string;
  accountId?: string;
  automationId?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}
export interface AutomationLogEvent {
  id: string;
  occurredAt: string;
  customer: CustomerRef;
  account: { id: string; username: string };
  automation: { id: string; name: string } | null;
  mediaId: string | null;
  /** Instagram comment ID. Comment text and commenter usernames are not stored for admin view. */
  commentId: string | null;
  stage: LogStage;
  trigger: { type: Trigger["type"]; matched: boolean; matchedKeyword: string | null };
  outcome: DeliveryOutcome;
  reason: DeliveryReason | null;
  classification: MetaClassification;
  correlationId: string;
  summary: string;
}
export interface AutomationLogDetail extends AutomationLogEvent {
  timeline: { at: string; stage: LogStage; note: string }[];
  /** Redacted by the backend: no tokens, secrets, message bodies or third-party personal data. */
  technical: {
    webhookEventId: string | null;
    commenterRef: string | null; // masked IG-scoped ID, e.g. "…8841"
    metaRequest: { endpoint: string; method: string } | null;
    metaResponse: { httpStatus: number | null; errorCode: number | null; errorSubcode: number | null; errorType: string | null; fbtraceId: string | null; message: string | null } | null;
    attempt: number;
    durationMs: number | null;
    replyTemplateBytes: number | null;
  };
}

/* ───────────── Integrations ───────────── */
export type IntegrationKey =
  | "meta_app"
  | "meta_oauth"
  | "meta_permissions"
  | "meta_webhook"
  | "posts_capability"
  | "reels_proof"
  | "dodo_config"
  | "dodo_merchant_review"
  | "resend"
  | "supabase_auth"
  | "database"
  | "storage";
export type IntegrationStatus = "operational" | "needs_attention" | "not_configured" | "pending_approval" | "blocked" | "unverified" | "error";
export interface IntegrationCheck {
  key: IntegrationKey;
  status: IntegrationStatus;
  summary: string;
  /** What the status is based on. "Operational" is only trusted with a health check or recorded approval. */
  evidence: { kind: "health_check" | "recorded_approval" | "manual_record" | "none"; checkedAt: string | null; recordedBy: string | null; reference: string | null };
  /** Non-secret facts only (e.g. "App ID ending 4821", "Subscribed fields: comments"). */
  details: { label: string; value: string }[];
  canRecheck: boolean;
}
export interface IntegrationReport { checkedAt: string; checks: IntegrationCheck[] }

/* ───────────── Testimonials ───────────── */
export type TestimonialState = "pending_review" | "evidence_required" | "consent_required" | "approved" | "rejected" | "published" | "unpublished";
export type TestimonialAction = "request_evidence" | "request_consent" | "approve" | "reject" | "publish" | "unpublish";
export type EvidenceKind = "customer_account" | "screenshot" | "document" | "email" | "note";
export interface TestimonialQuery { q?: string; state?: TestimonialState; page?: number; pageSize?: number }
export interface TestimonialConsent {
  status: "given" | "withdrawn" | "missing";
  /** Exact consent wording version the customer agreed to. */
  version: string | null;
  givenAt: string | null;
  withdrawnAt: string | null;
  /** False when the text/name/role changed after consent was given. */
  coversCurrentContent: boolean;
}
export interface TestimonialSummary {
  id: string;
  state: TestimonialState;
  customer: CustomerRef;
  excerpt: string;
  publicName: string;
  submittedAt: string;
  updatedAt: string;
  evidenceCount: number;
  consent: TestimonialConsent["status"];
}
export interface TestimonialEvidence {
  id: string;
  kind: EvidenceKind;
  description: string;
  addedBy: string; // "system" or admin name/email
  addedAt: string;
  /** Short-lived signed https URL to view the file, when a file exists. */
  fileUrl: string | null;
  fileName: string | null;
}
export type TestimonialSource = "customer_form" | "admin_recorded";
export interface Testimonial {
  id: string;
  version: number;
  state: TestimonialState;
  source: TestimonialSource;
  customer: CustomerRef & { plan: PlanId | null; subscriptionStatus: SubscriptionStatus | null; customerSince: string };
  text: string;
  publicName: string;
  publicRole: string | null;
  /** CCPA 2022: the customer declared whether they received anything from Beevo for this testimonial. */
  materialConnection: { declared: boolean; received: boolean; details: string | null };
  portrait: { url: string | null; rights: "none" | "granted" | "withdrawn"; rightsGrantedAt: string | null };
  consent: TestimonialConsent;
  evidence: TestimonialEvidence[];
  review: { reviewer: string | null; reviewedAt: string | null; notes: string | null };
  publishedAt: string | null;
  submittedAt: string;
  history: { at: string; actor: string; action: string; note: string | null }[];
  /** Server-computed publish gate. The UI shows it; the backend enforces it. */
  publishChecks: { key: "evidence" | "consent" | "material_connection" | "portrait_rights" | "approved"; ok: boolean; label: string }[];
}
/**
 * Admin intake: a testimonial the customer sent outside the product (e.g. by email). The admin copies the words verbatim
 * and must attach the evidence it came from. Consent and the material-connection declaration can ONLY come from the
 * customer (dashboard → Settings → Feedback), so the record always starts as `consent_required`.
 * Multipart fields: customerId, text, publicName, publicRole, evidenceKind ("email"|"screenshot"|"document"), evidenceDescription, file?, requestKey.
 */
export interface AdminTestimonialIntake {
  customerId: string;
  text: string;
  publicName: string;
  publicRole: string;
  evidenceKind: "email" | "screenshot" | "document";
  evidenceDescription: string;
  requestKey: string;
}
export interface TestimonialTransitionRequest { action: TestimonialAction; note: string; version: number; requestKey: string }

/* Customer side */
export interface CustomerTestimonial {
  id: string;
  state: TestimonialState;
  /** admin_recorded = feedback the customer sent by email etc., recorded by Beevo and waiting for the customer's own consent. */
  source: TestimonialSource;
  materialConnection: { declared: boolean; received: boolean; details: string | null };
  text: string;
  publicName: string;
  publicRole: string | null;
  portrait: { url: string | null; rights: "none" | "granted" | "withdrawn" };
  consent: TestimonialConsent;
  submittedAt: string;
  publishedAt: string | null;
  /** A message from the reviewer that the customer can act on (e.g. what evidence to send). */
  customerNote: string | null;
}

/** Customer gives or withdraws consent. Giving consent also records the material-connection declaration and the consent wording version. */
export type TestimonialConsentRequest =
  | { action: "withdraw"; requestKey: string }
  | { action: "give"; requestKey: string; consentVersion: string; materialConnection: { received: boolean; details: string | null } };

/* ───────────── Audit ───────────── */
export type AuditResult = "success" | "failure" | "denied";
export type AuditTargetType = "customer" | "subscription" | "instagram_account" | "automation" | "integration" | "testimonial" | "admin";
export interface AuditQuery {
  q?: string; // correlation ID, target ID, admin email
  action?: string;
  result?: AuditResult;
  targetType?: AuditTargetType;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}
export interface AuditEntry {
  id: string;
  occurredAt: string;
  actor: { type: "admin" | "system"; id: string | null; email: string | null; name: string | null };
  action: string;
  target: { type: AuditTargetType; id: string; label: string | null };
  result: AuditResult;
  reason: string | null;
  correlationId: string;
  /** Redacted by the backend: flat key/value pairs, no secrets or tokens. */
  metadata: Record<string, string | number | boolean | null>;
  /** Before/after for state changes (redacted). */
  changes: { field: string; before: string | null; after: string | null }[];
}

export type { Paged, PlanId, BillingInterval, SubscriptionStatus };

/** Result of checking an unconfirmed (AMBIGUOUS) reply against Instagram. */
export interface ReconcileResult { commentEventId: string; outcome: "confirmed_sent" | "not_found" }
export interface ResolveNotSentResult { commentEventId: string; state: "FAILED" }
