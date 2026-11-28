import "server-only";
import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { adminApi } from "@/lib/api/admin";
import type { AdminSession } from "@/lib/api/admin-contracts";
import type { ActionResult } from "@/lib/dashboard/action-result";
import { explain, type Explained } from "@/lib/dashboard/errors";
import { loginUrl } from "./redirect";
import { requireSession } from "./session";

export type AdminGate = { ok: true; admin: AdminSession } | { ok: false; error: Explained };

/**
 * Server-side admin authorisation. The Beevo API is the only authority (`GET /v1/admin/session`,
 * backed by its own role table). There is no client-side isAdmin flag.
 * - not signed in / session expired → login, returning here afterwards
 * - signed in but not an admin (403/404) → forbidden(): HTTP 403, root forbidden.tsx, no admin shell, no admin data
 * - backend unreachable → { ok: false } so the caller renders an error without any admin data
 * Layouts and pages render in parallel, so EVERY admin page and action calls this before fetching. It is cached per request.
 */
export async function requireAdmin(): Promise<AdminGate> {
  await requireSession();
  const res = await adminApi.session();
  if (res.ok) {
    if (res.data?.role !== "admin") forbidden();
    return { ok: true, admin: res.data };
  }
  if (res.code === "unauthorized") {
    const h = await headers();
    redirect(loginUrl(h.get("x-beevo-path") ?? "/admin", "expired"));
  }
  if (res.code === "forbidden" || res.code === "not_found") forbidden();
  return { ok: false, error: explain(res) };
}

/** For server actions: never throws a redirect into a client transition; returns a mapped failure instead. */
export async function adminActionGate(): Promise<{ ok: true; admin: AdminSession } | { ok: false; result: ActionResult<never> }> {
  const res = await adminApi.session();
  if (res.ok && res.data?.role === "admin") return { ok: true, admin: res.data };
  if (res.ok || res.code === "forbidden" || res.code === "not_found")
    return { ok: false, result: { ok: false, error: { title: "Admin access required", message: "This account isn’t authorised for admin actions. Nothing was changed.", tone: "error" } } };
  return { ok: false, result: { ok: false, error: explain(res) } };
}
