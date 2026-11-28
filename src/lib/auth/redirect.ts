/**
 * Validates a post-login destination. Only same-site paths are allowed, so a crafted
 * `?next=` can never send a customer to another origin.
 */
export function safeNext(path: string | null | undefined, fallback = "/dashboard"): string {
  if (!path || typeof path !== "string") return fallback;
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\") || /[\u0000-\u001f]/.test(path)) return fallback;
  try {
    const u = new URL(path, "http://beevo.local");
    if (u.origin !== "http://beevo.local") return fallback;
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return fallback;
  }
}

export function loginUrl(next?: string, reason?: "expired" | "signin" | "signed_out"): string {
  const p = new URLSearchParams();
  if (next) p.set("next", safeNext(next));
  if (reason) p.set("reason", reason);
  const qs = p.toString();
  return qs ? `/login?${qs}` : "/login";
}

/**
 * Destination after a Supabase email link lands on /auth/confirm.
 * `next` arrives from the email template's {{ .RedirectTo }}, which is the full `emailRedirectTo`/`redirectTo` Beevo
 * passed (itself `${site}/auth/confirm?next=<encoded path>` so Supabase's default PKCE template also works).
 * Accepts a same-origin absolute URL or a path, and unwraps one nested /auth/confirm?next=… level — otherwise the
 * customer would be sent to /auth/confirm again without a token and the link would look invalid.
 */
/**
 * `origins` are the origins this site trusts for an absolute `next`: the configured site URL (which the email
 * template links use) and the request's own origin. Behind a proxy or `next start -H 0.0.0.0` the request origin
 * differs from the site URL, so checking it alone dropped the destination (B-002 retest).
 */
export function confirmDestination(nextRaw: string | null, origins: string | string[], fallback: string): string {
  const trusted = new Set((Array.isArray(origins) ? origins : [origins]).map((o) => { try { return new URL(o).origin; } catch { return ""; } }).filter(Boolean));
  let path: string | null = nextRaw;
  try {
    if (nextRaw && /^https?:/i.test(nextRaw)) {
      const u = new URL(nextRaw);
      path = trusted.has(u.origin) ? `${u.pathname}${u.search}` : null;
    }
    if (path && /^\/auth\/confirm(\?|$)/.test(path)) {
      // The template doesn't URL-encode {{ .RedirectTo }}, so the outer parse already decoded the inner value once:
      // take everything after the inner "next=" verbatim (it may contain "&"), decoding only if still encoded.
      const q = path.slice(path.indexOf("?") + 1);
      const i = q.indexOf("next=");
      path = i >= 0 ? q.slice(i + 5) : null;
      if (path && /^%2F/i.test(path)) path = decodeURIComponent(path);
      if (path && /^https?:/i.test(path)) {
        const inner = new URL(path);
        path = trusted.has(inner.origin) ? `${inner.pathname}${inner.search}` : null;
      }
      if (path && /^\/auth\/confirm(\?|$)/.test(path)) path = null; // never loop
    }
  } catch {
    path = null;
  }
  return safeNext(path, fallback);
}

const PLANS = new Set(["starter", "growth", "pro"]);
const INTERVALS = new Set(["monthly", "annual"]);

/**
 * Where a visitor who is already signed in goes when they open /login or /signup (B-009): keep a safe in-app
 * `next`, and keep a plan chosen on the pricing page instead of dropping it on the overview.
 */
export function signedInRedirect(pathname: string, params: URLSearchParams): string {
  if (pathname === "/login") {
    const next = safeNext(params.get("next"), "/dashboard");
    return /^\/(dashboard|admin)(\/|\?|$)/.test(next) ? next : "/dashboard";
  }
  const plan = params.get("plan");
  if (plan && PLANS.has(plan)) {
    const billing = params.get("billing");
    return `/dashboard/billing?plan=${plan}&interval=${billing && INTERVALS.has(billing) ? billing : "monthly"}`;
  }
  return "/dashboard";
}
