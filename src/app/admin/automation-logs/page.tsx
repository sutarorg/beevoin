import Link from "next/link";
import { Suspense } from "react";
import { adminApi } from "@/lib/api/admin";
import type { AutomationLogDetail, AutomationLogEvent, LogQuery, MetaClassification } from "@/lib/api/admin-contracts";
import type { DeliveryOutcome } from "@/lib/api/dashboard-contracts";
import { requireAdmin } from "@/lib/auth/admin";
import { explain } from "@/lib/dashboard/errors";
import { fmtDateTime } from "@/lib/dashboard/format";
import { deliveryBadge, deliveryOutcome, deliveryReason } from "@/lib/dashboard/labels";
import { logStage, metaClassification } from "@/lib/admin/labels";
import { dateOf, idOf, isFiltered, pageOf, pick, text, withParams, type SP } from "@/lib/admin/query";
import { Badge, Card, DefinitionRow, EmptyState, ErrorState, ExplainedNotice, PageHeader, secondaryBtn } from "@/components/dashboard/ui";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { AdminToolbar } from "@/components/admin/AdminToolbar";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { Pager } from "@/components/admin/Pager";
import { CopyText } from "@/components/admin/CopyText";
import { SplitView } from "@/components/admin/bits";
import { IconBolt, IconClose } from "@/components/ui/Icons";
import { ReplyResolution } from "@/components/admin/ReplyResolution";

export const metadata = { title: "Automation logs" };

const PAGE_SIZE = 30;
const OUTCOMES: DeliveryOutcome[] = ["sent", "skipped", "not_sent"];
const CLASSES = Object.keys(metaClassification) as MetaClassification[];

export default async function AutomationLogsPage({ searchParams }: PageProps<"/admin/automation-logs">) {
  const gate = await requireAdmin();
  if (!gate.ok) return null;
  const sp = (await searchParams) as SP;
  const locks = { customerId: idOf(sp, "customerId"), accountId: idOf(sp, "accountId"), automationId: idOf(sp, "automationId") };
  const query: LogQuery = {
    q: text(sp, "q"),
    outcome: pick(sp, "outcome", OUTCOMES),
    classification: pick(sp, "classification", CLASSES),
    ...locks,
    from: dateOf(sp, "from"),
    to: dateOf(sp, "to"),
    page: pageOf(sp),
    pageSize: PAGE_SIZE,
  };
  const eventId = idOf(sp, "event");
  const [res, detail] = await Promise.all([adminApi.logs(query), eventId ? adminApi.log(eventId) : Promise.resolve(null)]);
  const filtered = isFiltered(sp, ["q", "outcome", "classification", "customerId", "accountId", "automationId", "from", "to"]);

  const columns: Column<AutomationLogEvent>[] = [
    {
      key: "event",
      header: "Event",
      mobile: "primary",
      cell: (e) => (
        <div className="min-w-0">
          <Link href={withParams("/admin/automation-logs", sp, { event: e.id })} scroll={false} className="font-semibold text-ink-950 hover:text-violet-800">{e.summary}</Link>
          <p className="text-[0.75rem] text-ink-500">{logStage[e.stage]}</p>
        </div>
      ),
    },
    { key: "time", header: "Timestamp", cell: (e) => <span className="whitespace-nowrap">{fmtDateTime(e.occurredAt)}</span> },
    { key: "who", header: "Customer · account", cell: (e) => <div className="min-w-0"><Link href={`/admin/customers/${encodeURIComponent(e.customer.id)}`} className="block truncate font-medium text-ink-900 hover:text-violet-800">{e.customer.email}</Link><span className="block truncate text-[0.78rem] text-ink-500">@{e.account.username}</span></div> },
    { key: "automation", header: "Automation", cell: (e) => (e.automation ? <span className="[overflow-wrap:anywhere]">{e.automation.name}</span> : <span className="text-ink-500">None matched</span>) },
    {
      key: "trigger",
      header: "Trigger result",
      cell: (e) => (
        <span className="text-[0.82rem]">
          {e.trigger.type === "any_comment" ? "Any comment" : "Keyword"} · {e.trigger.matched ? "matched" : "no match"}
          {e.trigger.matchedKeyword ? <span className="ml-1 rounded bg-lavender-50 px-1 font-mono text-[0.75rem] text-violet-800">{e.trigger.matchedKeyword}</span> : null}
        </span>
      ),
    },
    {
      key: "outcome",
      header: "Reply attempt",
      mobile: "badge",
      cell: (e) => (
        <div className="grid justify-items-start gap-1">
          <Badge tone={deliveryBadge(e).tone}>{deliveryBadge(e).label}</Badge>
          {e.reason ? <span className="text-[0.75rem] text-ink-500">{deliveryReason[e.reason]}</span> : null}
        </div>
      ),
    },
    { key: "meta", header: "Meta response", cell: (e) => <Badge tone={metaClassification[e.classification].tone}>{metaClassification[e.classification].label}</Badge> },
    { key: "corr", header: "Correlation ID", cell: (e) => <CopyText value={e.correlationId} label="correlation ID" /> },
  ];

  const list = !res.ok ? (
    <ErrorState error={explain(res)} retry={<RetryButton />} />
  ) : res.data.items.length === 0 ? (
    <Card>
      {filtered ? (
        <EmptyState title="No events match" icon={<IconBolt className="size-5" />} actions={<Link href="/admin/automation-logs" className={secondaryBtn}>Clear search and filters</Link>} />
      ) : (
        <EmptyState title="No automation events yet" icon={<IconBolt className="size-5" />}><p>Events appear when the comment webhook delivers comments for active automations.</p></EmptyState>
      )}
    </Card>
  ) : (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <p className="sr-only" aria-live="polite">{res.data.total} events found</p>
      <DataTable caption="Automation events" rows={res.data.items} columns={columns} rowKey={(e) => e.id} minWidth={1240} selected={eventId} rowLink={(e) => ({ href: withParams("/admin/automation-logs", sp, { event: e.id }), label: "Inspect event" })} />
      <Pager page={res.data.page} pageSize={res.data.pageSize} total={res.data.total} base="/admin/automation-logs" sp={sp} noun={["event", "events"]} />
    </div>
  );

  const closeHref = withParams("/admin/automation-logs", sp, { event: null });
  const panel = !eventId ? null : !detail || !detail.ok ? (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-display text-[1.02rem] font-bold text-ink-950">Event details</h2>
        <Link href={closeHref} scroll={false} aria-label="Close event details" className="grid size-9 place-items-center rounded-lg text-ink-700 hover:bg-lavender-50"><IconClose className="size-4" /></Link>
      </div>
      {detail && !detail.ok ? <ExplainedNotice error={explain(detail)} className="mt-3" /> : null}
    </Card>
  ) : (
    <Inspector e={detail.data} closeHref={closeHref} />
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader title="Automation logs" description="Comment → trigger → private-reply pipeline events. Readable summaries first; technical details are redacted by the backend." />
      <Suspense fallback={<div className="h-24" />}>
        <AdminToolbar
          searchLabel="Search events"
          placeholder="Correlation ID, event ID, automation ID or email"
          locked={[
            ...(locks.customerId ? [{ key: "customerId", label: `Customer: ${locks.customerId}` }] : []),
            ...(locks.accountId ? [{ key: "accountId", label: `Account: ${locks.accountId}` }] : []),
            ...(locks.automationId ? [{ key: "automationId", label: `Automation: ${locks.automationId}` }] : []),
          ]}
          filters={[
            { key: "outcome", label: "Reply attempt", options: OUTCOMES.map((o) => ({ value: o, label: deliveryOutcome[o].label })) },
            { key: "classification", label: "Meta response", options: CLASSES.map((c) => ({ value: c, label: metaClassification[c].label })) },
          ]}
          dates
        />
      </Suspense>
      <SplitView list={list} panel={panel} />
    </div>
  );
}

function Inspector({ e, closeHref }: { e: AutomationLogDetail; closeHref: string }) {
  const t = e.technical;
  return (
    <Card as="section" aria-labelledby="ev-title" className="p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.07em] text-ink-500">Event details</p>
          <h2 id="ev-title" className="mt-0.5 font-display text-[1.08rem] font-bold leading-snug tracking-[-0.015em] text-ink-950 [overflow-wrap:anywhere]">{e.summary}</h2>
        </div>
        <Link href={closeHref} scroll={false} aria-label="Close event details" className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-700 hover:bg-lavender-50"><IconClose className="size-4" /></Link>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Badge tone={deliveryBadge(e).tone}>{deliveryBadge(e).label}</Badge>
        <Badge tone={metaClassification[e.classification].tone}>{metaClassification[e.classification].label}</Badge>
      </div>
      <dl className="mt-3 divide-y divide-line text-[0.875rem]">
        <DefinitionRow term="Time">{fmtDateTime(e.occurredAt)}</DefinitionRow>
        <DefinitionRow term="Customer"><Link href={`/admin/customers/${encodeURIComponent(e.customer.id)}`} className="font-medium text-violet-700 hover:underline">{e.customer.email}</Link></DefinitionRow>
        <DefinitionRow term="Account">@{e.account.username} <span className="text-ink-500">({e.account.id})</span></DefinitionRow>
        <DefinitionRow term="Automation">{e.automation ? <>{e.automation.name} <span className="text-ink-500">({e.automation.id})</span></> : "None matched"}</DefinitionRow>
        <DefinitionRow term="Media ID">{e.mediaId ? <CopyText value={e.mediaId} label="media ID" /> : "—"}</DefinitionRow>
        <DefinitionRow term="Comment ID">{e.commentId ? <CopyText value={e.commentId} label="comment ID" /> : "—"}</DefinitionRow>
        <DefinitionRow term="Trigger result">{e.trigger.type === "any_comment" ? "Any comment" : "Keyword"} · {e.trigger.matched ? `matched${e.trigger.matchedKeyword ? ` “${e.trigger.matchedKeyword}”` : ""}` : "no match"}</DefinitionRow>
        <DefinitionRow term="Reply attempt">{deliveryBadge(e).label}{e.reason ? ` — ${deliveryReason[e.reason]}` : ""}</DefinitionRow>
        <DefinitionRow term="Correlation ID"><CopyText value={e.correlationId} label="correlation ID" /></DefinitionRow>
      </dl>

      {e.reason === "outcome_unknown" ? <ReplyResolution eventId={e.id} /> : null}

      <h3 className="mt-5 text-[0.85rem] font-semibold text-ink-950">Timeline</h3>
      {e.timeline.length === 0 ? (
        <p className="mt-1 text-[0.85rem] text-ink-500">No timeline recorded.</p>
      ) : (
        <ol className="mt-2 grid gap-2 border-l-2 border-lavender-200 pl-4">
          {e.timeline.map((s, i) => (
            <li key={i} className="relative text-[0.84rem]">
              <span aria-hidden="true" className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-violet-600" />
              <p className="font-semibold text-ink-900">{logStage[s.stage]} <span className="font-normal text-ink-500">· {fmtDateTime(s.at)}</span></p>
              <p className="text-ink-700 [overflow-wrap:anywhere]">{s.note}</p>
            </li>
          ))}
        </ol>
      )}

      <details className="group mt-5 rounded-xl border border-line bg-mist">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-[0.85rem] font-semibold text-ink-950 [&::-webkit-details-marker]:hidden">
          Technical details (redacted)
          <span aria-hidden="true" className="text-ink-500 transition-transform group-open:rotate-180">▾</span>
        </summary>
        <div className="border-t border-line px-4 pb-4 pt-2">
          <p className="text-[0.78rem] text-ink-500">Redacted by the backend: no access tokens, secrets, message bodies, comment text or commenter usernames.</p>
          <dl className="mt-2 grid gap-1.5 text-[0.8rem]">
            <Tech k="Webhook event" v={t.webhookEventId} />
            <Tech k="Commenter (masked)" v={t.commenterRef} />
            <Tech k="Meta request" v={t.metaRequest ? `${t.metaRequest.method} ${t.metaRequest.endpoint}` : null} />
            <Tech k="HTTP status" v={t.metaResponse?.httpStatus ?? null} />
            <Tech k="Error code / subcode" v={t.metaResponse && (t.metaResponse.errorCode !== null || t.metaResponse.errorSubcode !== null) ? `${t.metaResponse.errorCode ?? "—"} / ${t.metaResponse.errorSubcode ?? "—"}` : null} />
            <Tech k="Error type" v={t.metaResponse?.errorType ?? null} />
            <Tech k="Meta message" v={t.metaResponse?.message ?? null} />
            <Tech k="fbtrace_id" v={t.metaResponse?.fbtraceId ?? null} />
            <Tech k="Attempt" v={t.attempt} />
            <Tech k="Duration" v={t.durationMs !== null ? `${t.durationMs} ms` : null} />
            <Tech k="Reply template size" v={t.replyTemplateBytes !== null ? `${t.replyTemplateBytes} of 1,000 bytes` : null} />
          </dl>
        </div>
      </details>
    </Card>
  );
}

function Tech({ k, v }: { k: string; v: string | number | null }) {
  return (
    <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-2">
      <dt className="text-ink-500">{k}</dt>
      <dd className="font-mono text-ink-800 [overflow-wrap:anywhere]">{v === null || v === "" ? "—" : String(v)}</dd>
    </div>
  );
}
