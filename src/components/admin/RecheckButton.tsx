"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { IntegrationKey } from "@/lib/api/admin-contracts";
import type { Explained } from "@/lib/dashboard/errors";
import { recheckIntegration } from "@/app/actions/admin";
import { Spinner } from "@/components/dashboard/ConfirmDialog";
import { ExplainedNotice, Notice } from "@/components/dashboard/ui";

/** Asks the backend to run the health check again. The badge only changes when the page re-reads the backend's result. */
export function RecheckButton({ integration, label, className }: { integration: IntegrationKey; label: string; className: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<Explained | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const busy = useRef(false);

  function run() {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    setDone(null);
    start(async () => {
      try {
        const r = await recheckIntegration(integration);
        if (r.ok) {
          setDone(r.message ?? "Check finished.");
          router.refresh();
        } else setError(r.error);
      } catch {
        setError({ title: "We couldn’t confirm the check", message: "The connection dropped. Reload to see the latest recorded status.", tone: "pending", retry: true });
      } finally {
        busy.current = false;
      }
    });
  }

  return (
    <div className="grid justify-items-start gap-2">
      <button type="button" className={className} onClick={run} disabled={pending} aria-label={`Run ${label} check again`}>
        {pending ? <Spinner /> : null}
        {pending ? "Checking…" : "Run check again"}
      </button>
      {done ? <Notice tone="success" title="Check finished" live className="w-full">{done}</Notice> : null}
      {error ? <div className="w-full" role="alert"><ExplainedNotice error={error} /></div> : null}
    </div>
  );
}
