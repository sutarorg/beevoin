import Link from "next/link";
import { overviewApi, profileApi } from "@/lib/api/dashboard";
import { redirectIfUnauthorized } from "@/lib/dashboard/guard";
import { explain } from "@/lib/dashboard/errors";
import { alertCopy } from "@/lib/dashboard/alerts";
import { fmtNum, fmtPeriod, greeting } from "@/lib/dashboard/format";
import { subscriptionUsable } from "@/lib/dashboard/labels";
import { Badge, Card, CardHeader, EmptyState, ErrorState, Notice, PageHeader, Meter, TextLink, primaryBtn, secondaryBtn } from "@/components/dashboard/ui";
import { AutomationMiniRow, DeliveryList, PlanPanel } from "@/components/dashboard/bits";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { IconBolt, IconReply, IconUser, IconArrowRight, IconClock, IconShield } from "@/components/ui/Icons";
import type { Overview } from "@/lib/api/dashboard-contracts";

export const metadata = { title: "Overview" };

export default async function OverviewPage() {
  const [me, ov] = await Promise.all([profileApi.me(), overviewApi.get()]);
  await redirectIfUnauthorized(ov);
  const name = me.ok ? me.data.profile.name : null;

  if (!ov.ok)
    return (
      <div className="grid gap-6">
        <PageHeader eyebrow={greeting(name)} title="Overview" />
        <ErrorState error={explain(ov)} retry={<RetryButton />} />
      </div>
    );

  const o = ov.data;
  const usable = subscriptionUsable(o.subscription);
  const noAccounts = o.accounts.total === 0;
  const healthy = o.accounts.needsAttention === 0 && o.accounts.connected > 0;

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow={greeting(name)}
        title="Overview"
        description="Your Instagram connection, running automations and plan usage at a glance."
        actions={
          <Link href="/dashboard/automations/create" className={primaryBtn}>
            <IconBolt className="size-4" aria-hidden="true" />Create automation
          </Link>
        }
      >
        <div className="mt-3 flex flex-wrap gap-2">
          {noAccounts ? (
            <Badge tone="neutral">No Instagram account connected</Badge>
          ) : healthy ? (
            <Badge tone="success">Instagram connection healthy</Badge>
          ) : (
            <Badge tone="danger">{o.accounts.needsAttention} account{o.accounts.needsAttention === 1 ? "" : "s"} need{o.accounts.needsAttention === 1 ? "s" : ""} attention</Badge>
          )}
          {o.subscription ? null : <Badge tone="warning">No active plan</Badge>}
        </div>
      </PageHeader>

      {o.alerts.length ? (
        <section aria-label="Action needed" className="grid gap-3">
          {o.alerts.map((a) => {
            const c = alertCopy(a);
            return (
              <Notice key={a.id} tone={c.tone} title={c.title} action={c.action ? <Link href={c.action.href} className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10 hover:bg-white/80">{c.action.label}</Link> : undefined}>
                {c.message}
              </Notice>
            );
          })}
        </section>
      ) : null}

      {!o.subscription ? <ChoosePlan /> : null}

      <Metrics o={o} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="grid min-w-0 content-start gap-6">
          {noAccounts ? (
            <Card aria-labelledby="connect-title">
              <EmptyState
                mascot="send"
                title="Connect your Instagram account"
                actions={<Link href="/dashboard/instagram" className={primaryBtn}>Connect Instagram</Link>}
              >
                <p>Beevo works with Instagram <strong className="font-semibold text-ink-950">Professional accounts</strong> (Business or Creator). You’ll sign in on Meta’s own page (with Instagram or Facebook), choose your business portfolio and Instagram account, and approve access. Beevo never asks for your password.</p>
              </EmptyState>
              <span id="connect-title" className="sr-only">Instagram connection required</span>
            </Card>
          ) : null}

          <Card aria-labelledby="auto-title">
            <CardHeader
              id="auto-title"
              title="Automations"
              icon={<IconBolt className="size-4.5" aria-hidden="true" />}
              description={`${o.automations.active} active · ${o.automations.paused} paused · ${o.automations.draft} draft${o.automations.withIssues ? ` · ${o.automations.withIssues} need${o.automations.withIssues === 1 ? "s" : ""} attention` : ""}`}
              action={o.automations.recent.length ? <TextLink href="/dashboard/automations">View all</TextLink> : undefined}
            />
            {o.automations.recent.length ? (
              <ul className="grid gap-0.5 p-2">{o.automations.recent.map((a) => <AutomationMiniRow key={a.id} a={a} />)}</ul>
            ) : (
              <EmptyState
                compact
                icon={<IconBolt className="size-5" aria-hidden="true" />}
                title="No automations yet"
                actions={<Link href="/dashboard/automations/create" className={noAccounts ? secondaryBtn : primaryBtn}>Create your first automation</Link>}
              >
                <p>Pick an eligible post, choose “any comment” or keywords, and write the one private reply people receive.{noAccounts ? " Connect Instagram first so Beevo can list your posts." : ""}</p>
              </EmptyState>
            )}
          </Card>

          <Card aria-labelledby="activity-title">
            <CardHeader id="activity-title" title="Recent activity" icon={<IconClock className="size-4.5" aria-hidden="true" />} description="Latest delivery results across your automations." />
            {o.recentActivity.length ? (
              <DeliveryList events={o.recentActivity} />
            ) : (
              <EmptyState compact icon={<IconReply className="size-5" aria-hidden="true" />} title="No activity yet">
                <p>When someone comments on a post with an active automation, the result — sent, skipped or not sent — appears here.</p>
              </EmptyState>
            )}
          </Card>
        </div>

        <div className="grid content-start gap-6">
          <PlanPanel subscription={o.subscription} usage={o.usage} />
          {usable && !noAccounts ? (
            <Card className="p-5">
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-mint-50 text-mint-700 ring-1 ring-mint-500/30"><IconShield className="size-4.5" aria-hidden="true" /></span>
                <div className="text-[0.85rem] leading-relaxed text-ink-700">
                  <p className="font-semibold text-ink-950">How delivery works</p>
                  <p className="mt-1">Each matching comment can receive one private reply, within Instagram’s 7-day window. Non-followers find it in their message requests.</p>
                </div>
              </div>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ChoosePlan() {
  return (
    <Card className="relative overflow-hidden">
      <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(60%_120%_at_100%_0%,rgba(194,59,212,0.10),transparent_60%),radial-gradient(60%_120%_at_0%_100%,rgba(109,74,255,0.10),transparent_60%)]" />
      <div className="relative flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 className="font-display text-[1.1rem] font-bold tracking-[-0.02em] text-ink-950">Choose a plan to activate Beevo</h2>
          <p className="mt-1 max-w-xl text-[0.9rem] leading-relaxed text-ink-700">Automations only run with a paid plan. Your plan becomes active once our payment provider confirms the payment — there’s no free plan or trial.</p>
        </div>
        <Link href="/dashboard/billing#plans" className={primaryBtn}>See plans <IconArrowRight className="size-4" aria-hidden="true" /></Link>
      </div>
    </Card>
  );
}

function Metrics({ o }: { o: Overview }) {
  const u = o.usage;
  return (
    <section aria-label="Plan usage" className="grid gap-4 md:grid-cols-3">
      <Metric
        icon={<IconUser className="size-4.5" aria-hidden="true" />}
        label="Connected accounts"
        value={u ? u.instagramAccounts.used : o.accounts.total}
        limit={u?.instagramAccounts.limit}
        note={o.accounts.needsAttention ? `${o.accounts.needsAttention} need${o.accounts.needsAttention === 1 ? "s" : ""} attention` : undefined}
        noteTone="danger"
        action={{ href: "/dashboard/instagram", label: o.accounts.total ? "Manage accounts" : "Connect Instagram" }}
      />
      <Metric
        icon={<IconBolt className="size-4.5" aria-hidden="true" />}
        label="Active automations"
        value={o.automations.active}
        limit={u?.activeAutomations.limit}
        action={{ href: o.automations.active + o.automations.paused + o.automations.draft ? "/dashboard/automations" : "/dashboard/automations/create", label: o.automations.active + o.automations.paused + o.automations.draft ? "Manage automations" : "Create automation" }}
      />
      <Metric
        icon={<IconReply className="size-4.5" aria-hidden="true" />}
        label="Successful private replies"
        critical
        value={u?.successfulReplies.used ?? 0}
        limit={u?.successfulReplies.limit}
        note={u ? `${fmtNum(Math.max(0, u.successfulReplies.limit - u.successfulReplies.used))} remaining · ${fmtPeriod(u.period.start, u.period.end)}` : undefined}
        action={{ href: "/dashboard/billing", label: "View billing" }}
      />
    </section>
  );
}

function Metric({ icon, label, value, limit, note, noteTone, critical, action }: { icon: React.ReactNode; label: string; value: number; limit?: number; note?: string; noteTone?: "danger"; critical?: boolean; action: { href: string; label: string } }) {
  return (
    <Card as="div" className="flex flex-col gap-3 p-5">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-lg bg-lavender-50 text-violet-700 ring-1 ring-lavender-200">{icon}</span>
        <h2 className="text-[0.875rem] font-semibold text-ink-700">{label}</h2>
      </div>
      <p className="font-display text-[1.75rem] font-bold leading-none tracking-[-0.03em] text-ink-950 tabular-nums">
        {fmtNum(value)}
        <span className="ml-1 text-[0.95rem] font-semibold text-ink-500">{limit !== undefined ? `/ ${fmtNum(limit)}` : ""}</span>
      </p>
      {limit !== undefined ? <Meter used={value} limit={limit} label={label} size="sm" critical={critical} /> : <p className="text-[0.8rem] text-ink-500">Allowance appears once a plan is active.</p>}
      {note ? <p className={noteTone === "danger" ? "text-[0.8rem] font-medium text-coral-600" : "text-[0.8rem] text-ink-500"}>{note}</p> : null}
      <TextLink href={action.href} className="mt-auto">{action.label} <IconArrowRight className="size-3.5" aria-hidden="true" /></TextLink>
    </Card>
  );
}
