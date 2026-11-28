"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import type { DataExport } from "@/lib/api/dashboard-contracts";
import { checkExport, requestExport } from "@/app/actions/dashboard";
import type { Explained } from "@/lib/dashboard/errors";
import { exportStatus } from "@/lib/dashboard/labels";
import { fmtBytes, fmtDateTime } from "@/lib/dashboard/format";
import { IconDownload } from "@/components/ui/Icons";
import { Badge, ExplainedNotice, Notice, primaryBtn, secondaryBtn } from "./ui";
import { Spinner } from "./ConfirmDialog";

const POLL_MS = 4000;

export function ExportPanel({ initial }: { initial: DataExport[] }) {
  const [items, setItems] = useState(initial);
  const [error, setError] = useState<Explained | null>(null);
  const [pending, start] = useTransition();
  const busy = useRef(false);
  const active = items.find((e) => e.status === "queued" || e.status === "processing");

  // Poll the in-progress export until it's ready, failed or expired.
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(async () => {
      const r = await checkExport(active.id);
      if (r.ok) setItems((list) => list.map((e) => (e.id === r.data.id ? r.data : e)));
      else setError(r.error);
    }, POLL_MS);
    return () => clearTimeout(t);
  }, [active]);

  function request() {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    start(async () => {
      const r = await requestExport();
      if (r.ok) setItems((list) => [r.data, ...list.filter((e) => e.id !== r.data.id)]);
      else setError(r.error);
      busy.current = false;
    });
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={request} disabled={pending || Boolean(active)} className={primaryBtn}>
          {pending ? <Spinner /> : <IconDownload className="size-4" aria-hidden="true" />}
          {pending ? "Requesting…" : active ? "Export in progress" : "Request data export"}
        </button>
        <p className="text-[0.8rem] text-ink-500">Prepared in the background. Download links expire after a while for your security.</p>
      </div>
      {error ? <ExplainedNotice error={error} /> : null}
      {active ? (
        <Notice tone="pending" live title="Preparing your export…" action={<Spinner className="text-[#7a5200]" />}>
          You can leave this page; the export keeps preparing and will be listed here when it’s ready.
        </Notice>
      ) : null}
      {items.length ? (
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {items.map((e) => {
            const s = exportStatus[e.status];
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[0.9rem] font-semibold text-ink-950">Export requested {fmtDateTime(e.createdAt)}</p>
                  <p className="text-[0.8rem] text-ink-500">
                    {e.status === "ready" ? `${fmtBytes(e.sizeBytes)}${e.expiresAt ? ` · available until ${fmtDateTime(e.expiresAt)}` : ""}` : e.status === "failed" ? e.failureReason ?? "The export couldn’t be prepared. Please request a new one." : e.status === "expired" ? "Download link expired — request a new export." : "Being prepared"}
                  </p>
                </div>
                <Badge tone={s.tone}>{s.label}</Badge>
                {e.status === "ready" ? (
                  <a href={`/dashboard/exports/${e.id}/download`} className={secondaryBtn} download>
                    <IconDownload className="size-4" aria-hidden="true" />Download
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export function ExportLocked() {
  return (
    <Notice tone="info" title="Data export is included on Growth and Pro" action={<Link href="/dashboard/billing#plans" className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10">Compare plans</Link>}>
      Your current plan doesn’t include exports. Your data remains available in the dashboard, and you can request deletion at any time.
    </Notice>
  );
}
