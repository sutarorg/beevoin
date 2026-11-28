import Link from "next/link";
import { Suspense } from "react";
import { adminApi } from "@/lib/api/admin";
import type { AuditEntry, AuditQuery, AuditResult, AuditTargetType } from "@/lib/api/admin-contracts";
import { requireAdmin } from "@/lib/auth/admin";
import { explain } from "@/lib/dashboard/errors";
import { fmtDateTime } from "@/lib/dashboard/format";
import { actionLabel, auditAction, auditResult, auditTarget } from "@/lib/admin/labels";
import { dateOf, idOf, isFiltered, pageOf, pick, text, withParams, type SP } from "@/lib/admin/query";
import { Badge, Card, EmptyState, ErrorState, ExplainedNotice, PageHeader, secondaryBtn } from "@/components/dashboard/ui";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { AdminToolbar } from "@/components/admin/AdminToolbar";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Pager } from "@/components/admin/Pager";
import { CopyText } from "@/components/admin/CopyText";
import { SplitView } from "@/components/admin/bits";
import { IconClose, IconShield } from "@/components/ui/Icons";

export const metadata = { title: "Audit logs" };

const PAGE_SIZE = 30;
const RESULTS = Object.keys(auditResult) as AuditResult[];
const TARGETS = Object.keys(auditTarget) as AuditTargetType[];
const ACTIONS = Object.keys(auditAction);

/** Where a target lives in the admin panel, when it has a page. */
function targetHref(e: AuditEntry): string | null {
  const id = encodeURIComponent(e.target.id);
  switch (e.target.type) {
    case "customer":
      return `/admin/customers/${id}`;
    case "testimonial":
      return `/admin/testimonials?id=${id}`;
    case "integration":
      return "/admin/integrations";
    case "subscription":
      return `/admin/subscriptions?q=${id}`;
    case "automation":
      return `/admin/automation-logs?automationId=${id}`;
    case "instagram_account":
      return `/admin/automation-logs?accountId=${id}`;
    default:
      return null;
  }
}

const actor = (e: AuditEntry) => (e.actor.type === "system" ? "System" : e.actor.name ? `${e.actor.name} (${e.actor.email ?? "no email"})` : e.actor.email ?? "Unknown admin");

export default async function AuditLogsPage({ searchParams }: PageProps<"/admin/audit-logs">) {
  const gate = await requireAdmin();
  if (!gate.ok) return null;
  const sp = (await searchParams) as SP;
  const query: AuditQuery = {
    q: text(sp, "q"),
    action: pick(sp, "action", ACTIONS),
    result: pick(sp, "result", RESULTS),
    targetType: pick(sp, "targetType", TARGETS),
    from: dateOf(sp, "from"),
    to: dateOf(sp, "to"),
    page: pageOf(sp),
    pageSize: PAGE_SIZE,
  };
  const entryId = idOf(sp, "entry");
  const [res, detail] = await Promise.all([adminApi.auditLogs(query), entryId ? adminApi.auditLog(entryId) : Promise.resolve(null)]);
  const filtered = isFiltered(sp, ["q", "action", "result", "targetType", "from", "to"]);

  const columns: Column<AuditEntry>[] = [
    {
      key: "action",
      header: "Action",
      mobile: "primary",
      cell: (e) => (
        <div className="min-w-0">
          <Link href={withParams("/admin/audit-logs", sp, { entry: e.id })} scroll={false} className="font-semibold text-ink-950 hover:text-violet-800">{actionLabel(e.action)}</Link>
          <p className="font-mono text-[0.72rem] text-ink-500">{e.action}</p>
        </div>
      ),
    },
    { key: "actor", header: "Admin", cell: (e) => <span className="block max-w-[220px] truncate" title={actor(e)}>{actor(e)}</span> },
    { key: "target", header: "Target", cell: (e) => <span className="block max-w-[240px]"><span className="text-ink-500">{auditTarget[e.target.type]} · </span><span className="[overflow-wrap:anywhere]">{e.target.label ?? e.target.id}</span></span> },
    { key: "time", header: "Timestamp", cell: (e) => <span className="whitespace-nowrap">{fmtDateTime(e.occurredAt)}</span> },
    { key: "result", header: "Result", mobile: "badge", cell: (e) => <Badge tone={auditResult[e.result].tone}>{auditResult[e.result].label}</Badge> },
    { key: "corr", header: "Correlation ID", cell: (e) => <CopyText value={e.correlationId} label="correlation ID" /> },
  ];

  const list = !res.ok ? (
    <ErrorState error={explain(res)} retry={<RetryButton />} />
  ) : res.data.items.length === 0 ? (
    <Card>
      {filtered ? (
        <EmptyState title="No audit entries match" icon={<IconShield className="size-5" />} actions={<Link href="/admin/audit-logs" className={secondaryBtn}>Clear search and filters</Link>} />
      ) : (
        <EmptyState title="No audit entries yet" icon={<IconShield className="size-5" />}><p>Every sensitive admin action, and every denied admin access attempt, is recorded here by the backend.</p></EmptyState>
      )}
    </Card>
  ) : (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <p className="sr-only" aria-live="polite">{res.data.total} audit entries found</p>
      <DataTable caption="Audit log entries" rows={res.data.items} columns={columns} rowKey={(e) => e.id} minWidth={1080} selected={entryId} rowLink={(e) => ({ href: withParams("/admin/audit-logs", sp, { entry: e.id }), label: "View entry" })} />
      <Pager page={res.data.page} pageSize={res.data.pageSize} total={res.data.total} base="/admin/audit-logs" sp={sp} noun={["entry", "entries"]} />
    </div>
  );

  const closeHref = withParams("/admin/audit-logs", sp, { entry: null });
  const panel = !entryId ? null : !detail || !detail.ok ? (
    <Card className="p-5">
      <Head title="Audit entry" closeHref={closeHref} />
      {detail && !detail.ok ? <ExplainedNotice error={explain(detail)} className="mt-3" /> : null}
    </Card>
  ) : (
    <Entry e={detail.data} closeHref={closeHref} />
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader title="Audit logs" description="An append-only record written by the backend in the same transaction as each change. Entries can’t be edited or deleted. Metadata is redacted before it reaches this page." />
      <Suspense fallback={<div className="h-24" />}>
        <AdminToolbar
          searchLabel="Search audit log"
          placeholder="Correlation ID, target ID or admin email"
          filters={[
            { key: "action", label: "Action", options: ACTIONS.map((a) => ({ value: a, label: auditAction[a] })) },
            { key: "result", label: "Result", options: RESULTS.map((r) => ({ value: r, label: auditResult[r].label })) },
            { key: "targetType", label: "Target", options: TARGETS.map((t) => ({ value: t, label: auditTarget[t] })) },
          ]}
          dates
        />
      </Suspense>
      <SplitView list={list} panel={panel} />
    </div>
  );
}

function Head({ id, title, closeHref }: { id?: string; title: string; closeHref: string }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.07em] text-ink-500">Audit entry</p>
        <h2 id={id} className="font-display text-[1.08rem] font-bold tracking-[-0.015em] text-ink-950 [overflow-wrap:anywhere]">{title}</h2>
      </div>
      <Link href={closeHref} scroll={false} aria-label="Close audit entry" className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-700 hover:bg-lavender-50"><IconClose className="size-4" /></Link>
    </div>
  );
}

function Entry({ e, closeHref }: { e: AuditEntry; closeHref: string }) {
  const href = targetHref(e);
  const meta = Object.entries(e.metadata);
  return (
    <Card as="section" aria-labelledby="au-title" className="grid gap-4 p-5">
      <div>
        <Head id="au-title" title={actionLabel(e.action)} closeHref={closeHref} />
        <div className="mt-2"><Badge tone={auditResult[e.result].tone}>{auditResult[e.result].label}</Badge></div>
      </div>
      <dl className="grid gap-1.5 text-[0.84rem]">
        <Row k="Entry ID"><CopyText value={e.id} label="entry ID" /></Row>
        <Row k="Action"><span className="font-mono text-[0.8rem]">{e.action}</span></Row>
        <Row k="Time">{fmtDateTime(e.occurredAt)}</Row>
        <Row k="Admin">{actor(e)}{e.actor.id ? <span className="block font-mono text-[0.75rem] text-ink-500">{e.actor.id}</span> : null}</Row>
        <Row k="Target">
          {auditTarget[e.target.type]} · {href ? <Link href={href} className="font-medium text-violet-700 hover:underline">{e.target.label ?? e.target.id}</Link> : e.target.label ?? e.target.id}
          <span className="block font-mono text-[0.75rem] text-ink-500">{e.target.id}</span>
        </Row>
        <Row k="Reason">{e.reason ?? "—"}</Row>
        <Row k="Correlation ID"><CopyText value={e.correlationId} label="correlation ID" /></Row>
      </dl>

      <section className="border-t border-line pt-4">
        <h3 className="text-[0.85rem] font-semibold text-ink-950">Changes</h3>
        {e.changes.length === 0 ? (
          <p className="mt-1 text-[0.84rem] text-ink-500">No field changes recorded for this action.</p>
        ) : (
          <div className="mt-2 overflow-x-auto rounded-lg border border-line" role="region" aria-label="Changes" tabIndex={0}>
            <table className="w-full min-w-[320px] text-left text-[0.8rem]">
              <caption className="sr-only">Field changes</caption>
              <thead className="bg-mist text-ink-500">
                <tr><th scope="col" className="px-3 py-2 font-semibold">Field</th><th scope="col" className="px-3 py-2 font-semibold">Before</th><th scope="col" className="px-3 py-2 font-semibold">After</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {e.changes.map((c, i) => (
                  <tr key={i} className="align-top">
                    <th scope="row" className="px-3 py-2 font-mono font-normal text-ink-800">{c.field}</th>
                    <td className="px-3 py-2 text-ink-700 [overflow-wrap:anywhere]">{c.before ?? "—"}</td>
                    <td className="px-3 py-2 text-ink-950 [overflow-wrap:anywhere]">{c.after ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="border-t border-line pt-4">
        <h3 className="text-[0.85rem] font-semibold text-ink-950">Metadata (redacted)</h3>
        {meta.length === 0 ? (
          <p className="mt-1 text-[0.84rem] text-ink-500">No metadata.</p>
        ) : (
          <dl className="mt-2 grid gap-1 rounded-lg bg-mist p-3 text-[0.8rem]">
            {meta.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-2">
                <dt className="font-mono text-ink-500 [overflow-wrap:anywhere]">{k}</dt>
                <dd className="font-mono text-ink-800 [overflow-wrap:anywhere]">{v === null ? "null" : String(v)}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="mt-2 text-[0.75rem] text-ink-500">This entry is immutable. Corrections are recorded as new entries.</p>
      </section>
    </Card>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)] gap-2">
      <dt className="text-ink-500">{k}</dt>
      <dd className="text-ink-900 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}
