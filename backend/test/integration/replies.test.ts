import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { commentPayload, connectInstagram, giveSubscription, IG, postWebhook, publishAutomation, scriptSend, sentOk } from "../support/fixtures.js";
import { json, startHarness, type Harness } from "../support/harness.js";

describe("Meta webhook → private reply pipeline", () => {
  let h: Harness;
  let user: { id: string; token: string };
  let accountId: string;
  let automationId: string;
  let n = 0;
  const cid = () => `1790000000${String(++n).padStart(7, "0")}`;
  const usage = async () => (await h.sql.query(`select reserved, confirmed, reply_limit from app.usage_periods where user_id = $1`, [user.id])).rows[0] as { reserved: number; confirmed: number; reply_limit: number };
  const event = async (commentId: string) => (await h.sql.query(`select state, reason from app.comment_events where comment_id = $1`, [commentId])).rows[0] as { state: string; reason: string | null } | undefined;
  const sends = () => h.stub.callsTo(/\/messages$/).length;

  before(async () => {
    h = await startHarness();
    const u = await h.createUser();
    user = u;
    await giveSubscription(h, u.id, "starter");
    accountId = await connectInstagram(h, u.token);
    const r = await publishAutomation(h, u.token, accountId, { keywords: ["guide", "free pdf"] });
    assert.equal(r.status, 200, r.text);
    automationId = ((r.body.data as { automation: { id: string } }).automation).id;
  });
  after(async () => h.close());
  beforeEach(() => {
    h.stub.calls = [];
  });

  it("answers the GET verification challenge only with the right verify token", async () => {
    const ok = await h.request("GET", `/v1/webhooks/meta?hub.mode=subscribe&hub.verify_token=${h.config.meta!.verifyToken}&hub.challenge=1158201444`);
    assert.equal(ok.status, 200);
    assert.equal(ok.text, "1158201444");
    const bad = await h.request("GET", "/v1/webhooks/meta?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1");
    assert.equal(bad.status, 403);
  });

  it("rejects an invalid signature and stores nothing", async () => {
    const id = cid();
    const body = commentPayload([{ commentId: id, text: "guide" }]);
    const r = await postWebhook(h, body, "sha256=" + "0".repeat(64));
    assert.equal(r.status, 401);
    assert.equal(await event(id), undefined);
    const tampered = await postWebhook(h, body.replace("guide", "GUIDE"), (await import("../support/fixtures.js")).metaSignature(h, body));
    assert.equal(tampered.status, 401);
  });

  it("sends exactly one private reply for a matching comment and counts confirmed usage", async () => {
    scriptSend(h, sentOk);
    const id = cid();
    const before = (await usage()).confirmed;
    const r = await postWebhook(h, commentPayload([{ commentId: id, text: "Can I get the ＧＵＩＤＥ please?" }]));
    assert.equal(r.status, 200);
    assert.deepEqual(await event(id), { state: "SENT", reason: null });
    assert.equal(sends(), 1);
    const body = JSON.parse(h.stub.callsTo(/\/messages$/)[0].body) as { recipient: { comment_id: string }; message: { text: string } };
    assert.equal(body.recipient.comment_id, id);
    assert.equal(body.message.text, "Here’s your guide 👇\n\nhttps://example.com/guide");
    assert.equal((await usage()).confirmed, before + 1);
    assert.equal((await usage()).reserved, 0);
  });

  it("de-duplicates Meta retries: the same delivery twice never sends twice", async () => {
    scriptSend(h, sentOk);
    const id = cid();
    const body = commentPayload([{ commentId: id, text: "free PDF" }]);
    const [a, b] = await Promise.all([postWebhook(h, body), postWebhook(h, body)]);
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    await postWebhook(h, body);
    assert.equal(sends(), 1);
    assert.equal((await h.sql.query(`select count(*)::int as c from app.reply_attempts ra join app.comment_events ce on ce.id = ra.comment_event_id where ce.comment_id = $1`, [id])).rows[0].c, 1);
  });

  it("does not reply to non-matching comments, own comments, or whole-word misses", async () => {
    scriptSend(h, sentOk);
    const miss = cid();
    const partial = cid();
    const own = cid();
    await postWebhook(h, commentPayload([{ commentId: miss, text: "nice photo" }, { commentId: partial, text: "guidebook?" }, { commentId: own, text: "guide", fromId: IG.accountId, fromUsername: IG.username }]));
    assert.equal((await event(miss))?.state, "NOT_MATCHED");
    assert.equal((await event(partial))?.state, "NOT_MATCHED");
    assert.deepEqual(await event(own), { state: "IGNORED", reason: "own_comment" });
    assert.equal(sends(), 0);
  });

  it("refuses Reels comments while Reels are unproven", async () => {
    scriptSend(h, sentOk);
    const id = cid();
    await postWebhook(h, commentPayload([{ commentId: id, text: "guide", product: "REELS" }]));
    assert.deepEqual(await event(id), { state: "INELIGIBLE", reason: "reels_not_supported" });
    assert.equal(sends(), 0);
  });

  it("classifies a definite Meta error as FAILED and releases the reservation", async () => {
    scriptSend(h, () => json(400, { error: { message: "outside window", type: "OAuthException", code: 10, error_subcode: 2534022, fbtrace_id: "Ftrace1" } }));
    const id = cid();
    const before = await usage();
    await postWebhook(h, commentPayload([{ commentId: id, text: "guide" }]));
    assert.deepEqual(await event(id), { state: "FAILED", reason: "reply_window_expired" });
    const after = await usage();
    assert.equal(after.confirmed, before.confirmed);
    assert.equal(after.reserved, 0);
  });

  it("marks a timeout AMBIGUOUS, keeps the reservation, and never re-sends it automatically", async () => {
    scriptSend(h, () => new Promise<Response>(() => undefined)); // never answers → client timeout (1.5 s in tests)
    const id = cid();
    const body = commentPayload([{ commentId: id, text: "guide" }]);
    await postWebhook(h, body);
    assert.deepEqual(await event(id), { state: "AMBIGUOUS", reason: "outcome_unknown" });
    assert.equal((await usage()).reserved, 1);
    h.stub.reset();
    scriptSend(h, sentOk);
    await postWebhook(h, body); // Meta redelivery
    const retry = await h.request("POST", `/v1/automations/${automationId}/deliveries/retry`, { token: user.token });
    assert.equal(retry.status, 200, retry.text);
    assert.equal(sends(), 0, "ambiguous sends are never retried");
    // Reconciliation finds the message → SENT, usage confirmed once.
    const ev = (await h.sql.query(`select id from app.comment_events where comment_id = $1`, [id])).rows[0] as { id: string };
    h.stub.on("GET", /\/conversations\?/, () => json(200, { data: [{ messages: { data: [{ id: "m_found", created_time: new Date().toISOString(), from: { id: IG.accountId } }] } }] }));
    const admin = await h.createUser({ admin: true });
    const svc = h.app.get((await import("../../src/modules/private-replies/private-replies.service.js")).PrivateRepliesService);
    const before = await usage();
    const rec = await svc.reconcile(ev.id, { id: admin.id, email: admin.email });
    assert.equal(rec.outcome, "confirmed_sent");
    const after = await usage();
    assert.equal(after.reserved, 0);
    assert.equal(after.confirmed, before.confirmed + 1);
    assert.equal((await event(id))?.state, "SENT");
  });

  it("rate-limited failures can be retried manually (attempt 2), and only once they succeed", async () => {
    scriptSend(h, () => json(400, { error: { message: "Application request limit reached", type: "OAuthException", code: 4, fbtrace_id: "Ftrace2" } }));
    const id = cid();
    await postWebhook(h, commentPayload([{ commentId: id, text: "guide" }]));
    assert.deepEqual(await event(id), { state: "FAILED", reason: "rate_limited" });
    h.stub.reset();
    scriptSend(h, sentOk);
    const r = await h.request("POST", `/v1/automations/${automationId}/deliveries/retry`, { token: user.token });
    assert.equal(r.status, 200, r.text);
    assert.equal((await event(id))?.state, "SENT");
    const again = await h.request("POST", `/v1/automations/${automationId}/deliveries/retry`, { token: user.token });
    assert.equal(again.status, 200);
    assert.equal(sends(), 1, "a sent reply is never sent again");
  });

  it("never exceeds the reply allowance under concurrent webhooks", async () => {
    scriptSend(h, async (c) => {
      await new Promise((r) => setTimeout(r, 30));
      return sentOk(c);
    });
    const u0 = await usage();
    await h.sql.query(`update app.usage_periods set confirmed = reply_limit - 3 where user_id = $1`, [user.id]);
    const ids = Array.from({ length: 12 }, () => cid());
    const results = await Promise.all(ids.map((id) => postWebhook(h, commentPayload([{ commentId: id, text: "guide" }]))));
    assert.ok(results.every((r) => r.status === 200));
    const states = await Promise.all(ids.map(event));
    assert.equal(states.filter((s) => s?.state === "SENT").length, 3);
    assert.equal(states.filter((s) => s?.reason === "reply_allowance_reached").length, 9);
    const u1 = await usage();
    assert.equal(u1.confirmed, u1.reply_limit);
    assert.equal(u1.reserved, u0.reserved);
    assert.equal(sends(), 3);
    await h.sql.query(`update app.usage_periods set confirmed = 0 where user_id = $1`, [user.id]);
  });

  it("does not send when the subscription is no longer active", async () => {
    scriptSend(h, sentOk);
    await h.sql.query(`update app.subscriptions set status = 'on_hold' where user_id = $1`, [user.id]);
    const id = cid();
    await postWebhook(h, commentPayload([{ commentId: id, text: "guide" }]));
    assert.deepEqual(await event(id), { state: "INELIGIBLE", reason: "subscription_inactive" });
    assert.equal(sends(), 0);
    await h.sql.query(`update app.subscriptions set status = 'active' where user_id = $1`, [user.id]);
  });

  it("shows outcomes in the automation's delivery history (customer-safe reasons)", async () => {
    const r = await h.request("GET", `/v1/automations/${automationId}/deliveries?pageSize=100`, { token: user.token });
    assert.equal(r.status, 200);
    const items = (r.body.data as { items: { outcome: string; reason: string | null }[] }).items;
    assert.ok(items.some((i) => i.outcome === "sent"));
    assert.ok(items.some((i) => i.reason === "keyword_not_matched"));
    assert.ok(items.some((i) => i.reason === "reply_window_expired"));
    assert.ok(!r.text.includes("IGQ"));
  });
});

describe("webhook time budget (owner decision D2)", () => {
  let h: Harness;
  before(async () => (h = await startHarness({ env: { META_WEBHOOK_BUDGET_MS: "2000" } })));
  after(async () => h.close());

  it("processes within budget, stores the rest as RECEIVED, and a manual retry completes them", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id, "growth");
    const acc = await connectInstagram(h, u.token, { accountId: "17841400000005001" });
    const pub = await publishAutomation(h, u.token, acc);
    const autoId = (pub.body.data as { automation: { id: string } }).automation.id;
    scriptSend(h, async (c) => {
      await new Promise((r) => setTimeout(r, 1100));
      return sentOk(c);
    });
    const ids = ["1800000000000001", "1800000000000002", "1800000000000003", "1800000000000004"];
    const r = await postWebhook(h, commentPayload(ids.map((commentId) => ({ commentId, text: "hello there", accountId: "17841400000005001" }))));
    assert.equal(r.status, 200);
    const rows = (await h.sql.query(`select comment_id, state, pending_text from app.comment_events order by comment_id`)).rows as { state: string; pending_text: string | null }[];
    assert.equal(rows.filter((x) => x.state === "SENT").length, 2);
    const waiting = rows.filter((x) => x.state === "RECEIVED");
    assert.equal(waiting.length, 2);
    assert.ok(waiting.every((x) => x.pending_text === "hello there"));
    await h.sql.query(`update app.comment_events set received_at = now() - interval '2 minutes' where state = 'RECEIVED'`);
    h.stub.reset();
    scriptSend(h, sentOk);
    const retry = await h.request("POST", `/v1/automations/${autoId}/deliveries/retry`, { token: u.token });
    assert.equal(retry.status, 200, retry.text);
    const after = (await h.sql.query(`select state, pending_text from app.comment_events`)).rows as { state: string; pending_text: string | null }[];
    assert.equal(after.filter((x) => x.state === "SENT").length, 4);
    assert.ok(after.every((x) => x.pending_text === null), "pending text is cleared once processed");
  });
});
