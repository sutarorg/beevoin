import Link from "next/link";
import { billingApi, profileApi } from "@/lib/api/dashboard";
import { redirectIfUnauthorized } from "@/lib/dashboard/guard";
import { explain } from "@/lib/dashboard/errors";
import { paymentState, paymentStatus, subscriptionStatus } from "@/lib/dashboard/labels";
import { fmtDate, fmtPaise, fmtPeriod } from "@/lib/dashboard/format";
import { getPlan, formatINR, type BillingInterval, type PlanId } from "@/content/pricing";
import { cancelSubscription, refreshSubscription, resumeSubscription, updatePaymentMethod } from "@/app/actions/dashboard";
import { Badge, Card, CardHeader, DefinitionRow, EmptyState, ErrorState, ExplainedNotice, Notice, PageHeader, primaryBtn, secondaryBtn, ghostBtn } from "@/components/dashboard/ui";
import { UsageLine } from "@/components/dashboard/bits";
import { ActionButton } from "@/components/dashboard/ActionButton";
import { CheckoutReturn } from "@/components/dashboard/CheckoutReturn";
import { PlanPicker } from "@/components/dashboard/PlanPicker";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { IconCard } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

export const metadata = { title: "Billing" };

export default async function BillingPage({ searchParams }: PageProps<"/dashboard/billing">) {
  const sp = await searchParams;
  const ppage = Math.max(1, Number.parseInt(typeof sp.ppage === "string" ? sp.ppage : "1", 10) || 1);
  const [subRes, payRes, me] = await Promise.all([billingApi.subscription(), billingApi.payments(ppage, 10), profileApi.me()]);
  await redirectIfUnauthorized(subRes);
  const checkoutId = typeof sp.checkout === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(sp.checkout) ? sp.checkout : null;
  const intent = {
    plan: getPlan(typeof sp.plan === "string" ? sp.plan : undefined)?.id as PlanId | undefined,
    interval: sp.interval === "annual" || sp.interval === "monthly" ? (sp.interval as BillingInterval) : undefined,
  };

  const header = <PageHeader title="Billing" description="Your plan, usage, payments and invoices. Payments are processed by Dodo Payments." />;
  if (!subRes.ok) return <div className="grid gap-6">{header}<ErrorState error={explain(subRes)} retry={<RetryButton />} /></div>;

  const s = subRes.data;
  const usage = me.ok ? me.data.usage : null;
  const plan = s ? getPlan(s.plan) : null;
  const st = s ? subscriptionStatus[s.status] : null;
  const ended = s && (s.status === "cancelled" || s.status === "expired" || s.status === "failed");

  return (
    <div className="grid gap-6">
      {header}
      {checkoutId ? <CheckoutReturn checkoutId={checkoutId} /> : null}
      {sp.document === "unavailable" ? <Notice tone="warning" title="That document isn’t available" live>The invoice or receipt couldn’t be opened. Try again later, or contact support.</Notice> : null}

      {s?.status === "on_hold" ? (
        <Notice tone="error" title="Your renewal payment failed" live action={<ActionButton action={updatePaymentMethod} pendingLabel="Opening…" className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[0.85rem] font-semibold text-ink-950 ring-1 ring-black/10">Update payment method</ActionButton>}>
          Automations are on hold until the payment succeeds. Nothing has been deleted.
        </Notice>
      ) : null}
      {s?.status === "pending" && !checkoutId ? <Notice tone="pending" title="Waiting for payment confirmation">Your plan activates once our payment provider confirms the payment. Please don’t pay twice.</Notice> : null}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card aria-labelledby="sub-title">
          <CardHeader
            id="sub-title"
            title="Subscription"
            icon={<IconCard className="size-4.5" aria-hidden="true" />}
            action={s ? <ActionButton action={refreshSubscription} pendingLabel="Refreshing…" className={cn(ghostBtn, "h-9")} successMessage="Subscription status refreshed.">Refresh status</ActionButton> : undefined}
          />
          {!s ? (
            <EmptyState title="No subscription yet" actions={<Link href="#plans" className={primaryBtn}>Choose a plan</Link>}>
              <p>Pick Starter, Growth or Pro below. Your plan activates as soon as our payment provider confirms the payment.</p>
            </EmptyState>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 px-5 pt-4">
                <p className="font-display text-[1.4rem] font-bold tracking-[-0.02em] text-ink-950">{plan?.name ?? s.plan}</p>
                <Badge tone="info" dot={false}>{s.interval === "annual" ? "Annual" : "Monthly"}</Badge>
                {st ? <Badge tone={st.tone}>{st.label}</Badge> : null}
              </div>
              <dl className="divide-y divide-line px-5 pb-2">
                <DefinitionRow term="Price">{plan ? `${formatINR(s.interval === "annual" ? plan.price.annual : plan.price.monthly)} / ${s.interval === "annual" ? "year, charged annually" : "month"}` : "—"}</DefinitionRow>
                <DefinitionRow term="Current period">{fmtPeriod(s.currentPeriodStart, s.currentPeriodEnd)}</DefinitionRow>
                <DefinitionRow term={s.cancelAtPeriodEnd ? "Ends on" : "Next renewal"}>
                  {s.cancelAtPeriodEnd ? fmtDate(s.currentPeriodEnd) : s.renewsAt ? fmtDate(s.renewsAt) : ended ? "Won’t renew" : <span className="text-ink-500">Not yet confirmed by the payment provider</span>}
                </DefinitionRow>
                <DefinitionRow term="Last payment"><Badge tone={paymentState[s.lastPaymentStatus].tone}>{paymentState[s.lastPaymentStatus].label}</Badge></DefinitionRow>
                {s.scheduledChange ? (
                  <DefinitionRow term="Scheduled change">
                    Moves to {getPlan(s.scheduledChange.plan)?.name} ({s.scheduledChange.interval}) on {fmtDate(s.scheduledChange.effectiveAt)}
                  </DefinitionRow>
                ) : null}
                {s.cancelledAt ? <DefinitionRow term="Cancelled on">{fmtDate(s.cancelledAt)}</DefinitionRow> : null}
              </dl>
              {s.status === "active" || s.status === "on_hold" ? (
                <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-4">
                  {s.cancelAtPeriodEnd ? (
                    <>
                      <p className="mr-auto text-[0.875rem] text-ink-700">Renewal is cancelled. Your plan stays active until {fmtDate(s.currentPeriodEnd)}.</p>
                      <ActionButton action={resumeSubscription} pendingLabel="Updating…" className={primaryBtn}>Keep my subscription</ActionButton>
                    </>
                  ) : (
                    <ActionButton
                      action={cancelSubscription}
                      pendingLabel="Cancelling…"
                      className={cn(ghostBtn, "text-coral-600 hover:bg-coral-50 hover:text-coral-600")}
                      confirm={{
                        title: "Cancel your subscription?",
                        confirmLabel: "Cancel renewal",
                        body: (
                          <>
                            <p>Your plan won’t renew. It stays active until {fmtDate(s.currentPeriodEnd)}, then automations stop sending private replies.</p>
                            <p className="mt-2">Your account, automations and history aren’t deleted, and you can keep your subscription any time before then. Payments are non-refundable — see the <a href="/cancellation-policy" className="font-semibold text-violet-700 underline">cancellation policy</a>.</p>
                          </>
                        ),
                      }}
                    >
                      Cancel subscription
                    </ActionButton>
                  )}
                </div>
              ) : null}
            </>
          )}
        </Card>

        <Card aria-labelledby="usage-title" className="content-start">
          <CardHeader id="usage-title" title="Usage this billing month" description={usage ? fmtPeriod(usage.period.start, usage.period.end) : undefined} />
          {usage ? (
            <div className="grid gap-4 p-5">
              <UsageLine critical label="Successful private replies" used={usage.successfulReplies.used} limit={usage.successfulReplies.limit} />
              <UsageLine label="Active automations" used={usage.activeAutomations.used} limit={usage.activeAutomations.limit} />
              <UsageLine label="Instagram accounts" used={usage.instagramAccounts.used} limit={usage.instagramAccounts.limit} />
              <p className="text-[0.8rem] leading-relaxed text-ink-500">Only confirmed successful private replies count. The allowance resets each billing month — including on annual plans. There are no overage charges.</p>
            </div>
          ) : (
            <p className="p-5 text-[0.875rem] text-ink-500">{me.ok ? "Usage appears once a plan is active." : "Usage couldn’t be loaded right now."}</p>
          )}
        </Card>
      </div>

      <section id="plans" aria-labelledby="plans-title" className="scroll-mt-24">
        <h2 id="plans-title" className="mb-1 font-display text-[1.25rem] font-bold tracking-[-0.02em] text-ink-950">{s && !ended ? "Change plan" : "Choose a plan"}</h2>
        <p className="mb-4 text-[0.9rem] text-ink-700">{s && !ended ? "Upgrades apply straight away. Downgrades take effect at renewal and never delete your data." : "Annual plans are charged once a year at 10× the monthly price."}</p>
        <PlanPicker subscription={s} usage={usage} intent={intent} />
      </section>

      <Card aria-labelledby="pay-title">
        <CardHeader id="pay-title" title="Payment history" description="Amounts exactly as charged by the payment provider." />
        {!payRes.ok ? (
          <div className="p-5"><ExplainedNotice error={explain(payRes)} retry={<RetryButton />} /></div>
        ) : payRes.data.items.length === 0 ? (
          <EmptyState compact icon={<IconCard className="size-5" aria-hidden="true" />} title="No payments yet"><p>Payments and receipts appear here after checkout.</p></EmptyState>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-[0.875rem]">
                <caption className="sr-only">Payment history</caption>
                <thead className="border-b border-line bg-mist text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-ink-500">
                  <tr>
                    <th scope="col" className="px-5 py-3">Date</th>
                    <th scope="col" className="px-3 py-3">Description</th>
                    <th scope="col" className="px-3 py-3 text-right">Amount</th>
                    <th scope="col" className="px-3 py-3">Status</th>
                    <th scope="col" className="px-5 py-3 text-right">Documents</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {payRes.data.items.map((p) => (
                    <tr key={p.id}>
                      <td className="whitespace-nowrap px-5 py-3 text-ink-700">{fmtDate(p.createdAt)}</td>
                      <td className="px-3 py-3 text-ink-950">
                        {p.description}
                        {p.status === "failed" && p.failureReason ? <span className="block text-[0.78rem] text-coral-600">{p.failureReason}</span> : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums font-semibold text-ink-950">
                        {fmtPaise(p.amount)}
                        {p.taxAmount !== null ? <span className="block text-[0.75rem] font-normal text-ink-500">incl. {fmtPaise(p.taxAmount)} tax</span> : null}
                      </td>
                      <td className="px-3 py-3"><Badge tone={paymentStatus[p.status].tone}>{paymentStatus[p.status].label}</Badge></td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        {p.invoiceAvailable ? <a href={`/dashboard/billing/documents/${p.id}?kind=invoice`} target="_blank" rel="noopener" className="font-semibold text-violet-700 hover:underline">Invoice</a> : null}
                        {p.invoiceAvailable && p.receiptAvailable ? <span className="mx-2 text-ink-300">·</span> : null}
                        {p.receiptAvailable ? <a href={`/dashboard/billing/documents/${p.id}?kind=receipt`} target="_blank" rel="noopener" className="font-semibold text-violet-700 hover:underline">Receipt</a> : null}
                        {!p.invoiceAvailable && !p.receiptAvailable ? <span className="text-ink-500">—</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {payRes.data.total > payRes.data.pageSize ? (
              <nav aria-label="Payment history pages" className="flex items-center justify-between border-t border-line px-5 py-3 text-[0.85rem]">
                <span className="text-ink-500">Page {payRes.data.page} of {Math.ceil(payRes.data.total / payRes.data.pageSize)}</span>
                <span className="flex gap-2">
                  {payRes.data.page > 1 ? <Link href={`/dashboard/billing?ppage=${payRes.data.page - 1}`} scroll={false} className={cn(secondaryBtn, "h-9")}>Previous</Link> : null}
                  {payRes.data.page * payRes.data.pageSize < payRes.data.total ? <Link href={`/dashboard/billing?ppage=${payRes.data.page + 1}`} scroll={false} className={cn(secondaryBtn, "h-9")}>Next</Link> : null}
                </span>
              </nav>
            ) : null}
          </>
        )}
      </Card>
    </div>
  );
}
