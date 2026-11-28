"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AutomationStatus, AutomationValidationResult, ValidationIssue } from "@/lib/api/dashboard-contracts";
import { deleteAutomation, resumeAutomation, setAutomationStatus, validateAutomationConfig } from "@/app/actions/dashboard";
import type { StepId } from "@/lib/automation/validate";
import type { Explained } from "@/lib/dashboard/errors";
import { fmtDateTime, quoteName } from "@/lib/dashboard/format";
import { ExplainedNotice, Notice, dangerOutlineBtn, primaryBtn, secondaryBtn } from "@/components/dashboard/ui";
import { ConfirmDialog, Spinner } from "@/components/dashboard/ConfirmDialog";
import { IconPause, IconPlay } from "@/components/ui/Icons";
import { IssueList } from "./IssueList";

const offline: Explained = { title: "Couldn’t reach Beevo", message: "Check your connection and try again. Nothing was changed.", tone: "error", retry: true };

type Busy = null | "pause" | "resume" | "check" | "delete";
type Outcome =
  | { kind: "error"; error: Explained }
  | { kind: "invalid"; title: string; issues: ValidationIssue[]; validation?: AutomationValidationResult }
  | { kind: "checked"; result: AutomationValidationResult }
  | { kind: "success"; message: string };

/**
 * Status changes for a saved automation. Every change waits for the backend; nothing is changed in local state only.
 * Resume/publish validates the saved configuration first and stays inactive if anything fails.
 */
export function DetailActions({ id, name, status, version }: { id: string; name: string; status: AutomationStatus; version: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState<Busy>(null);
  const [confirm, setConfirm] = useState<null | "pause" | "delete">(null);
  const [dialogError, setDialogError] = useState<Explained | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const lock = useRef(false);

  const run = async (kind: Exclude<Busy, null>, fn: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(kind);
    try {
      await fn();
    } finally {
      lock.current = false;
      setBusy(null);
    }
  };

  const fixHref = (s: StepId) => router.push(`/dashboard/automations/${id}?edit=1&step=${s}`);

  const resume = () =>
    run("resume", async () => {
      setOutcome(null);
      try {
        const r = await resumeAutomation(id, version);
        if (r.ok) {
          setOutcome({ kind: "success", message: status === "draft" ? "Published. Beevo confirmed the automation is active." : "Resumed. Beevo confirmed the automation is active." });
          router.refresh();
        } else if (r.kind === "invalid") setOutcome({ kind: "invalid", title: r.error.title, issues: r.issues, validation: r.validation });
        else setOutcome({ kind: "error", error: r.error });
      } catch {
        setOutcome({ kind: "error", error: { ...offline, message: "Check your connection, then reload to see the current status." } });
      }
    });

  const check = () =>
    run("check", async () => {
      setOutcome(null);
      try {
        const r = await validateAutomationConfig({ draft: null, automationId: id, intent: "publish" });
        setOutcome(r.ok ? { kind: "checked", result: r.data } : { kind: "error", error: r.error });
      } catch {
        setOutcome({ kind: "error", error: offline });
      }
    });

  const pause = () =>
    run("pause", async () => {
      setDialogError(null);
      try {
        const r = await setAutomationStatus(id, "paused", version);
        if (r.ok) {
          setConfirm(null);
          setOutcome({ kind: "success", message: "Paused. Beevo confirmed it won’t reply to new comments until you resume it." });
          router.refresh();
        } else setDialogError(r.error);
      } catch {
        setDialogError(offline);
      }
    });

  const remove = () =>
    run("delete", async () => {
      setDialogError(null);
      try {
        const r = await deleteAutomation(id, true);
        if (r.ok) {
          setConfirm(null);
          router.push(r.data.redirectTo ?? "/dashboard/automations?deleted=1");
          router.refresh();
        } else setDialogError(r.error);
      } catch {
        setDialogError(offline);
      }
    });

  const checked = outcome?.kind === "checked" ? outcome.result : null;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <Link href={`/dashboard/automations/${id}?edit=1`} className={primaryBtn}>Edit</Link>
        {status === "active" ? (
          <button type="button" onClick={() => { setDialogError(null); setConfirm("pause"); }} disabled={busy !== null} className={secondaryBtn}>
            <IconPause className="size-4" aria-hidden="true" />Pause
          </button>
        ) : (
          <button type="button" onClick={() => void resume()} disabled={busy !== null} className={secondaryBtn}>
            {busy === "resume" ? <Spinner /> : <IconPlay className="size-4" aria-hidden="true" />}
            {busy === "resume" ? (status === "draft" ? "Checking and publishing…" : "Checking and resuming…") : status === "draft" ? "Publish" : "Resume"}
          </button>
        )}
        <button type="button" onClick={() => void check()} disabled={busy !== null} className={secondaryBtn}>
          {busy === "check" ? <Spinner /> : null}{busy === "check" ? "Checking…" : "Check configuration"}
        </button>
        <button type="button" onClick={() => { setDialogError(null); setConfirm("delete"); }} disabled={busy !== null} className={dangerOutlineBtn}>Delete</button>
      </div>

      {outcome?.kind === "success" ? <Notice tone="success" title={outcome.message} live /> : null}
      {outcome?.kind === "error" ? <ExplainedNotice error={outcome.error} /> : null}
      {outcome?.kind === "invalid" ? (
        <IssueList title={outcome.title} issues={outcome.issues.filter((i) => i.severity === "error")} conflicts={outcome.validation?.conflicts ?? []} onFix={fixHref} />
      ) : null}
      {checked ? (
        checked.valid ? (
          <Notice tone="success" title="Configuration checks passed" live>
            Account, permissions, post, trigger, message, plan and other automations on this post were checked {fmtDateTime(checked.checkedAt)}.
            {status !== "active" ? ` You can ${status === "draft" ? "publish" : "resume"} it.` : ""}
          </Notice>
        ) : (
          <IssueList title={status === "active" ? "This active automation needs attention" : `Fix these before you ${status === "draft" ? "publish" : "resume"}`} issues={checked.issues.filter((i) => i.severity === "error")} conflicts={checked.conflicts} onFix={fixHref} />
        )
      ) : null}

      <ConfirmDialog
        open={confirm === "pause"}
        title={`Pause ${quoteName(name)}?`}
        confirmLabel="Pause automation"
        pendingLabel="Pausing…"
        tone="primary"
        pending={busy === "pause"}
        error={dialogError ? <ExplainedNotice error={dialogError} /> : undefined}
        onConfirm={() => void pause()}
        onCancel={() => setConfirm(null)}
      >
        <p>Beevo stops sending private replies for new comments on this post until you resume it. Nothing is deleted. Resuming re-checks the account, post, permissions and plan first.</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === "delete"}
        title={`Delete ${quoteName(name)}?`}
        confirmLabel="Delete automation"
        pendingLabel="Deleting…"
        pending={busy === "delete"}
        error={dialogError ? <ExplainedNotice error={dialogError} /> : undefined}
        onConfirm={() => void remove()}
        onCancel={() => setConfirm(null)}
      >
        <p>The automation stops immediately and can’t be restored. Its delivery history is removed from your dashboard. Comments already replied to are not affected.</p>
      </ConfirmDialog>
    </div>
  );
}
