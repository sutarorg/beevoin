import { NextResponse, type NextRequest } from "next/server";
import { localRedirect } from "@/lib/http/redirect";
import { exportsApi } from "@/lib/api/dashboard";
import { getSession } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/redirect";

/** Streams a ready export from the backend. The customer's token and storage URLs never reach the browser. */
export async function GET(request: NextRequest, ctx: RouteContext<"/dashboard/exports/[id]/download">) {
  const { id } = await ctx.params;
  if (!(await getSession())) return localRedirect(loginUrl("/dashboard/settings", "expired"));
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) return localRedirect("/dashboard/settings?export=unavailable");
  const res = await exportsApi.download(id);
  if (!(res instanceof Response)) {
    if (res.code === "unauthorized") return localRedirect(loginUrl("/dashboard/settings", "expired"));
    return localRedirect(`/dashboard/settings?export=${res.reason === "export_expired" ? "expired" : "unavailable"}`);
  }
  const type = res.headers.get("content-type") ?? "application/zip";
  const safeName = `beevo-export-${id.replace(/[^A-Za-z0-9_-]/g, "")}.${type.includes("json") ? "json" : type.includes("csv") ? "csv" : "zip"}`;
  return new NextResponse(res.body, {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...(res.headers.get("content-length") ? { "Content-Length": res.headers.get("content-length")! } : {}),
    },
  });
}
