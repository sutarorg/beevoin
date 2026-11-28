import Link from "next/link";
import { Suspense } from "react";
import { automationsApi } from "@/lib/api/dashboard";
import type { Automation, AutomationQuery, AutomationSort, AutomationStatus } from "@/lib/api/dashboard-contracts";
import { redirectIfUnauthorized } from "@/lib/dashboard/guard";
import { explain } from "@/lib/dashboard/errors";
import { automationStatus } from "@/lib/dashboard/labels";
import { fmtDate, fmtNum, quoteName } from "@/lib/dashboard/format";
import { deleteAutomation, resumeFromList, setAutomationStatus } from "@/app/actions/dashboard";
import { Badge, Card, EmptyState, ErrorState, Notice, PageHeader, primaryBtn, secondaryBtn } from "@/components/dashboard/ui";
import { MediaThumb, TriggerSummary, mediaSummary } from "@/components/dashboard/bits";
import { ActionButton } from "@/components/dashboard/ActionButton";
import { AutomationToolbar } from "@/components/dashboard/AutomationToolbar";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { IconBolt, IconPause, IconPlay } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

export const metadata = { title: "Automations" };

const PAGE_SIZE = 10;
const statusValues: AutomationStatus[] = ["active", "paused", "draft"];
const sortValues: AutomationSort[] = ["updated_desc", "created_desc", "name_asc"];

export default async function AutomationsPage({ searchParams }: PageProps<"/dashboard/automations">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const query: AutomationQuery = {
    q: one("q")?.slice(0, 80) || undefined,
    status: statusValues.includes(one("status") as AutomationStatus) ? (one("status") as AutomationStatus) : undefined,
    sort: sortValues.includes(one("sort") as AutomationSort) ? (one("sort") as AutomationSort) : "updated_desc",
    page: Math.max(1, Math.min(10_000, Number.parseInt(one("page") ?? "1", 10) || 1)),
    pageSize: PAGE_SIZE,
  };
  const res = await automationsApi.list(query);
  await redirectIfUnauthorized(res);
  const filtered = Boolean(query.q || query.status);

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Automations"
        description="Each automation watches one post and sends one private reply to matching comments."
        actions={<Link href="/dashboard/automations/create" className={primaryBtn}><IconBolt className="size-4" aria-hidden="true" />Create automation</Link>}
      />
      {one("deleted") ? <Notice tone="success" title="Automation deleted" live /> : null}

      <Suspense fallback={<div className="h-11" />}>
        <AutomationToolbar />
      </Suspense>

      {!res.ok ? (
        <ErrorState error={explain(res)} retry={<RetryButton />} />
      ) : res.data.items.length === 0 ? (
        <Card>
          {filtered ? (
            <EmptyState title="No automations match" actions={<Link href="/dashboard/automations" className={secondaryBtn}>Clear search and filters</Link>}>
              <p>Try a different search term or status.</p>
            </EmptyState>
          ) : (
            <EmptyState mascot="hero" title="Create your first automation" actions={<Link href="/dashboard/automations/create" className={primaryBtn}>Create automation</Link>}>
              <p>Choose an eligible post, decide whether any comment or specific keywords trigger it, and write the one private reply Beevo sends.</p>
            </EmptyState>
          )}
        </Card>
      ) : (
        <>
          <p className="-mb-2 text-[0.85rem] text-ink-500" aria-live="polite">
            {fmtNum(res.data.total)} automation{res.data.total === 1 ? "" : "s"}{filtered ? " match" : ""}
          </p>
          {/* Desktop table */}
          <Card as="div" className="hidden overflow-hidden lg:block">
            <table className="w-full table-fixed text-left">
              <caption className="sr-only">Your automations</caption>
              <thead className="border-b border-line bg-mist text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-ink-500">
                <tr>
                  <th scope="col" className="w-[30%] px-5 py-3">Automation</th>
                  <th scope="col" className="w-[19%] px-3 py-3">Trigger</th>
                  <th scope="col" className="w-[11%] px-3 py-3">Status</th>
                  <th scope="col" className="w-[13%] px-3 py-3">Delivery</th>
                  <th scope="col" className="w-[11%] px-3 py-3">Updated</th>
                  <th scope="col" className="w-[16%] px-5 py-3 text-right"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {res.data.items.map((a) => (
                  <tr key={a.id} className="align-middle transition-colors hover:bg-lavender-50/40">
                    <td className="px-5 py-3.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <MediaThumb url={a.media.thumbnailUrl} type={a.media.type} size="sm" />
                        <div className="min-w-0">
                          <Link href={`/dashboard/automations/${a.id}`} className="block truncate text-[0.925rem] font-semibold text-ink-950 hover:text-violet-800">{a.name}</Link>
                          <p className="truncate text-[0.8rem] text-ink-500">@{a.account.username} · {mediaSummary(a.media)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5"><TriggerSummary trigger={a.trigger} max={2} /></td>
                    <td className="px-3 py-3.5"><StatusCell a={a} /></td>
                    <td className="px-3 py-3.5"><DeliveryCell a={a} /></td>
                    <td className="px-3 py-3.5 text-[0.825rem] text-ink-700">
                      <span className="block whitespace-nowrap">{fmtDate(a.updatedAt)}</span>
                      <span className="block whitespace-nowrap text-[0.75rem] text-ink-500">Created {fmtDate(a.createdAt)}</span>
                    </td>
                    <td className="px-5 py-3.5"><RowActions a={a} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          {/* Mobile / tablet cards */}
          <ul className="grid gap-3 lg:hidden">
            {res.data.items.map((a) => (
              <li key={a.id}>
                <Card as="article" className="p-4">
                  <div className="flex items-start gap-3">
                    <MediaThumb url={a.media.thumbnailUrl} type={a.media.type} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <Link href={`/dashboard/automations/${a.id}`} className="min-w-0 text-[0.975rem] font-semibold text-ink-950 [overflow-wrap:anywhere] hover:text-violet-800">{a.name}</Link>
                        <StatusCell a={a} />
                      </div>
                      <p className="mt-0.5 text-[0.8rem] text-ink-500 [overflow-wrap:anywhere]">@{a.account.username} · {mediaSummary(a.media)}</p>
                    </div>
                  </div>
                  <div className="mt-3 grid gap-2 border-t border-line pt-3 text-[0.825rem]">
                    <TriggerSummary trigger={a.trigger} />
                    <DeliveryCell a={a} />
                    <p className="text-ink-500">Updated {fmtDate(a.updatedAt)} · Created {fmtDate(a.createdAt)}</p>
                  </div>
                  <div className="mt-3 border-t border-line pt-3"><RowActions a={a} mobile /></div>
                </Card>
              </li>
            ))}
          </ul>
          <Pagination page={res.data.page} pageSize={res.data.pageSize} total={res.data.total} sp={sp} />
        </>
      )}
    </div>
  );
}

function StatusCell({ a }: { a: Automation }) {
  const s = automationStatus[a.status];
  return (
    <div className="flex flex-col items-start gap-1">
      <Badge tone={s.tone}>{s.label}</Badge>
      {a.issues.length ? <span className="text-[0.75rem] font-semibold text-coral-600">Needs attention</span> : null}
    </div>
  );
}

function DeliveryCell({ a }: { a: Automation }) {
  const d = a.deliverySummary;
  if (!d || d.sent + d.skipped + d.notSent === 0) return <span className="text-[0.825rem] text-ink-500">No deliveries yet</span>;
  return (
    <span className="text-[0.825rem] text-ink-700">
      <span className="font-semibold text-mint-700">{fmtNum(d.sent)}</span> sent
      {d.notSent ? <> · <span className="font-semibold text-coral-600">{fmtNum(d.notSent)}</span> not sent</> : null}
    </span>
  );
}

function RowActions({ a, mobile }: { a: Automation; mobile?: boolean }) {
  const btn = cn("inline-flex items-center justify-center gap-1.5 rounded-full px-3 text-[0.8125rem] font-semibold transition-colors disabled:opacity-60", mobile ? "h-10" : "h-8");
  const subtle = cn(btn, "text-ink-800 ring-1 ring-inset ring-line-strong hover:text-violet-800 hover:ring-violet-400 bg-white");
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", mobile ? "" : "justify-end")}>
      {a.status === "active" ? (
        <ActionButton action={setAutomationStatus.bind(null, a.id, "paused", a.version)} pendingLabel="Pausing…" className={subtle} icon={<IconPause className="size-3.5" aria-hidden="true" />} ariaLabel={`Pause ${a.name}`} errorPlacement="below" confirm={{ title: `Pause ${quoteName(a.name)}?`, body: <p>Beevo stops sending private replies for new comments on this post until you resume it. Nothing is deleted.</p>, confirmLabel: "Pause automation", tone: "primary" }}>
          Pause
        </ActionButton>
      ) : (
        <ActionButton action={resumeFromList.bind(null, a.id, a.version)} pendingLabel={a.status === "draft" ? "Publishing…" : "Resuming…"} className={subtle} icon={<IconPlay className="size-3.5" aria-hidden="true" />} ariaLabel={`${a.status === "draft" ? "Publish" : "Resume"} ${a.name}`}>
          {a.status === "draft" ? "Publish" : "Resume"}
        </ActionButton>
      )}
      <Link href={`/dashboard/automations/${a.id}?edit=1`} className={subtle} aria-label={`Edit ${a.name}`}>Edit</Link>
      <ActionButton
        action={deleteAutomation.bind(null, a.id, false)}
        pendingLabel="Deleting…"
        className={cn(btn, "text-coral-600 hover:bg-coral-50")}
        ariaLabel={`Delete ${a.name}`}
        confirm={{ title: `Delete ${quoteName(a.name)}?`, body: <p>The automation stops immediately and can’t be restored. Its delivery history is removed from your dashboard. Comments already replied to are not affected.</p>, confirmLabel: "Delete automation" }}
      >
        Delete
      </ActionButton>
    </div>
  );
}

function Pagination({ page, pageSize, total, sp }: { page: number; pageSize: number; total: number; sp: Record<string, string | string[] | undefined> }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const href = (p: number) => {
    const n = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "page" && k !== "deleted") n.set(k, v);
    if (p > 1) n.set("page", String(p));
    return `/dashboard/automations${n.size ? `?${n}` : ""}`;
  };
  const link = "inline-flex h-10 items-center rounded-full px-4 text-[0.875rem] font-semibold ring-1 ring-inset ring-line-strong bg-white text-ink-900 hover:ring-violet-400 hover:text-violet-800";
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3">
      <p className="text-[0.85rem] text-ink-500">Page {page} of {pages}</p>
      <div className="flex gap-2">
        {page > 1 ? <Link href={href(page - 1)} className={link} rel="prev">Previous</Link> : <span className={cn(link, "pointer-events-none opacity-50")} aria-disabled="true">Previous</span>}
        {page < pages ? <Link href={href(page + 1)} className={link} rel="next">Next</Link> : <span className={cn(link, "pointer-events-none opacity-50")} aria-disabled="true">Next</span>}
      </div>
    </nav>
  );
}
