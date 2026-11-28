"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { AdminOperation } from "@/lib/api/admin-contracts";
import type { Explained } from "@/lib/dashboard/errors";
import { runCustomerOperation } from "@/app/actions/admin";
import { ConfirmDialog } from "@/components/dashboard/ConfirmDialog";
import { ExplainedNotice, Notice } from "@/components/dashboard/ui";
import { cn } from "@/lib/cn";

type Draft = Exclude<AdminOperation, { type: "suspend" } | { type: "disconnect_instagram" }> | { type: "suspend" } | { type: "disconnect_instagram"; accountId: string };

/**
 * A sensitive customer operation. Opens a confirmation that names the target, requires a reason (stored in the
 * audit log) and, for suspend/disconnect, typing the exact email/username. One requestKey per dialog session,
 * reused on retry so the backend applies it at most once. The page only changes after the backend confirms.
 */
export function OperationButton({
  customerId,
  op,
  label,
  title,
  body,
  confirmLabel,
  pendingLabel,
  tone = "primary",
  typeToConfirm,
  className,
  disabled,
  disabledReason,
}: {
  customerId: string;
  op: Draft;
  label: string;
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  tone?: "primary" | "danger";
  typeToConfirm?: { value: string; label: string };
  className: string;
  disabled?: boolean;
  disabledReason?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<Explained | null>(null);
  const [reasonErr, setReasonErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ message: string; reference: string } | null>(null);
  const [pending, start] = useTransition();
  const key = useRef<string | null>(null);
  const busy = useRef(false);
  const uid = useId();

  const matches = !typeToConfirm || typed.trim().toLowerCase() === typeToConfirm.value.toLowerCase();
  const reasonOk = reason.trim().length >= 10 && reason.trim().length <= 500;

  function openDialog() {
    setError(null);
    setReasonErr(null);
    setDone(null);
    setReason("");
    setTyped("");
    key.current = crypto.randomUUID();
    setOpen(true);
  }

  function confirm() {
    if (busy.current) return;
    if (!reasonOk) {
      setReasonErr("Give a reason of 10–500 characters. It is stored in the audit log.");
      return;
    }
    if (!matches) return;
    busy.current = true;
    setError(null);
    const full: AdminOperation =
      op.type === "suspend" ? { type: "suspend", confirmEmail: typed.trim() } : op.type === "disconnect_instagram" ? { type: "disconnect_instagram", accountId: op.accountId, confirmUsername: typed.trim().replace(/^@/, "") } : op;
    start(async () => {
      try {
        const r = await runCustomerOperation(customerId, full, reason, key.current ?? crypto.randomUUID());
        if (r.ok) {
          setOpen(false);
          setDone({ message: r.data.message, reference: r.data.correlationId });
          router.refresh();
        } else {
          setError(r.error);
          if (r.fieldErrors?.reason) setReasonErr(r.fieldErrors.reason);
        }
      } catch {
        setError({ title: "We couldn’t confirm the result", message: "The connection dropped. Check the audit log and the customer record before trying again.", tone: "pending", retry: true });
      } finally {
        busy.current = false;
      }
    });
  }

  return (
    <div className="grid gap-2">
      <button type="button" className={className} onClick={openDialog} disabled={disabled || pending} aria-describedby={disabled && disabledReason ? `${uid}-why` : undefined}>
        {label}
      </button>
      {disabled && disabledReason ? <p id={`${uid}-why`} className="text-[0.78rem] text-ink-500">{disabledReason}</p> : null}
      {done ? (
        <Notice tone="success" title="Done" live>
          {done.message}
          <span className="mt-1 block text-[0.78rem] opacity-80">Reference: <code className="font-mono">{done.reference}</code></span>
        </Notice>
      ) : null}
      <ConfirmDialog
        open={open}
        title={title}
        confirmLabel={confirmLabel}
        pendingLabel={pendingLabel}
        tone={tone}
        pending={pending}
        onCancel={() => setOpen(false)}
        onConfirm={confirm}
        confirmDisabled={!matches || !reasonOk}
        error={error ? <ExplainedNotice error={error} /> : null}
      >
        <div className="grid gap-4">
          <div>{body}</div>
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
              aria-describedby={`${uid}-reason-hint`}
              className={cn("w-full rounded-xl border bg-white px-3 py-2 text-[0.9rem] text-ink-950 focus:outline-none focus:ring-4", reasonErr ? "border-coral-600 focus:ring-coral-600/15" : "border-line-strong focus:border-violet-600 focus:ring-violet-600/15")}
            />
            <p id={`${uid}-reason-hint`} className={cn("text-[0.78rem]", reasonErr ? "font-semibold text-coral-600" : "text-ink-500")}>
              {reasonErr ?? `${reason.trim().length}/500 · at least 10 characters, e.g. the support reference.`}
            </p>
          </div>
          {typeToConfirm ? (
            <div className="grid gap-1.5">
              <label htmlFor={`${uid}-typed`} className="text-[0.85rem] font-semibold text-ink-950">
                Type <span className="font-mono">{typeToConfirm.value}</span> to confirm
              </label>
              <input
                id={`${uid}-typed`}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                aria-describedby={`${uid}-typed-hint`}
                className="h-10 w-full rounded-xl border border-line-strong bg-white px-3 text-[0.9rem] text-ink-950 focus:border-violet-600 focus:outline-none focus:ring-4 focus:ring-violet-600/15"
              />
              <p id={`${uid}-typed-hint`} className="text-[0.78rem] text-ink-500">{typeToConfirm.label}</p>
            </div>
          ) : null}
        </div>
      </ConfirmDialog>
    </div>
  );
}
