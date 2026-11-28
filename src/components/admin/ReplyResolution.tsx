"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Explained } from "@/lib/dashboard/errors";
import { reconcileReply, resolveReplyNotSent } from "@/app/actions/admin";
import { ActionButton } from "@/components/dashboard/ActionButton";
import { ConfirmDialog } from "@/components/dashboard/ConfirmDialog";
import { ExplainedNotice, Notice, dangerOutlineBtn, secondaryBtn } from "@/components/dashboard/ui";
import { cn } from "@/lib/cn";

/**
 * Resolution for an unconfirmed (AMBIGUOUS) private reply (owner decision D2). Beevo never resends these:
 * an admin either checks with Instagram (found → sent) or records, with an audited reason, that nothing was
 * delivered (reservation released). Both wait for the backend before the page changes.
 */
export function ReplyResolution({ eventId }: { eventId: string }) {
  const router = useRouter();
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonErr, setReasonErr] = useState<string | null>(null);
  const [error, setError] = useState<Explained | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const busy = useRef(false);
  const reasonOk = reason.trim().length >= 10 && reason.trim().length <= 500;

  function confirm() {
    if (busy.current) return;
    if (!reasonOk) {
      setReasonErr("Give a reason of 10–500 characters. It is stored in the audit log.");
      return;
    }
    busy.current = true;
    setError(null);
    start(async () => {
      try {
        const r = await resolveReplyNotSent(eventId, reason);
        if (r.ok) {
          setOpen(false);
          setDone(r.message ?? "Done.");
          router.refresh();
        } else {
          setError(r.error);
          if (r.fieldErrors?.reason) setReasonErr(r.fieldErrors.reason);
        }
      } catch {
        setError({ title: "We couldn’t confirm the result", message: "The connection dropped. Reload the event before trying again.", tone: "pending", retry: true });
      } finally {
        busy.current = false;
      }
    });
  }

  return (
    <section aria-labelledby={`${uid}-h`} className="mt-5 rounded-xl border border-honey-400/60 bg-[#fff8e6] p-4">
      <h3 id={`${uid}-h`} className="text-[0.88rem] font-semibold text-ink-950">Delivery unconfirmed</h3>
      <p className="mt-1 text-[0.82rem] leading-relaxed text-ink-700">
        Instagram didn’t answer in time, so the reply may or may not have arrived. Beevo never resends it. Its allowance stays reserved until this is resolved.
      </p>
      <div className="mt-3 flex flex-wrap items-start gap-2">
        <ActionButton action={() => reconcileReply(eventId)} pendingLabel="Checking with Instagram…" className={cn(secondaryBtn, "h-9 px-3.5 text-[0.8rem]")}>
          Check with Instagram
        </ActionButton>
        <button
          type="button"
          className={cn(dangerOutlineBtn, "h-9 px-3.5 text-[0.8rem]")}
          disabled={pending}
          onClick={() => {
            setReason("");
            setReasonErr(null);
            setError(null);
            setDone(null);
            setOpen(true);
          }}
        >
          Mark as not delivered
        </button>
      </div>
      {done ? <div className="mt-3"><Notice tone="success" title="Done" live>{done}</Notice></div> : null}
      <ConfirmDialog
        open={open}
        title="Mark this reply as not delivered?"
        confirmLabel="Mark as not delivered"
        pendingLabel="Saving…"
        tone="danger"
        pending={pending}
        onCancel={() => setOpen(false)}
        onConfirm={confirm}
        confirmDisabled={!reasonOk}
        error={error ? <ExplainedNotice error={error} /> : null}
      >
        <div className="grid gap-4">
          <p>Only do this after checking the customer’s Instagram inbox (or Check with Instagram found nothing). The reserved allowance is released and the reply is <strong>not</strong> resent.</p>
          <div className="grid gap-1.5">
            <label htmlFor={`${uid}-reason`} className="text-[0.85rem] font-semibold text-ink-950">Reason <span className="font-normal text-ink-500">(stored in the audit log)</span></label>
            <textarea
              id={`${uid}-reason`}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (reasonErr) setReasonErr(null);
              }}
              rows={3}
              maxLength={500}
              aria-invalid={reasonErr ? true : undefined}
              aria-describedby={`${uid}-hint`}
              className={cn("w-full rounded-xl border bg-white px-3 py-2 text-[0.9rem] text-ink-950 focus:outline-none focus:ring-4", reasonErr ? "border-coral-600 focus:ring-coral-600/15" : "border-line-strong focus:border-violet-600 focus:ring-violet-600/15")}
            />
            <p id={`${uid}-hint`} className={cn("text-[0.78rem]", reasonErr ? "font-semibold text-coral-600" : "text-ink-500")}>
              {reasonErr ?? `${reason.trim().length}/500 · at least 10 characters, e.g. the support reference.`}
            </p>
          </div>
        </div>
      </ConfirmDialog>
    </section>
  );
}
