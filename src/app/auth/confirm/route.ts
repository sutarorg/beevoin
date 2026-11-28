import type { NextRequest } from "next/server";
import { localRedirect } from "@/lib/http/redirect";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseServer } from "@/lib/supabase/server";
import { confirmDestination } from "@/lib/auth/redirect";
import { site } from "@/lib/site";

/**
 * Supabase email-link landing (signup confirmation, password recovery, email change).
 * Email templates must link to: {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=<type>&next={{ .RedirectTo }}
 * PKCE `?code=` links are also accepted.
 */
const types: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const type = sp.get("type") as EmailOtpType | null;
  // `next` may be a full site URL from {{ .RedirectTo }} and may wrap another /auth/confirm?next=… (see confirmDestination).
  const destination = confirmDestination(sp.get("next"), [site.url, request.nextUrl.origin], type === "recovery" ? "/reset-password" : "/dashboard");
  const fail = type === "recovery" ? "/forgot-password?reason=link_invalid" : "/login?reason=link_invalid";

  const supabase = await createSupabaseServer();
  if (!supabase) return localRedirect(fail);

  const tokenHash = sp.get("token_hash");
  const code = sp.get("code");
  if (tokenHash && type && types.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return localRedirect(destination);
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return localRedirect(destination);
  }
  return localRedirect(fail);
}
