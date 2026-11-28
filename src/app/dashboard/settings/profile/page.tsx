import { profileApi } from "@/lib/api/dashboard";
import { redirectIfUnauthorized } from "@/lib/dashboard/guard";
import { explain } from "@/lib/dashboard/errors";
import { fmtDate } from "@/lib/dashboard/format";
import { logout } from "@/app/actions/auth";
import { resendVerification } from "@/app/actions/dashboard";
import { Badge, Card, CardHeader, DefinitionRow, ErrorState, secondaryBtn } from "@/components/dashboard/ui";
import { ProfileForm } from "@/components/dashboard/SettingsForms";
import { ActionButton } from "@/components/dashboard/ActionButton";
import { RetryButton } from "@/components/dashboard/RetryButton";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const me = await profileApi.me();
  await redirectIfUnauthorized(me);
  if (!me.ok) return <ErrorState error={explain(me)} retry={<RetryButton />} />;
  const p = me.data.profile;
  return (
    <div className="grid gap-6">
      <Card aria-labelledby="profile-title">
        <CardHeader id="profile-title" title="Your details" description="Used for your dashboard, receipts and account notices." />
        <div className="p-5"><ProfileForm name={p.name} /></div>
      </Card>
      <Card aria-labelledby="email-title">
        <CardHeader id="email-title" title="Email address" />
        <dl className="divide-y divide-line px-5">
          <DefinitionRow term="Email">{p.email}</DefinitionRow>
          <DefinitionRow term="Verification">
            <span className="flex flex-wrap items-center gap-3">
              <Badge tone={p.emailVerified ? "success" : "warning"}>{p.emailVerified ? "Verified" : "Not verified"}</Badge>
              {!p.emailVerified ? <ActionButton action={resendVerification} pendingLabel="Sending…" className={`${secondaryBtn} h-9`} successMessage="Verification email sent.">Resend verification email</ActionButton> : null}
            </span>
          </DefinitionRow>
          <DefinitionRow term="Member since">{fmtDate(p.createdAt)}</DefinitionRow>
        </dl>
        <p className="border-t border-line px-5 py-3 text-[0.8rem] text-ink-500">To change your sign-in email, contact support from Settings so we can verify the request.</p>
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="font-semibold text-ink-950">Log out</h2>
          <p className="text-[0.85rem] text-ink-500">End your session on this device.</p>
        </div>
        <form action={logout}><button type="submit" className={secondaryBtn}>Log out</button></form>
      </Card>
    </div>
  );
}
