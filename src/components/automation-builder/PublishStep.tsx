"use client";

import Link from "next/link";
import type { AutomationStatus } from "@/lib/api/dashboard-contracts";
import type { StepId } from "@/lib/automation/validate";
import { automationStatus } from "@/lib/dashboard/labels";
import { Badge, ExplainedNotice, primaryBtn, secondaryBtn, ghostBtn } from "@/components/dashboard/ui";
import { Spinner } from "@/components/dashboard/ConfirmDialog";
import { IconCheck } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";
import { IssueList } from "./IssueList";
import type { PublishState } from "./state";

export interface PublishChoice { publish: boolean; label: string; pendingLabel: string; primary: boolean; disabled?: boolean; reason?: string }

/** Publish actions, progress and the backend-confirmed outcome. Success is shown only from a backend response. */
export function PublishStep({ state, choices, onSubmit, onCheck, onFix, onDone, onCreateAnother, onReload, summary, mode }: {
  state: PublishState;
  choices: PublishChoice[];
  onSubmit: (publish: boolean) => void;
  onCheck: () => void;
  onFix: (s: StepId) => void;
  onDone: () => void;
  onCreateAnother?: () => void;
  onReload: () => void;
  summary: string;
  mode: "create" | "edit";
}) {
  if (state.status === "done") return <PublishResult state={state} onDone={onDone} onCreateAnother={onCreateAnother} mode={mode} />;
  const busy = state.status === "submitting" || state.status === "checking";
  const active = "publish" in state ? state.publish : null;

  return (
    <div className="grid gap-5">
      <p className="text-[0.95rem] leading-relaxed text-ink-700 [overflow-wrap:anywhere]">{summary}</p>

      {busy ? (
        <p role="status" className="flex items-center gap-2.5 rounded-2xl bg-lavender-50 p-4 text-[0.9rem] font-medium text-ink-800">
          <Spinner />
          {state.status === "checking" ? "Confirming the result with Beevo…" : active ? "Checking everything and publishing…" : "Saving…"}
          <span className="sr-only">Please wait. Don’t close this tab.</span>
        </p>
      ) : null}

      {state.status === "uncertain" ? (
        <ExplainedNotice
          error={state.error}
          retry={<button type="button" onClick={onCheck} className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10">Check again</button>}
        />
      ) : null}
      {state.status === "not_published" || state.status === "error" ? (
        <ExplainedNotice
          error={state.error}
          retry={state.error.retry === false ? <button type="button" onClick={onReload} className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10">Load latest version</button> : undefined}
        />
      ) : null}
      {state.status === "invalid" ? (
        <IssueList
          title={state.error.title}
          issues={state.issues.filter((i) => i.severity === "error")}
          conflicts={state.validation?.conflicts ?? []}
          onFix={onFix}
          id="publish-issues"
        />
      ) : null}

      {state.status === "uncertain" ? (
        <p className="text-[0.85rem] text-ink-500">Publishing is paused until Beevo confirms what happened, so nothing can be published twice.</p>
      ) : (
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
          {choices.map((c) => {
            const mine = busy && active === c.publish;
            return (
              <button
                key={c.label}
                type="button"
                onClick={() => onSubmit(c.publish)}
                disabled={busy || c.disabled}
                aria-describedby={c.reason ? `why-${c.publish}` : undefined}
                className={cn(c.primary ? primaryBtn : secondaryBtn, "h-12 w-full px-6 sm:w-auto")}
              >
                {mine ? <Spinner /> : null}
                {mine ? c.pendingLabel : state.status === "not_published" || (state.status === "error" && state.error.retry) ? `Try again: ${c.label.toLowerCase()}` : c.label}
              </button>
            );
          })}
        </div>
      )}
      {choices.filter((c) => c.reason && !busy).map((c) => <p key={c.label} id={`why-${c.publish}`} className="text-[0.85rem] text-ink-500">{c.reason}</p>)}
    </div>
  );
}

function PublishResult({ state, onDone, onCreateAnother, mode }: { state: Extract<PublishState, { status: "done" }>; onDone: () => void; onCreateAnother?: () => void; mode: "create" | "edit" }) {
  const { automation: a, outcome, replayed } = state.result;
  const st = automationStatus[a.status as AutomationStatus];
  const title = outcome === "published" ? "Automation published" : outcome === "updated" ? "Changes saved" : "Draft saved";
  return (
    <div className="grid gap-5" role="status">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-mint-50 text-mint-700 ring-1 ring-mint-500/40"><IconCheck className="size-5" strokeWidth={2.4} aria-hidden="true" /></span>
        <div className="min-w-0">
          <p className="font-display text-[1.25rem] font-bold text-ink-950">{title}</p>
          <p className="text-[0.9rem] text-ink-700">
            {a.status === "active" ? "Confirmed by Beevo. New comments on the post that match your trigger get the private reply." : a.status === "paused" ? "Confirmed by Beevo. It stays paused until you resume it." : "Confirmed by Beevo. It won’t reply to comments until you publish it."}
          </p>
        </div>
      </div>
      <dl className="grid gap-0 divide-y divide-line rounded-2xl border border-line text-[0.9rem]">
        <div className="grid gap-1 px-4 py-3 sm:grid-cols-[140px_minmax(0,1fr)]"><dt className="font-semibold text-ink-500">Name</dt><dd className="font-semibold text-ink-950 [overflow-wrap:anywhere]">{a.name}</dd></div>
        <div className="grid gap-1 px-4 py-3 sm:grid-cols-[140px_minmax(0,1fr)]"><dt className="font-semibold text-ink-500">Status</dt><dd><Badge tone={st.tone}>{st.label}</Badge></dd></div>
        <div className="grid gap-1 px-4 py-3 sm:grid-cols-[140px_minmax(0,1fr)]"><dt className="font-semibold text-ink-500">Automation ID</dt><dd className="font-mono text-[0.85rem] text-ink-800 [overflow-wrap:anywhere]">{a.id}</dd></div>
        <div className="grid gap-1 px-4 py-3 sm:grid-cols-[140px_minmax(0,1fr)]"><dt className="font-semibold text-ink-500">Account</dt><dd className="text-ink-950">@{a.account.username}</dd></div>
      </dl>
      {replayed || state.recovered ? <p className="text-[0.85rem] text-ink-500">Beevo confirmed your earlier attempt went through, so nothing was saved twice.</p> : null}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
        {mode === "edit" ? (
          <button type="button" onClick={onDone} className={cn(primaryBtn, "h-12 px-6")}>View details</button>
        ) : (
          <Link href={`/dashboard/automations/${a.id}`} className={cn(primaryBtn, "h-12 px-6")}>View details</Link>
        )}
        <Link href="/dashboard/automations" className={cn(secondaryBtn, "h-12 px-6")}>Back to automations</Link>
        {onCreateAnother ? <button type="button" onClick={onCreateAnother} className={cn(ghostBtn, "h-12")}>Create another</button> : null}
      </div>
    </div>
  );
}
