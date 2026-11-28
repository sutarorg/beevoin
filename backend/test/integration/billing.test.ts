import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { Webhook } from "standardwebhooks";
import { json, startHarness, type Harness } from "../support/harness.js";

/** Dodo response shapes follow the official `dodopayments` SDK types (Subscription, Payment, Dispute, webhook envelope). */
function dodoSub(o: { id: string; userId: string; checkoutId?: string; product?: string; status?: string; cancel?: boolean; customer?: string; scheduled?: { product_id: string; effective_at: string } | null }) {
  const now = new Date();
  return {
    subscription_id: o.id,
    status: o.status ?? "active",
    product_id: o.product ?? "pdt_growth_m",
    customer: { customer_id: o.customer ?? `cus_${o.userId.slice(0, 8)}`, email: "buyer@example.test", name: "Buyer" },
    metadata: { user_id: o.userId, ...(o.checkoutId ? { checkout_id: o.checkoutId } : {}) },
    recurring_pre_tax_amount: 69900,
    currency: "INR",
    created_at: new Date(now.getTime() - 60_000).toISOString(),
    previous_billing_date: new Date(now.getTime() - 60_000).toISOString(),
    next_billing_date: new Date(now.getTime() + 30 * 86400_000).toISOString(),
    cancel_at_next_billing_date: o.cancel ?? false,
    payment_frequency_interval: "Month",
    scheduled_change: o.scheduled ?? null,
    addons: [], billing: { country: "IN" }, billing_mode: "normal", brand_id: "brd_1", has_payment_method: true, on_demand: false, quantity: 1,
  };
}
function dodoPayment(o: { id: string; userId: string; sub?: string; status?: string; amount?: number; updatedAt?: string }) {
  return {
    payment_id: o.id, status: o.status ?? "succeeded", total_amount: o.amount ?? 69900, tax: 10663, currency: "INR",
    customer: { customer_id: `cus_${o.userId.slice(0, 8)}`, email: "buyer@example.test", name: "Buyer" },
    metadata: { user_id: o.userId }, subscription_id: o.sub ?? null, created_at: new Date().toISOString(), updated_at: o.updatedAt ?? new Date().toISOString(),
    card_last_four: "4242", card_network: "VISA", product_cart: [{ product_id: "pdt_growth_m", quantity: 1 }], invoice_url: `https://test.dodopayments.com/invoices/payments/${o.id}`,
    disputes: [], refunds: [],
  };
}

describe("billing (Dodo)", () => {
  let h: Harness;
  let wh: Webhook;
  let seq = 0;
  const deliver = (type: string, data: unknown, o: { id?: string; at?: Date; signature?: string } = {}) => {
    const at = o.at ?? new Date();
    const payload = JSON.stringify({ business_id: "bus_1", type, timestamp: at.toISOString(), data });
    const id = o.id ?? `msg_${++seq}_${randomUUID().slice(0, 8)}`;
    return h.request("POST", "/v1/webhooks/dodo", { rawBody: payload, headers: { "content-type": "application/json", "webhook-id": id, "webhook-timestamp": String(Math.floor(at.getTime() / 1000)), "webhook-signature": o.signature ?? wh.sign(id, at, payload) } });
  };
  const sub = async (userId: string) => (await h.sql.query(`select * from app.subscriptions where user_id = $1 order by created_at desc limit 1`, [userId])).rows[0] as Record<string, unknown> | undefined;

  before(async () => {
    h = await startHarness();
    wh = new Webhook(h.config.dodo!.webhookSecret);
  });
  after(async () => h.close());

  let a: { id: string; token: string; email: string };
  let checkoutId: string;

  it("creates a server-side checkout with user + checkout metadata; the return URL alone does not activate anything", async () => {
    a = await h.createUser();
    h.stub.on("POST", /test\.dodopayments\.com\/checkouts$/, () => json(200, { session_id: "cks_a", checkout_url: "https://test.checkout.dodopayments.com/cks_a" }));
    h.stub.on("GET", /test\.dodopayments\.com\/checkouts\/cks_a$/, () => json(200, { id: "cks_a", created_at: new Date().toISOString(), payment_id: null, payment_status: null }));
    const r = await h.request("POST", "/v1/billing/checkout", { token: a.token, body: { plan: "growth", interval: "monthly" } });
    assert.equal(r.status, 200, r.text);
    const d = r.body.data as { checkoutId: string; checkoutUrl: string };
    checkoutId = d.checkoutId;
    assert.equal(d.checkoutUrl, "https://test.checkout.dodopayments.com/cks_a");
    const sent = JSON.parse(h.stub.callsTo(/\/checkouts$/)[0].body) as { product_cart: { product_id: string }[]; metadata: Record<string, string>; return_url: string };
    assert.equal(sent.product_cart[0].product_id, "pdt_growth_m");
    assert.deepEqual(sent.metadata, { user_id: a.id, checkout_id: checkoutId });
    assert.ok(sent.return_url.endsWith(`/dashboard/billing?checkout=${checkoutId}`));
    assert.equal(h.stub.callsTo(/\/checkouts$/)[0].headers.authorization, "Bearer dodo_test_key");

    const st = await h.request("GET", `/v1/billing/checkouts/${checkoutId}`, { token: a.token });
    assert.equal(st.status, 200, st.text);
    assert.deepEqual({ ...(st.body.data as object) }, { checkoutId, status: "pending", subscription: null });
    assert.equal((await h.request("GET", "/v1/billing/subscription", { token: a.token })).body.data, null);
  });

  it("rejects bad signatures and replayed/stale timestamps", async () => {
    const bad = await deliver("subscription.active", dodoSub({ id: "sub_a", userId: a.id }), { signature: "v1,AAAA" });
    assert.equal(bad.status, 401);
    const old = await deliver("subscription.active", dodoSub({ id: "sub_a", userId: a.id }), { at: new Date(Date.now() - 10 * 60_000) });
    assert.equal(old.status, 401);
    assert.equal(await sub(a.id), undefined);
  });

  it("activates only from a verified webhook, links the checkout, and sets the plan's reply limit", async () => {
    const r = await deliver("subscription.active", dodoSub({ id: "sub_a", userId: a.id, checkoutId }));
    assert.equal(r.status, 200, r.text);
    assert.equal((r.body as { result: string }).result, "applied");
    const s = await sub(a.id);
    assert.equal(s?.status, "active");
    assert.equal(s?.plan, "growth");
    const st = await h.request("GET", `/v1/billing/checkouts/${checkoutId}`, { token: a.token });
    const d = st.body.data as { status: string; subscription: { plan: string; status: string } };
    assert.equal(d.status, "succeeded");
    assert.equal(d.subscription.plan, "growth");
    const usage = await h.request("GET", "/v1/usage", { token: a.token });
    assert.equal((usage.body.data as { successfulReplies: { limit: number } }).successfulReplies.limit, 5000);
  });

  it("de-duplicates by webhook-id and ignores out-of-order (older) events", async () => {
    const id = "msg_dup_1";
    const first = await deliver("subscription.updated", dodoSub({ id: "sub_a", userId: a.id }), { id });
    assert.equal(first.status, 200);
    const again = await deliver("subscription.updated", dodoSub({ id: "sub_a", userId: a.id }), { id });
    assert.equal((again.body as { duplicate?: boolean }).duplicate, true);
    const stale = await deliver("subscription.on_hold", dodoSub({ id: "sub_a", userId: a.id, status: "on_hold" }), { at: new Date(Date.now() - 2 * 60_000) });
    assert.equal((stale.body as { result: string }).result, "stale");
    assert.equal((await sub(a.id))?.status, "active");
  });

  it("refuses a second checkout while subscribed", async () => {
    const r = await h.request("POST", "/v1/billing/checkout", { token: a.token, body: { plan: "pro", interval: "monthly" } });
    assert.equal(r.status, 409);
    assert.equal(r.body.code, "already_subscribed");
  });

  it("records payments (paise, tax), serves the invoice via Dodo, and ignores refund events (D5)", async () => {
    const p = await deliver("payment.succeeded", dodoPayment({ id: "pay_a1", userId: a.id, sub: "sub_a" }));
    assert.equal(p.status, 200, p.text);
    const list = await h.request("GET", "/v1/billing/payments", { token: a.token });
    const items = (list.body.data as { items: { id: string; amount: number; taxAmount: number; status: string; plan: string; invoiceAvailable: boolean }[] }).items;
    assert.equal(items.length, 1);
    assert.deepEqual({ amount: items[0].amount, tax: items[0].taxAmount, status: items[0].status, plan: items[0].plan, inv: items[0].invoiceAvailable }, { amount: 69900, tax: 10663, status: "succeeded", plan: "growth", inv: true });
    h.stub.on("GET", /\/payments\/pay_a1$/, () => json(200, dodoPayment({ id: "pay_a1", userId: a.id, sub: "sub_a" })));
    const inv = await h.request("GET", `/v1/billing/payments/${items[0].id}/invoice`, { token: a.token });
    assert.equal(inv.status, 200, inv.text);
    assert.equal((inv.body.data as { url: string }).url, "https://test.dodopayments.com/invoices/payments/pay_a1");
    assert.equal((await h.request("GET", `/v1/billing/payments/${items[0].id}/receipt`, { token: a.token })).status, 404);
    const refund = await deliver("refund.succeeded", { refund_id: "ref_1", payment_id: "pay_a1", amount: 69900 });
    assert.equal((refund.body as { result: string }).result, "ignored");
    assert.equal((await h.sql.query(`select status from app.payments where provider_payment_id = 'pay_a1'`)).rows[0].status, "succeeded");
    assert.equal((await sub(a.id))?.last_payment_status, "paid");
  });

  it("tracks disputes/chargebacks; a dispute before its payment is retried by Dodo and then applied", async () => {
    const early = { dispute_id: "dsp_2", payment_id: "pay_a2", dispute_status: "dispute_opened", dispute_stage: "dispute", amount: "69900", currency: "INR", created_at: new Date().toISOString(), business_id: "bus_1" };
    const r1 = await deliver("dispute.opened", early, { id: "msg_dsp_2" });
    assert.equal(r1.status, 503);
    await deliver("payment.succeeded", dodoPayment({ id: "pay_a2", userId: a.id, sub: "sub_a" }));
    const r2 = await deliver("dispute.opened", early, { id: "msg_dsp_2" });
    assert.equal(r2.status, 200, r2.text);
    const lost = await deliver("dispute.lost", { ...early, dispute_status: "dispute_lost" });
    assert.equal(lost.status, 200);
    assert.equal((await h.sql.query(`select status from app.disputes where provider_dispute_id = 'dsp_2'`)).rows[0].status, "lost");
    const audit = (await h.sql.query(`select action from app.audit_logs where action in ('billing.dispute_opened', 'billing.chargeback')`)).rows.length;
    assert.equal(audit, 2);
  });

  it("cancel at period end and undo go through Dodo and reflect the provider response", async () => {
    h.stub.on("PATCH", /\/subscriptions\/sub_a$/, (c) => json(200, dodoSub({ id: "sub_a", userId: a.id, cancel: (JSON.parse(c.body) as { cancel_at_next_billing_date: boolean }).cancel_at_next_billing_date })));
    const c = await h.request("POST", "/v1/billing/subscription/cancel", { token: a.token });
    assert.equal(c.status, 200, c.text);
    assert.equal((c.body.data as { cancelAtPeriodEnd: boolean; renewsAt: string | null }).cancelAtPeriodEnd, true);
    assert.equal((c.body.data as { renewsAt: string | null }).renewsAt, null);
    const r = await h.request("POST", "/v1/billing/subscription/resume", { token: a.token });
    assert.equal((r.body.data as { cancelAtPeriodEnd: boolean }).cancelAtPeriodEnd, false);
  });

  it("upgrades immediately (prorated difference) and downgrades at the next billing date", async () => {
    let product = "pdt_pro_m";
    h.stub.on("POST", /\/subscriptions\/sub_a\/change-plan$/, () => json(200, {}));
    h.stub.on("GET", /\/subscriptions\/sub_a$/, () => json(200, dodoSub({ id: "sub_a", userId: a.id, product })));
    const up = await h.request("POST", "/v1/billing/subscription/change", { token: a.token, body: { plan: "pro", interval: "monthly" } });
    assert.equal(up.status, 200, up.text);
    assert.equal((up.body.data as { effective: string }).effective, "immediate");
    const body = JSON.parse(h.stub.callsTo(/change-plan$/).at(-1)!.body) as { proration_billing_mode: string; effective_at: string; product_id: string };
    assert.deepEqual([body.product_id, body.proration_billing_mode, body.effective_at], ["pdt_pro_m", "difference_immediately", "immediately"]);
    assert.equal((await sub(a.id))?.plan, "pro");

    product = "pdt_pro_m";
    h.stub.on("GET", /\/subscriptions\/sub_a$/, () => json(200, dodoSub({ id: "sub_a", userId: a.id, product, scheduled: { product_id: "pdt_starter_m", effective_at: new Date(Date.now() + 30 * 86400_000).toISOString() } })));
    const down = await h.request("POST", "/v1/billing/subscription/change", { token: a.token, body: { plan: "starter", interval: "monthly" } });
    assert.equal(down.status, 200, down.text);
    const dd = down.body.data as { effective: string; subscription: { plan: string; scheduledChange: { plan: string } | null } };
    assert.equal(dd.effective, "period_end");
    assert.equal(dd.subscription.plan, "pro");
    assert.equal(dd.subscription.scheduledChange?.plan, "starter");
    const body2 = JSON.parse(h.stub.callsTo(/change-plan$/).at(-1)!.body) as { proration_billing_mode: string; effective_at: string };
    assert.deepEqual([body2.proration_billing_mode, body2.effective_at], ["do_not_bill", "next_billing_date"]);
    const same = await h.request("POST", "/v1/billing/subscription/change", { token: a.token, body: { plan: "pro", interval: "monthly" } });
    assert.equal(same.body.code, "plan_unchanged");
  });

  it("past_due keeps access with a payment warning; on_hold removes entitlement", async () => {
    await deliver("subscription.past_due", dodoSub({ id: "sub_a", userId: a.id, product: "pdt_pro_m", status: "past_due" }));
    const s1 = await h.request("GET", "/v1/billing/subscription", { token: a.token });
    assert.deepEqual([(s1.body.data as { status: string }).status, (s1.body.data as { lastPaymentStatus: string }).lastPaymentStatus], ["active", "failed"]);
    const ov = await h.request("GET", "/v1/dashboard/overview", { token: a.token });
    assert.equal(ov.status, 200, ov.text);
    await deliver("subscription.on_hold", dodoSub({ id: "sub_a", userId: a.id, product: "pdt_pro_m", status: "on_hold" }));
    assert.equal((await h.request("GET", "/v1/usage", { token: a.token })).body.data, null);
    const ov2 = await h.request("GET", "/v1/dashboard/overview", { token: a.token });
    assert.ok((ov2.body.data as { alerts: { kind: string }[] }).alerts.some((x) => x.kind === "payment_failed"));
    h.stub.on("POST", /update-payment-method$/, () => json(200, { payment_link: "https://test.checkout.dodopayments.com/pm_1", expires_on: null }));
    const pm = await h.request("POST", "/v1/billing/subscription/payment-method", { token: a.token });
    assert.equal((pm.body.data as { url: string }).url, "https://test.checkout.dodopayments.com/pm_1");
  });

  it("checkout status can confirm payment by fetching Dodo server-side (no webhook yet)", async () => {
    const b = await h.createUser();
    h.stub.on("POST", /\/checkouts$/, () => json(200, { session_id: "cks_b", checkout_url: "https://test.checkout.dodopayments.com/cks_b" }));
    const r = await h.request("POST", "/v1/billing/checkout", { token: b.token, body: { plan: "starter", interval: "annual" } });
    const id = (r.body.data as { checkoutId: string }).checkoutId;
    h.stub.on("GET", /\/checkouts\/cks_b$/, () => json(200, { id: "cks_b", created_at: new Date().toISOString(), payment_id: "pay_b", payment_status: "succeeded" }));
    h.stub.on("GET", /\/payments\/pay_b$/, () => json(200, { ...dodoPayment({ id: "pay_b", userId: b.id, sub: "sub_b", amount: 299000 }), product_cart: [{ product_id: "pdt_starter_a", quantity: 1 }] }));
    h.stub.on("GET", /\/subscriptions\/sub_b$/, () => json(200, dodoSub({ id: "sub_b", userId: b.id, checkoutId: id, product: "pdt_starter_a" })));
    const st = await h.request("GET", `/v1/billing/checkouts/${id}`, { token: b.token });
    const d = st.body.data as { status: string; subscription: { plan: string; interval: string } | null };
    assert.equal(d.status, "succeeded", st.text);
    assert.deepEqual([d.subscription?.plan, d.subscription?.interval], ["starter", "annual"]);
    // Isolation: A cannot see B's checkout or payments.
    assert.equal((await h.request("GET", `/v1/billing/checkouts/${id}`, { token: a.token })).status, 404);
    const bp = (await h.sql.query(`select id from app.payments where provider_payment_id = 'pay_b'`)).rows[0] as { id: string };
    assert.equal((await h.request("GET", `/v1/billing/payments/${bp.id}/invoice`, { token: a.token })).status, 404);
  });

  it("requires a verified email before checkout and validates the plan", async () => {
    const u = await h.createUser({ verified: false });
    const r = await h.request("POST", "/v1/billing/checkout", { token: u.token, body: { plan: "growth", interval: "monthly" } });
    assert.ok([403].includes(r.status), r.text);
    const v = await h.request("POST", "/v1/billing/checkout", { token: a.token, body: { plan: "free", interval: "monthly" } });
    assert.equal(v.status, 422);
  });

  it("a second live subscription is never merged: rejected, audited, and the first stays authoritative", async () => {
    const u = await h.createUser();
    assert.equal((await deliver("subscription.active", dodoSub({ id: "sub_first", userId: u.id }))).status, 200);
    const r = await deliver("subscription.active", dodoSub({ id: "sub_second", userId: u.id, product: "pdt_pro_m" }));
    assert.equal(r.status, 200, r.text);
    const rows = (await h.sql.query(`select provider_subscription_id, plan from app.subscriptions where user_id = $1`, [u.id])).rows;
    assert.deepEqual(rows, [{ provider_subscription_id: "sub_first", plan: "growth" }]);
    const a = await h.sql.query(`select result from app.audit_logs where action = 'billing.second_live_subscription' and subject_user_id = $1`, [u.id]);
    assert.deepEqual(a.rows, [{ result: "failure" }]);
  });

  it("events for products Beevo doesn't sell are acknowledged and ignored", async () => {
    const u = await h.createUser();
    const r = await deliver("subscription.active", dodoSub({ id: "sub_other_product", userId: u.id, product: "pdt_not_beevo" }), { id: "msg_other_product" });
    assert.equal(r.status, 200, r.text);
    assert.equal(await sub(u.id), undefined);
    const ev = (await h.sql.query(`select result from app.dodo_webhook_events where webhook_id = 'msg_other_product'`)).rows;
    assert.deepEqual(ev, [{ result: "ignored" }]);
  });

  it("B-004: a first payment delivered before its subscription is adopted, so Last payment shows paid", async () => {
    const u = await h.createUser();
    const pay = await deliver("payment.succeeded", dodoPayment({ id: "pay_early", userId: u.id, sub: "sub_early" }));
    assert.equal(pay.status, 200, pay.text);
    const before = (await h.sql.query(`select subscription_id from app.payments where provider_payment_id = 'pay_early'`)).rows[0] as { subscription_id: string | null };
    assert.equal(before.subscription_id, null, "no subscription yet");
    const act = await deliver("subscription.active", dodoSub({ id: "sub_early", userId: u.id }));
    assert.equal(act.status, 200, act.text);
    const s = await sub(u.id);
    assert.equal(s?.last_payment_status, "paid");
    const linked = (await h.sql.query(`select subscription_id from app.payments where provider_payment_id = 'pay_early'`)).rows[0] as { subscription_id: string };
    assert.equal(linked.subscription_id, s?.id);
    const api = await h.request("GET", "/v1/billing/subscription", { token: u.token });
    assert.equal((api.body.data as { lastPaymentStatus: string }).lastPaymentStatus, "paid");
    // a later failed renewal still wins over the adopted first payment
    await deliver("payment.failed", { ...dodoPayment({ id: "pay_early_2", userId: u.id, sub: "sub_early", status: "failed" }), created_at: new Date(Date.now() + 1000).toISOString() });
    assert.equal((await sub(u.id))?.last_payment_status, "failed");
  });

  it("serves the plan catalogue from the server config", async () => {
    const r = await h.request("GET", "/v1/billing/plans");
    const plans = r.body.data as { id: string; prices: { monthly: number } }[];
    assert.deepEqual(plans.map((p) => [p.id, p.prices.monthly]), [["starter", 299], ["growth", 699], ["pro", 1499]]);
  });
});
