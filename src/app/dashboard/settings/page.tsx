import Link from "next/link";
import { exportsApi, instagramApi, profileApi } from "@/lib/api/dashboard";
import { redirectIfUnauthorized } from "@/lib/dashboard/guard";
import { explain } from "@/lib/dashboard/errors";
import { getPlan } from "@/content/pricing";
import { Badge, Card, CardHeader, ErrorState, ExplainedNotice, Notice } from "@/components/dashboard/ui";
import { ExportLocked, ExportPanel } from "@/components/dashboard/ExportPanel";
import { SupportTicketForm } from "@/components/dashboard/SettingsForms";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { IconDownload, IconMail, IconStar, IconUser, IconLock, IconArrowRight } from "@/components/ui/Icons";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: PageProps<"/dashboard/settings">) {
  const sp = await searchParams;
  const me = await profileApi.me();
  await redirectIfUnauthorized(me);
  if (!me.ok) return <ErrorState error={explain(me)} retry={<RetryButton />} />;

  const ent = me.data.subscription?.status === "active" || me.data.subscription?.status === "on_hold" ? me.data.subscription.entitlements : null;
  const [exportsRes, accounts] = await Promise.all([ent?.dataExport ? exportsApi.list() : Promise.resolve(null), instagramApi.list()]);
  const planName = me.data.subscription ? getPlan(me.data.subscription.plan)?.name : null;

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <QuickLink href="/dashboard/settings/profile" icon={<IconUser className="size-4.5" aria-hidden="true" />} title="Profile" text={`${me.data.profile.name ?? "Add your name"} · ${me.data.profile.email}`} />
        <QuickLink href="/dashboard/settings/security" icon={<IconLock className="size-4.5" aria-hidden="true" />} title="Security" text="Password, sessions and account deletion" />
        <QuickLink href="/dashboard/settings/feedback" icon={<IconStar className="size-4.5" aria-hidden="true" />} title="Share feedback" text="Tell us how Beevo works for you" />
      </div>

      <Card aria-labelledby="export-title">
        <CardHeader
          id="export-title"
          title="Data export"
          icon={<IconDownload className="size-4.5" aria-hidden="true" />}
          description="A copy of your Beevo data: profile, connected account details, automations, private-reply settings and delivery history. Access tokens and internal credentials are never included."
          action={ent ? <Badge tone={ent.dataExport ? "success" : "neutral"}>{ent.dataExport ? "Included in your plan" : "Not included"}</Badge> : undefined}
        />
        <div className="p-5">
          {sp.export === "expired" ? <Notice tone="warning" title="That download has expired" className="mb-4" live>Request a new export below.</Notice> : null}
          {sp.export === "unavailable" ? <Notice tone="warning" title="That export couldn’t be downloaded" className="mb-4" live>Try again in a moment or request a new export.</Notice> : null}
          {!ent ? (
            <Notice tone="info" title="Data export needs an active Growth or Pro plan" action={<Link href="/dashboard/billing#plans" className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10">View plans</Link>}>
              Choose a plan that includes exports to download a copy of your data.
            </Notice>
          ) : !ent.dataExport ? (
            <ExportLocked />
          ) : exportsRes && !exportsRes.ok ? (
            <ExplainedNotice error={explain(exportsRes)} retry={<RetryButton />} />
          ) : (
            <ExportPanel initial={exportsRes?.ok ? exportsRes.data : []} />
          )}
        </div>
      </Card>

      <Card aria-labelledby="support-title">
        <CardHeader
          id="support-title"
          title="Contact support"
          icon={<IconMail className="size-4.5" aria-hidden="true" />}
          description="Requests from here are linked to your account, so we can see your plan and settings."
          action={ent?.prioritySupport ? <Badge tone="info"><IconStar className="size-3" aria-hidden="true" />Priority support</Badge> : undefined}
        />
        <div className="grid gap-4 p-5">
          {ent?.prioritySupport ? (
            <p className="rounded-xl bg-lavender-50 p-3 text-[0.85rem] text-ink-800 ring-1 ring-inset ring-lavender-200">Your {planName} plan includes priority support, so your requests are handled ahead of standard requests.</p>
          ) : null}
          <SupportTicketForm accounts={accounts.ok ? accounts.data.map((a) => ({ id: a.id, username: a.username })) : []} />
          <p className="text-[0.8rem] text-ink-500">Looking for answers first? Browse the <Link href="/help" className="font-semibold text-violet-700 hover:underline">help centre</Link> or <Link href="/faq" className="font-semibold text-violet-700 hover:underline">FAQ</Link>.</p>
        </div>
      </Card>
    </div>
  );
}

function QuickLink({ href, icon, title, text }: { href: string; icon: React.ReactNode; title: string; text: string }) {
  return (
    <Link href={href} className="group flex items-center gap-3 rounded-[18px] border border-line bg-white p-4 shadow-[0_1px_2px_rgb(14_11_43/0.04)] transition-colors hover:border-lavender-300">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-lavender-50 text-violet-700 ring-1 ring-lavender-200">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink-950 group-hover:text-violet-800">{title}</span>
        <span className="block truncate text-[0.85rem] text-ink-500">{text}</span>
      </span>
      <IconArrowRight className="size-4 text-ink-300 group-hover:text-violet-700" aria-hidden="true" />
    </Link>
  );
}
