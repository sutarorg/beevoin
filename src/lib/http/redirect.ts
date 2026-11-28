import { NextResponse } from "next/server";

/**
 * Same-origin redirect with a relative `Location` header (RFC 9110 §10.2.2).
 * `new URL(path, request.url)` would use the server's bind address (e.g. 0.0.0.0) behind proxies and
 * preview hosts; a relative Location keeps the browser on the host it actually used.
 * `path` must be an internal path starting with a single "/".
 * For route handlers only — `proxy.ts` (middleware) requires absolute URLs and already sees the real Host.
 */
export function localRedirect(path: string, status: 303 | 307 = 307): NextResponse {
  const safe = path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\") ? path : "/";
  return new NextResponse(null, { status, headers: { Location: safe } });
}
