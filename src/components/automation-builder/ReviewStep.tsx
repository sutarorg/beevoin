"use client";

import type { ReactNode } from "react";
import type { AutomationDraft, InstagramAccount, InstagramMedia, ValidationIssue } from "@/lib/api/dashboard-contracts";
import { composeReply, utf8Bytes, replyRules } from "@/lib/automation/message";
import { mediaProblem, issueCopy, nameRules, type StepId } from "@/lib/automation/validate";
import { getPlan } from "@/content/pricing";
import { fmtDate, fmtDateTime, fmtNum } from "@/lib/dashboard/format";
import { mediaType as mediaTypeLabel, subscriptionStatus } from "@/lib/dashboard/labels";
import { AccountAvatar, MediaThumb, UsageLine } from "@/components/dashboard/bits";
import { Badge, ExplainedNotice } from "@/components/dashboard/ui";
import { Spinner } from "@/components/dashboard/ConfirmDialog";
import { TextField } from "@/components/forms/fields";
import { IconCheck } from "@/components/ui/Icons";
import { IssueList } from "./IssueList";
import type { MediaCheck, ServerCheck } from "./state";
import type { BuilderEnv } from "./types";

export function ReviewStep({ env, draft, account, media, mediaCheck, server, serverFresh, issues, showErrors, onEdit, onName, onRecheck, locked }: {
  env: BuilderEnv;
  draft: AutomationDraft;
  account: InstagramAccount | null;
  media: InstagramMedia | null;
  mediaCheck: MediaCheck | null;
  server: ServerCheck | null;
  serverFresh: boolean;
  issues: ValidationIssue[];
  showErrors: boolean;
  onEdit: (s: StepId) => void;
  onName: (v: string) => void;
  onRecheck: () => void;
  locked?: boolean;
}) {
  const message = composeReply(draft.reply.text, draft.reply.links);
  const links = draft.reply.links.filter((l) => l.trim());
  const nameIssue = issues.find((i) => i.field === "name" && i.severity === "error");
  const result = server?.status === "done" && serverFresh ? server.result : null;
  const usage = result?.usage ?? env.usage;
  const planRef = result?.plan ?? env.plan;
  const plan = planRef ? getPlan(planRef.id) : undefined;
  const mediaOk = mediaCheck?.mediaId === draft.mediaId && mediaCheck.status === "ok";
  const mediaBad = mediaCheck?.mediaId === draft.mediaId && mediaCheck.status === "bad" ? mediaProblem({ eligible: false, ineligibleReason: mediaCheck.reason }) : null;
  // Activating a new (or non-active) automation uses one more active slot.
  const addsSlot = env.mode === "create" || env.automation?.status !== "active";

  return (
    <div className="grid gap-6">
      <TextField
        label="Automation name"
        data-builder-field="name"
        value={draft.name}
        onChange={(e) => onName(e.target.value)}
        maxLength={nameRules.maxLength + 20}
        disabled={locked}
        error={(showErrors || draft.name.length > nameRules.maxLength) && nameIssue ? issueCopy[nameIssue.code] : undefined}
        hint={`Only you see this. ${[...draft.name.trim()].length}/${nameRules.maxLength}`}
      />

      <dl className="divide-y divide-line rounded-2xl border border-line">
        <Row term="Instagram account" onEdit={() => onEdit("account")} locked={locked}>
          {account ? (
            <span className="flex min-w-0 items-center gap-2">
              <AccountAvatar account={account} size="sm" />
              <span className="min-w-0 truncate font-semibold">@{account.username}</span>
            </span>
          ) : <Missing />}
        </Row>
        <Row term="Post" onEdit={() => onEdit("content")} locked={locked}>
          {media ? (
            <span className="flex min-w-0 items-start gap-3">
              <MediaThumb url={media.thumbnailUrl} type={media.type} />
              <span className="min-w-0">
                <span className="block text-[0.8rem] font-semibold text-ink-500">{mediaTypeLabel[media.type]}{media.postedAt ? ` · ${fmtDate(media.postedAt)}` : ""}</span>
                <span className="line-clamp-2 block text-[0.875rem] [overflow-wrap:anywhere]">{media.caption?.trim() || "No caption"}</span>
                <span className="mt-1 block text-[0.8rem] font-semibold">
                  {mediaBad ? <span className="text-coral-600">{issueCopy[mediaBad]}</span> : mediaOk ? <span className="inline-flex items-center gap-1 text-mint-700"><IconCheck className="size-3.5" strokeWidth={2.4} aria-hidden="true" />Eligible — checked with Instagram</span> : <span className="text-ink-500">Eligibility not confirmed yet</span>}
                </span>
              </span>
            </span>
          ) : draft.mediaId ? <span className="text-ink-500">Selected post (loading details…)</span> : <Missing />}
        </Row>
        <Row term="Trigger" onEdit={() => onEdit("trigger")} locked={locked}>
          {draft.triggerType === "any_comment" ? "Any comment" : draft.triggerType === "keyword" ? "Comments with a keyword (whole word or phrase, any case)" : <Missing />}
        </Row>
        {draft.triggerType === "keyword" ? (
          <Row term={`Keywords (${draft.keywords.length})`} onEdit={() => onEdit("keywords")} locked={locked}>
            {draft.keywords.length ? (
              <ul className="flex flex-wrap gap-1.5">
                {draft.keywords.map((k, i) => <li key={`${k}-${i}`} className="max-w-full rounded-full bg-lavender-100 px-2.5 py-0.5 text-[0.8rem] font-semibold text-violet-800 [overflow-wrap:anywhere]">{k}</li>)}
              </ul>
            ) : <Missing />}
          </Row>
        ) : null}
        <Row term="Private reply" onEdit={() => onEdit("reply")} locked={locked}>
          {message ? (
            <span className="grid gap-2">
              <span className="block whitespace-pre-wrap rounded-xl bg-mist px-3 py-2.5 text-[0.875rem] leading-relaxed text-ink-950 ring-1 ring-line [overflow-wrap:anywhere]">{message}</span>
              <span className="text-[0.8rem] text-ink-500">{utf8Bytes(message).toLocaleString("en-IN")} of {replyRules.maxBytes.toLocaleString("en-IN")} bytes · one message per matching comment</span>
            </span>
          ) : <Missing />}
        </Row>
        <Row term={`Links (${links.length})`} onEdit={() => onEdit("reply")} locked={locked}>
          {links.length ? (
            <ul className="grid gap-1">
              {links.map((l) => <li key={l} className="text-[0.85rem] font-medium text-violet-800 [overflow-wrap:anywhere]">{l}</li>)}
            </ul>
          ) : <span className="text-ink-500">No links</span>}
        </Row>
        <Row term="Plan and usage">
          {planRef && plan ? (
            <span className="grid gap-3">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{plan.name}</span>
                <Badge tone={subscriptionStatus[planRef.status].tone}>{subscriptionStatus[planRef.status].label}</Badge>
              </span>
              {usage ? (
                <>
                  <UsageLine label="Active automations" used={usage.activeAutomations.used} limit={usage.activeAutomations.limit} />
                  {addsSlot ? <span className="-mt-2 text-[0.8rem] text-ink-500">Publishing uses 1 more active slot{usage.activeAutomations.used >= usage.activeAutomations.limit ? " — none are free right now." : "."}</span> : null}
                  <UsageLine label="Successful replies this month" used={usage.successfulReplies.used} limit={usage.successfulReplies.limit} critical />
                  <span className="-mt-2 text-[0.8rem] text-ink-500">Only private replies Instagram accepts count. Resets {fmtDate(usage.period.end)}.</span>
                </>
              ) : null}
            </span>
          ) : <span className="text-ink-700">No active plan. You can save a draft; publishing needs a plan.</span>}
        </Row>
      </dl>

      <section aria-labelledby="server-check" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="server-check" className="font-display text-[1rem] font-bold text-ink-950">Final check with Beevo</h3>
          <button type="button" onClick={onRecheck} disabled={server?.status === "checking" || locked} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[0.85rem] font-semibold text-violet-800 hover:bg-lavender-50 disabled:opacity-60">
            {server?.status === "checking" ? <Spinner /> : null}Check again
          </button>
        </div>
        <ServerResult server={server} fresh={serverFresh} onEdit={onEdit} />
        <p className="text-[0.8rem] text-ink-500">Beevo re-checks your account, permissions, post, keywords, message, plan and other automations on this post. It checks everything once more when you publish.</p>
      </section>
    </div>
  );
}

function ServerResult({ server, fresh, onEdit }: { server: ServerCheck | null; fresh: boolean; onEdit: (s: StepId) => void }) {
  if (!server || !fresh || server.status === "checking")
    return (
      <p role="status" className="flex items-center gap-2 rounded-2xl bg-lavender-50 p-4 text-[0.9rem] font-medium text-ink-800">
        <Spinner /> Checking with Beevo…
      </p>
    );
  if (server.status === "error") return <ExplainedNotice error={{ ...server.error, title: "Couldn’t run the final check", tone: server.error.tone === "pending" ? "pending" : "error" }} />;
  const r = server.result;
  const errors = r.issues.filter((i) => i.severity === "error");
  const warnings = r.issues.filter((i) => i.severity === "warning");
  return (
    <div className="grid gap-3">
      {r.valid && !errors.length ? (
        <p role="status" className="flex items-start gap-2 rounded-2xl border border-mint-500/35 bg-mint-50 p-4 text-[0.9rem] font-semibold text-mint-700">
          <IconCheck className="mt-0.5 size-4 shrink-0" strokeWidth={2.4} aria-hidden="true" />
          <span>Ready to publish. All checks passed <span className="font-normal">· {fmtDateTime(r.checkedAt)}</span></span>
        </p>
      ) : (
        <IssueList title={r.conflicts.length && !errors.some((e) => e.field !== "conflict") ? "Another automation would reply to the same comments" : `${fmtNum(Math.max(errors.length, r.conflicts.length))} thing${Math.max(errors.length, r.conflicts.length) === 1 ? "" : "s"} to fix before publishing`} issues={errors} conflicts={r.conflicts} onFix={onEdit} />
      )}
      {warnings.length ? <IssueList title="Worth a look (won’t block publishing)" tone="warning" issues={warnings} onFix={onEdit} /> : null}
    </div>
  );
}

function Row({ term, children, onEdit, locked }: { term: string; children: ReactNode; onEdit?: () => void; locked?: boolean }) {
  return (
    <div className="grid gap-1.5 px-4 py-3.5 sm:grid-cols-[150px_minmax(0,1fr)_auto] sm:items-start sm:gap-4">
      <dt className="text-[0.8rem] font-semibold text-ink-500 sm:pt-0.5">{term}</dt>
      <dd className="min-w-0 text-[0.9rem] text-ink-950">{children}</dd>
      {onEdit ? (
        <dd className="sm:text-right">
          <button type="button" onClick={onEdit} disabled={locked} className="text-[0.85rem] font-semibold text-violet-700 underline-offset-2 hover:underline disabled:opacity-50" aria-label={`Edit ${term.toLowerCase().replace(/\s*\(.*\)/, "")}`}>Edit</button>
        </dd>
      ) : null}
    </div>
  );
}

const Missing = () => <span className="font-medium text-coral-600">Not set</span>;
