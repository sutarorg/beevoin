import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { adminApi } from "@/lib/api/admin";
import type { AdminCustomerDetail } from "@/lib/api/admin-contracts";
import { requireAdmin } from "@/lib/auth/admin";
import { explain } from "@/lib/dashboard/errors";
import { fmtDate, fmtDateTime, fmtNum, fmtPeriod, quoteName } from "@/lib/dashboard/format";
import { accountType, automationStatus, connectionStatus, mediaType, permissionStatus, subscriptionStatus } from "@/lib/dashboard/labels";
import { actionLabel, adminPaymentStatus, auditResult, customerStatus, disputeStatus, metaClassification } from "@/lib/admin/labels";
import { intervalLabel, planName } from "@/lib/admin/format";
import { Badge, Card, DefinitionRow, EmptyState, ErrorState, Notice, dangerOutlineBtn, secondaryBtn } from "@/components/dashboard/ui";
import { TriggerSummary, UsageLine } from "@/components/dashboard/bits";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { CopyText } from "@/components/admin/CopyText";
import { Money, ProviderRef, SectionHeading } from "@/components/admin/bits";
import { OperationButton } from "@/components/admin/OperationButton";
import { cn } from "@/lib/cn";

export const metadata = { title: "Customer details" };

const smallBtn = "inline-flex h-8 items-center justify-center rounded-full px-3 text-[0.8rem] font-semibold transition-colors disabled:opacity-60";
const subtleBtn = cn(smallBtn, "bg-white text-ink-800 ring-1 ring-inset ring-line-strong hover:text-violet-800 hover:ring-violet-400");
const dangerSmall = cn(smallBtn, "bg-white text-coral-600 ring-1 ring-inset ring-coral-600/35 hover:bg-coral-50");

export default async function AdminCustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  const gate = await requireAdmin();
  if (!gate.ok) return null;
  const { id } = await params;
  if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(id)) notFound();
  const res = await adminApi.customer(id);
  if (!res.ok && res.code === "not_found") notFound();

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Link href="/admin/customers" className="w-fit text-[0.875rem] font-semibold text-violet-700 hover:underline">← Customers</Link>
      {!res.ok ? <ErrorState error={explain(res)} retry={<RetryButton />} /> : <Detail d={res.data} />}
    </div>
  );
}

function Detail({ d }: { d: AdminCustomerDetail }) {
  const c = d.customer;
  const s = d.subscription;
  const cid = c.id;
  return (
    <>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-[1.6rem] font-extrabold leading-tight tracking-[-0.025em] text-ink-950 [overflow-wrap:anywhere] sm:text-[1.85rem]">{c.name ?? c.email}</h1>
          <p className="mt-1 text-[0.9rem] text-ink-500 [overflow-wrap:anywhere]">{c.email} · registered {fmtDate(c.createdAt)}</p>
          <div className="mt-2"><CopyText value={c.id} label="customer ID" /></div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={customerStatus[c.status].tone}>{customerStatus[c.status].label}</Badge>
          <Badge tone={c.emailVerified ? "success" : "warning"}>{c.emailVerified ? "Email verified" : "Email not verified"}</Badge>
          <Badge tone={c.plan ? "info" : "neutral"} dot={false}>{planName(c.plan)}</Badge>
        </div>
      </header>

      {c.status === "suspended" ? (
        <Notice tone="error" title={`Suspended ${d.profile.suspendedAt ? fmtDateTime(d.profile.suspendedAt) : ""}`}>
          {d.profile.suspensionReason ? <>Reason recorded: “{d.profile.suspensionReason}”. </> : null}The customer can’t sign in to the dashboard and their automations are paused.
        </Notice>
      ) : null}
      {c.status === "deletion_scheduled" ? <Notice tone="warning" title="Account deletion scheduled">The customer asked to delete their account. Deletion runs on {fmtDate(d.profile.deletionScheduledFor)}.</Notice> : null}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
        <div className="grid min-w-0 gap-5">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 2xl:grid-cols-2">
            <Card className="p-5">
              <SectionHeading id="cu-profile" title="Profile" />
              <dl className="mt-2 divide-y divide-line">
                <DefinitionRow term="Name">{c.name ?? <span className="text-ink-500">Not set</span>}</DefinitionRow>
                <DefinitionRow term="Email">{c.email}</DefinitionRow>
                <DefinitionRow term="Registered">{fmtDateTime(c.createdAt)}</DefinitionRow>
                <DefinitionRow term="Last active">{fmtDateTime(c.lastActiveAt, "Never")}</DefinitionRow>
                <DefinitionRow term="Terms accepted">{fmtDateTime(d.profile.termsAcceptedAt, "Not recorded")}</DefinitionRow>
                <DefinitionRow term="Plan chosen at signup">{d.profile.signupPlanIntent ? planName(d.profile.signupPlanIntent) : "None"}</DefinitionRow>
              </dl>
            </Card>

            <Card className="p-5">
              <SectionHeading id="cu-sub" title="Subscription" action={<Link href={`/admin/subscriptions?customerId=${encodeURIComponent(cid)}`} className="text-[0.85rem] font-semibold text-violet-700 hover:underline">History</Link>} />
              {!s ? (
                <EmptyState compact title="No subscription">This customer hasn’t completed a checkout.</EmptyState>
              ) : (
                <dl className="mt-2 divide-y divide-line">
                  <DefinitionRow term="Plan">{planName(s.plan)} · {intervalLabel(s.interval)} · <Money amount={s.amount} currency={s.currency} /></DefinitionRow>
                  <DefinitionRow term="Status"><Badge tone={subscriptionStatus[s.status].tone}>{subscriptionStatus[s.status].label}</Badge></DefinitionRow>
                  <DefinitionRow term="Billing period">{fmtPeriod(s.currentPeriodStart, s.currentPeriodEnd)}</DefinitionRow>
                  <DefinitionRow term="Renewal">{s.cancelAtPeriodEnd ? `Cancels on ${fmtDate(s.currentPeriodEnd)}` : s.renewsAt ? `${fmtDate(s.renewsAt)} (confirmed by Dodo)` : "Not confirmed by Dodo"}</DefinitionRow>
                  <DefinitionRow term="Provider reference"><ProviderRef r={s.providerRef} /></DefinitionRow>
                  <DefinitionRow term="Last synced">{fmtDateTime(s.lastSyncedAt, "Never")}</DefinitionRow>
                </dl>
              )}
            </Card>

            <Card className="p-5">
              <SectionHeading id="cu-billing" title="Billing details" description="As held by Dodo. No card numbers are stored by Beevo." />
              {!d.billing ? (
                <EmptyState compact title="No billing details">Dodo hasn’t reported a billing profile for this customer.</EmptyState>
              ) : (
                <dl className="mt-2 divide-y divide-line">
                  <DefinitionRow term="Provider customer"><ProviderRef r={d.billing.providerCustomer} /></DefinitionRow>
                  <DefinitionRow term="Billing email">{d.billing.billingEmail ?? "—"}</DefinitionRow>
                  <DefinitionRow term="Country">{d.billing.country ?? "—"}</DefinitionRow>
                  <DefinitionRow term="Payment method">{d.billing.paymentMethod ?? "—"}</DefinitionRow>
                </dl>
              )}
            </Card>

            <Card className="p-5">
              <SectionHeading id="cu-usage" title="Usage" description={d.usage ? `Billing month ${fmtPeriod(d.usage.period.start, d.usage.period.end)}` : undefined} />
              {!d.usage ? (
                <EmptyState compact title="No usage">Usage is tracked while a plan is active.</EmptyState>
              ) : (
                <div className="mt-4 grid gap-4">
                  <UsageLine label="Confirmed private replies" used={d.usage.successfulReplies.used} limit={d.usage.successfulReplies.limit} critical />
                  <UsageLine label="Active automations" used={d.usage.activeAutomations.used} limit={d.usage.activeAutomations.limit} />
                  <UsageLine label="Instagram accounts" used={d.usage.instagramAccounts.used} limit={d.usage.instagramAccounts.limit} />
                </div>
              )}
            </Card>
          </div>

          <Card className="p-5">
            <SectionHeading id="cu-ig" title="Instagram accounts" description="Token expiry only; tokens are never shown." />
            {d.instagramAccounts.length === 0 ? (
              <EmptyState compact title="No Instagram accounts">This customer hasn’t connected an account.</EmptyState>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {d.instagramAccounts.map((a) => (
                  <li key={a.id} className="grid gap-3 py-3.5 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink-950 [overflow-wrap:anywhere]">@{a.username} <span className="font-normal text-ink-500">· {accountType[a.accountType]}</span></p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <Badge tone={connectionStatus[a.connectionStatus].tone}>{connectionStatus[a.connectionStatus].label}</Badge>
                        <Badge tone={permissionStatus[a.permissionStatus].tone}>{permissionStatus[a.permissionStatus].label}</Badge>
                        <Badge tone={a.reelsCapability ? "info" : "neutral"} dot={false}>{a.reelsCapability ? "Reels verified" : "Reels not verified"}</Badge>
                      </div>
                      <p className="mt-1.5 text-[0.8rem] text-ink-500">
                        Connected {fmtDate(a.connectedAt)} · last sync {fmtDateTime(a.lastSyncedAt, "never")} · token expires {fmtDate(a.tokenExpiresAt, "unknown")} · {a.automations.active} active of {a.automations.total} automations
                      </p>
                      <p className="mt-1 text-[0.78rem] text-ink-500">ID <span className="font-mono">{a.id}</span></p>
                    </div>
                    {a.connectionStatus !== "disconnected" ? (
                      <OperationButton
                        customerId={cid}
                        op={{ type: "disconnect_instagram", accountId: a.id }}
                        label="Force disconnect"
                        title={`Force-disconnect @${a.username}?`}
                        body={<p>Beevo revokes its access to this Instagram account. Its {a.automations.active} active automation{a.automations.active === 1 ? "" : "s"} stop sending private replies until the customer reconnects. Nothing is deleted.</p>}
                        confirmLabel="Disconnect account"
                        pendingLabel="Disconnecting…"
                        tone="danger"
                        typeToConfirm={{ value: a.username, label: "Enter the username without @." }}
                        className={dangerSmall}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <SectionHeading id="cu-auto" title="Automations" action={<Link href={`/admin/automation-logs?customerId=${encodeURIComponent(cid)}`} className="text-[0.85rem] font-semibold text-violet-700 hover:underline">Delivery logs</Link>} />
            {d.automations.length === 0 ? (
              <EmptyState compact title="No automations">This customer hasn’t created an automation.</EmptyState>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {d.automations.map((a) => (
                  <li key={a.id} className="grid gap-3 py-3.5 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-ink-950 [overflow-wrap:anywhere]">{a.name}</p>
                        <Badge tone={automationStatus[a.status].tone}>{automationStatus[a.status].label}</Badge>
                        {a.issues.length ? <Badge tone="danger">Needs attention</Badge> : null}
                      </div>
                      <p className="mt-1 text-[0.8rem] text-ink-500">@{a.accountUsername} · {mediaType[a.media.type]}{a.media.available ? "" : " (unavailable)"} · updated {fmtDate(a.updatedAt)} · {fmtNum(a.sent)} sent · {fmtNum(a.notSent)} not sent</p>
                      <div className="mt-1.5"><TriggerSummary trigger={a.trigger} max={4} /></div>
                    </div>
                    {a.status === "active" ? (
                      <OperationButton
                        customerId={cid}
                        op={{ type: "pause_automation", automationId: a.id }}
                        label="Pause"
                        title={`Pause ${quoteName(a.name)}?`}
                        body={<p>The automation stops sending private replies immediately. The customer sees it as paused and can resume it after re-validation.</p>}
                        confirmLabel="Pause automation"
                        pendingLabel="Pausing…"
                        className={subtleBtn}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 2xl:grid-cols-2">
            <Card className="p-5">
              <SectionHeading id="cu-pay" title="Payment history" action={<Link href={`/admin/payments?customerId=${encodeURIComponent(cid)}`} className="text-[0.85rem] font-semibold text-violet-700 hover:underline">All payments</Link>} />
              {d.payments.length === 0 ? (
                <EmptyState compact title="No payments">No provider-confirmed payments for this customer.</EmptyState>
              ) : (
                <ul className="mt-3 divide-y divide-line">
                  {d.payments.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[0.875rem]">
                      <div className="min-w-0">
                        <p className="font-semibold text-ink-950"><Money amount={p.amount} currency={p.currency} /> <span className="font-normal text-ink-500">· {fmtDate(p.createdAt)}</span></p>
                        {p.failureReason ? <p className="text-[0.78rem] text-coral-600">{p.failureReason}</p> : null}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone={adminPaymentStatus[p.status].tone}>{adminPaymentStatus[p.status].label}</Badge>
                        {p.dispute ? <Badge tone={disputeStatus[p.dispute.status].tone}>{disputeStatus[p.dispute.status].label}</Badge> : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5">
              <SectionHeading id="cu-fail" title="Delivery failures" description="Recent private replies that were not sent." />
              {d.deliveryFailures.length === 0 ? (
                <EmptyState compact title="No recent failures" />
              ) : (
                <ul className="mt-3 divide-y divide-line">
                  {d.deliveryFailures.map((e) => (
                    <li key={e.id} className="py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link href={`/admin/automation-logs?event=${encodeURIComponent(e.id)}`} className="min-w-0 text-[0.875rem] font-semibold text-ink-950 [overflow-wrap:anywhere] hover:text-violet-800">{e.summary}</Link>
                        <Badge tone={metaClassification[e.classification].tone}>{metaClassification[e.classification].label}</Badge>
                      </div>
                      <p className="text-[0.78rem] text-ink-500">{fmtDateTime(e.occurredAt)} · @{e.account.username}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>

        <aside className="grid min-w-0 gap-5 xl:sticky xl:top-24">
          <Card className="p-5">
            <SectionHeading id="cu-ops" title="Operations" description="Each one needs a reason, runs on the backend and is written to the audit log." />
            <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4">
              <Op title="Re-sync subscription" note="Fetches the latest state from Dodo. Changes nothing at Dodo.">
                <OperationButton
                  customerId={cid}
                  op={{ type: "sync_subscription" }}
                  label="Re-sync from Dodo"
                  title="Re-sync this subscription from Dodo?"
                  body={<p>Beevo reads the current subscription and payment state from Dodo and updates its records. It doesn’t charge, cancel or change anything at Dodo.</p>}
                  confirmLabel="Re-sync"
                  pendingLabel="Syncing…"
                  className={secondaryBtn}
                  disabled={!s}
                  disabledReason={!s ? "No subscription to sync." : undefined}
                />
              </Op>
              <Op title="Retry failed replies" note="Retries, right now, up to 20 replies Instagram turned down temporarily in the last 7 days. Unconfirmed replies are never resent.">
                <OperationButton
                  customerId={cid}
                  op={{ type: "retry_replies" }}
                  label="Retry failed replies"
                  title="Retry this customer’s failed replies?"
                  body={<p>Beevo tries again to send the private reply for up to 20 comments that failed temporarily (rate limit or an Instagram error) in the last 7 days. Nobody gets a reply twice. The attempt is written to the audit log.</p>}
                  confirmLabel="Retry now"
                  pendingLabel="Retrying…"
                  className={secondaryBtn}
                />
              </Op>
              <Op title="Verification email" note={c.emailVerified ? "The email address is already verified." : "Sends a new confirmation link to the customer’s address."}>
                <OperationButton
                  customerId={cid}
                  op={{ type: "resend_verification" }}
                  label="Resend verification email"
                  title="Resend the verification email?"
                  body={<p>A new confirmation link is sent to <strong className="[overflow-wrap:anywhere]">{c.email}</strong>.</p>}
                  confirmLabel="Send email"
                  pendingLabel="Sending…"
                  className={secondaryBtn}
                  disabled={c.emailVerified}
                />
              </Op>
              {c.status === "suspended" ? (
                <Op title="Reactivate" note="Restores sign-in. Automations stay paused until the customer resumes them.">
                  <OperationButton
                    customerId={cid}
                    op={{ type: "reactivate" }}
                    label="Reactivate customer"
                    title="Reactivate this customer?"
                    body={<p>The customer can sign in again. Paused automations stay paused until they resume them (each resume is re-validated).</p>}
                    confirmLabel="Reactivate"
                    pendingLabel="Reactivating…"
                    className={secondaryBtn}
                  />
                </Op>
              ) : (
                <Op title="Suspend" note="Blocks sign-in and pauses all automations. Nothing is deleted and no subscription is cancelled.">
                  <OperationButton
                    customerId={cid}
                    op={{ type: "suspend" }}
                    label="Suspend customer"
                    title="Suspend this customer?"
                    body={<p>The customer is signed out and can’t sign in. All active automations are paused, so no private replies are sent. Their data and subscription are not deleted or cancelled.</p>}
                    confirmLabel="Suspend customer"
                    pendingLabel="Suspending…"
                    tone="danger"
                    typeToConfirm={{ value: c.email, label: "Enter the customer’s email exactly." }}
                    className={dangerOutlineBtn}
                    disabled={c.status === "deletion_scheduled"}
                    disabledReason={c.status === "deletion_scheduled" ? "Deletion is already scheduled." : undefined}
                  />
                </Op>
              )}
            </div>
          </Card>

          <Card className="p-5">
            <SectionHeading id="cu-audit" title="Recent admin activity" action={<Link href={`/admin/audit-logs?q=${encodeURIComponent(cid)}`} className="text-[0.85rem] font-semibold text-violet-700 hover:underline">Audit log</Link>} />
            {d.recentAudit.length === 0 ? (
              <EmptyState compact title="No admin activity" />
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {d.recentAudit.map((e) => (
                  <li key={e.id} className="py-2.5 text-[0.85rem]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/admin/audit-logs?entry=${encodeURIComponent(e.id)}`} className="min-w-0 font-semibold text-ink-950 hover:text-violet-800">{actionLabel(e.action)}</Link>
                      <Badge tone={auditResult[e.result].tone}>{auditResult[e.result].label}</Badge>
                    </div>
                    <p className="text-[0.78rem] text-ink-500 [overflow-wrap:anywhere]">{fmtDateTime(e.occurredAt)} · {e.actor.email ?? (e.actor.type === "system" ? "System" : "Admin")}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}

function Op({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2 border-b border-line pb-4 last:border-b-0 last:pb-0">
      <div>
        <p className="text-[0.9rem] font-semibold text-ink-950">{title}</p>
        <p className="text-[0.8rem] leading-snug text-ink-500">{note}</p>
      </div>
      {children}
    </div>
  );
}
