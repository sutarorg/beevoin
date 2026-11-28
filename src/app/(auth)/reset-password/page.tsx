import Link from "next/link";
import { ResetPasswordForm } from "@/components/forms/AuthForms";
import { pageMetadata } from "@/lib/seo";
import { createSupabaseServer } from "@/lib/supabase/server";

export const metadata = pageMetadata({ title: "Choose a new password", description: "Set a new password for your Beevo account.", path: "/reset-password", noIndex: true });

/** Reached via /auth/confirm, which exchanges the emailed recovery link for a short-lived session. */
export default async function ResetPasswordPage() {
  const supabase = await createSupabaseServer();
  const { data } = supabase ? await supabase.auth.getClaims() : { data: null };
  const hasRecoverySession = Boolean(data?.claims?.sub);
  return (
    <>
      <h1 className="font-display text-[1.9rem] font-bold tracking-[-0.03em] text-ink-950">Choose a new password</h1>
      {hasRecoverySession ? (
        <>
          <p className="mt-2 text-ink-700">Use at least 10 characters, with a letter and a number.</p>
          <div className="mt-8"><ResetPasswordForm /></div>
        </>
      ) : (
        <div className="mt-6 rounded-2xl border border-line bg-mist p-5 text-[0.95rem] leading-relaxed text-ink-700">
          <p className="font-semibold text-ink-950">This page needs a valid reset link</p>
          <p className="mt-1.5">Open the link from your password reset email on this device. Links expire after a short time and work once.</p>
          <Link href="/forgot-password" className="mt-4 inline-flex h-11 items-center rounded-full bg-violet-700 px-5 font-semibold text-white hover:bg-violet-800">Request a reset link</Link>
        </div>
      )}
    </>
  );
}
