/**
 * Allow-lists for the external pages Beevo sends customers to (Instagram authorisation, Dodo checkout/payment pages).
 * The backend supplies these URLs; the web app only follows official provider hosts over https.
 *
 * QA exception (local testing only): when BEEVO_QA_EMULATOR_ORIGIN is set to a *loopback* http origin
 * (e.g. http://localhost:54321) and this is not a Vercel production deployment, URLs on exactly that origin are
 * also accepted so the full journey can run against the local provider emulators. A non-loopback value is ignored,
 * so this can never send a customer to a third-party host.
 */
const META_HOSTS = ["www.instagram.com", "instagram.com", "api.instagram.com", "www.facebook.com", "facebook.com"];

export function qaEmulatorOrigin(env: Record<string, string | undefined> = process.env): string | null {
  const raw = env.BEEVO_QA_EMULATOR_ORIGIN?.trim();
  if (!raw || env.VERCEL_ENV === "production") return null;
  try {
    const u = new URL(raw);
    if (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1")) return u.origin;
  } catch {
    // ignored
  }
  return null;
}

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

function isEmulator(u: URL, env: Record<string, string | undefined>): boolean {
  const origin = qaEmulatorOrigin(env);
  return origin !== null && u.origin === origin;
}

export function isMetaAuthorizeUrl(url: string, env: Record<string, string | undefined> = process.env): boolean {
  const u = parse(url);
  if (!u) return false;
  if (isEmulator(u, env)) return true;
  return u.protocol === "https:" && META_HOSTS.includes(u.hostname);
}

export function isDodoUrl(url: string, env: Record<string, string | undefined> = process.env): boolean {
  const u = parse(url);
  if (!u) return false;
  if (isEmulator(u, env)) return true;
  return u.protocol === "https:" && (u.hostname === "dodopayments.com" || u.hostname.endsWith(".dodopayments.com"));
}
