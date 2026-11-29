/**
 * Instagram API with Unified Login — the only setup Meta offers to apps created since late October 2026.
 * Provider responses follow Meta's "Get started with the Instagram API with Unified Login" (updated 27 Oct 2026):
 * facebook.com/dialog/oauth with config_id → graph.facebook.com/oauth/access_token (Meta app ID + secret) →
 * /me?fields=client_business_id → /me/assigned_instagram_accounts → graph.facebook.com/{ig-id}/…
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { loadConfig } from "../../src/common/config.js";
import { pickSharedAccount } from "../../src/modules/instagram/instagram.service.js";
import { classifyMetaError } from "../../src/modules/instagram/meta-client.js";
import { commentPayload, giveSubscription, IG, postWebhook, publishAutomation, scriptSend, sentOk } from "../support/fixtures.js";
import { json, startHarness, testEnv, type Harness } from "../support/harness.js";

const CONFIG_ID = "987654321012345";
const UNIFIED = { META_LOGIN_MODE: "unified", META_LOGIN_CONFIG_ID: CONFIG_ID };
const SCOPES = ["instagram_basic", "instagram_manage_comments", "instagram_manage_messages"];
const BUSINESS = "5550000000000001";
const SYSTEM_USER = "1220000000000001";

interface Shared { id: string; username: string }
interface Script { shared?: Shared[]; scopes?: string[]; expiresAt?: number; appId?: string; isValid?: boolean; exchangeError?: boolean }

/** Installs Unified Login endpoints on graph.facebook.com for one login. */
function scriptUnified(h: Harness, s: Script = {}) {
  const shared = s.shared ?? [{ id: IG.accountId, username: IG.username }];
  const token = `EAAunified${shared.map((a) => a.id).join("_")}xxxxxxxxxxxxxxxx`;
  h.stub
    .on("GET", /graph\.facebook\.com\/v27\.0\/oauth\/access_token\?/, () =>
      s.exchangeError ? json(400, { error: { message: "Invalid verification code format.", type: "OAuthException", code: 100, error_subcode: 36007 } }) : json(200, { access_token: token, token_type: "bearer" }),
    )
    .on("GET", /graph\.facebook\.com\/v27\.0\/debug_token\?/, () =>
      json(200, { data: { app_id: s.appId ?? "1234567890", type: "SYSTEM_USER", is_valid: s.isValid ?? true, expires_at: s.expiresAt ?? 0, scopes: s.scopes ?? [...SCOPES, "business_management"], user_id: SYSTEM_USER } }),
    )
    .on("GET", /graph\.facebook\.com\/v27\.0\/me\?fields=id,client_business_id/, () => json(200, { id: SYSTEM_USER, client_business_id: BUSINESS }))
    .on("GET", /graph\.facebook\.com\/v27\.0\/me\/assigned_instagram_accounts\?/, () => json(200, { data: shared, paging: { cursors: { before: "b", after: "a" } } }))
    .on("GET", /graph\.facebook\.com\/v27\.0\/\d+\?fields=id,username,name,profile_picture_url/, (c) => {
      const id = /v27\.0\/(\d+)\?/.exec(c.url)![1];
      const acc = shared.find((a) => a.id === id);
      return acc ? json(200, { id, username: acc.username, name: `Name ${acc.username}`, profile_picture_url: "https://scontent.xx.fbcdn.net/p.jpg" }) : json(400, { error: { message: "Unsupported get request.", type: "GraphMethodException", code: 100, error_subcode: 33 } });
    })
    .on("POST", /graph\.facebook\.com\/v27\.0\/\d+\/subscribed_apps\?subscribed_fields=comments/, () => json(200, { success: true }))
    .on("DELETE", /graph\.facebook\.com\/v27\.0\/\d+\/subscribed_apps$/, () => json(200, { success: true }))
    .on("GET", new RegExp(`graph\\.facebook\\.com/v27\\.0/${IG.postId}\\?fields=id,caption`), () =>
      json(200, { id: IG.postId, caption: "Comment GUIDE", media_type: "IMAGE", media_product_type: "FEED", media_url: "https://scontent.xx.fbcdn.net/m1.jpg", permalink: "https://www.instagram.com/p/AAA/", timestamp: "2026-11-20T10:00:00+0000", is_comment_enabled: true }),
    )
    .on("GET", /graph\.facebook\.com\/v27\.0\/\d+\/media\?/, () =>
      json(200, { data: [{ id: IG.postId, caption: "Comment GUIDE", media_type: "IMAGE", media_product_type: "FEED", media_url: "https://scontent.xx.fbcdn.net/m1.jpg", permalink: "https://www.instagram.com/p/AAA/", timestamp: "2026-11-20T10:00:00+0000", is_comment_enabled: true }], paging: { cursors: { before: "b", after: "a" } } }),
    );
  return token;
}

describe("Unified Login (new Meta apps)", () => {
  let h: Harness;
  before(async () => (h = await startHarness({ env: UNIFIED })));
  after(async () => h.close());
  beforeEach(() => h.stub.reset());

  async function start(token: string, body: Record<string, unknown> = { returnTo: "/dashboard/instagram" }) {
    const r = await h.request("POST", "/v1/instagram/oauth/start", { token, body });
    assert.equal(r.status, 200, r.text);
    return new URL((r.body.data as { authorizationUrl: string }).authorizationUrl);
  }
  async function callback(token: string, state: string, code = "AQDunifiedcode#_") {
    return h.request("POST", "/v1/instagram/oauth/callback", { token, body: { state, code } });
  }

  it("builds the Facebook Login for Business URL with config_id and no scope parameter", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    const url = await start(u.token);
    assert.equal(url.origin + url.pathname, "https://www.facebook.com/dialog/oauth");
    assert.equal(url.searchParams.get("client_id"), "1234567890");
    assert.equal(url.searchParams.get("config_id"), CONFIG_ID);
    assert.equal(url.searchParams.get("redirect_uri"), "http://localhost:3000/dashboard/instagram/callback");
    assert.equal(url.searchParams.get("response_type"), "code");
    assert.equal(url.searchParams.get("scope"), null, "permissions come from the configuration, not the URL");
    assert.match(url.searchParams.get("state") ?? "", /^[A-Za-z0-9_-]{20,200}$/);
  });

  it("connects: exchanges the code with the Meta app secret, stores the business ID, subscribes on graph.facebook.com", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    scriptUnified(h);
    const url = await start(u.token);
    const r = await callback(u.token, url.searchParams.get("state")!);
    assert.equal(r.status, 200, r.text);
    const id = (r.body.data as { accountId: string }).accountId;

    const exchange = h.stub.callsTo(/oauth\/access_token/)[0];
    const ex = new URL(exchange.url);
    assert.equal(ex.searchParams.get("client_id"), "1234567890");
    assert.equal(ex.searchParams.get("client_secret"), "test-app-secret-not-real");
    assert.equal(ex.searchParams.get("code"), "AQDunifiedcode", "Meta's #_ suffix is stripped");
    assert.equal(h.stub.callsTo(/graph\.instagram\.com|api\.instagram\.com/).length, 0, "no Instagram Login hosts in unified mode");
    assert.equal(h.stub.callsTo(/subscribed_apps\?subscribed_fields=comments/)[0].url.startsWith(`https://graph.facebook.com/v27.0/${IG.accountId}/`), true);

    const row = (await h.sql.query(`select ig_account_id, ig_app_scoped_id, meta_client_business_id, account_type, permission_status, connection_status, token_expires_at, webhook_subscribed, token_ciphertext from app.instagram_accounts where id = $1`, [id])).rows[0];
    assert.equal(row.ig_account_id, IG.accountId);
    assert.equal(row.ig_app_scoped_id, SYSTEM_USER);
    assert.equal(row.meta_client_business_id, BUSINESS);
    assert.equal(row.account_type, "professional");
    assert.equal(row.permission_status, "granted");
    assert.equal(row.connection_status, "connected");
    assert.equal(row.token_expires_at, null, "expires_at 0 = never expires");
    assert.equal(row.webhook_subscribed, true);
    assert.ok(row.token_ciphertext && !String(row.token_ciphertext).includes("EAA"), "token encrypted at rest");

    const list = await h.request("GET", "/v1/instagram/accounts", { token: u.token });
    const acc = (list.body.data as { id: string; eligible: boolean; accountType: string }[]).find((a) => a.id === id)!;
    assert.equal(acc.eligible, true, "professional accounts are eligible");
    assert.equal(acc.accountType, "professional");
    assert.ok(!list.text.includes("EAA") && !h.logs.some((l) => l.includes("EAAunified")), "token never returned or logged");
    const audit = (await h.sql.query(`select metadata from app.audit_logs where action = 'instagram.connected' and subject_user_id = $1`, [u.id])).rows[0];
    assert.equal(audit.metadata.loginMode, "unified");
  });

  it("lists media through graph.facebook.com with the Instagram account ID", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    scriptUnified(h, { shared: [{ id: "17841400000002001", username: "media_one" }] });
    const st = (await start(u.token)).searchParams.get("state")!;
    const id = ((await callback(u.token, st)).body.data as { accountId: string }).accountId;
    const r = await h.request("GET", `/v1/instagram/accounts/${id}/media`, { token: u.token });
    assert.equal(r.status, 200, r.text);
    assert.equal((r.body.data as { items: { id: string; eligible: boolean }[] }).items[0].eligible, true);
    assert.ok(h.stub.callsTo(/\/media\?/).every((c) => c.url.startsWith("https://graph.facebook.com/v27.0/17841400000002001/media")));
  });

  it("end to end: a matching comment gets exactly one private reply via graph.facebook.com/{ig-id}/messages", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    const igId = "17841400000002501";
    scriptUnified(h, { shared: [{ id: igId, username: "sender" }] });
    const id = ((await callback(u.token, (await start(u.token)).searchParams.get("state")!)).body.data as { accountId: string }).accountId;
    const pub = await publishAutomation(h, u.token, id, { keywords: ["guide"] });
    assert.equal(pub.status, 200, pub.text);
    scriptSend(h, sentOk);
    const commentId = "18100000000002501";
    const r = await postWebhook(h, commentPayload([{ commentId, text: "guide please", accountId: igId }]));
    assert.equal(r.status, 200, r.text);
    const sends = h.stub.callsTo(/\/messages$/);
    assert.equal(sends.length, 1);
    assert.equal(sends[0].url, `https://graph.facebook.com/v27.0/${igId}/messages`);
    assert.match(sends[0].headers.authorization ?? "", /^Bearer EAAunified/);
    assert.deepEqual(JSON.parse(sends[0].body).recipient, { comment_id: commentId });
    const ev = (await h.sql.query(`select state from app.comment_events where comment_id = $1`, [commentId])).rows[0];
    assert.equal(ev.state, "SENT");

    // Same comment delivered again with the comment ID under `comment_id`: still exactly one reply.
    const variant = JSON.stringify({ object: "instagram", entry: [{ id: igId, time: Math.floor(Date.now() / 1000), changes: [{ field: "comments", value: { comment_id: commentId, text: "guide please", from: { id: "fan1", username: "fan1" }, media: { id: IG.postId, media_product_type: "FEED" } } }] }] });
    const again = await postWebhook(h, variant);
    assert.equal(again.status, 200, again.text);
    assert.equal(h.stub.callsTo(/\/messages$/).length, 1, "duplicate delivery never sends a second reply");
  });

  it("refuses a login that shares no Instagram account, with a reason the UI explains", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    scriptUnified(h, { shared: [] });
    const st = (await start(u.token)).searchParams.get("state")!;
    const r = await callback(u.token, st);
    assert.equal(r.status, 422, r.text);
    assert.equal(r.body.fieldErrors?.account, "no_instagram_account");
    const n = (await h.sql.query(`select count(*)::int n from app.instagram_accounts where user_id = $1`, [u.id])).rows[0].n;
    assert.equal(n, 0);
  });

  it("marks permissions missing when the configuration lacks instagram_manage_messages", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    scriptUnified(h, { shared: [{ id: "17841400000002101", username: "no_msgs" }], scopes: ["instagram_basic", "instagram_manage_comments"] });
    const st = (await start(u.token)).searchParams.get("state")!;
    const r = await callback(u.token, st);
    assert.equal(r.status, 200, r.text);
    const row = (await h.sql.query(`select permission_status, connection_status, missing_permissions from app.instagram_accounts where ig_account_id = '17841400000002101'`)).rows[0];
    assert.equal(row.permission_status, "missing");
    assert.equal(row.connection_status, "needs_reconnect");
    assert.deepEqual(row.missing_permissions, ["instagram_manage_messages"]);
  });

  it("rejects a token issued for another app and a failed code exchange without storing anything", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    scriptUnified(h, { appId: "999" });
    let st = (await start(u.token)).searchParams.get("state")!;
    let r = await callback(u.token, st);
    assert.equal(r.status, 502, r.text);
    assert.equal(r.body.code, "oauth_failed");
    h.stub.reset();
    scriptUnified(h, { exchangeError: true });
    st = (await start(u.token)).searchParams.get("state")!;
    r = await callback(u.token, st);
    assert.equal(r.status, 502);
    const n = (await h.sql.query(`select count(*)::int n from app.instagram_accounts where user_id = $1`, [u.id])).rows[0].n;
    assert.equal(n, 0);
  });

  it("stores a configuration expiry and marks the account needs_reconnect once it passes (no ig_refresh_token)", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    const exp = Math.floor(Date.now() / 1000) + 60 * 86_400;
    scriptUnified(h, { shared: [{ id: "17841400000002201", username: "expiring" }], expiresAt: exp });
    const st = (await start(u.token)).searchParams.get("state")!;
    const id = ((await callback(u.token, st)).body.data as { accountId: string }).accountId;
    const row = (await h.sql.query(`select token_expires_at from app.instagram_accounts where id = $1`, [id])).rows[0];
    assert.equal(Math.round(new Date(row.token_expires_at).getTime() / 1000), exp);
    // Old enough and close to expiry: Instagram Login would refresh here; Unified Login must not.
    await h.sql.query(`update app.instagram_accounts set token_refreshed_at = now() - interval '30 days', token_expires_at = now() + interval '2 days' where id = $1`, [id]);
    const media = await h.request("POST", `/v1/instagram/accounts/${id}/media/refresh`, { token: u.token });
    assert.equal(media.status, 200, media.text);
    assert.equal(h.stub.callsTo(/refresh_access_token/).length, 0);
    await h.sql.query(`update app.instagram_accounts set token_expires_at = now() - interval '1 minute' where id = $1`, [id]);
    const after = await h.request("POST", `/v1/instagram/accounts/${id}/media/refresh`, { token: u.token });
    assert.equal(after.status, 409);
    const st2 = (await h.sql.query(`select connection_status from app.instagram_accounts where id = $1`, [id])).rows[0];
    assert.equal(st2.connection_status, "needs_reconnect");
  });

  it("reconnect picks the original account among several shared ones and refuses a login without it", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id, "growth");
    scriptUnified(h, { shared: [{ id: "17841400000002301", username: "first" }] });
    const id = ((await callback(u.token, (await start(u.token)).searchParams.get("state")!)).body.data as { accountId: string }).accountId;

    h.stub.reset();
    scriptUnified(h, { shared: [{ id: "17841400000002399", username: "other" }, { id: "17841400000002301", username: "first_renamed" }] });
    const ok = await callback(u.token, (await start(u.token, { reconnectAccountId: id })).searchParams.get("state")!);
    assert.equal(ok.status, 200, ok.text);
    assert.equal((ok.body.data as { accountId: string }).accountId, id);
    const row = (await h.sql.query(`select username from app.instagram_accounts where id = $1`, [id])).rows[0];
    assert.equal(row.username, "first_renamed");

    h.stub.reset();
    scriptUnified(h, { shared: [{ id: "17841400000002399", username: "other" }] });
    const bad = await callback(u.token, (await start(u.token, { reconnectAccountId: id })).searchParams.get("state")!);
    assert.equal(bad.status, 422);
    assert.equal(bad.body.fieldErrors?.account, "account_mismatch");
  });

  it("a new login with several shared accounts connects the first one not yet connected", () => {
    const shared = [{ igAccountId: "1" }, { igAccountId: "2" }, { igAccountId: "3" }];
    assert.equal(pickSharedAccount(shared, null, new Set())?.igAccountId, "1");
    assert.equal(pickSharedAccount(shared, null, new Set(["1"]))?.igAccountId, "2");
    assert.equal(pickSharedAccount(shared, null, new Set(["1", "2", "3"]))?.igAccountId, "1", "re-login refreshes the first");
    assert.equal(pickSharedAccount(shared, "3", new Set(["1"]))?.igAccountId, "3");
    assert.equal(pickSharedAccount(shared, "9", new Set()), null);
    assert.equal(pickSharedAccount([], null, new Set()), null);
  });

  it("deauthorize matches the stored business integration user and pauses the account", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    scriptUnified(h, { shared: [{ id: "17841400000002401", username: "deauth" }] });
    const id = ((await callback(u.token, (await start(u.token)).searchParams.get("state")!)).body.data as { accountId: string }).accountId;
    const { createHmac } = await import("node:crypto");
    const payload = Buffer.from(JSON.stringify({ algorithm: "HMAC-SHA256", user_id: SYSTEM_USER, issued_at: Math.floor(Date.now() / 1000) })).toString("base64url");
    const sig = createHmac("sha256", "test-app-secret-not-real").update(payload).digest("base64url");
    const r = await h.request("POST", "/v1/webhooks/meta/deauthorize", { rawBody: `signed_request=${sig}.${payload}`, headers: { "content-type": "application/x-www-form-urlencoded" } });
    assert.equal(r.status, 200, r.text);
    const row = (await h.sql.query(`select connection_status, token_ciphertext from app.instagram_accounts where id = $1`, [id])).rows[0];
    assert.equal(row.connection_status, "disconnected");
    assert.equal(row.token_ciphertext, null);
  });
});

describe("Unified Login configuration", () => {
  const base = (extra: Record<string, string>) => testEnv("unused", extra);

  it("defaults to Unified Login with facebook.com hosts and requires META_LOGIN_CONFIG_ID", () => {
    const env = base({});
    delete (env as Record<string, string | undefined>).META_LOGIN_MODE;
    assert.throws(() => loadConfig(env), /META_LOGIN_CONFIG_ID is required/);
    const c = loadConfig({ ...env, META_LOGIN_CONFIG_ID: CONFIG_ID });
    assert.equal(c.meta?.loginMode, "unified");
    assert.equal(c.meta?.configId, CONFIG_ID);
    assert.equal(c.providers.metaAuthorize, "https://www.facebook.com");
    assert.equal(c.providers.metaGraph, "https://graph.facebook.com");
  });

  it("keeps Instagram Login hosts for older apps and validates the mode and config ID", () => {
    const c = loadConfig(base({ META_LOGIN_MODE: "instagram" }));
    assert.equal(c.meta?.loginMode, "instagram");
    assert.equal(c.meta?.configId, null);
    assert.equal(c.providers.metaGraph, "https://graph.instagram.com");
    assert.throws(() => loadConfig(base({ META_LOGIN_MODE: "facebook" })), /META_LOGIN_MODE must be unified or instagram/);
    assert.throws(() => loadConfig(base({ META_LOGIN_MODE: "unified", META_LOGIN_CONFIG_ID: "abc" })), /numeric configuration ID/);
  });

  it("Graph error codes classify the same on graph.facebook.com", () => {
    assert.equal(classifyMetaError({ httpStatus: 400, code: 190, subcode: 460, type: "OAuthException", message: null, fbtraceId: null }), "token_expired");
    assert.equal(classifyMetaError({ httpStatus: 400, code: 10, subcode: 2534022, type: null, message: null, fbtraceId: null }), "window_expired");
  });
});
