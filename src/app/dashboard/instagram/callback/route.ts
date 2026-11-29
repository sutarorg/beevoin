import type { NextRequest } from "next/server";
import { localRedirect } from "@/lib/http/redirect";
import { getSession } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/redirect";
import { instagramApi } from "@/lib/api/dashboard";
import { readCallback, reasonFor, returnPath } from "@/lib/instagram/oauth-return";

/**
 * Meta login redirect URI (META_OAUTH_REDIRECT_URI) for Unified Login and Instagram Business Login. The browser arrives here with `code` + `state`
 * (or `error=access_denied`). The code is handed to the Beevo API with the customer's session; the API verifies the
 * single-use state belongs to this customer, exchanges the code and stores the token. Success is only claimed after
 * the API confirms it, and the Instagram page re-checks the account list before showing it.
 */
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return localRedirect(loginUrl("/dashboard/instagram", "expired"));
  const cb = readCallback(request.nextUrl.searchParams);
  if (!cb) return localRedirect(returnPath(null, { status: "error", reason: "state_mismatch" }));

  const res = await instagramApi.completeOAuth(cb);
  if (!res.ok) {
    if (res.code === "unauthorized") return localRedirect(loginUrl("/dashboard/instagram", "expired"));
    return localRedirect(returnPath(null, { status: "error", reason: reasonFor(res) }));
  }
  const { accountId, returnTo, status } = res.data;
  if (status === "cancelled" || !accountId) return localRedirect(returnPath(returnTo, { status: "cancelled" }));
  const list = await instagramApi.list();
  const acc = list.ok ? list.data.find((a) => a.id === accountId) : undefined;
  return localRedirect(returnPath(returnTo, { status: "success", accountId, permissionsMissing: acc?.permissionStatus === "missing" }));
}
