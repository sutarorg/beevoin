import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { connectInstagram, giveSubscription, publishAutomation } from "../support/fixtures.js";
import { startHarness, type Harness } from "../support/harness.js";

describe("me, usage and overview", () => {
  let h: Harness;
  before(async () => (h = await startHarness()));
  after(async () => h.close());

  it("returns the caller's profile, no subscription and null usage for a new account", async () => {
    const u = await h.createUser({ name: "Asha Rao" });
    const r = await h.request("GET", "/v1/me", { token: u.token });
    assert.equal(r.status, 200, r.text);
    const d = r.body.data as { profile: { id: string; email: string; name: string; emailVerified: boolean }; subscription: null; usage: null; accountHealth: { connected: number } };
    assert.equal(d.profile.id, u.id);
    assert.equal(d.profile.email, u.email);
    assert.equal(d.profile.name, "Asha Rao");
    assert.equal(d.subscription, null);
    assert.equal(d.usage, null);
    assert.equal(d.accountHealth.connected, 0);
    const ov = await h.request("GET", "/v1/dashboard/overview", { token: u.token });
    assert.ok((ov.body.data as { alerts: { kind: string }[] }).alerts.some((a) => a.kind === "subscription_inactive"));
  });

  it("updates the name (trimmed, validated, audited) and never another user's", async () => {
    const u = await h.createUser();
    const r = await h.request("PATCH", "/v1/me", { token: u.token, body: { name: "  Meera   Iyer " } });
    assert.equal(r.status, 200, r.text);
    assert.equal((r.body.data as { name: string }).name, "Meera Iyer");
    assert.equal((await h.request("PATCH", "/v1/me", { token: u.token, body: { name: "   " } })).status, 422);
    assert.equal((await h.request("PATCH", "/v1/me", { token: u.token, body: { name: "x", email: "evil@example.test" } })).status, 422, "unknown fields are rejected");
    const audit = (await h.sql.query(`select count(*)::int as c from app.audit_logs where action = 'profile.updated' and subject_user_id = $1`, [u.id])).rows[0].c;
    assert.equal(audit, 1);
  });

  it("overview counts automations and accounts for a subscribed customer", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id, "starter");
    const acc = await connectInstagram(h, u.token, { accountId: "17841400000008001" });
    await publishAutomation(h, u.token, acc, { keywords: ["one"] });
    await publishAutomation(h, u.token, acc, { keywords: ["two"], publish: false });
    const r = await h.request("GET", "/v1/dashboard/overview", { token: u.token });
    assert.equal(r.status, 200, r.text);
    const d = r.body.data as { accounts: { total: number; connected: number }; automations: { active: number; draft: number; recent: unknown[] }; usage: { activeAutomations: { used: number; limit: number } } };
    assert.deepEqual(d.accounts, { total: 1, connected: 1, needsAttention: 0 });
    assert.equal(d.automations.active, 1);
    assert.equal(d.automations.draft, 1);
    assert.equal(d.automations.recent.length, 2);
    assert.deepEqual(d.usage.activeAutomations, { used: 1, limit: 5 });
  });

  it("requires authentication", async () => {
    for (const p of ["/v1/me", "/v1/usage", "/v1/dashboard/overview", "/v1/billing/subscription", "/v1/billing/payments"]) assert.equal((await h.request("GET", p)).status, 401, p);
  });
});
