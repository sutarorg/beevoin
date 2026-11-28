"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/dashboard/action-result";
import type { Explained } from "@/lib/dashboard/errors";
import { cn } from "@/lib/cn";
import { ConfirmDialog, Spinner } from "./ConfirmDialog";
import { ExplainedNotice, Notice } from "./ui";

type Navigable = { redirectTo?: string; externalUrl?: string } | null | undefined;

/**
 * Runs a server action. The UI only changes after the server responds:
 * pending state on the button, duplicate clicks ignored, server-confirmed refresh on success,
 * a mapped explanation on failure.
 */
export function ActionButton({
  action,
  children,
  pendingLabel,
  className,
  confirm,
  successMessage,
  errorPlacement = "below",
  icon,
  ariaLabel,
  resultTitle,
}: {
  action: () => Promise<ActionResult<unknown>>;
  children: ReactNode;
  pendingLabel: string;
  className: string;
  confirm?: { title: string; body: ReactNode; confirmLabel: string; tone?: "danger" | "primary" };
  successMessage?: string;
  errorPlacement?: "below" | "none";
  icon?: ReactNode;
  ariaLabel?: string;
  /** Show the server's result message visibly (not only to screen readers) when the page itself may not change. */
  resultTitle?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<Explained | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [dialog, setDialog] = useState(false);
  const busy = useRef(false);

  function run() {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    setDone(null);
    start(async () => {
      try {
        const r = await action();
        if (r.ok) {
          const nav = r.data as Navigable;
          if (nav && typeof nav === "object" && nav.externalUrl) {
            window.location.assign(nav.externalUrl);
            return;
          }
          setDialog(false);
          if (nav && typeof nav === "object" && nav.redirectTo) router.push(nav.redirectTo);
          else router.refresh();
          setDone(r.message ?? successMessage ?? null);
        } else {
          setError(r.error);
        }
      } catch {
        setError({ title: "Something went wrong", message: "That didn’t work. Please try again.", tone: "error", retry: true });
      } finally {
        busy.current = false;
      }
    });
  }

  return (
    <>
      <button
        type="button"
        aria-label={ariaLabel}
        className={cn(className)}
        disabled={pending}
        aria-busy={pending || undefined}
        onClick={() => (confirm ? (setError(null), setDialog(true)) : run())}
      >
        {pending && !confirm ? <Spinner /> : icon}
        {pending && !confirm ? pendingLabel : children}
      </button>
      {confirm ? (
        <ConfirmDialog
          open={dialog}
          title={confirm.title}
          confirmLabel={confirm.confirmLabel}
          pendingLabel={pendingLabel}
          tone={confirm.tone}
          pending={pending}
          onCancel={() => setDialog(false)}
          onConfirm={run}
          error={error ? <ExplainedNotice error={error} /> : null}
        >
          {confirm.body}
        </ConfirmDialog>
      ) : null}
      {!confirm && error && errorPlacement === "below" ? <ExplainedNotice error={error} className="order-last mt-1 w-full basis-full text-left" /> : null}
      {resultTitle ? (
        done ? <Notice tone="success" title={resultTitle} live className="mt-2 w-[340px] max-w-full text-left">{done}</Notice> : null
      ) : (
        <span role="status" aria-live="polite" className="sr-only">{done ?? ""}</span>
      )}
    </>
  );
}
