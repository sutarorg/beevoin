import { Inject, Injectable } from "@nestjs/common";
import { AuditService } from "../../common/audit.js";
import type { AuthUser } from "../../common/auth.js";
import { APP_CONFIG, type AppConfig } from "../../common/config.js";
import { Db, isUniqueViolation } from "../../common/db.js";
import { ApiError, Errors } from "../../common/errors.js";
import { log } from "../../common/logger.js";
import type { Payment as PaymentRow, PaymentStatus, Subscription as SubRow, SubscriptionStatus } from "../../generated/prisma/client.js";
import { PLAN_IDS, PLANS, type BillingInterval, type PlanId } from "../../shared/plans.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { SubscriptionsService, toSubscriptionDto } from "../subscriptions/subscriptions.service.js";
import { DodoClient, type DodoDispute, type DodoIntentStatus, type DodoPayment, type DodoSubscription, type DodoSubscriptionStatus } from "./dodo-client.js";

export type ApplyResult = "applied" | "ignored" | "stale" | "failed";
const CHECKOUT_TTL_MS = 24 * 60 * 60 * 1000;
const LIVE: SubscriptionStatus[] = ["active", "on_hold"];

/**
 * Dodo → Beevo status mapping (documented in docs/beevo/billing.md):
 * past_due = renewal failed but Dodo's grace period keeps access → active + lastPaymentStatus "failed" (customer warned).
 * paused   = Beevo never pauses; if it happens in the dashboard it grants nothing → on_hold.
 */
export function mapSubscriptionStatus(s: DodoSubscriptionStatus): SubscriptionStatus {
  if (s === "past_due") return "active";
  if (s === "paused") return "on_hold";
  return s;
}
function mapIntent(s: DodoIntentStatus | null | undefined): PaymentStatus {
  if (s === "succeeded" || s === "failed" || s === "cancelled") return s;
  return "processing";
}
const monthlyEquivalent = (plan: PlanId, interval: BillingInterval) => (interval === "annual" ? PLANS[plan].prices.annual / 12 : PLANS[plan].prices.monthly);
const label = (plan: PlanId, interval: BillingInterval) => `Beevo ${PLANS[plan].name} (${interval === "annual" ? "annual" : "monthly"})`;

export function toPaymentDto(p: PaymentRow) {
  return {
    id: p.id,
    createdAt: p.providerCreatedAt.toISOString(),
    amount: p.amount,
    taxAmount: p.taxAmount,
    currency: "INR" as const,
    status: p.status === "succeeded" ? ("succeeded" as const) : p.status === "processing" ? ("pending" as const) : ("failed" as const),
    description: p.description,
    plan: p.plan,
    interval: p.interval,
    invoiceAvailable: p.invoiceAvailable,
    receiptAvailable: false,
    failureReason: p.status === "cancelled" ? "Payment was cancelled before it completed." : p.failureReason,
  };
}

@Injectable()
export class BillingService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly db: Db,
    private readonly dodo: DodoClient,
    private readonly subs: SubscriptionsService,
    private readonly audit: AuditService,
    private readonly notify: NotificationsService,
  ) {}

  // ───────────── Product mapping (server-side plan config only) ─────────────

  productFor(plan: PlanId, interval: BillingInterval): string {
    return this.dodo.dodo.products[plan][interval];
  }

  planFor(productId: string): { plan: PlanId; interval: BillingInterval } | null {
    const products = this.dodo.dodo.products;
    for (const plan of PLAN_IDS) for (const interval of ["monthly", "annual"] as const) if (products[plan][interval] === productId) return { plan, interval };
    return null;
  }

  private async resolveUser(metadataUserId: string | undefined, customerId: string | undefined, providerSubscriptionId?: string | null): Promise<string | null> {
    if (metadataUserId && /^[0-9a-f-]{36}$/i.test(metadataUserId)) {
      const p = await this.db.system.profile.findUnique({ where: { id: metadataUserId }, select: { id: true } });
      if (p) return p.id;
    }
    if (customerId) {
      const c = await this.db.system.billingCustomer.findUnique({ where: { providerCustomerId: customerId }, select: { userId: true } });
      if (c) return c.userId;
    }
    if (providerSubscriptionId) {
      const s = await this.db.system.subscription.findUnique({ where: { providerSubscriptionId }, select: { userId: true } });
      if (s) return s.userId;
    }
    return null;
  }

  // ───────────── Applying provider state (webhook or server-side fetch) ─────────────

  async applySubscription(s: DodoSubscription, eventAt: Date): Promise<ApplyResult> {
    const mapped = this.planFor(s.product_id);
    if (!mapped) {
      log.warn("billing.unknown_product", { product: s.product_id });
      return "ignored";
    }
    const userId = await this.resolveUser(s.metadata?.user_id, s.customer?.customer_id, s.subscription_id);
    if (!userId) {
      log.warn("billing.unknown_customer", { subscription: s.subscription_id });
      return "ignored";
    }
    const existing = await this.db.system.subscription.findUnique({ where: { providerSubscriptionId: s.subscription_id } });
    if (existing && existing.providerUpdatedAt >= eventAt) return "stale";
    if (existing && existing.userId !== userId) {
      log.error("billing.subscription_owner_mismatch", { subscription: s.subscription_id });
      return "failed";
    }
    const status = mapSubscriptionStatus(s.status);
    const scheduled = s.scheduled_change ? this.planFor(s.scheduled_change.product_id) : null;
    const data = {
      plan: mapped.plan,
      interval: mapped.interval,
      status,
      amount: s.recurring_pre_tax_amount,
      currency: s.currency,
      currentPeriodStart: s.previous_billing_date ? new Date(s.previous_billing_date) : null,
      currentPeriodEnd: s.next_billing_date ? new Date(s.next_billing_date) : null,
      renewsAt: s.status === "active" && !s.cancel_at_next_billing_date && s.next_billing_date ? new Date(s.next_billing_date) : null,
      cancelAtPeriodEnd: s.cancel_at_next_billing_date,
      cancelledAt: s.cancelled_at ? new Date(s.cancelled_at) : null,
      scheduledPlan: scheduled?.plan ?? null,
      scheduledInterval: scheduled?.interval ?? null,
      scheduledEffectiveAt: scheduled && s.scheduled_change ? new Date(s.scheduled_change.effective_at) : null,
      providerUpdatedAt: eventAt,
      lastSyncedAt: new Date(),
      ...(s.status === "past_due" ? { lastPaymentStatus: "failed" } : {}),
    };
    let row: SubRow;
    try {
      row = await this.db.tx(async (tx) => {
        if (s.customer?.customer_id) {
          await tx.billingCustomer.upsert({
            where: { userId },
            create: { userId, providerCustomerId: s.customer.customer_id, billingEmail: s.customer.email ?? null },
            update: { providerCustomerId: s.customer.customer_id, billingEmail: s.customer.email ?? null },
          });
        }
        let r = existing
          ? await tx.subscription.update({ where: { id: existing.id }, data })
          : await tx.subscription.create({ data: { ...data, userId, providerSubscriptionId: s.subscription_id, usageAnchor: new Date(s.created_at) } });
        // B-004: adopt payments that arrived before this subscription existed, and take the last-payment status from
        // the newest of them (unless Dodo itself reports past_due).
        const adopted = await tx.payment.updateMany({ where: { providerSubscriptionId: s.subscription_id, subscriptionId: null, userId }, data: { subscriptionId: r.id } });
        if (adopted.count > 0 && s.status !== "past_due") {
          const latest = await tx.payment.findFirst({ where: { subscriptionId: r.id }, orderBy: { providerCreatedAt: "desc" }, select: { status: true } });
          const lps = latest?.status === "succeeded" ? "paid" : latest?.status === "failed" ? "failed" : latest?.status === "processing" ? "pending" : null;
          if (lps && lps !== r.lastPaymentStatus) r = await tx.subscription.update({ where: { id: r.id }, data: { lastPaymentStatus: lps } });
        }
        const checkoutId = s.metadata?.checkout_id;
        if (checkoutId && /^[0-9a-f-]{36}$/i.test(checkoutId)) {
          const next = status === "active" ? "succeeded" : status === "failed" ? "failed" : null;
          await tx.checkoutSession.updateMany({ where: { id: checkoutId, userId, status: "pending" }, data: { providerSubscriptionId: s.subscription_id, ...(next ? { status: next } : {}) } });
        }
        return r;
      });
    } catch (e) {
      if (isUniqueViolation(e)) {
        // A second live subscription for the same customer: never silently merged. Flagged for an admin.
        log.error("billing.second_live_subscription", { subscription: s.subscription_id });
        await this.audit.record({ actor: { type: "system", email: "dodo-webhook" }, action: "billing.second_live_subscription", target: { type: "subscription", id: s.subscription_id }, subjectUserId: userId, result: "failure", metadata: { status } });
        return "failed";
      }
      throw e;
    }

    // Side effects after commit (emails never throw).
    const before = existing?.status ?? null;
    if (before !== status || existing?.plan !== row.plan || existing?.cancelAtPeriodEnd !== row.cancelAtPeriodEnd) {
      await this.audit.record({
        actor: { type: "system", email: "dodo" },
        action: "billing.subscription_updated",
        target: { type: "subscription", id: row.id, label: label(row.plan, row.interval) },
        subjectUserId: userId,
        result: "success",
        changes: [
          { field: "status", before, after: status },
          { field: "plan", before: existing?.plan ?? null, after: row.plan },
          { field: "cancelAtPeriodEnd", before: existing ? String(existing.cancelAtPeriodEnd) : null, after: String(row.cancelAtPeriodEnd) },
        ],
      });
    }
    if (status === "active" && before !== "active" && before !== "on_hold") await this.notify.subscriptionActivated(userId, row.id, PLANS[row.plan].name);
    else if (existing && existing.plan !== row.plan) await this.notify.planChanged(userId, row.id, PLANS[row.plan].name, eventAt.toISOString());
    if (row.cancelAtPeriodEnd && !existing?.cancelAtPeriodEnd && LIVE.includes(status)) await this.notify.cancelScheduled(userId, row.id, row.currentPeriodEnd);
    if ((status === "cancelled" || status === "expired") && before && LIVE.includes(before)) await this.notify.subscriptionEnded(userId, row.id, status);
    return "applied";
  }

  async applyPayment(p: DodoPayment, eventAt: Date): Promise<ApplyResult> {
    const userId = await this.resolveUser(p.metadata?.user_id, p.customer?.customer_id, p.subscription_id);
    if (!userId) {
      log.warn("billing.payment_unknown_customer", { payment: p.payment_id });
      return "ignored";
    }
    const updatedAt = p.updated_at ? new Date(p.updated_at) : eventAt;
    const existing = await this.db.system.payment.findUnique({ where: { providerPaymentId: p.payment_id } });
    if (existing && existing.providerUpdatedAt >= updatedAt) return "stale";
    const sub = p.subscription_id ? await this.db.system.subscription.findUnique({ where: { providerSubscriptionId: p.subscription_id } }) : null;
    const productId = p.product_cart?.[0]?.product_id;
    const mapped = (productId ? this.planFor(productId) : null) ?? (sub ? { plan: sub.plan, interval: sub.interval } : null);
    const status = mapIntent(p.status);
    const data = {
      userId,
      subscriptionId: sub?.id ?? null,
      providerSubscriptionId: p.subscription_id ?? null,
      amount: p.total_amount,
      taxAmount: p.tax ?? null,
      currency: p.currency,
      status,
      failureReason: status === "failed" ? (p.error_message?.slice(0, 300) ?? "The payment was declined.") : null,
      plan: mapped?.plan ?? null,
      interval: mapped?.interval ?? null,
      description: mapped ? label(mapped.plan, mapped.interval) : "Beevo subscription",
      invoiceAvailable: status === "succeeded",
      providerCreatedAt: new Date(p.created_at),
      providerUpdatedAt: updatedAt,
    };
    const row = await this.db.tx(async (tx) => {
      const r = existing ? await tx.payment.update({ where: { id: existing.id }, data }) : await tx.payment.create({ data: { ...data, providerPaymentId: p.payment_id } });
      if (sub) {
        const lps = status === "succeeded" ? "paid" : status === "failed" ? "failed" : status === "processing" ? "pending" : sub.lastPaymentStatus;
        await tx.subscription.update({ where: { id: sub.id }, data: { lastPaymentStatus: lps } });
      }
      if (p.card_last_four) await tx.billingCustomer.updateMany({ where: { userId }, data: { paymentMethod: `${p.card_network ?? "card"} •••• ${p.card_last_four}`.slice(0, 40) } });
      return r;
    });
    if (existing?.status !== status) {
      if (status === "succeeded") await this.notify.paymentSucceeded(userId, row.id, row.amount);
      if (status === "failed") await this.notify.paymentFailed(userId, row.id);
    }
    return "applied";
  }

  /** Disputes and chargebacks (D5: refunds are not tracked). Unknown payment → retryable so Dodo redelivers. */
  async applyDispute(d: DodoDispute, eventAt: Date): Promise<ApplyResult> {
    const payment = await this.db.system.payment.findUnique({ where: { providerPaymentId: d.payment_id } });
    if (!payment) throw new ApiError(503, "integration_unavailable", "Payment for this dispute isn’t recorded yet; retry later.");
    const status = d.dispute_status.replace("dispute_", "") as "opened" | "expired" | "accepted" | "cancelled" | "challenged" | "won" | "lost";
    const existing = await this.db.system.dispute.findUnique({ where: { providerDisputeId: d.dispute_id } });
    if (existing && existing.providerUpdatedAt >= eventAt) return "stale";
    await this.db.system.dispute.upsert({
      where: { providerDisputeId: d.dispute_id },
      create: { paymentId: payment.id, providerDisputeId: d.dispute_id, status, reason: d.remarks?.slice(0, 300) ?? null, openedAt: new Date(d.created_at), providerUpdatedAt: eventAt },
      update: { status, reason: d.remarks?.slice(0, 300) ?? null, providerUpdatedAt: eventAt },
    });
    await this.audit.record({
      actor: { type: "system", email: "dodo" },
      action: status === "lost" ? "billing.chargeback" : `billing.dispute_${status}`,
      target: { type: "payment", id: payment.id, label: payment.description },
      subjectUserId: payment.userId,
      result: "success",
      metadata: { stage: d.dispute_stage, amount: d.amount, currency: d.currency },
    });
    return "applied";
  }

  // ───────────── Customer actions ─────────────

  async subscription(userId: string) {
    const s = await this.subs.current(userId);
    return s ? toSubscriptionDto(s) : null;
  }

  private async live(userId: string): Promise<SubRow> {
    const s = await this.subs.current(userId);
    if (!s || !LIVE.includes(s.status)) throw new ApiError(409, "no_subscription", "You don’t have an active plan.");
    return s;
  }

  async checkout(user: AuthUser, plan: PlanId, interval: BillingInterval) {
    const current = await this.subs.current(user.id);
    if (current && LIVE.includes(current.status)) throw new ApiError(409, "already_subscribed", "You already have a plan. Change it from Billing instead of buying another.");
    if (!user.emailVerified) throw new ApiError(403, "email_unverified", "Verify your email address before choosing a plan.");
    const productId = this.productFor(plan, interval);
    // Checkout rows are server-controlled (customers have read-only access under RLS).
    const session = await this.db.system.checkoutSession.create({ data: { userId: user.id, plan, interval, expiresAt: new Date(Date.now() + CHECKOUT_TTL_MS) } });
    const customer = await this.db.system.billingCustomer.findUnique({ where: { userId: user.id } });
    const back = `${this.config.webAppUrl}/dashboard/billing?checkout=${session.id}`;
    let res: { session_id: string; checkout_url?: string | null };
    try {
      res = await this.dodo.createCheckout({
        productId,
        customer: customer ? { customer_id: customer.providerCustomerId } : { email: user.email, name: user.name ?? user.email.split("@")[0] },
        returnUrl: back,
        cancelUrl: `${this.config.webAppUrl}/dashboard/billing`,
        metadata: { user_id: user.id, checkout_id: session.id },
      });
    } catch (e) {
      await this.db.system.checkoutSession.update({ where: { id: session.id }, data: { status: "failed" } });
      throw e;
    }
    if (!res.checkout_url) throw Errors.unavailable("dodo");
    await this.db.system.checkoutSession.update({ where: { id: session.id }, data: { providerSessionId: res.session_id, checkoutUrl: res.checkout_url } });
    await this.audit.record({ actor: { type: "customer", id: user.id, email: user.email }, action: "billing.checkout_started", target: { type: "subscription", id: session.id, label: label(plan, interval) }, subjectUserId: user.id, result: "success" });
    return { checkoutId: session.id, checkoutUrl: res.checkout_url };
  }

  /** The success URL is not proof of payment: status comes from verified webhooks or a server-side fetch from Dodo. */
  async checkoutStatus(user: AuthUser, id: string) {
    let c = await this.db.asUser(user.id, (tx) => tx.checkoutSession.findFirst({ where: { id, userId: user.id } }));
    if (!c) throw Errors.notFound("That checkout");
    if (c.status === "pending" && c.providerSessionId) {
      try {
        const remote = await this.dodo.getCheckout(c.providerSessionId);
        if (remote.payment_status === "succeeded" && remote.payment_id) {
          const payment = await this.dodo.getPayment(remote.payment_id);
          await this.applyPayment(payment, new Date());
          if (payment.subscription_id) {
            const sub = await this.dodo.getSubscription(payment.subscription_id);
            if (sub.metadata?.user_id === user.id) await this.applySubscription(sub, new Date());
          }
        }
      } catch (e) {
        log.warn("billing.checkout_poll_failed", { error: e instanceof Error ? e.message : String(e) });
      }
      c = (await this.db.system.checkoutSession.findUnique({ where: { id } }))!;
      if (c.status === "pending" && c.expiresAt < new Date()) c = await this.db.system.checkoutSession.update({ where: { id }, data: { status: "expired" } });
    }
    const sub = c.providerSubscriptionId ? await this.db.system.subscription.findUnique({ where: { providerSubscriptionId: c.providerSubscriptionId } }) : null;
    return { checkoutId: c.id, status: c.status, subscription: sub && sub.userId === user.id ? toSubscriptionDto(sub) : null };
  }

  async refresh(user: AuthUser) {
    const s = await this.subs.current(user.id);
    if (!s) return null;
    const remote = await this.dodo.getSubscription(s.providerSubscriptionId);
    await this.applySubscription(remote, new Date());
    return this.subscription(user.id);
  }

  async change(user: AuthUser, plan: PlanId, interval: BillingInterval) {
    const s = await this.live(user.id);
    if (s.status !== "active") throw new ApiError(409, "payment_required", "Fix your payment method before changing plans.");
    if (s.plan === plan && s.interval === interval) throw new ApiError(409, "plan_unchanged", "You’re already on this plan.");
    const upgrade = monthlyEquivalent(plan, interval) > monthlyEquivalent(s.plan, s.interval);
    const effective = upgrade ? "immediately" : "next_billing_date";
    if (!upgrade) {
      // A downgrade must still fit: accounts beyond the new allowance stay connected but become unusable for new automations.
      log.info("billing.downgrade_scheduled", { from: s.plan, to: plan });
    }
    await this.dodo.changePlan(s.providerSubscriptionId, this.productFor(plan, interval), effective);
    const remote = await this.dodo.getSubscription(s.providerSubscriptionId);
    await this.applySubscription(remote, new Date());
    await this.audit.record({ actor: { type: "customer", id: user.id, email: user.email }, action: "billing.plan_change_requested", target: { type: "subscription", id: s.id, label: label(plan, interval) }, subjectUserId: user.id, result: "success", changes: [{ field: "plan", before: `${s.plan}/${s.interval}`, after: `${plan}/${interval}` }], metadata: { effective } });
    const fresh = await this.subs.current(user.id);
    return { subscription: toSubscriptionDto(fresh!), effective: upgrade ? ("immediate" as const) : ("period_end" as const), checkoutUrl: null, checkoutId: null };
  }

  async setCancel(user: AuthUser, cancel: boolean) {
    const s = await this.live(user.id);
    if (s.cancelAtPeriodEnd === cancel) return toSubscriptionDto(s);
    const remote = await this.dodo.setCancelAtPeriodEnd(s.providerSubscriptionId, cancel);
    await this.applySubscription(remote, new Date());
    await this.audit.record({ actor: { type: "customer", id: user.id, email: user.email }, action: cancel ? "billing.cancel_scheduled" : "billing.cancel_undone", target: { type: "subscription", id: s.id }, subjectUserId: user.id, result: "success" });
    return toSubscriptionDto((await this.subs.current(user.id))!);
  }

  async paymentMethodLink(user: AuthUser) {
    const s = await this.live(user.id);
    const r = await this.dodo.updatePaymentMethod(s.providerSubscriptionId, `${this.config.webAppUrl}/dashboard/billing`);
    if (!r.payment_link) throw Errors.unavailable("dodo");
    return { url: r.payment_link };
  }

  async payments(userId: string, page = 1, pageSize = 20) {
    const where = { userId };
    const [rows, total] = await this.db.asUser(userId, (tx) => Promise.all([tx.payment.findMany({ where, orderBy: { providerCreatedAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }), tx.payment.count({ where })]));
    return { items: rows.map(toPaymentDto), page, pageSize, total };
  }

  async paymentDocument(userId: string, id: string, kind: "invoice" | "receipt") {
    const p = await this.db.asUser(userId, (tx) => tx.payment.findFirst({ where: { id, userId } }));
    if (!p || kind === "receipt" || !p.invoiceAvailable) throw Errors.notFound(kind === "invoice" ? "That invoice" : "That receipt");
    const remote = await this.dodo.getPayment(p.providerPaymentId);
    if (!remote.invoice_url) throw Errors.notFound("That invoice");
    return { url: remote.invoice_url };
  }
}
