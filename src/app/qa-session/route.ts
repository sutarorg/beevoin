import { NextResponse, type NextRequest } from "next/server";
import { QA_COOKIE, qaAuthEnabled } from "@/lib/auth/qa";

/**
 * QA ONLY — selects a scenario on the standalone contract server (~/qa/contract-server) for visual testing.
 * Returns 404 unless running `next dev` with BEEVO_QA_AUTH=1. In production builds `qaAuthEnabled()` is always false.
 *   /qa-session?scenario=active&next=/dashboard   ·   /qa-session?clear=1
 */
export function GET(request: NextRequest) {
  if (!qaAuthEnabled()) return new NextResponse("Not found", { status: 404 });
  const sp = request.nextUrl.searchParams;
  const raw = sp.get("next") ?? "";
  const next = /^\/(dashboard|admin)(\/|\?|$)/.test(raw) ? raw : "/dashboard";
  // Relative Location keeps the browser on the host it used (dev binds 0.0.0.0).
  const res = new NextResponse(null, { status: 303, headers: { Location: sp.get("clear") ? "/login" : next } });
  const scenario = sp.get("scenario") ?? "";
  if (sp.get("clear") || !/^[a-z0-9_-]{1,32}$/.test(scenario)) res.cookies.delete(QA_COOKIE);
  else res.cookies.set(QA_COOKIE, scenario, { httpOnly: true, sameSite: "lax", path: "/" });
  return res;
}
