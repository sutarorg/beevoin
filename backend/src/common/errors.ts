/**
 * Structured API errors. Wire format (matches the frontend client):
 * `{ message, code, fieldErrors?, details: { correlationId, ... } }`.
 */
export type ErrorCode =
  | "validation"
  | "unauthorized"
  | "forbidden"
  | "admin_required"
  | "account_suspended"
  | "email_unverified"
  // Billing
  | "no_subscription"
  | "already_subscribed"
  | "payment_required"
  | "plan_unchanged"
  | "billing_rejected"
  | "export_expired"
  | "not_found"
  | "conflict"
  | "version_conflict"
  | "automation_invalid"
  | "automation_conflict"
  | "rate_limited"
  | "plan_required"
  | "entitlement_exceeded"
  | "feature_not_in_plan"
  | "integration_not_configured"
  | "integration_unavailable"
  | "oauth_state_invalid"
  | "oauth_failed"
  | "signature_invalid"
  | "idempotency_conflict"
  | "unsupported"
  | "payload_too_large"
  | "internal";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly fieldErrors?: Record<string, string>,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export const Errors = {
  validation: (fieldErrors: Record<string, string>, message = "Please fix the highlighted fields.") => new ApiError(422, "validation", message, fieldErrors),
  unauthorized: (message = "Your session has expired. Please sign in again.") => new ApiError(401, "unauthorized", message),
  forbidden: (message = "You don’t have access to this.") => new ApiError(403, "forbidden", message),
  notFound: (what = "That item") => new ApiError(404, "not_found", `${what} wasn’t found.`),
  conflict: (message: string, details?: Record<string, unknown>) => new ApiError(409, "conflict", message, undefined, details),
  versionConflict: () => new ApiError(409, "version_conflict", "This record changed since you opened it. Reload to see the latest version."),
  rateLimited: (retryAfterSec: number) => new ApiError(429, "rate_limited", "Too many requests. Please wait a moment and try again.", undefined, { retryAfterSec }),
  notConfigured: (integration: string) =>
    new ApiError(503, "integration_not_configured", "This feature isn’t available yet because its provider hasn’t been configured.", undefined, { integration }),
  unavailable: (integration: string, message = "A provider we depend on didn’t respond. Nothing was changed; please try again.") =>
    new ApiError(503, "integration_unavailable", message, undefined, { integration }),
};
