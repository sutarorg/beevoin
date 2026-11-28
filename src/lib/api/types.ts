/**
 * Shared result contract for every Beevo API call made by the website.
 * There are no mock responses: a call either reaches the real backend or reports why it couldn't.
 */
export type ApiErrorCode =
  | "validation" // input failed validation (client or server)
  | "not_configured" // BEEVO_API_URL is not set — the backend service is not connected to this site yet
  | "unavailable" // backend unreachable, timed out or returned 5xx
  | "unauthorized" // wrong credentials, or the session is missing/expired (HTTP 401)
  | "forbidden" // authenticated, but not allowed to access this resource (HTTP 403)
  | "not_found" // resource doesn't exist or isn't owned by this customer (HTTP 404)
  | "payment_required" // subscription inactive or plan doesn't include this (HTTP 402)
  | "conflict" // e.g. email already registered
  | "rate_limited"
  | "unknown";

export type FieldErrors<F extends string = string> = Partial<Record<F, string>>;

export type ApiResult<T> =
  | { ok: true; data: T }
  | ApiFailure;

/**
 * `reason` is the backend's machine-readable domain code (e.g. "version_conflict",
 * "account_disconnected"). The UI maps it to a clear customer action — see src/lib/dashboard/errors.ts.
 */
export interface ApiFailure {
  ok: false;
  code: ApiErrorCode;
  message: string;
  reason?: string;
  fieldErrors?: FieldErrors;
  details?: Record<string, unknown>;
}

/** State returned by server actions to `useActionState`. */
export type FormState<F extends string = string> =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; code: ApiErrorCode; message: string; fieldErrors?: FieldErrors<F>; values?: Partial<Record<F, string>>; reason?: string };

export const idle: FormState = { status: "idle" };
