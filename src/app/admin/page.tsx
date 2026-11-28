import Link from "next/link";
import { adminApi } from "@/lib/api/admin";
import { requireAdmin } from "@/lib/auth/admin";
import { explain } from "@/lib/dashboard/errors";
import { fmtDate, fmtDateTime, fmtNum } from "@/lib/dashboard/format";
import { adminPaymentStatus, customerStatus, disputeStatus, integrationInfo, integrationStatus, metaClassification } from "@/lib/admin/labels";
import { trustedStatus } from "@/lib/admin/integrations";
import { planName } from "@/lib/admin/format";
import { Badge, Card, EmptyState, ErrorState, PageHeader } from "@/components/dashboard/ui";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { Metric, Money, SectionHeading } from "@/components/admin/bits";

export const metadata = { title: { absolute: "Overview · Beevo admin" } };

export default async function AdminOverviewPage() {
  const gate = await requireAdmin();
  if (!gate.ok) return null;
  const res = await adminApi.overview();

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader
        title="Overview"
        description={res.ok ? <>Live figures from the Beevo backend · generated {fmtDateTime(res.data.generatedAt)}</> : "Live figures from the Beevo backend."}
        actions={<RetryButton label="Refresh" />}
      />
      {!res.ok ? (
        <ErrorState error={explain(res)} retry={<RetryButton />} />
      ) : (
        <Body d={res.data} />
      )}
    </div>
  );
}

function Body({ d }: { d: import("@/lib/api/admin-contracts").AdminOverview }) {
  const problems = d.paymentProblems.failedLast30Days + d.paymentProblems.onHold + d.paymentProblems.openDisputes;
  return (
    <>
      <section aria-label="Key figures" className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
        <Metric label="Registered customers" value={fmtNum(d.customers.total)} note={`${fmtNum(d.customers.verified)} verified · ${fmtNum(d.customers.newLast7Days)} new in 7 days`} href="/admin/customers" />
        <Metric label="Active subscriptions" value={fmtNum(d.subscriptions.active)} note={`${fmtNum(d.subscriptions.onHold)} on hold · ${fmtNum(d.subscriptions.cancelling)} cancelling`} href="/admin/subscriptions?status=active" />
        <Metric
          label="Payment problems"
          value={fmtNum(problems)}
          tone={problems ? "danger" : undefined}
          note={`${fmtNum(d.paymentProblems.failedLast30Days)} failed (30 days) · ${fmtNum(d.paymentProblems.onHold)} on hold · ${fmtNum(d.paymentProblems.openDisputes)} open disputes`}
          href="/admin/payments?status=failed"
        />
        <Metric label="Connected Instagram accounts" value={fmtNum(d.instagram.connected)} note={d.instagram.needsReconnect ? `${fmtNum(d.instagram.needsReconnect)} need reconnecting` : "None need reconnecting"} tone={d.instagram.needsReconnect ? "warning" : undefined} />
        <Metric label="Active automations" value={fmtNum(d.automations.active)} note="Across all customers" />
        <Metric label="Confirmed private replies" value={fmtNum(d.replies.confirmed)} note={`Sent and confirmed since ${fmtDate(d.replies.since)}`} href="/admin/automation-logs?outcome=sent" />
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <SectionHeading id="ov-signups" title="Recent signups" action={<Link href="/admin/customers" className="text-[0.85rem] font-semibold text-violet-700 hover:underline">All customers</Link>} />
          {d.recentSignups.length === 0 ? (
            <EmptyState compact title="No customers yet">Signups appear here as soon as they are created.</EmptyState>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {d.recentSignups.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <Link href={`/admin/customers/${encodeURIComponent(c.id)}`} className="block truncate text-[0.9rem] font-semibold text-ink-950 hover:text-violet-800">{c.name ?? c.email}</Link>
                    <p className="truncate text-[0.78rem] text-ink-500">{c.email} · joined {fmtDate(c.createdAt)}{c.emailVerified ? "" : " · email not verified"}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone={c.plan ? "info" : "neutral"} dot={false}>{c.plan ? planName(c.plan) : "No plan"}</Badge>
                    {c.status !== "active" ? <Badge tone={customerStatus[c.status].tone}>{customerStatus[c.status].label}</Badge> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <SectionHeading id="ov-payments" title="Recent payment events" description="Provider-confirmed (Dodo webhooks)." action={<Link href="/admin/payments" className="text-[0.85rem] font-semibold text-violet-700 hover:underline">All payments</Link>} />
          {d.recentPaymentEvents.length === 0 ? (
            <EmptyState compact title="No payments yet">Payments appear once Dodo confirms them.</EmptyState>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {d.recentPaymentEvents.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[0.9rem] font-semibold text-ink-950"><Money amount={p.amount} currency={p.currency} /> · {p.customer.name ?? p.customer.email}</p>
                    <p className="truncate text-[0.78rem] text-ink-500">{fmtDateTime(p.createdAt)}{p.plan ? ` · ${planName(p.plan)}` : ""}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone={adminPaymentStatus[p.status].tone}>{adminPaymentStatus[p.status].label}</Badge>
                    {p.dispute ? <Badge tone={disputeStatus[p.dispute.status].tone}>{disputeStatus[p.dispute.status].label}</Badge> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <SectionHeading
            id="ov-failures"
            title="Automation failures"
            description={`${fmtNum(d.automationFailures.last24h)} private replies not sent in the last 24 hours.`}
            action={<Link href="/admin/automation-logs?outcome=not_sent" className="text-[0.85rem] font-semibold text-violet-700 hover:underline">Open logs</Link>}
          />
          {d.automationFailures.recent.length === 0 ? (
            <EmptyState compact title="No recent failures">Failed private-reply attempts appear here.</EmptyState>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {d.automationFailures.recent.map((e) => (
                <li key={e.id} className="py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/admin/automation-logs?event=${encodeURIComponent(e.id)}`} className="min-w-0 truncate text-[0.9rem] font-semibold text-ink-950 hover:text-violet-800">{e.summary}</Link>
                    <Badge tone={metaClassification[e.classification].tone}>{metaClassification[e.classification].label}</Badge>
                  </div>
                  <p className="mt-0.5 truncate text-[0.78rem] text-ink-500">{fmtDateTime(e.occurredAt)} · @{e.account.username} · {e.customer.email}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <SectionHeading id="ov-integrations" title="Integration health" description="Green only for a real health check or recorded approval." action={<Link href="/admin/integrations" className="text-[0.85rem] font-semibold text-violet-700 hover:underline">Details</Link>} />
          {d.integrations.length === 0 ? (
            <EmptyState compact title="No checks reported">The backend hasn’t reported any integration checks.</EmptyState>
          ) : (
            <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-x-5 sm:grid-cols-2">
              {d.integrations.map((c) => {
                const s = integrationStatus[trustedStatus(c)];
                return (
                  <li key={c.key} className="flex items-center justify-between gap-2 border-b border-line py-2 text-[0.875rem]">
                    <span className="min-w-0 truncate font-medium text-ink-900">{integrationInfo[c.key]?.label ?? c.key}</span>
                    <Badge tone={s.tone}>{s.label}</Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
