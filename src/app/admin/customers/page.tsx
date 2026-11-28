import Link from "next/link";
import { Suspense } from "react";
import { adminApi } from "@/lib/api/admin";
import type { AdminCustomer, CustomerQuery, CustomerSort, CustomerStatus } from "@/lib/api/admin-contracts";
import type { SubscriptionStatus } from "@/lib/api/dashboard-contracts";
import type { PlanId } from "@/content/pricing";
import { requireAdmin } from "@/lib/auth/admin";
import { explain } from "@/lib/dashboard/errors";
import { fmtDate } from "@/lib/dashboard/format";
import { subscriptionStatus } from "@/lib/dashboard/labels";
import { customerStatus } from "@/lib/admin/labels";
import { limitText, planName } from "@/lib/admin/format";
import { isFiltered, pageOf, pick, text, type SP } from "@/lib/admin/query";
import { Badge, Card, EmptyState, ErrorState, PageHeader, secondaryBtn } from "@/components/dashboard/ui";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { AdminToolbar } from "@/components/admin/AdminToolbar";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Pager } from "@/components/admin/Pager";
import { CopyText } from "@/components/admin/CopyText";
import { IconUsers } from "@/components/ui/Icons";

export const metadata = { title: "Customers" };

const PAGE_SIZE = 25;
const STATUSES: CustomerStatus[] = ["active", "suspended", "deletion_scheduled"];
const PLANS = ["starter", "growth", "pro", "none"] as const;
const SUBS: SubscriptionStatus[] = ["active", "pending", "on_hold", "cancelled", "failed", "expired"];
const SORTS: CustomerSort[] = ["created_desc", "created_asc", "name_asc", "last_active_desc"];

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const gate = await requireAdmin();
  if (!gate.ok) return null;
  const sp = (await searchParams) as SP;
  const query: CustomerQuery = {
    q: text(sp, "q"),
    status: pick(sp, "status", STATUSES),
    plan: pick(sp, "plan", PLANS) as PlanId | "none" | undefined,
    subscription: pick(sp, "subscription", SUBS),
    verified: pick(sp, "verified", ["yes", "no"] as const),
    sort: pick(sp, "sort", SORTS) ?? "created_desc",
    page: pageOf(sp),
    pageSize: PAGE_SIZE,
  };
  const res = await adminApi.customers(query);
  const filtered = isFiltered(sp, ["q", "status", "plan", "subscription", "verified"]);

  const columns: Column<AdminCustomer>[] = [
    {
      key: "customer",
      header: "Customer",
      mobile: "primary",
      className: "w-[26%]",
      sort: { asc: "name_asc" },
      cell: (c) => (
        <div className="min-w-0">
          <Link href={`/admin/customers/${encodeURIComponent(c.id)}`} className="block truncate font-semibold text-ink-950 hover:text-violet-800">{c.name ?? "Name not set"}</Link>
          <p className="truncate text-[0.8rem] text-ink-500">{c.email}</p>
        </div>
      ),
    },
    { key: "status", header: "Status", mobile: "badge", cell: (c) => <Badge tone={customerStatus[c.status].tone}>{customerStatus[c.status].label}</Badge> },
    { key: "id", header: "Customer ID", cell: (c) => <CopyText value={c.id} label="customer ID" />, className: "w-[13%]" },
    {
      key: "registered",
      header: "Registered",
      sort: { asc: "created_asc", desc: "created_desc" },
      cell: (c) => (
        <>
          <span className="block whitespace-nowrap">{fmtDate(c.createdAt)}</span>
          <span className="block whitespace-nowrap text-[0.75rem] text-ink-500">Active {fmtDate(c.lastActiveAt, "never")}</span>
        </>
      ),
    },
    { key: "verified", header: "Email", cell: (c) => (c.emailVerified ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Not verified</Badge>) },
    {
      key: "plan",
      header: "Plan · subscription",
      cell: (c) => (
        <div className="grid justify-items-start gap-1">
          <span className="font-semibold text-ink-900">{planName(c.plan)}</span>
          {c.subscriptionStatus ? <Badge tone={subscriptionStatus[c.subscriptionStatus].tone}>{subscriptionStatus[c.subscriptionStatus].label}</Badge> : <span className="text-[0.78rem] text-ink-500">No subscription</span>}
        </div>
      ),
    },
    {
      key: "usage",
      header: "Usage",
      cell: (c) => (
        <span className="whitespace-nowrap tabular-nums text-[0.84rem]">
          {limitText(c.accounts.connected, c.accounts.limit)} account{(c.accounts.limit ?? c.accounts.connected) === 1 ? "" : "s"}
          <span className="block text-ink-700">{limitText(c.automations.active, c.automations.limit)} active automations</span>
          <span className="block text-[0.75rem] text-ink-500">{c.automations.total} total</span>
        </span>
      ),
    },
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader title="Customers" description="Every registered Beevo customer. Open a record to investigate or run an approved operation." />
      <Suspense fallback={<div className="h-24" />}>
        <AdminToolbar
          searchLabel="Search customers"
          placeholder="Search by name, email or customer ID"
          filters={[
            { key: "status", label: "Status", options: STATUSES.map((s) => ({ value: s, label: customerStatus[s].label })) },
            { key: "plan", label: "Plan", options: PLANS.map((p) => ({ value: p, label: p === "none" ? "No plan" : planName(p) })) },
            { key: "subscription", label: "Subscription", options: SUBS.map((s) => ({ value: s, label: subscriptionStatus[s].label })) },
            { key: "verified", label: "Email", options: [{ value: "yes", label: "Verified" }, { value: "no", label: "Not verified" }] },
          ]}
          sorts={[
            { value: "created_desc", label: "Newest first" },
            { value: "created_asc", label: "Oldest first" },
            { value: "name_asc", label: "Name (A–Z)" },
            { value: "last_active_desc", label: "Recently active" },
          ]}
          defaultSort="created_desc"
        />
      </Suspense>

      {!res.ok ? (
        <ErrorState error={explain(res)} retry={<RetryButton />} />
      ) : res.data.items.length === 0 ? (
        <Card>
          {filtered ? (
            <EmptyState title="No customers match" icon={<IconUsers className="size-5" />} actions={<Link href="/admin/customers" className={secondaryBtn}>Clear search and filters</Link>}>
              <p>Try a different search term or remove a filter.</p>
            </EmptyState>
          ) : (
            <EmptyState title="No customers yet" icon={<IconUsers className="size-5" />}>
              <p>Customers appear here after they sign up. Nothing is shown until the database has real records.</p>
            </EmptyState>
          )}
        </Card>
      ) : (
        <>
          <p className="sr-only" aria-live="polite">{res.data.total} customers found</p>
          <DataTable
            caption="Customers"
            rows={res.data.items}
            columns={columns}
            rowKey={(c) => c.id}
            currentSort={query.sort}
            minWidth={940}
            rowLink={(c) => ({ href: `/admin/customers/${encodeURIComponent(c.id)}`, label: "Open customer" })}
          />
          <Pager page={res.data.page} pageSize={res.data.pageSize} total={res.data.total} base="/admin/customers" sp={sp} noun={["customer", "customers"]} />
        </>
      )}
    </div>
  );
}
