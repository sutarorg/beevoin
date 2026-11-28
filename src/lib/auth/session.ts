import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/supabase/server";
import { QA_COOKIE, qaScenario } from "./qa";
import { loginUrl } from "./redirect";

export interface Session {
  userId: string;
  email: string | null;
  /** Forwarded to the Beevo API as a Bearer token. Never sent to the browser by this app. */
  accessToken: string;
  source: "supabase" | "qa";
}

/** Returns the verified customer session for this request, or null. Cached per request. */
export const getSession = cache(async (): Promise<Session | null> => {
  const qa = qaScenario((await cookies()).get(QA_COOKIE)?.value);
  if (qa) return { userId: `qa-${qa}`, email: "qa.tester@example.test", accessToken: `qa.${qa}`, source: "qa" };

  const supabase = await createSupabaseServer();
  if (!supabase) return null;
  // getClaims() verifies the JWT signature; only then do we read the access token to forward.
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) return null;
  const { data } = await supabase.auth.getSession();
  if (!data.session?.access_token) return null;
  return { userId: claims.sub, email: (claims.email as string | undefined) ?? null, accessToken: data.session.access_token, source: "supabase" };
});

/** Use at the top of every dashboard layout/page/action. Redirects to login, preserving the destination. */
export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (session) return session;
  const h = await headers();
  redirect(loginUrl(h.get("x-beevo-path") ?? "/dashboard", "signin"));
}
