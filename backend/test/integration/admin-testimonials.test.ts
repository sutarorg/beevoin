import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { connectInstagram, giveSubscription, IG, publishAutomation } from "../support/fixtures.js";
import { json, SUPABASE_URL, startHarness, type Harness } from "../support/harness.js";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const PDF = Buffer.from("%PDF-1.7\n% test evidence\n");
const blob = (b: Buffer, type: string) => new Blob([new Uint8Array(b)], { type });
type T = { id: string; version: number; state: string; consent: { status: string; coversCurrentContent: boolean }; publishChecks: { key: string; ok: boolean }[]; evidence: { kind: string; fileUrl: string | null }[]; source: string };

function feedbackForm(o: { portrait?: Buffer; requestKey?: string; text?: string } = {}) {
  const f = new FormData();
  f.set("text", o.text ?? "Beevo answered every comment on my launch post within seconds. Sales doubled.");
  f.set("publicName", "Riya S.");
  f.set("publicRole", "Founder, Riya Makes");
  f.set("materialConnection", "no");
  f.set("materialDetails", "");
  f.set("consentVersion", "testimonial-consent-v1");
  f.set("consent", "given");
  f.set("requestKey", o.requestKey ?? randomUUID());
  if (o.portrait) {
    f.set("portrait", blob(o.portrait, "image/png"), "me.png");
    f.set("portraitRights", "granted");
  }
  return f;
}

describe("admin console and testimonials", () => {
  let h: Harness;
  let admin: { id: string; email: string; token: string };
  const uploads: string[] = [];
  before(async () => {
    h = await startHarness();
    admin = await h.createUser({ email: "staff@beevo.test", name: "Staff", admin: true });
    h.stub.on("POST", new RegExp(`^${SUPABASE_URL}/storage/v1/object/sign/`), (c) => json(200, { signedURL: `/object/sign/${c.url.split("/object/sign/")[1]}?token=t` }));
    h.stub.on("POST", new RegExp(`^${SUPABASE_URL}/storage/v1/object/beevo-evidence/`), (c) => {
      uploads.push(c.url.split("/beevo-evidence/")[1]);
      return json(200, { Key: "ok" });
    });
  });
  after(async () => h.close());

  it("every /v1/admin route requires the server-side admin role; denials are audited", async () => {
    const c = await h.createUser();
    for (const path of ["/v1/admin/session", "/v1/admin/overview", "/v1/admin/customers", "/v1/admin/testimonials", "/v1/admin/audit-logs", "/v1/admin/integrations"]) {
      const r = await h.request("GET", path, { token: c.token });
      assert.equal(r.status, 403, path);
      assert.equal(r.body.code, "admin_required");
    }
    const denied = await h.sql.query(`select count(*)::int as n from app.audit_logs where action = 'admin.access_denied' and actor_id = $1`, [c.id]);
    assert.equal(denied.rows[0].n, 6);
    assert.equal((await h.request("GET", "/v1/admin/session")).status, 401);
    const s = await h.request("GET", "/v1/admin/session", { token: admin.token });
    assert.equal(s.status, 200, s.text);
    assert.deepEqual(s.body.data, { adminId: admin.id, name: "Staff", email: "staff@beevo.test", role: "admin", mfa: false });
  });

  it("customer feedback: content-sniffed upload, plan required, idempotent, starts pending_review with consent covering the content", async () => {
    const none = await h.createUser();
    const r0 = await h.request("POST", "/v1/testimonials", { token: none.token, form: feedbackForm() });
    assert.equal(r0.status, 403);
    assert.equal(r0.body.code, "plan_required");

    const u = await h.createUser();
    await giveSubscription(h, u.id, "growth");
    const fake = new FormData();
    for (const [k, v] of feedbackForm()) fake.set(k, v);
    fake.set("portrait", blob(Buffer.from("<script>alert(1)</script>"), "image/png"), "x.png");
    fake.set("portraitRights", "granted");
    const bad = await h.request("POST", "/v1/testimonials", { token: u.token, form: fake });
    assert.equal(bad.status, 422, bad.text);

    const key = randomUUID();
    const r = await h.request("POST", "/v1/testimonials", { token: u.token, form: feedbackForm({ portrait: PNG, requestKey: key }) });
    assert.equal(r.status, 201, r.text);
    const t = r.body.data as T & { portrait: { url: string | null; rights: string } };
    assert.equal(t.state, "pending_review");
    assert.equal(t.consent.status, "given");
    assert.equal(t.consent.coversCurrentContent, true);
    assert.equal(t.portrait.rights, "granted");
    assert.match(t.portrait.url ?? "", /^https:\/\/test-project\.supabase\.co\/storage\/v1\/object\/sign\/beevo-evidence\/portraits\//);
    assert.ok(uploads.some((p) => p.startsWith(`portraits/${u.id}/${t.id}.png`)));
    const again = await h.request("POST", "/v1/testimonials", { token: u.token, form: feedbackForm({ portrait: PNG, requestKey: key }) });
    assert.equal((again.body.data as T).id, t.id);
    assert.equal((await h.sql.query(`select count(*)::int as n from app.testimonials where user_id = $1`, [u.id])).rows[0].n, 1);
    const mine = await h.request("GET", "/v1/testimonials", { token: u.token });
    assert.equal((mine.body.data as { items: T[] }).items.length, 1);
    // RLS: another customer can't see it.
    const other = await h.createUser();
    assert.equal((await h.request("GET", "/v1/testimonials", { token: other.token }).then((x) => (x.body.data as { items: T[] }).items.length)), 0);
  });

  it("review → publish needs every check; stale versions conflict; withdrawal unpublishes at once and blocks republishing", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id, "starter");
    const sub = await h.request("POST", "/v1/testimonials", { token: u.token, form: feedbackForm() });
    const id = (sub.body.data as T).id;
    const g = await h.request("GET", `/v1/admin/testimonials/${id}`, { token: admin.token });
    const t = g.body.data as T;
    assert.deepEqual(t.publishChecks.map((c) => [c.key, c.ok]), [["evidence", true], ["consent", true], ["material_connection", true], ["portrait_rights", true], ["approved", false]]);
    assert.equal(t.evidence[0].kind, "customer_account");

    const early = await h.request("POST", `/v1/admin/testimonials/${id}/transitions`, { token: admin.token, body: { action: "publish", note: "Publishing straight away", version: t.version, requestKey: randomUUID() } });
    assert.equal(early.status, 409);
    const ap = await h.request("POST", `/v1/admin/testimonials/${id}/transitions`, { token: admin.token, body: { action: "approve", note: "Verified against the customer account.", version: t.version, requestKey: randomUUID() } });
    assert.equal(ap.status, 200, ap.text);
    assert.equal((ap.body.data as T).state, "approved");
    const stale = await h.request("POST", `/v1/admin/testimonials/${id}/transitions`, { token: admin.token, body: { action: "publish", note: "Publishing with an old version", version: t.version, requestKey: randomUUID() } });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.code, "version_conflict");
    const pub = await h.request("POST", `/v1/admin/testimonials/${id}/transitions`, { token: admin.token, body: { action: "publish", note: "All checks passed, publishing.", version: (ap.body.data as T).version, requestKey: randomUUID() } });
    assert.equal(pub.status, 200, pub.text);
    assert.equal((pub.body.data as T).state, "published");
    const site = await h.request("GET", "/v1/testimonials/published");
    assert.equal((site.body.data as { id: string }[]).some((x) => x.id === id), true);

    const w = await h.request("POST", `/v1/testimonials/${id}/consent`, { token: u.token, body: { action: "withdraw", requestKey: randomUUID() } });
    assert.equal(w.status, 200, w.text);
    assert.equal((w.body.data as T).state, "unpublished");
    assert.equal((w.body.data as T).consent.status, "withdrawn");
    assert.equal(((await h.request("GET", "/v1/testimonials/published")).body.data as { id: string }[]).some((x) => x.id === id), false);
    const cur = (await h.request("GET", `/v1/admin/testimonials/${id}`, { token: admin.token })).body.data as T;
    const re = await h.request("POST", `/v1/admin/testimonials/${id}/transitions`, { token: admin.token, body: { action: "publish", note: "Trying to republish it.", version: cur.version, requestKey: randomUUID() } });
    assert.equal(re.status, 409);
    assert.deepEqual((re.body.details as { failingChecks: string[] }).failingChecks, ["consent"]);
    const audit = await h.sql.query(`select action from app.audit_logs where target_id = $1 order by occurred_at`, [id]);
    assert.deepEqual(audit.rows.map((r) => r.action), ["testimonial.submitted", "testimonial.approve", "testimonial.publish", "testimonial.consent_withdrawn"]);
  });

  it("admin intake needs a real file, starts consent_required, can't be approved, and only the customer can consent", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id, "pro");
    const form = (file?: Buffer) => {
      const f = new FormData();
      f.set("customerId", u.id);
      f.set("text", "Beevo saved me hours every week answering the same comment.");
      f.set("publicName", "Arjun K.");
      f.set("publicRole", "");
      f.set("evidenceKind", "email");
      f.set("evidenceDescription", "Email from arjun@example.test on 20 Nov 2026");
      f.set("requestKey", randomUUID());
      if (file) f.set("file", blob(file, "application/pdf"), "email.pdf");
      return f;
    };
    assert.equal((await h.request("POST", "/v1/admin/testimonials", { token: admin.token, form: form() })).status, 422);
    const r = await h.request("POST", "/v1/admin/testimonials", { token: admin.token, form: form(PDF) });
    assert.equal(r.status, 201, r.text);
    const t = r.body.data as T;
    assert.equal(t.state, "consent_required");
    assert.equal(t.source, "admin_recorded");
    assert.equal(t.consent.status, "missing");
    assert.match(t.evidence[0].fileUrl ?? "", /beevo-evidence\/evidence\//);
    const ap = await h.request("POST", `/v1/admin/testimonials/${t.id}/transitions`, { token: admin.token, body: { action: "approve", note: "Looks right to me.", version: t.version, requestKey: randomUUID() } });
    assert.equal(ap.status, 409);

    // Customer-only consent: an admin token and another customer both fail.
    const other = await h.createUser();
    const give = { action: "give", requestKey: randomUUID(), consentVersion: "testimonial-consent-v1", materialConnection: { received: false, details: null } };
    assert.equal((await h.request("POST", `/v1/testimonials/${t.id}/consent`, { token: other.token, body: give })).status, 404);
    assert.equal((await h.request("POST", `/v1/testimonials/${t.id}/consent`, { token: admin.token, body: give })).status, 404);
    const ok = await h.request("POST", `/v1/testimonials/${t.id}/consent`, { token: u.token, body: give });
    assert.equal(ok.status, 200, ok.text);
    assert.equal((ok.body.data as T).state, "pending_review");
    assert.equal((ok.body.data as T).consent.coversCurrentContent, true);

    const cur = (await h.request("GET", `/v1/admin/testimonials/${t.id}`, { token: admin.token })).body.data as T;
    const ev = new FormData();
    ev.set("kind", "note");
    ev.set("description", "Customer confirmed by phone on 21 Nov");
    ev.set("version", String(cur.version));
    ev.set("requestKey", randomUUID());
    const e = await h.request("POST", `/v1/admin/testimonials/${t.id}/evidence`, { token: admin.token, form: ev });
    assert.equal(e.status, 200, e.text);
    assert.equal((e.body.data as T).evidence.length, 2);
    assert.equal((e.body.data as T).version, cur.version + 1);
    const list = await h.request("GET", "/v1/admin/testimonials?state=pending_review&q=arjun", { token: admin.token });
    assert.equal((list.body.data as { total: number }).total, 1);
  });

  it("customer operations need a reason, confirm the target, apply once per requestKey, and are audited", async () => {
    const u = await h.createUser({ email: "ops@example.test" });
    await giveSubscription(h, u.id, "growth");
    const acc = await connectInstagram(h, u.token, { accountId: "17841400000007001" });
    const pa = await publishAutomation(h, u.token, acc, { keywords: ["guide"] });
    assert.equal(pa.status, 200, pa.text);
    const autoId = (pa.body.data as { automation: { id: string } }).automation.id;
    const op = (operation: Record<string, unknown>, reason = "Customer asked by email (ticket BV-S-1234).", requestKey = randomUUID()) =>
      h.request("POST", `/v1/admin/customers/${u.id}/operations`, { token: admin.token, body: { operation, reason, requestKey } });

    assert.equal((await op({ type: "suspend", confirmEmail: "ops@example.test" }, "short")).status, 422);
    assert.equal((await op({ type: "suspend", confirmEmail: "wrong@example.test" })).status, 422);
    assert.equal((await op({ type: "suspend" })).status, 422);
    const key = randomUUID();
    const s = await op({ type: "suspend", confirmEmail: "OPS@example.test" }, "Chargeback investigation in progress.", key);
    assert.equal(s.status, 200, s.text);
    const res = s.body.data as { status: string; auditId: string; correlationId: string };
    assert.equal(res.status, "completed");
    const replay = await op({ type: "suspend", confirmEmail: "ops@example.test" }, "Chargeback investigation in progress.", key);
    assert.equal((replay.body.data as { auditId: string }).auditId, res.auditId);
    assert.equal((await h.request("GET", "/v1/automations", { token: u.token })).status, 403);
    const audit = (await h.sql.query(`select action, reason, result from app.audit_logs where id = $1`, [res.auditId])).rows[0];
    assert.deepEqual(audit, { action: "customer.suspend", reason: "Chargeback investigation in progress.", result: "success" });
    assert.equal((await op({ type: "reactivate" })).status, 200);

    const p = await op({ type: "pause_automation", automationId: autoId });
    assert.equal(p.status, 200, p.text);
    assert.equal((await h.sql.query(`select status, paused_reason from app.automations where id = $1`, [autoId])).rows[0].paused_reason, "admin");
    assert.equal((await op({ type: "pause_automation", automationId: autoId })).status, 409);
    assert.equal((await op({ type: "disconnect_instagram", accountId: acc, confirmUsername: "someone_else" })).status, 422);
    const d = await op({ type: "disconnect_instagram", accountId: acc, confirmUsername: `@${IG.username}` });
    assert.equal(d.status, 200, d.text);
    assert.equal((await h.sql.query(`select connection_status, token_ciphertext from app.instagram_accounts where id = $1`, [acc])).rows[0].token_ciphertext, null);
    const nosub = await h.createUser();
    assert.equal((await h.request("POST", `/v1/admin/customers/${nosub.id}/operations`, { token: admin.token, body: { operation: { type: "sync_subscription" }, reason: "Checking billing state after a ticket.", requestKey: randomUUID() } })).status, 409);
    const fails = await h.sql.query(`select count(*)::int as n from app.audit_logs where subject_user_id = $1 and result = 'failure'`, [u.id]);
    assert.ok(fails.rows[0].n >= 2);
    // Staff accounts are not operable from the customer console.
    assert.equal((await h.request("POST", `/v1/admin/customers/${admin.id}/operations`, { token: admin.token, body: { operation: { type: "reactivate" }, reason: "Trying to change a staff account.", requestKey: randomUUID() } })).status, 403);
  });

  it("customer list, detail (audited view), billing lists, logs, integrations and audit search", async () => {
    const u = await h.createUser({ email: "listme@example.test", name: "List Me" });
    await giveSubscription(h, u.id, "pro");
    const list = await h.request("GET", "/v1/admin/customers?plan=pro&q=listme", { token: admin.token });
    assert.equal(list.status, 200, list.text);
    const page = list.body.data as { items: { id: string; plan: string; accounts: { limit: number } }[]; total: number };
    assert.equal(page.total, 1);
    assert.equal(page.items[0].plan, "pro");
    assert.equal(page.items[0].accounts.limit, 5);
    const all = await h.request("GET", "/v1/admin/customers?pageSize=100", { token: admin.token });
    assert.equal((all.body.data as { items: { id: string }[] }).items.some((c) => c.id === admin.id), false);
    assert.equal((await h.request("GET", "/v1/admin/customers?plan=enterprise", { token: admin.token })).status, 422);

    const det = await h.request("GET", `/v1/admin/customers/${u.id}`, { token: admin.token });
    assert.equal(det.status, 200, det.text);
    const dd = det.body.data as { subscription: { plan: string; providerRef: { display: string; url: null } }; usage: unknown };
    assert.equal(dd.subscription.plan, "pro");
    assert.doesNotMatch(dd.subscription.providerRef.display, /^sub_[0-9a-f]{12}$/);
    const viewed = await h.sql.query(`select correlation_id from app.audit_logs where action = 'customer.viewed' and subject_user_id = $1`, [u.id]);
    assert.equal(viewed.rows.length, 1);
    assert.equal((await h.request("GET", `/v1/admin/customers/${randomUUID()}`, { token: admin.token })).status, 404);

    const subs = await h.request("GET", `/v1/admin/subscriptions?customerId=${u.id}`, { token: admin.token });
    assert.equal((subs.body.data as { total: number }).total, 1);
    const pays = await h.request("GET", "/v1/admin/payments?dispute=open&from=2026-01-01&to=2026-12-31", { token: admin.token });
    assert.equal(pays.status, 200, pays.text);
    const logs = await h.request("GET", "/v1/admin/automation-logs?outcome=not_sent&classification=timeout", { token: admin.token });
    assert.equal(logs.status, 422);
    assert.equal((await h.request("GET", "/v1/admin/automation-logs?outcome=not_sent", { token: admin.token })).status, 200);

    const integ = await h.request("GET", "/v1/admin/integrations", { token: admin.token });
    const checks = (integ.body.data as { checks: { key: string; status: string; canRecheck: boolean }[] }).checks;
    assert.equal(checks.length, 12);
    assert.equal(checks.find((c) => c.key === "reels_proof")?.status, "blocked");
    assert.equal(checks.find((c) => c.key === "dodo_merchant_review")?.status, "pending_approval");
    const db = await h.request("POST", "/v1/admin/integrations/database/check", { token: admin.token, body: { requestKey: randomUUID() } });
    assert.equal(db.status, 200, db.text);
    assert.equal((db.body.data as { status: string; evidence: { kind: string } }).status, "operational");
    assert.equal((db.body.data as { evidence: { kind: string } }).evidence.kind, "health_check");
    assert.equal((await h.request("POST", "/v1/admin/integrations/reels_proof/check", { token: admin.token, body: { requestKey: randomUUID() } })).status, 409);
    assert.equal((await h.request("POST", "/v1/admin/integrations/nope/check", { token: admin.token, body: { requestKey: randomUUID() } })).status, 404);

    const corr = viewed.rows[0].correlation_id as string;
    const a = await h.request("GET", `/v1/admin/audit-logs?q=${encodeURIComponent(corr)}`, { token: admin.token });
    const items = (a.body.data as { items: { id: string; action: string }[] }).items;
    assert.equal(items[0].action, "customer.viewed");
    const one = await h.request("GET", `/v1/admin/audit-logs/${items[0].id}`, { token: admin.token });
    assert.equal(one.status, 200);
    const ov = await h.request("GET", "/v1/admin/overview", { token: admin.token });
    assert.equal(ov.status, 200, ov.text);
    assert.ok((ov.body.data as { customers: { total: number } }).customers.total >= 1);
  });
});
