import type { Tone } from "@/components/dashboard/ui";
import type {
  AdminPaymentStatus,
  AuditResult,
  AuditTargetType,
  CustomerStatus,
  DisputeStatus,
  EvidenceKind,
  IntegrationKey,
  IntegrationStatus,
  LogStage,
  MetaClassification,
  TestimonialAction,
  TestimonialState,
} from "@/lib/api/admin-contracts";

type L = { label: string; tone: Tone };

export const customerStatus: Record<CustomerStatus, L> = {
  active: { label: "Active", tone: "success" },
  suspended: { label: "Suspended", tone: "danger" },
  deletion_scheduled: { label: "Deletion scheduled", tone: "warning" },
};

export const adminPaymentStatus: Record<AdminPaymentStatus, L> = {
  succeeded: { label: "Paid", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  processing: { label: "Processing", tone: "warning" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

/** Chargebacks are raised by the cardholder's bank; Beevo itself issues no refunds. */
export const disputeStatus: Record<DisputeStatus, L & { open: boolean }> = {
  opened: { label: "Dispute open", tone: "danger", open: true },
  challenged: { label: "Dispute challenged", tone: "warning", open: true },
  accepted: { label: "Dispute accepted", tone: "neutral", open: false },
  cancelled: { label: "Dispute withdrawn", tone: "neutral", open: false },
  expired: { label: "Dispute expired", tone: "neutral", open: false },
  won: { label: "Dispute won", tone: "success", open: false },
  lost: { label: "Dispute lost", tone: "danger", open: false },
};

export const logStage: Record<LogStage, string> = {
  webhook_received: "Comment received",
  matched: "Trigger matched",
  skipped: "Skipped",
  reply_attempted: "Reply attempted",
  reply_sent: "Private reply sent",
  reply_unconfirmed: "Delivery unconfirmed",
  reply_failed: "Private reply failed",
};

export const metaClassification: Record<MetaClassification, L> = {
  ok: { label: "Accepted by Meta", tone: "success" },
  rate_limited: { label: "Rate limited", tone: "warning" },
  permission_error: { label: "Permission error", tone: "danger" },
  token_expired: { label: "Token expired", tone: "danger" },
  window_expired: { label: "Reply window expired", tone: "neutral" },
  recipient_unavailable: { label: "Recipient unavailable", tone: "neutral" },
  invalid_request: { label: "Invalid request", tone: "danger" },
  platform_error: { label: "Meta platform error", tone: "danger" },
  not_attempted: { label: "Not attempted", tone: "neutral" },
};

export const integrationStatus: Record<IntegrationStatus, L> = {
  operational: { label: "Operational", tone: "success" },
  needs_attention: { label: "Needs attention", tone: "warning" },
  not_configured: { label: "Not configured", tone: "neutral" },
  pending_approval: { label: "Pending approval", tone: "info" },
  blocked: { label: "Blocked", tone: "danger" },
  unverified: { label: "Unverified", tone: "neutral" },
  error: { label: "Error", tone: "danger" },
};

export const integrationInfo: Record<IntegrationKey, { label: string; group: "Meta" | "Payments" | "Email" | "Platform"; what: string }> = {
  meta_app: { label: "Meta app", group: "Meta", what: "App mode, review status and business verification of the Beevo Meta app." },
  meta_oauth: { label: "Instagram OAuth", group: "Meta", what: "Meta login round-trip (Unified Login or Instagram Login), configuration ID and redirect URI." },
  meta_permissions: { label: "Permissions", group: "Meta", what: "Advanced access for instagram_business_basic, instagram_business_manage_comments and instagram_business_manage_messages." },
  meta_webhook: { label: "Comment webhook", group: "Meta", what: "Subscription to the comments field, signature verification and last delivery received." },
  posts_capability: { label: "Posts capability", group: "Meta", what: "End-to-end proof: a post comment event followed by a confirmed private reply." },
  reels_proof: { label: "Reels proof", group: "Meta", what: "Reels stay disabled for every customer until both the Reel comment event and the full private-reply flow are recorded as verified." },
  dodo_config: { label: "Dodo configuration", group: "Payments", what: "API credentials present, products match the price list, webhook endpoint and signature verification." },
  dodo_merchant_review: { label: "Merchant review", group: "Payments", what: "Dodo merchant (KYC/website) review status for live payments." },
  resend: { label: "Resend email", group: "Email", what: "Sending domain verification (SPF/DKIM) and last successful send." },
  supabase_auth: { label: "Supabase Auth", group: "Platform", what: "JWT verification (JWKS), email templates and redirect URLs." },
  database: { label: "Database", group: "Platform", what: "Connectivity, migrations applied and append-only audit table permissions." },
  storage: { label: "Storage", group: "Platform", what: "Private buckets for exports and testimonial evidence, signed-URL generation." },
};

export const testimonialState: Record<TestimonialState, L> = {
  pending_review: { label: "Pending review", tone: "info" },
  evidence_required: { label: "Evidence required", tone: "warning" },
  consent_required: { label: "Consent required", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "neutral" },
  published: { label: "Published", tone: "success" },
  unpublished: { label: "Unpublished", tone: "neutral" },
};

export const testimonialAction: Record<TestimonialAction, { label: string; pending: string; tone: "primary" | "danger" | "secondary"; confirm: boolean; noteLabel: string }> = {
  request_evidence: { label: "Request evidence", pending: "Requesting…", tone: "secondary", confirm: false, noteLabel: "What evidence do you need? (sent to the customer)" },
  request_consent: { label: "Request consent", pending: "Requesting…", tone: "secondary", confirm: false, noteLabel: "Message to the customer" },
  approve: { label: "Approve", pending: "Approving…", tone: "primary", confirm: true, noteLabel: "Review notes (internal)" },
  reject: { label: "Reject", pending: "Rejecting…", tone: "danger", confirm: true, noteLabel: "Reason for rejecting (internal)" },
  publish: { label: "Publish", pending: "Publishing…", tone: "primary", confirm: true, noteLabel: "Publication note (internal)" },
  unpublish: { label: "Unpublish", pending: "Unpublishing…", tone: "danger", confirm: true, noteLabel: "Reason for unpublishing (internal)" },
};

/** Which moderation actions make sense from each state (the backend validates transitions). */
export const allowedActions: Record<TestimonialState, TestimonialAction[]> = {
  pending_review: ["approve", "request_evidence", "request_consent", "reject"],
  evidence_required: ["approve", "request_consent", "reject"],
  consent_required: ["approve", "request_evidence", "reject"],
  approved: ["publish", "reject"],
  rejected: [],
  published: ["unpublish"],
  unpublished: ["publish", "reject"],
};

export const evidenceKind: Record<EvidenceKind, string> = {
  customer_account: "Verified customer account",
  screenshot: "Screenshot",
  document: "Document",
  email: "Email",
  note: "Reviewer note",
};

export const auditResult: Record<AuditResult, L> = {
  success: { label: "Success", tone: "success" },
  failure: { label: "Failed", tone: "danger" },
  denied: { label: "Denied", tone: "warning" },
};

export const auditTarget: Record<AuditTargetType, string> = {
  customer: "Customer",
  subscription: "Subscription",
  instagram_account: "Instagram account",
  automation: "Automation",
  integration: "Integration",
  testimonial: "Testimonial",
  admin: "Admin",
};

/** Human labels for backend audit action names; unknown actions fall back to the raw name. */
export const auditAction: Record<string, string> = {
  "customer.suspended": "Suspended customer",
  "customer.reactivated": "Reactivated customer",
  "customer.verification_resent": "Resent verification email",
  "customer.viewed": "Viewed customer record",
  "subscription.synced": "Re-synced subscription from Dodo",
  "instagram.force_disconnected": "Force-disconnected Instagram account",
  "automation.admin_paused": "Paused automation",
  "integration.checked": "Re-ran integration check",
  "testimonial.request_evidence": "Requested testimonial evidence",
  "testimonial.request_consent": "Requested testimonial consent",
  "testimonial.approve": "Approved testimonial",
  "testimonial.reject": "Rejected testimonial",
  "testimonial.publish": "Published testimonial",
  "testimonial.unpublish": "Unpublished testimonial",
  "testimonial.evidence_added": "Added testimonial evidence",
  "testimonial.recorded": "Recorded received testimonial",
  "testimonial.submitted": "Customer submitted testimonial",
  "testimonial.consent_given": "Customer gave testimonial consent",
  "testimonial.consent_withdrawn": "Customer withdrew testimonial consent",
  "admin.access_denied": "Admin access denied",
};
export const actionLabel = (a: string) => auditAction[a] ?? a;
