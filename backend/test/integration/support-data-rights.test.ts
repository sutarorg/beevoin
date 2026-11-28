import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { connectInstagram, giveSubscription, publishAutomation } from "../support/fixtures.js";
import { json, SUPABASE_URL, startHarness, type Harness } from "../support/harness.js";

describe("support, data export and account deletion", () => {
  let h: Harness;
  before(async () => (h = await startHarness()));
  after(async () => h.close());

  it("public contact and help forms store a request and return a reference; validation mirrors the web app", async () => {
    const c = await h.request("POST", "/v1/support/contact", { body: { name: "Riya", email: "Riya@Example.test", topic: "sales", message: "I would like to know more about Beevo plans." } });
    assert.equal(c.status, 200, c.text);
    assert.match((c.body.data as { reference: string }).reference, /^BV-C-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    assert.equal((await h.sql.query(`select email from app.contact_messages`)).rows[0].email, "riya@example.test");
    const short = await h.request("POST", "/v1/support/contact", { body: { name: "Riya", email: "riya@example.test", topic: "sales", message: "too short" } });
    assert.equal(short.status, 422);
    const help = await h.request("POST", "/v1/support/requests", { body: { name: "Riya", email: "riya@example.test", category: "delivery", subject: "Replies", message: "My replies are not being delivered to commenters.", instagramUsername: "@riya.makes" } });
    assert.equal(help.status, 200, help.text);
    const t = (await h.sql.query(`select user_id, instagram_username, priority from app.support_tickets`)).rows[0];
    assert.deepEqual(t, { user_id: null, instagram_username: "riya.makes", priority: false });
    for (let i = 0; i < 5; i++) await h.request("POST", "/v1/support/contact", { body: { name: "Spam", email: "spam@example.test", topic: "other", message: "This is a repeated message number " + i } });
    const limited = await h.request("POST", "/v1/support/contact", { body: { name: "Spam", email: "spam@example.test", topic: "other", message: "This is a repeated message again." } });
    assert.equal(limited.status, 429);
  });

  it("dashboard tickets get priority only from a real Pro entitlement and only for owned accounts", async () => {
    const pro = await h.createUser();
    await giveSubscription(h, pro.id, "pro");
    const acc = await connectInstagram(h, pro.token, { accountId: "17841400000009001" });
    const r = await h.request("POST", "/v1/support/tickets", { token: pro.token, body: { category: "connection", subject: "Reconnect", message: "Instagram keeps asking me to reconnect.", instagramAccountId: acc } });
    assert.equal(r.status, 200, r.text);
    assert.equal((r.body.data as { priority: boolean }).priority, true);
    const starter = await h.createUser();
    await giveSubscription(h, starter.id, "starter");
    const s = await h.request("POST", "/v1/support/tickets", { token: starter.token, body: { category: "other", subject: "Hello", message: "A question about my account settings.", instagramAccountId: null } });
    assert.equal((s.body.data as { priority: boolean }).priority, false);
    const foreign = await h.request("POST", "/v1/support/tickets", { token: starter.token, body: { category: "other", subject: "Hello", message: "A question about someone else's account.", instagramAccountId: acc } });
    assert.equal(foreign.status, 404);
  });

  it("data export: refused on Starter; on Growth it is built, stored privately, streamed back, and contains no tokens", async () => {
    const st = await h.createUser();
    await giveSubscription(h, st.id, "starter");
    const no = await h.request("POST", "/v1/exports", { token: st.token });
    assert.equal(no.status, 403);
    assert.equal(no.body.code, "feature_not_in_plan");

    const g = await h.createUser();
    await giveSubscription(h, g.id, "growth");
    const acc = await connectInstagram(h, g.token, { accountId: "17841400000009002" });
    await publishAutomation(h, g.token, acc, { keywords: ["guide"] });
    const stored = new Map<string, string>();
    h.stub.on("POST", new RegExp(`^${SUPABASE_URL}/storage/v1/object/beevo-exports/`), (c) => {
      stored.set(c.url.split("/beevo-exports/")[1], "stored");
      return json(200, { Key: "ok" });
    });
    const r = await h.request("POST", "/v1/exports", { token: g.token });
    assert.equal(r.status, 200, r.text);
    const e = r.body.data as { id: string; status: string; sizeBytes: number; expiresAt: string };
    assert.equal(e.status, "ready");
    assert.ok(e.sizeBytes > 100);
    const upload = h.stub.callsTo(/storage\/v1\/object\/beevo-exports\//)[0];
    assert.equal(upload.headers.authorization, "Bearer sb_secret_test_only");
    assert.ok(upload.url.endsWith(`/${g.id}/${e.id}.json`));
    const list = await h.request("GET", "/v1/exports", { token: g.token });
    assert.equal((list.body.data as unknown[]).length, 1);

    // The upload body was binary in the stub; serve a document for the download path.
    const doc = JSON.stringify({ format: "beevo-export-v1" });
    h.stub.on("GET", /storage\/v1\/object\/authenticated\/beevo-exports\//, () => new Response(doc, { status: 200, headers: { "content-type": "application/json" } }));
    const dl = await h.request("GET", `/v1/exports/${e.id}/download`, { token: g.token });
    assert.equal(dl.status, 200);
    assert.equal(dl.headers.get("cache-control"), "private, no-store");
    assert.equal(dl.text, doc);
    assert.equal((await h.request("GET", `/v1/exports/${e.id}/download`, { token: st.token })).status, 404, "other customers can't download it");

    const svc = h.app.get((await import("../../src/modules/exports/exports.module.js")).ExportsService);
    const full = JSON.stringify(await svc.document(g.id));
    assert.ok(full.includes("guide"));
    assert.ok(!/IGQ|token_ciphertext|tokenCiphertext/.test(full), "tokens are never exported");

    await h.sql.query(`update app.data_exports set expires_at = now() - interval '1 minute' where id = $1`, [e.id]);
    const exp = await h.request("GET", `/v1/exports/${e.id}/download`, { token: g.token });
    assert.equal(exp.status, 410);
    assert.equal(exp.body.code, "export_expired");
    assert.equal(((await h.request("GET", `/v1/exports/${e.id}`, { token: g.token })).body.data as { status: string }).status, "expired");
  });

  it("account deletion: wrong email is refused; otherwise subscription cancelled, Instagram disconnected, data removed, payments kept anonymised", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id, "growth");
    const acc = await connectInstagram(h, u.token, { accountId: "17841400000009003" });
    await publishAutomation(h, u.token, acc, { keywords: ["bye"] });
    await h.sql.query(`insert into app.payments (user_id, provider_payment_id, amount, status, description, provider_created_at, provider_updated_at) values ($1, 'pay_del', 69900, 'succeeded', 'Beevo Growth (monthly)', now(), now())`, [u.id]);
    const subRef = (await h.sql.query(`select provider_subscription_id from app.subscriptions where user_id = $1`, [u.id])).rows[0].provider_subscription_id as string;

    const wrong = await h.request("POST", "/v1/account/deletion", { token: u.token, body: { confirmEmail: "someone@example.test" } });
    assert.equal(wrong.status, 422);

    h.stub.on("GET", new RegExp(`^${SUPABASE_URL}/auth/v1/user$`), (c) => (c.headers.authorization === `Bearer ${u.token}` ? json(200, { id: u.id, email: u.email }) : json(401, { msg: "invalid" })));
    h.stub.on("PATCH", new RegExp(`/subscriptions/${subRef}$`), () =>
      json(200, { subscription_id: subRef, status: "cancelled", product_id: "pdt_growth_m", customer: { customer_id: "cus_del", email: u.email, name: "x" }, metadata: { user_id: u.id }, recurring_pre_tax_amount: 69900, currency: "INR", created_at: new Date(Date.now() - 86400_000).toISOString(), previous_billing_date: new Date().toISOString(), next_billing_date: new Date().toISOString(), cancel_at_next_billing_date: false, cancelled_at: new Date().toISOString(), payment_frequency_interval: "Month" }),
    );
    h.stub.on("DELETE", /storage\/v1\/object\/beevo-exports$/, () => json(200, []));
    let deletedAuth = false;
    h.stub.on("DELETE", new RegExp(`^${SUPABASE_URL}/auth/v1/admin/users/${u.id}$`), async () => {
      deletedAuth = true;
      await h.sql.query(`delete from auth.users where id = $1`, [u.id]); // what Supabase does
      return json(200, {});
    });
    const r = await h.request("POST", "/v1/account/deletion", { token: u.token, body: { confirmEmail: u.email.toUpperCase() } });
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(r.body.data, { status: "completed", scheduledFor: null });
    assert.ok(deletedAuth);
    const patch = JSON.parse(h.stub.callsTo(new RegExp(`/subscriptions/${subRef}$`))[0].body) as { status: string };
    assert.equal(patch.status, "cancelled");
    for (const t of ["profiles", "instagram_accounts", "automations", "subscriptions", "comment_events"]) {
      const col = t === "profiles" ? "id" : "user_id";
      assert.equal((await h.sql.query(`select count(*)::int as c from app.${t} where ${col} = $1`, [u.id])).rows[0].c, 0, t);
    }
    const pay = (await h.sql.query(`select user_id from app.payments where provider_payment_id = 'pay_del'`)).rows[0];
    assert.equal(pay.user_id, null, "payment kept for legal retention, unlinked");
    assert.equal((await h.sql.query(`select count(*)::int as c from app.audit_logs where action = 'account.deleted' and subject_user_id = $1`, [u.id])).rows[0].c, 1);
  });

  it("account deletion refuses a session Supabase no longer accepts", async () => {
    const u = await h.createUser();
    h.stub.on("GET", new RegExp(`^${SUPABASE_URL}/auth/v1/user$`), () => json(401, { msg: "session revoked" }));
    const r = await h.request("POST", "/v1/account/deletion", { token: u.token, body: { confirmEmail: u.email } });
    assert.equal(r.status, 401);
    assert.equal((await h.sql.query(`select count(*)::int as c from app.profiles where id = $1`, [u.id])).rows[0].c, 1);
  });
});
