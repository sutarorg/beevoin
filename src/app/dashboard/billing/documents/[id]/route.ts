import { NextResponse, type NextRequest } from "next/server";
import { localRedirect } from "@/lib/http/redirect";
import { billingApi } from "@/lib/api/dashboard";
import { getSession } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/redirect";

/**
 * Opens a provider-hosted invoice or receipt. The backend returns a fresh, short-lived URL for a payment
 * the customer owns; this handler only redirects to https URLs.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/dashboard/billing/documents/[id]">) {
  const { id } = await ctx.params;
  const kind = request.nextUrl.searchParams.get("kind") === "receipt" ? "receipt" : "invoice";
  if (!(await getSession())) return localRedirect(loginUrl("/dashboard/billing", "expired"));
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) return localRedirect("/dashboard/billing?document=unavailable");
  const res = await billingApi.paymentDocument(id, kind);
  if (res.ok) {
    try {
      const u = new URL(res.data.url);
      if (u.protocol === "https:") return NextResponse.redirect(u);
    } catch {}
  }
  if (!res.ok && res.code === "unauthorized") return localRedirect(loginUrl("/dashboard/billing", "expired"));
  return localRedirect("/dashboard/billing?document=unavailable");
}
