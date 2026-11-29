import type { ApiFailure } from "@/lib/api/types";

/** Where Meta's login (Unified Login or Instagram Business Login) sends the customer back to (must equal META_OAUTH_REDIRECT_URI on the API). */
export const OAUTH_CALLBACK_PATH = "/dashboard/instagram/callback";

const RETURN_OK = /^\/dashboard\/(instagram|automations\/create|automations\/[A-Za-z0-9_-]{1,100})(\?edit=1)?$/;
const PARAM = /^[A-Za-z0-9_-]{1,2000}$/;

export type OAuthOutcome =
  | { status: "success"; accountId: string; permissionsMissing: boolean }
  | { status: "cancelled" }
  | { status: "error"; reason: string };

/** Reads Meta's redirect. Only `access_denied` is a recognised error; anything malformed is a state mismatch. */
export function readCallback(sp: URLSearchParams): { state: string; code: string | null; error: "access_denied" | null } | null {
  const state = sp.get("state") ?? "";
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(state)) return null;
  // Any error from Meta means nothing was granted; the API only needs to know the flow ended without a code.
  if (sp.get("error")) return { state, code: null, error: "access_denied" };
  // Meta appends "#_" to the redirect; browsers don't send fragments, but strip it defensively.
  const code = (sp.get("code") ?? "").replace(/#_$/, "");
  if (!PARAM.test(code)) return null;
  return { state, code, error: null };
}

/** Maps an API failure from POST /v1/instagram/oauth/callback to a reason the Instagram page explains. */
export function reasonFor(res: ApiFailure): string {
  const account = res.fieldErrors?.account;
  if (res.reason === "oauth_state_invalid") return "state_mismatch";
  if (account === "not_professional_account" || account === "account_mismatch" || account === "no_instagram_account") return account;
  if (res.reason === "entitlement_exceeded") return "account_limit_reached";
  if (res.reason === "plan_required" || res.code === "payment_required") return "plan_required";
  if (res.code === "conflict") return "account_already_connected";
  if (res.code === "rate_limited") return "rate_limited";
  return "oauth_failed";
}

export function returnPath(returnTo: string | null | undefined, outcome: OAuthOutcome): string {
  const base = returnTo && RETURN_OK.test(returnTo) ? returnTo : "/dashboard/instagram";
  const params = new URLSearchParams();
  if (outcome.status === "success" && !outcome.permissionsMissing) {
    params.set("connect", "success");
    params.set("account", outcome.accountId);
  } else if (outcome.status === "success") {
    params.set("connect", "error");
    params.set("reason", "permissions_declined");
    params.set("account", outcome.accountId);
  } else if (outcome.status === "cancelled") {
    params.set("connect", "cancelled");
  } else {
    params.set("connect", "error");
    params.set("reason", outcome.reason);
  }
  return `${base}${base.includes("?") ? "&" : "?"}${params.toString()}`;
}
