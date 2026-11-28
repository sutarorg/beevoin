import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";
import { QA_COOKIE, qaScenario } from "@/lib/auth/qa";
import { loginUrl, signedInRedirect } from "@/lib/auth/redirect";

/**
 * Refreshes the Supabase session and guards /dashboard. This is a UX gate only —
 * every dashboard page re-checks the session, and the Beevo API enforces ownership server-side.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // /admin is additionally gated per page by requireAdmin() (backend role check); this only handles "not signed in".
  const isDashboard = pathname === "/dashboard" || pathname.startsWith("/dashboard/") || pathname === "/admin" || pathname.startsWith("/admin/");
  // Lets server components rebuild the intended destination for a login redirect.
  request.headers.set("x-beevo-path", `${pathname}${search}`);

  if (qaScenario(request.cookies.get(QA_COOKIE)?.value)) return NextResponse.next({ request });

  const { response, authenticated } = await updateSession(request);
  if (isDashboard && !authenticated) {
    return NextResponse.redirect(new URL(loginUrl(`${pathname}${search}`, "signin"), request.url));
  }
  if (authenticated && (pathname === "/login" || pathname === "/signup")) {
    return NextResponse.redirect(new URL(signedInRedirect(pathname, request.nextUrl.searchParams), request.url));
  }
  return response;
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin", "/admin/:path*", "/login", "/signup", "/forgot-password", "/reset-password", "/auth/:path*"],
};
