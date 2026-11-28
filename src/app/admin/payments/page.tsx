import Link from "next/link";
import { Suspense } from "react";
import { adminApi } from "@/lib/api/admin";
import type { AdminPayment, AdminPaymentStatus, PaymentQuery, PaymentSort } from "@/lib/api/admin-contracts";
import type { PlanId } from "@/content/pricing";
import { requireAdmin } from "@/lib/auth/admin";
import { explain } from "@/lib/dashboard/errors";
import { fmtDateTime } from "@/lib/dashboard/format";
import { adminPaymentStatus, disputeStatus } from "@/lib/admin/labels";
import { intervalLabel, planName } from "@/lib/admin/format";
import { dateOf, idOf, isFiltered, pageOf, pick, text, type SP } from "@/lib/admin/query";
import { Badge, Card, EmptyState, ErrorState, Notice, PageHeader, secondaryBtn } from "@/components/dashboard/ui";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { AdminToolbar } from "@/components/admin/AdminToolbar";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Pager } from "@/components/admin/Pager";
import { CopyText } from "@/components/admin/CopyText";
import { CustomerCell, Money, ProviderRef } from "@/components/admin/bits";
import { IconCard } from "@/components/ui/Icons";

export const metadata = { title: "Payments" };

const PAGE_SIZE = 25;
const STATUSES: AdminPaymentStatus[] = ["succeeded", "failed", "processing", "cancelled"];
const PLANS: PlanId[] = ["starter", "growth", "pro"];
const SORTS: PaymentSort[] = ["date_desc", "date_asc", "amount_desc"];

export default async function PaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  const gate = await requireAdmin();
  if (!gate.ok) return null;
  const sp = (await searchParams) as SP;
  const customerId = idOf(sp, "customerId");
  const query: PaymentQuery = {
    q: text(sp, "q"),
    status: pick(sp, "status", STATUSES),
    dispute: pick(sp, "dispute", ["any", "open", "none"] as const),
    plan: pick(sp, "plan", PLANS),
    customerId,
    from: dateOf(sp, "from"),
    to: dateOf(sp, "to"),
    sort: pick(sp, "sort", SORTS) ?? "date_desc",
    page: pageOf(sp),
    pageSize: PAGE_SIZE,
  };
  const res = await adminApi.payments(query);
  const filtered = isFiltered(sp, ["q", "status", "dispute", "plan", "customerId", "from", "to"]);

  const columns: Column<AdminPayment>[] = [
    { key: "customer", header: "Customer", mobile: "primary", cell: (p) => <CustomerCell c={p.customer} /> },
    { key: "id", header: "Payment ID", cell: (p) => <CopyText value={p.id} label="payment ID" /> },
    {
      key: "amount",
      header: "Amount",
      sort: { desc: "amount_desc" },
      cell: (p) => (
        <>
          <span className="font-semibold text-ink-950"><Money amount={p.amount} currency={p.currency} /></span>
          <span className="block text-[0.75rem] text-ink-500">{p.currency}{p.taxAmount !== null ? <> · tax <Money amount={p.taxAmount} currency={p.currency} /></> : null}</span>
        </>
      ),
    },
    { key: "plan", header: "Plan", cell: (p) => (p.plan ? <>{planName(p.plan)}<span className="block text-[0.75rem] text-ink-500">{intervalLabel(p.interval)}</span></> : <span className="text-ink-500">—</span>) },
    {
      key: "state",
      header: "Payment state",
      mobile: "badge",
      cell: (p) => (
        <div className="grid justify-items-start gap-1">
          <Badge tone={adminPaymentStatus[p.status].tone}>{adminPaymentStatus[p.status].label}</Badge>
          {p.failureReason ? <span className="max-w-[220px] text-[0.75rem] text-coral-600">{p.failureReason}</span> : null}
        </div>
      ),
    },
    {
      key: "dispute",
      header: "Chargeback",
      cell: (p) =>
        p.dispute ? (
          <div className="grid justify-items-start gap-1">
            <Badge tone={disputeStatus[p.dispute.status].tone}>{disputeStatus[p.dispute.status].label}</Badge>
            <span className="text-[0.75rem] text-ink-500">Updated {fmtDateTime(p.dispute.updatedAt)}{p.dispute.reason ? ` · ${p.dispute.reason}` : ""}</span>
          </div>
        ) : (
          <span className="text-ink-500">None</span>
        ),
    },
    { key: "date", header: "Date", sort: { asc: "date_asc", desc: "date_desc" }, cell: (p) => <span className="whitespace-nowrap">{fmtDateTime(p.createdAt)}</span> },
    { key: "ref", header: "Provider reference", cell: (p) => <ProviderRef r={p.providerRef} /> },
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader title="Payments" description="Payments exactly as confirmed by Dodo. This page is read-only: payment states change only through verified provider webhooks." />
      <Notice tone="info" title="Beevo doesn’t issue refunds">
        There are no refund controls or refund states. Chargebacks are raised by the cardholder’s bank and are shown here as Dodo reports them; respond to them in the Dodo dashboard.
      </Notice>
      <Suspense fallback={<div className="h-24" />}>
        <AdminToolbar
          searchLabel="Search payments"
          placeholder="Search by customer, email or payment ID"
          locked={customerId ? [{ key: "customerId", label: `Customer: ${customerId}` }] : []}
          filters={[
            { key: "status", label: "Payment state", options: STATUSES.map((s) => ({ value: s, label: adminPaymentStatus[s].label })) },
            { key: "dispute", label: "Chargeback", options: [{ value: "open", label: "Open dispute" }, { value: "any", label: "Any dispute" }, { value: "none", label: "No dispute" }] },
            { key: "plan", label: "Plan", options: PLANS.map((p) => ({ value: p, label: planName(p) })) },
          ]}
          dates
          sorts={[
            { value: "date_desc", label: "Newest first" },
            { value: "date_asc", label: "Oldest first" },
            { value: "amount_desc", label: "Amount (high–low)" },
          ]}
          defaultSort="date_desc"
        />
      </Suspense>
      {!res.ok ? (
        <ErrorState error={explain(res)} retry={<RetryButton />} />
      ) : res.data.items.length === 0 ? (
        <Card>
          {filtered ? (
            <EmptyState title="No payments match" icon={<IconCard className="size-5" />} actions={<Link href="/admin/payments" className={secondaryBtn}>Clear search and filters</Link>} />
          ) : (
            <EmptyState title="No payments yet" icon={<IconCard className="size-5" />}><p>Payments appear once Dodo confirms them through a verified webhook.</p></EmptyState>
          )}
        </Card>
      ) : (
        <>
          <p className="sr-only" aria-live="polite">{res.data.total} payments found</p>
          <DataTable caption="Payments" rows={res.data.items} columns={columns} rowKey={(p) => p.id} currentSort={query.sort} minWidth={1200} />
          <Pager page={res.data.page} pageSize={res.data.pageSize} total={res.data.total} base="/admin/payments" sp={sp} noun={["payment", "payments"]} />
        </>
      )}
    </div>
  );
}
