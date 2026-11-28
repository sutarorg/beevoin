import { adminApi } from "@/lib/api/admin";
import type { IntegrationCheck, IntegrationKey } from "@/lib/api/admin-contracts";
import { requireAdmin } from "@/lib/auth/admin";
import { explain } from "@/lib/dashboard/errors";
import { fmtDateTime } from "@/lib/dashboard/format";
import { integrationInfo, integrationStatus } from "@/lib/admin/labels";
import { trustedStatus, wasDowngraded } from "@/lib/admin/integrations";
import { Badge, Card, EmptyState, ErrorState, Notice, PageHeader, secondaryBtn } from "@/components/dashboard/ui";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { RecheckButton } from "@/components/admin/RecheckButton";
import { IconPlug } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

export const metadata = { title: "Integrations" };

const GROUPS = ["Meta", "Payments", "Email", "Platform"] as const;
const ORDER = Object.keys(integrationInfo) as IntegrationKey[];
const EVIDENCE: Record<IntegrationCheck["evidence"]["kind"], string> = {
  health_check: "Automated health check",
  recorded_approval: "Recorded approval",
  manual_record: "Manual record (not proof)",
  none: "No evidence recorded",
};

export default async function IntegrationsPage() {
  const gate = await requireAdmin();
  if (!gate.ok) return null;
  const res = await adminApi.integrations();

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader title="Integrations" description="Configuration and health of every external dependency. Secrets are never sent to this page — only non-secret facts such as the last four characters of an ID." />
      <Notice tone="info" title="How to read these badges">
        “Operational” (green) appears only for a successful automated health check or a recorded approval with a date. Anything the backend reports as operational without that evidence is shown as “Unverified”. Reels stay disabled for customers until “Reels proof” has a recorded approval.
      </Notice>
      {!res.ok ? (
        <ErrorState error={explain(res)} retry={<RetryButton />} />
      ) : res.data.checks.length === 0 ? (
        <Card><EmptyState title="No integration checks reported" icon={<IconPlug className="size-5" />}><p>The backend hasn’t reported any checks yet. Each integration will appear here once its health check is configured.</p></EmptyState></Card>
      ) : (
        <>
          <Summary checks={res.data.checks} checkedAt={res.data.checkedAt} />
          {GROUPS.map((g) => {
            const items = res.data.checks.filter((c) => integrationInfo[c.key]?.group === g).sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
            if (items.length === 0) return null;
            return (
              <section key={g} aria-labelledby={`grp-${g}`} className="grid gap-3">
                <h2 id={`grp-${g}`} className="font-display text-[1.05rem] font-bold tracking-[-0.015em] text-ink-950">{g}</h2>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-2">
                  {items.map((c) => <IntegrationCard key={c.key} c={c} />)}
                </div>
              </section>
            );
          })}
          {(() => {
            const missing = ORDER.filter((k) => !res.data.checks.some((c) => c.key === k));
            return missing.length ? (
              <Notice tone="warning" title="Checks not reported by the backend">
                {missing.map((k) => integrationInfo[k].label).join(", ")}. Treat these as unverified until the backend reports them.
              </Notice>
            ) : null;
          })()}
        </>
      )}
    </div>
  );
}

function Summary({ checks, checkedAt }: { checks: IntegrationCheck[]; checkedAt: string }) {
  const counts = new Map<string, number>();
  for (const c of checks) {
    const s = trustedStatus(c);
    counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-line bg-white px-4 py-3 text-[0.85rem]">
      <span className="font-semibold text-ink-950">{checks.length} checks</span>
      {(Object.keys(integrationStatus) as (keyof typeof integrationStatus)[]).filter((s) => counts.get(s)).map((s) => (
        <Badge key={s} tone={integrationStatus[s].tone}>{`${counts.get(s)} ${integrationStatus[s].label.toLowerCase()}`}</Badge>
      ))}
      <span className="text-ink-500 sm:ml-auto">Report generated {fmtDateTime(checkedAt)}</span>
    </div>
  );
}

function IntegrationCard({ c }: { c: IntegrationCheck }) {
  const info = integrationInfo[c.key];
  const s = trustedStatus(c);
  const downgraded = wasDowngraded(c);
  return (
    <Card as="article" aria-labelledby={`int-${c.key}`} className={cn("grid content-start gap-3 p-4 sm:p-5", (s === "error" || s === "blocked") && "border-coral-600/30")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={`int-${c.key}`} className="font-semibold text-ink-950">{info?.label ?? c.key}</h3>
          <p className="text-[0.8rem] text-ink-500">{info?.what}</p>
        </div>
        <Badge tone={integrationStatus[s].tone}>{integrationStatus[s].label}</Badge>
      </div>
      <p className="text-[0.88rem] text-ink-800 [overflow-wrap:anywhere]">{c.summary}</p>
      {downgraded ? (
        <p className="rounded-lg bg-honey-50 px-3 py-2 text-[0.8rem] text-[#6b4a00]">
          The backend reported this as operational, but without {c.key === "reels_proof" || c.key === "posts_capability" || c.key === "dodo_merchant_review" || c.key === "meta_app" ? "a recorded approval" : "a dated health check or recorded approval"}, so it is shown as unverified.
        </p>
      ) : null}
      <dl className="grid gap-1 border-t border-line pt-3 text-[0.82rem]">
        <Row k="Evidence">{EVIDENCE[c.evidence.kind]}</Row>
        <Row k="Last checked">{fmtDateTime(c.evidence.checkedAt, "Never")}</Row>
        {c.evidence.recordedBy ? <Row k="Recorded by">{c.evidence.recordedBy}</Row> : null}
        {c.evidence.reference ? <Row k="Reference">{c.evidence.reference}</Row> : null}
        {c.details.map((d, i) => <Row key={i} k={d.label}>{d.value}</Row>)}
      </dl>
      {c.canRecheck ? <RecheckButton integration={c.key} label={info?.label ?? c.key} className={cn(secondaryBtn, "h-9 text-[0.82rem]")} /> : <p className="text-[0.78rem] text-ink-500">No automated check is available for this item. It changes when an approval is recorded on the backend.</p>}
    </Card>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-2">
      <dt className="text-ink-500">{k}</dt>
      <dd className="text-ink-900 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}
