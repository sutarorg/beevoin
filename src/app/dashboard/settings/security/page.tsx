import { getSession } from "@/lib/auth/session";
import { supabaseConfig } from "@/lib/supabase/config";
import { signOutEverywhere } from "@/app/actions/dashboard";
import { Card, CardHeader, Notice, secondaryBtn } from "@/components/dashboard/ui";
import { ChangePasswordForm, DeleteAccountForm } from "@/components/dashboard/SettingsForms";
import { IconLock } from "@/components/ui/Icons";

export const metadata = { title: "Security" };

export default async function SecurityPage() {
  const session = await getSession();
  const authReady = Boolean(supabaseConfig());
  return (
    <div className="grid gap-6">
      {!authReady ? <Notice tone="pending" title="Authentication service not connected">Password and session controls work once Supabase Auth is configured for this site.</Notice> : null}
      <Card aria-labelledby="pw-title">
        <CardHeader id="pw-title" title="Change password" icon={<IconLock className="size-4.5" aria-hidden="true" />} description="You may be asked to confirm with a code sent to your email." />
        <div className="p-5"><ChangePasswordForm /></div>
      </Card>
      <Card aria-labelledby="sess-title">
        <CardHeader id="sess-title" title="Sessions" description="Sessions refresh automatically while you use Beevo and end after a period of inactivity. If yours ends, you’ll be asked to log in and returned to the page you were on." />
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-[0.9rem] text-ink-700">Signed in as <span className="font-semibold text-ink-950">{session?.email ?? "—"}</span></p>
          <form action={signOutEverywhere}><button type="submit" className={secondaryBtn}>Log out of all devices</button></form>
        </div>
      </Card>
      <Card aria-labelledby="del-title" className="border-coral-600/25">
        <CardHeader id="del-title" title="Delete account" description="Permanently remove your Beevo account." />
        <div className="grid gap-4 p-5">
          <ul className="grid list-disc gap-1.5 pl-5 text-[0.875rem] leading-relaxed text-ink-700">
            <li>Your subscription is cancelled, so it won’t renew. Payments already made are non-refundable.</li>
            <li>Instagram connections are revoked and all automations stop.</li>
            <li>Your data is deleted as described in the privacy policy; some records may be kept where the law requires (for example, payment records).</li>
            <li>This can’t be undone. Export your data first if your plan includes it.</li>
          </ul>
          <DeleteAccountForm email={session?.email ?? null} />
        </div>
      </Card>
    </div>
  );
}
