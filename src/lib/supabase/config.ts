/** Supabase project settings. Only the public URL and publishable (or legacy anon) key are used in this app — never the service-role key. */
export function supabaseConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)?.trim();
  return url && key ? { url, key } : null;
}

export const AUTH_NOT_CONFIGURED_MESSAGE =
  "Sign-in isn’t available yet because Beevo’s authentication service hasn’t been connected. Nothing was sent or saved.";
