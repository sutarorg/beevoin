import { ForgotPasswordForm } from "@/components/forms/AuthForms";
import { AuthNotice } from "@/components/forms/AuthNotice";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Forgot password", description: "Request a link to reset your Beevo password.", path: "/forgot-password", noIndex: true });

export default async function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  const sp = await searchParams;
  return (
    <>
      <h1 className="font-display text-[1.9rem] font-bold tracking-[-0.03em] text-ink-950">Reset your password</h1>
      <p className="mt-2 text-ink-700">Enter your account email and we’ll send you a reset link.</p>
      {sp.reason === "link_invalid" ? <AuthNotice tone="warning" className="mt-6">That reset link has expired or was already used. Request a new one below.</AuthNotice> : null}
      <div className="mt-8"><ForgotPasswordForm /></div>
    </>
  );
}
