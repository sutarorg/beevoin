import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { connectInstagram, giveSubscription, IG, scriptMeta } from "../support/fixtures.js";
import { startHarness, type Harness } from "../support/harness.js";

describe("Instagram Login OAuth + accounts", () => {
  let h: Harness;
  before(async () => (h = await startHarness()));
  after(async () => h.close());
  beforeEach(() => h.stub.reset());

  async function startState(token: string) {
    const r = await h.request("POST", "/v1/instagram/oauth/start", { token, body: { returnTo: "/dashboard/automations/create" } });
    assert.equal(r.status, 200, r.text);
    const url = new URL((r.body.data as { authorizationUrl: string }).authorizationUrl);
    assert.equal(url.origin + url.pathname, "https://www.instagram.com/oauth/authorize");
    assert.equal(url.searchParams.get("scope"), "instagram_business_basic,instagram_business_manage_comments,instagram_business_manage_messages");
    return url.searchParams.get("state")!;
  }

  it("requires an active plan to connect", async () => {
    const u = await h.createUser();
    const r = await h.request("POST", "/v1/instagram/oauth/start", { token: u.token, body: {} });
    assert.equal(r.status, 402);
    assert.equal(r.body.code, "plan_required");
  });

  it("connects, encrypts the token at rest and never returns it", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    const id = await connectInstagram(h, u.token);
    const row = (await h.sql.query(`select token_ciphertext, webhook_subscribed, granted_scopes from app.instagram_accounts where id = $1`, [id])).rows[0];
    assert.ok(row.token_ciphertext && !String(row.token_ciphertext).includes("IGQ"), "token must be encrypted");
    assert.equal(row.webhook_subscribed, true);
    const list = await h.request("GET", "/v1/instagram/accounts", { token: u.token });
    assert.equal(list.status, 200);
    assert.ok(!list.text.includes("IGQ") && !list.text.includes("token_ciphertext"));
    const acc = (list.body.data as { username: string; eligible: boolean; capabilities: { reels: boolean } }[])[0];
    assert.equal(acc.username, IG.username);
    assert.equal(acc.eligible, true);
    assert.equal(acc.capabilities.reels, false, "Reels stay disabled without a recorded proof");
    assert.ok(!h.logs.some((l) => l.includes("IGQ")), "tokens must never be logged");
  });

  it("rejects state replay, another user's state, and expired state", async () => {
    const a = await h.createUser();
    const b = await h.createUser();
    await giveSubscription(h, a.id, "growth");
    await giveSubscription(h, b.id);
    scriptMeta(h, { accountId: "17841400000000777" });
    const state = await startState(a.token);
    const stolen = await h.request("POST", "/v1/instagram/oauth/callback", { token: b.token, body: { state, code: "x" } });
    assert.equal(stolen.status, 400);
    assert.equal(stolen.body.code, "oauth_state_invalid");
    const ok = await h.request("POST", "/v1/instagram/oauth/callback", { token: a.token, body: { state, code: "x" } });
    assert.equal(ok.status, 200, ok.text);
    const replay = await h.request("POST", "/v1/instagram/oauth/callback", { token: a.token, body: { state, code: "x" } });
    assert.equal(replay.status, 400);
    const s2 = await startState(a.token);
    await h.sql.query(`update app.oauth_states set expires_at = now() - interval '1 minute' where consumed_at is null`);
    const expired = await h.request("POST", "/v1/instagram/oauth/callback", { token: a.token, body: { state: s2, code: "x" } });
    assert.equal(expired.status, 400);
    const denied = await h.sql.query(`select count(*)::int as n from app.audit_logs where action = 'instagram.oauth_state_rejected'`);
    assert.ok(denied.rows[0].n >= 1);
  });

  it("refuses personal accounts and accounts already owned by another customer", async () => {
    const a = await h.createUser();
    await giveSubscription(h, a.id);
    scriptMeta(h, { accountId: "17841400000000888", accountType: "PERSONAL" });
    const st = await startState(a.token);
    const r = await h.request("POST", "/v1/instagram/oauth/callback", { token: a.token, body: { state: st, code: "x" } });
    assert.equal(r.status, 422);
    assert.equal(r.body.fieldErrors?.account, "not_professional_account");

    h.stub.reset();
    const b = await h.createUser();
    await giveSubscription(h, b.id);
    await connectInstagram(h, b.token, { accountId: "17841400000000999" });
    const c = await h.createUser();
    await giveSubscription(h, c.id);
    await assert.rejects(connectInstagram(h, c.token, { accountId: "17841400000000999" }), /409/);
  });

  it("enforces the plan's account allowance (Starter = 1)", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id, "starter");
    await connectInstagram(h, u.token, { accountId: "17841400000001001" });
    const r = await h.request("POST", "/v1/instagram/oauth/start", { token: u.token, body: {} });
    assert.equal(r.status, 403);
    assert.equal(r.body.code, "entitlement_exceeded");
  });

  it("lists media with server-side eligibility (Reels unsupported, Stories excluded)", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    const id = await connectInstagram(h, u.token, { accountId: "17841400000001101" });
    const r = await h.request("GET", `/v1/instagram/accounts/${id}/media`, { token: u.token });
    assert.equal(r.status, 200, r.text);
    const items = (r.body.data as { items: { id: string; type: string; eligible: boolean; ineligibleReason: string | null }[] }).items;
    assert.equal(items.length, 2);
    assert.deepEqual(items.find((i) => i.id === IG.postId), { ...items.find((i) => i.id === IG.postId)!, type: "image", eligible: true, ineligibleReason: null });
    assert.equal(items.find((i) => i.id === IG.reelId)!.ineligibleReason, "reels_not_supported");
  });

  it("disconnect deletes the token and pauses that account's automations", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    const id = await connectInstagram(h, u.token, { accountId: "17841400000001201" });
    await h.sql.query(`insert into app.automations (id, user_id, account_id, ig_media_id, media_type, name, status, trigger_type, reply_text) values (gen_random_uuid(), $1, $2, $3, 'image', 'A', 'active', 'any_comment', 'hi')`, [u.id, id, IG.postId]);
    const r = await h.request("DELETE", `/v1/instagram/accounts/${id}`, { token: u.token });
    assert.equal(r.status, 200, r.text);
    assert.equal((r.body.data as { affectedAutomations: unknown[] }).affectedAutomations.length, 1);
    const row = (await h.sql.query(`select token_ciphertext, connection_status from app.instagram_accounts where id = $1`, [id])).rows[0];
    assert.equal(row.token_ciphertext, null);
    assert.equal(row.connection_status, "disconnected");
  });
});
