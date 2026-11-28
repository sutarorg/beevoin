import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfig } from "./config";

/**
 * Refreshes the Supabase session cookie and returns whether the request carries a valid (signature-verified) session.
 * Must run getClaims() immediately after creating the client.
 */
export async function updateSession(request: NextRequest): Promise<{ response: NextResponse; authenticated: boolean }> {
  let response = NextResponse.next({ request });
  const cfg = supabaseConfig();
  if (!cfg) return { response, authenticated: false };

  const supabase = createServerClient(cfg.url, cfg.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(toSet, headers) {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  return { response, authenticated: Boolean(data?.claims?.sub) };
}
