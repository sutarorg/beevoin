import "server-only";
import type { ApiFailure, ApiResult } from "./types";

/**
 * Server-side HTTP client for the Beevo backend.
 * The base URL comes from BEEVO_API_URL. When it is not set, every call returns
 * `not_configured` — the site never pretends a request succeeded.
 * Authenticated calls forward the customer's Supabase access token as a Bearer token;
 * the backend must verify it and enforce ownership on every resource (Phase 5).
 */
const TIMEOUT_MS = 10_000;

export function apiBaseUrl(): string | null {
  const v = process.env.BEEVO_API_URL?.trim();
  return v ? v.replace(/\/$/, "") : null;
}

export const NOT_CONNECTED_MESSAGE =
  "This service isn't connected yet, so nothing was sent or saved. Please try again once Beevo has launched.";

export type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** Access token for authenticated customer calls. */
  token?: string;
  query?: Query;
}

export function buildUrl(base: string, path: string, query?: Query): string {
  const url = new URL(`${base}${path}`);
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  return url.toString();
}

type ErrorBody = { message?: string; code?: string; fieldErrors?: Record<string, string>; details?: Record<string, unknown> } | null;

export function failureFromStatus(status: number, json: ErrorBody): ApiFailure {
  const message = json?.message ?? "Something went wrong. Please try again.";
  const extra = { reason: json?.code, details: json?.details, fieldErrors: json?.fieldErrors };
  if (status === 400 || status === 422) return { ok: false, code: "validation", message, ...extra };
  if (status === 401) return { ok: false, code: "unauthorized", message, ...extra };
  if (status === 402) return { ok: false, code: "payment_required", message, ...extra };
  if (status === 403) return { ok: false, code: "forbidden", message, ...extra };
  if (status === 404) return { ok: false, code: "not_found", message, ...extra };
  if (status === 409) return { ok: false, code: "conflict", message, ...extra };
  if (status === 429) return { ok: false, code: "rate_limited", message: "Too many attempts. Please wait a moment and try again.", ...extra };
  if (status >= 500) return { ok: false, code: "unavailable", message: "Beevo is temporarily unavailable. Please try again shortly.", reason: json?.code, details: json?.details };
  return { ok: false, code: "unknown", message, ...extra };
}

export async function apiRequest<T>(path: string, init: RequestOptions = {}): Promise<ApiResult<T>> {
  const base = apiBaseUrl();
  if (!base) return { ok: false, code: "not_configured", message: NOT_CONNECTED_MESSAGE };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const method = init.method ?? "POST";
  try {
    const res = await fetch(buildUrl(base, path, init.query), {
      method,
      headers: {
        Accept: "application/json",
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
      cache: "no-store",
    });
    if (res.status === 204) return { ok: true, data: null as T };
    const json = (await res.json().catch(() => null)) as ({ data?: T } & NonNullable<ErrorBody>) | null;
    if (res.ok) return { ok: true, data: (json?.data ?? null) as T };
    return failureFromStatus(res.status, json);
  } catch {
    return { ok: false, code: "unavailable", message: "We couldn't reach Beevo. Check your connection and try again." };
  } finally {
    clearTimeout(timer);
  }
}

/** Raw streaming fetch (file downloads). Returns the upstream Response, or a failure. */
export async function apiFetchRaw(path: string, token: string): Promise<Response | ApiFailure> {
  const base = apiBaseUrl();
  if (!base) return { ok: false, code: "not_configured", message: NOT_CONNECTED_MESSAGE };
  try {
    const res = await fetch(buildUrl(base, path), { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(60_000) });
    if (res.ok) return res;
    return failureFromStatus(res.status, (await res.json().catch(() => null)) as ErrorBody);
  } catch {
    return { ok: false, code: "unavailable", message: "We couldn't reach Beevo. Check your connection and try again." };
  }
}

/** Multipart POST (file uploads, e.g. testimonial evidence). The file is streamed to the backend; nothing is stored by this app. */
export async function apiRequestMultipart<T>(path: string, form: FormData, token: string): Promise<ApiResult<T>> {
  const base = apiBaseUrl();
  if (!base) return { ok: false, code: "not_configured", message: NOT_CONNECTED_MESSAGE };
  try {
    const res = await fetch(buildUrl(base, path), {
      method: "POST",
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      body: form,
      cache: "no-store",
      signal: AbortSignal.timeout(60_000),
    });
    if (res.status === 204) return { ok: true, data: null as T };
    const json = (await res.json().catch(() => null)) as ({ data?: T } & NonNullable<ErrorBody>) | null;
    if (res.ok) return { ok: true, data: (json?.data ?? null) as T };
    return failureFromStatus(res.status, json);
  } catch {
    return { ok: false, code: "unavailable", message: "We couldn't reach Beevo. Check your connection and try again." };
  }
}
