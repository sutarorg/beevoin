import Link from "next/link";
import { notFound } from "next/navigation";
import { automationsApi } from "@/lib/api/dashboard";
import type { DeliveryOutcome } from "@/lib/api/dashboard-contracts";
import { redirectIfUnauthorized } from "@/lib/dashboard/guard";
import { explain } from "@/lib/dashboard/errors";
import { automationStatus, connectionStatus, deliveryBadge, deliveryOutcome, deliveryReason, issueTitle, mediaType } from "@/lib/dashboard/labels";
import { fmtDate, fmtDateTime, fmtNum } from "@/lib/dashboard/format";
import { composeReply, replyRules, utf8Bytes } from "@/lib/automation/message";
import { loadBuilderEnv, readConnect } from "@/lib/automation/env";
import { STEPS, type StepId } from "@/lib/automation/validate";
import { Badge, Card, CardHeader, DefinitionRow, EmptyState, ErrorState, ExplainedNotice, Notice, PageHeader, secondaryBtn } from "@/components/dashboard/ui";
import { AccountAvatar, MediaThumb, TriggerSummary } from "@/components/dashboard/bits";
import { DetailActions } from "@/components/automation-builder/DetailActions";
import { EditBuilder } from "@/components/automation-builder/BuilderLoader";
import { ReplyPreview } from "@/components/automation-builder/ReplyPreview";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { ActionButton } from "@/components/dashboard/ActionButton";
import { retryFailedReplies } from "@/app/actions/dashboard";
import { IconClock, IconReply } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

export const metadata = { title: "Automation details" };

const outcomes: DeliveryOutcome[] = ["sent", "skipped", "not_sent"];
const PAGE_SIZE = 15;

export default async function AutomationDetailPage({ params, searchParams }: PageProps<"/dashboard/automations/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const outcome = outcomes.includes(sp.outcome as DeliveryOutcome) ? (sp.outcome as DeliveryOutcome) : undefined;
  const page = Math.max(1, Number.parseInt(typeof sp.page === "string" ? sp.page : "1", 10) || 1);

  const res = await automationsApi.get(id);
  await redirectIfUnauthorized(res);
  if (!res.ok && res.code === "not_found") notFound();
  if (!res.ok)
    return (
      <div className="grid gap-6">
        <PageHeader title="Automation details" />
        <ErrorState error={explain(res)} retry={res.code === "forbidden" ? undefined : <RetryButton />} />
      </div>
    );

  const a = res.data;
  if (sp.edit === "1") {
    const env = await loadBuilderEnv(a);
    const step = STEPS.some((s) => s.id === sp.step) ? (sp.step as StepId) : undefined;
    return (
      <div className="grid gap-4">
        <Link href={`/dashboard/automations/${a.id}`} className="w-fit text-[0.85rem] font-semibold text-ink-500 hover:text-violet-800 hover:underline">← Back to details</Link>
        <EditBuilder env={env} connect={readConnect(sp)} startStep={step} />
      </div>
    );
  }
  const deliveries = await automationsApi.deliveries(a.id, { outcome, page, pageSize: PAGE_SIZE });
  const st = automationStatus[a.status];
  const message = composeReply(a.reply.text, a.reply.links);
  const saved = sp.saved ? (a.status === "active" ? "Saved. Beevo confirmed the automation is active." : a.status === "paused" ? "Saved. The automation stays paused." : "Draft saved.") : null;
  const d = a.deliverySummary;

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow={<Link href="/dashboard/automations" className="hover:underline">← All automations</Link>}
        title={a.name}
      >
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge tone={st.tone}>{st.label}</Badge>
          {a.issues.length ? <Badge tone="danger">Needs attention</Badge> : null}
          <span className="text-[0.85rem] text-ink-500">Updated {fmtDateTime(a.updatedAt)}</span>
        </div>
      </PageHeader>

      <DetailActions id={a.id} name={a.name} status={a.status} version={a.version} />
      {saved ? <Notice tone="success" title={saved} live /> : null}
      {a.issues.length ? (
        <section aria-label="Issues" className="grid gap-3">
          {a.issues.map((i) => (
            <ExplainedNotice key={i.code} error={{ ...explain({ code: "unknown", message: "", reason: i.code }), title: issueTitle[i.code] }} />
          ))}
        </section>
      ) : null}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid min-w-0 content-start gap-6">
          <Card aria-labelledby="config-title">
            <CardHeader id="config-title" title="Configuration" />
            <dl className="divide-y divide-line px-5">
              <DefinitionRow term="Instagram account">
                <span className="flex flex-wrap items-center gap-2">
                  <AccountAvatar account={{ username: a.account.username, profilePictureUrl: null }} size="sm" />
                  <span className="font-semibold">@{a.account.username}</span>
                  <Badge tone={connectionStatus[a.account.connectionStatus].tone}>{connectionStatus[a.account.connectionStatus].label}</Badge>
                </span>
              </DefinitionRow>
              <DefinitionRow term="Post">
                <span className="flex items-start gap-3">
                  <MediaThumb url={a.media.thumbnailUrl} type={a.media.type} />
                  <span className="min-w-0">
                    <span className="block text-[0.8rem] font-semibold text-ink-500">{mediaType[a.media.type]}{a.media.postedAt ? ` · posted ${fmtDate(a.media.postedAt)}` : ""}</span>
                    <span className="line-clamp-3 block">{a.media.caption ?? "No caption"}</span>
                    {a.media.permalink && a.media.available ? <a href={a.media.permalink} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[0.85rem] font-semibold text-violet-700 hover:underline">View on Instagram ↗</a> : null}
                    {!a.media.available ? <span className="mt-1 block text-[0.85rem] font-medium text-coral-600">No longer available on Instagram</span> : !a.media.eligible ? <span className="mt-1 block text-[0.85rem] font-medium text-coral-600">This post type isn’t supported</span> : null}
                  </span>
                </span>
              </DefinitionRow>
              <DefinitionRow term="Trigger">{a.trigger.type === "any_comment" ? "Any comment" : "Comments with a keyword"}</DefinitionRow>
              {a.trigger.type === "keyword" ? (
                <DefinitionRow term={`Keywords (${a.trigger.keywords.length})`}>
                  <TriggerSummary trigger={a.trigger} max={50} />
                  <span className="mt-1 block text-[0.8rem] text-ink-500">Matches whole words or phrases, in any case. “guide” matches “Guide please!” but not “guided”.</span>
                </DefinitionRow>
              ) : null}
              <DefinitionRow term="Created">{fmtDateTime(a.createdAt)}</DefinitionRow>
              <DefinitionRow term="Last updated">{fmtDateTime(a.updatedAt)}</DefinitionRow>
              <DefinitionRow term="First published">{a.publishedAt ? fmtDateTime(a.publishedAt) : "Not published yet"}</DefinitionRow>
            </dl>
          </Card>

          <Card aria-labelledby="history-title">
            <CardHeader
              id="history-title"
              title="Delivery history"
              icon={<IconClock className="size-4.5" aria-hidden="true" />}
              description={d ? `${fmtNum(d.sent)} sent · ${fmtNum(d.skipped)} skipped · ${fmtNum(d.notSent)} not sent` : "Results for comments on this automation’s post."}
              action={
                d && d.notSent > 0 ? (
                  <ActionButton
                    action={retryFailedReplies.bind(null, a.id)}
                    pendingLabel="Retrying…"
                    resultTitle="Retry finished"
                    className={cn(secondaryBtn, "h-9 px-3.5 text-[0.8rem]")}
                    confirm={{
                      title: "Retry failed replies?",
                      body: (
                        <>
                          <p>Beevo will try again, right now, to send the private reply for up to 20 comments that Instagram turned down temporarily (rate limit or an Instagram error) in the last 7 days.</p>
                          <p className="mt-2">Unconfirmed replies are never resent, and nobody gets the reply twice. Successful replies count towards your monthly allowance.</p>
                        </>
                      ),
                      confirmLabel: "Retry now",
                      tone: "primary",
                    }}
                  >
                    Retry failed replies
                  </ActionButton>
                ) : undefined
              }
            />
            <div className="flex gap-1 overflow-x-auto border-b border-line px-5 py-3" role="group" aria-label="Filter by result">
              {[{ v: undefined, l: "All" }, ...outcomes.map((o) => ({ v: o, l: deliveryOutcome[o].label }))].map((f) => (
                <Link
                  key={f.l}
                  href={`/dashboard/automations/${a.id}${f.v ? `?outcome=${f.v}` : ""}`}
                  scroll={false}
                  aria-current={outcome === f.v ? "true" : undefined}
                  className={cn("inline-flex h-8 shrink-0 items-center rounded-full px-3 text-[0.8rem] font-semibold", outcome === f.v ? "bg-ink-950 text-white" : "bg-white text-ink-700 ring-1 ring-inset ring-line-strong hover:text-violet-800")}
                >
                  {f.l}
                </Link>
              ))}
            </div>
            {!deliveries.ok ? (
              <div className="p-5"><ExplainedNotice error={explain(deliveries)} retry={<RetryButton />} /></div>
            ) : deliveries.data.items.length === 0 ? (
              <EmptyState compact icon={<IconReply className="size-5" aria-hidden="true" />} title={outcome ? "No results with this status" : "No deliveries yet"}>
                <p>{outcome ? "Try another filter." : a.status === "active" ? "Results appear here as people comment on the post." : "Publish this automation to start replying to comments."}</p>
              </EmptyState>
            ) : (
              <>
                <ul className="divide-y divide-line">
                  {deliveries.data.items.map((e) => {
                    const o = deliveryBadge(e);
                    return (
                      <li key={e.id} className="grid gap-1 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                        <div className="min-w-0">
                          <p className="text-[0.9rem] font-semibold text-ink-950">{e.commenterUsername ? `@${e.commenterUsername}` : "Commenter"}</p>
                          {e.commentExcerpt ? <p className="truncate text-[0.85rem] text-ink-700">“{e.commentExcerpt}”</p> : null}
                          {e.reason ? <p className="text-[0.8rem] text-ink-500">{deliveryReason[e.reason]}</p> : null}
                        </div>
                        <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
                          <Badge tone={o.tone} dot={false}>{o.label}</Badge>
                          <time dateTime={e.occurredAt} className="text-[0.75rem] text-ink-500">{fmtDateTime(e.occurredAt)}</time>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <HistoryPager id={a.id} outcome={outcome} page={deliveries.data.page} pages={Math.ceil(deliveries.data.total / deliveries.data.pageSize)} />
              </>
            )}
          </Card>
        </div>

        <div className="grid content-start gap-6 xl:sticky xl:top-24">
          <Card aria-labelledby="reply-title" className="overflow-hidden">
            <CardHeader id="reply-title" title="Private reply" description="The exact message sent once per matching comment." />
            <div className="p-5">
              <p className="whitespace-pre-wrap rounded-xl bg-mist px-3.5 py-3 text-[0.9rem] leading-relaxed text-ink-950 ring-1 ring-line [overflow-wrap:anywhere]">{message}</p>
              <p className="mt-2 text-[0.75rem] text-ink-500">{utf8Bytes(message).toLocaleString("en-IN")} of {replyRules.maxBytes.toLocaleString("en-IN")} bytes · {a.reply.links.length} link{a.reply.links.length === 1 ? "" : "s"}</p>
              <details className="mt-3">
                <summary className="cursor-pointer text-[0.8rem] font-semibold text-violet-700">Show preview</summary>
                <div className="mt-3"><ReplyPreview username={a.account.username} text={a.reply.text} links={a.reply.links} compact /></div>
              </details>
            </div>
            {a.reply.links.length ? (
              <ul className="grid gap-1.5 border-t border-line p-5 text-[0.85rem]">
                {a.reply.links.map((l) => (
                  <li key={l} className="[overflow-wrap:anywhere]"><a href={l} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-violet-700 hover:underline">{l}</a></li>
                ))}
              </ul>
            ) : null}
          </Card>
        </div>
      </div>
    </div>
  );
}

function HistoryPager({ id, outcome, page, pages }: { id: string; outcome?: string; page: number; pages: number }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const n = new URLSearchParams();
    if (outcome) n.set("outcome", outcome);
    if (p > 1) n.set("page", String(p));
    return `/dashboard/automations/${id}${n.size ? `?${n}` : ""}`;
  };
  const cls = "inline-flex h-9 items-center rounded-full bg-white px-3.5 text-[0.85rem] font-semibold text-ink-900 ring-1 ring-inset ring-line-strong hover:text-violet-800";
  return (
    <nav aria-label="Delivery history pages" className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
      <span className="text-[0.8rem] text-ink-500">Page {page} of {pages}</span>
      <span className="flex gap-2">
        {page > 1 ? <Link href={href(page - 1)} scroll={false} className={cls}>Previous</Link> : null}
        {page < pages ? <Link href={href(page + 1)} scroll={false} className={cls}>Next</Link> : null}
      </span>
    </nav>
  );
}
