import Link from "next/link";
import { Suspense } from "react";
import { adminApi } from "@/lib/api/admin";
import type { AdminSubscription, SubscriptionQuery, SubscriptionSort } from "@/lib/api/admin-contracts";
import type { SubscriptionStatus } from "@/lib/api/dashboard-contracts";
import type { BillingInterval, PlanId } from "@/content/pricing";
import { requireAdmin } from "@/lib/auth/admin";
import { explain } from "@/lib/dashboard/errors";
import { fmtDate, fmtDateTime, fmtPeriod } from "@/lib/dashboard/format";
import { subscriptionStatus } from "@/lib/dashboard/labels";
import { intervalLabel, planName } from "@/lib/admin/format";
import { idOf, isFiltered, pageOf, pick, text, type SP } from "@/lib/admin/query";
import { Badge, Card, EmptyState, ErrorState, PageHeader, secondaryBtn } from "@/components/dashboard/ui";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { AdminToolbar } from "@/components/admin/AdminToolbar";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Pager } from "@/components/admin/Pager";
import { CopyText } from "@/components/admin/CopyText";
import { CustomerCell, Money, ProviderRef } from "@/components/admin/bits";
import { IconRepeat } from "@/components/ui/Icons";

export const metadata = { title: "Subscriptions" };

const PAGE_SIZE = 25;
const STATUSES: SubscriptionStatus[] = ["active", "pending", "on_hold", "cancelled", "failed", "expired"];
const PLANS: PlanId[] = ["starter", "growth", "pro"];
const INTERVALS: BillingInterval[] = ["monthly", "annual"];
const SORTS: SubscriptionSort[] = ["created_desc", "period_end_asc", "amount_desc"];

export default async function SubscriptionsPage({ searchParams }: PageProps<"/admin/subscriptions">) {
  const gate = await requireAdmin();
  if (!gate.ok) return null;
  const sp = (await searchParams) as SP;
  const customerId = idOf(sp, "customerId");
  const query: SubscriptionQuery = {
    q: text(sp, "q"),
    status: pick(sp, "status", STATUSES),
    plan: pick(sp, "plan", PLANS),
    interval: pick(sp, "interval", INTERVALS),
    cancelling: pick(sp, "cancelling", ["yes", "no"] as const),
    customerId,
    sort: pick(sp, "sort", SORTS) ?? "created_desc",
    page: pageOf(sp),
    pageSize: PAGE_SIZE,
  };
  const res = await adminApi.subscriptions(query);
  const filtered = isFiltered(sp, ["q", "status", "plan", "interval", "cancelling", "customerId"]);

  const columns: Column<AdminSubscription>[] = [
    { key: "customer", header: "Customer", mobile: "primary", cell: (s) => <CustomerCell c={s.customer} /> },
    { key: "id", header: "Subscription ID", cell: (s) => <CopyText value={s.id} label="subscription ID" /> },
    { key: "plan", header: "Plan", cell: (s) => <><span className="font-semibold text-ink-900">{planName(s.plan)}</span><span className="block text-[0.78rem] text-ink-500">{intervalLabel(s.interval)}</span></> },
    { key: "amount", header: "Amount", sort: { desc: "amount_desc" }, cell: (s) => <Money amount={s.amount} currency={s.currency} /> },
    { key: "status", header: "Status", mobile: "badge", cell: (s) => <Badge tone={subscriptionStatus[s.status].tone}>{subscriptionStatus[s.status].label}</Badge> },
    { key: "period", header: "Billing period", sort: { asc: "period_end_asc" }, cell: (s) => <span className="whitespace-nowrap">{fmtPeriod(s.currentPeriodStart, s.currentPeriodEnd)}</span> },
    {
      key: "renewal",
      header: "Renewal · cancellation",
      cell: (s) =>
        s.cancelAtPeriodEnd ? (
          <span className="font-semibold text-[#7a5200]">Cancels {fmtDate(s.currentPeriodEnd)}</span>
        ) : s.cancelledAt ? (
          <span className="text-ink-700">Cancelled {fmtDate(s.cancelledAt)}</span>
        ) : s.renewsAt ? (
          <span>Renews {fmtDate(s.renewsAt)}<span className="block text-[0.75rem] text-ink-500">Confirmed by Dodo</span></span>
        ) : (
          <span className="text-ink-500">Renewal not confirmed</span>
        ),
    },
    { key: "ref", header: "Provider reference", cell: (s) => <><ProviderRef r={s.providerRef} /><span className="block text-[0.72rem] text-ink-500">Synced {fmtDateTime(s.lastSyncedAt, "never")}</span></> },
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader title="Subscriptions" description="Subscription state as confirmed by Dodo webhooks. Renewal dates appear only when Dodo has confirmed them." />
      <Suspense fallback={<div className="h-24" />}>
        <AdminToolbar
          searchLabel="Search subscriptions"
          placeholder="Search by customer, email or subscription ID"
          locked={customerId ? [{ key: "customerId", label: `Customer: ${customerId}` }] : []}
          filters={[
            { key: "status", label: "Status", options: STATUSES.map((s) => ({ value: s, label: subscriptionStatus[s].label })) },
            { key: "plan", label: "Plan", options: PLANS.map((p) => ({ value: p, label: planName(p) })) },
            { key: "interval", label: "Interval", options: INTERVALS.map((i) => ({ value: i, label: intervalLabel(i) })) },
            { key: "cancelling", label: "Cancellation", options: [{ value: "yes", label: "Cancelling at period end" }, { value: "no", label: "Not cancelling" }] },
          ]}
          sorts={[
            { value: "created_desc", label: "Newest first" },
            { value: "period_end_asc", label: "Period ends soonest" },
            { value: "amount_desc", label: "Amount (high–low)" },
          ]}
          defaultSort="created_desc"
        />
      </Suspense>
      {!res.ok ? (
        <ErrorState error={explain(res)} retry={<RetryButton />} />
      ) : res.data.items.length === 0 ? (
        <Card>
          {filtered ? (
            <EmptyState title="No subscriptions match" icon={<IconRepeat className="size-5" />} actions={<Link href="/admin/subscriptions" className={secondaryBtn}>Clear search and filters</Link>} />
          ) : (
            <EmptyState title="No subscriptions yet" icon={<IconRepeat className="size-5" />}><p>Subscriptions appear after a customer completes a Dodo checkout.</p></EmptyState>
          )}
        </Card>
      ) : (
        <>
          <p className="sr-only" aria-live="polite">{res.data.total} subscriptions found</p>
          <DataTable caption="Subscriptions" rows={res.data.items} columns={columns} rowKey={(s) => s.id} currentSort={query.sort} minWidth={1180} />
          <Pager page={res.data.page} pageSize={res.data.pageSize} total={res.data.total} base="/admin/subscriptions" sp={sp} noun={["subscription", "subscriptions"]} />
        </>
      )}
    </div>
  );
}
