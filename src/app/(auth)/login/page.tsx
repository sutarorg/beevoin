import { LoginForm } from "@/components/forms/AuthForms";
import { pageMetadata } from "@/lib/seo";
import { safeNext } from "@/lib/auth/redirect";
import { supabaseConfig } from "@/lib/supabase/config";
import { AuthNotice } from "@/components/forms/AuthNotice";

export const metadata = pageMetadata({ title: "Log in", description: "Log in to your Beevo account.", path: "/login", noIndex: true });

const reasons: Record<string, { tone: "info" | "warning"; text: string }> = {
  signin: { tone: "info", text: "Log in to continue to your dashboard." },
  expired: { tone: "warning", text: "Your session ended. Log in again to continue where you left off." },
  signed_out: { tone: "info", text: "You’ve been logged out." },
  link_invalid: { tone: "warning", text: "That link has expired or was already used. Log in, or request a new link." },
  deleted: { tone: "info", text: "Your account deletion request has been received and you’ve been logged out." },
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNext(sp.next) : undefined;
  const reason = typeof sp.reason === "string" ? reasons[sp.reason] : undefined;
  return (
    <>
      <h1 className="font-display text-[1.9rem] font-bold tracking-[-0.03em] text-ink-950">Welcome back</h1>
      <p className="mt-2 text-ink-700">Log in to manage your automations.</p>
      {reason ? <AuthNotice tone={reason.tone} className="mt-6">{reason.text}</AuthNotice> : null}
      {!supabaseConfig() ? (
        <AuthNotice tone="pending" className="mt-6" title="Sign-in isn’t connected yet">
          Beevo’s authentication service hasn’t been configured on this site, so logging in isn’t possible yet.
        </AuthNotice>
      ) : null}
      <div className="mt-8"><LoginForm next={next} /></div>
    </>
  );
}
