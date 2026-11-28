/**
 * Minimal typed client for the Dodo Payments REST API (shapes from the official `dodopayments` SDK types, v2.63).
 * Uses the injectable fetch so tests can replay official response shapes. Every call has a timeout and is made
 * outside database transactions. Errors surface as 503 integration_unavailable (nothing changed locally).
 */
import { Inject, Injectable } from "@nestjs/common";
import { APP_CONFIG, type AppConfig } from "../../common/config.js";
import { ApiError, Errors } from "../../common/errors.js";
import { fetchWithTimeout, HTTP_FETCH, type FetchLike } from "../../common/http-client.js";
import { log } from "../../common/logger.js";

export type DodoSubscriptionStatus = "pending" | "active" | "on_hold" | "paused" | "cancelled" | "failed" | "expired" | "past_due";
export type DodoIntentStatus = "succeeded" | "failed" | "cancelled" | "processing" | "requires_customer_action" | "requires_merchant_action" | "requires_payment_method" | "requires_confirmation" | "requires_capture" | "partially_captured" | "partially_captured_and_capturable";

export interface DodoCustomer { customer_id: string; email: string; name: string }
export interface DodoSubscription {
  subscription_id: string;
  status: DodoSubscriptionStatus;
  product_id: string;
  customer: DodoCustomer;
  metadata: Record<string, string>;
  recurring_pre_tax_amount: number;
  currency: string;
  created_at: string;
  next_billing_date: string;
  previous_billing_date: string;
  cancel_at_next_billing_date: boolean;
  cancelled_at?: string | null;
  expires_at?: string | null;
  payment_frequency_interval: "Day" | "Week" | "Month" | "Year";
  scheduled_change?: { product_id: string; effective_at: string } | null;
}
export interface DodoPayment {
  payment_id: string;
  status?: DodoIntentStatus | null;
  total_amount: number;
  tax?: number | null;
  currency: string;
  customer: DodoCustomer;
  metadata: Record<string, string>;
  subscription_id?: string | null;
  created_at: string;
  updated_at?: string | null;
  error_code?: string | null;
  error_message?: string | null;
  invoice_url?: string | null;
  card_last_four?: string | null;
  card_network?: string | null;
  product_cart?: { product_id: string; quantity: number }[] | null;
  checkout_session_id?: string | null;
}
export interface DodoDispute {
  dispute_id: string;
  payment_id: string;
  dispute_status: "dispute_opened" | "dispute_expired" | "dispute_accepted" | "dispute_cancelled" | "dispute_challenged" | "dispute_won" | "dispute_lost";
  dispute_stage: "pre_dispute" | "dispute" | "pre_arbitration";
  amount: string;
  currency: string;
  created_at: string;
  remarks?: string | null;
}

const TIMEOUT_MS = 10_000;

@Injectable()
export class DodoClient {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(HTTP_FETCH) private readonly http: FetchLike,
  ) {}

  get dodo() {
    if (!this.config.dodo) throw Errors.notConfigured("dodo");
    return this.config.dodo;
  }

  private base() {
    if (this.config.providers.dodo) return this.config.providers.dodo;
    return this.dodo.environment === "live_mode" ? "https://live.dodopayments.com" : "https://test.dodopayments.com";
  }

  private async call<T>(method: "GET" | "POST" | "PATCH", path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetchWithTimeout(this.http, `${this.base()}${path}`, { method, headers: { authorization: `Bearer ${this.dodo.apiKey}`, "content-type": "application/json", accept: "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }, TIMEOUT_MS);
    } catch (e) {
      log.warn("dodo.request_failed", { path: path.replace(/\/[A-Za-z0-9_]{6,}/g, "/:id"), error: e instanceof Error ? e.message : String(e) });
      throw Errors.unavailable("dodo", "Our payment provider didn’t respond. Nothing was changed; please try again.");
    }
    const text = await res.text();
    if (!res.ok) {
      log.warn("dodo.request_rejected", { path: path.replace(/\/[A-Za-z0-9_]{6,}/g, "/:id"), status: res.status });
      if (res.status === 404) throw Errors.notFound("That billing record");
      if (res.status >= 500 || res.status === 429) throw Errors.unavailable("dodo");
      throw new ApiError(409, "billing_rejected", "Our payment provider couldn’t make that change. Nothing was changed. Contact support if this keeps happening.");
    }
    return (text ? JSON.parse(text) : {}) as T;
  }

  createCheckout(input: { productId: string; customer: { customer_id: string } | { email: string; name: string }; returnUrl: string; cancelUrl: string; metadata: Record<string, string> }) {
    return this.call<{ session_id: string; checkout_url?: string | null }>("POST", "/checkouts", {
      product_cart: [{ product_id: input.productId, quantity: 1 }],
      customer: input.customer,
      return_url: input.returnUrl,
      cancel_url: input.cancelUrl,
      metadata: input.metadata,
      billing_currency: "INR",
    });
  }

  getCheckout(sessionId: string) {
    return this.call<{ id: string; created_at: string; payment_id?: string | null; payment_status?: DodoIntentStatus | null }>("GET", `/checkouts/${encodeURIComponent(sessionId)}`);
  }

  getSubscription(id: string) {
    return this.call<DodoSubscription>("GET", `/subscriptions/${encodeURIComponent(id)}`);
  }

  getPayment(id: string) {
    return this.call<DodoPayment>("GET", `/payments/${encodeURIComponent(id)}`);
  }

  setCancelAtPeriodEnd(id: string, cancel: boolean) {
    return this.call<DodoSubscription>("PATCH", `/subscriptions/${encodeURIComponent(id)}`, { cancel_at_next_billing_date: cancel, ...(cancel ? { cancel_reason: "cancelled_by_customer" } : {}) });
  }

  /** Immediate cancellation (account deletion only). No refund or credit is requested (D5). */
  cancelNow(id: string) {
    return this.call<DodoSubscription>("PATCH", `/subscriptions/${encodeURIComponent(id)}`, { status: "cancelled", cancel_reason: "cancelled_by_customer", cancellation_comment: "Beevo account deleted by the customer" });
  }

  /** Upgrades charge the prorated difference now; downgrades take effect at the next billing date (no credits or refunds — D5). */
  changePlan(id: string, productId: string, effective: "immediately" | "next_billing_date") {
    return this.call<unknown>("POST", `/subscriptions/${encodeURIComponent(id)}/change-plan`, {
      product_id: productId,
      quantity: 1,
      proration_billing_mode: effective === "immediately" ? "difference_immediately" : "do_not_bill",
      effective_at: effective,
      cancel_scheduled_change_plan: true,
    });
  }

  updatePaymentMethod(id: string, returnUrl: string) {
    return this.call<{ payment_link?: string | null; expires_on?: string | null }>("POST", `/subscriptions/${encodeURIComponent(id)}/update-payment-method`, { payment_method: { type: "new", return_url: returnUrl } });
  }
}
