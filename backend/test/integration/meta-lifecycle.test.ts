import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { AdminService } from "../../src/modules/admin/admin.service.js";
import { PrivateRepliesService } from "../../src/modules/private-replies/private-replies.service.js";
import { commentPayload, connectInstagram, giveSubscription, IG, postWebhook, publishAutomation, scriptSend, sentOk } from "../support/fixtures.js";
import { json, startHarness, type Harness } from "../support/harness.js";

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function signedRequest(h: Harness, payload: Record<string, unknown>, secret = h.config.meta!.appSecret) {
  const p = b64url(JSON.stringify({ algorithm: "HMAC-SHA256", issued_at: Math.floor(Date.now() / 1000), ...payload }));
  return `${b64url(createHmac("sha256", secret).update(p).digest())}.${p}`;
}

describe("Meta lifecycle callbacks and recovery", () => {
  let h: Harness;
  before(async () => (h = await startHarness()));
  after(async () => h.close());

  it("deauthorize: rejects a forged signed_request; a valid one disconnects the account and pauses its automations", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    const acc = await connectInstagram(h, u.token, { accountId: "17841400000006001" });
    const pub = await publishAutomation(h, u.token, acc);
    assert.equal(pub.status, 200, pub.text);
    const forged = await h.request("POST", "/v1/webhooks/meta/deauthorize", { body: { signed_request: signedRequest(h, { user_id: "17841400000006001" }, "not-the-secret") } });
    assert.equal(forged.status, 400);
    assert.equal((await h.sql.query(`select connection_status from app.instagram_accounts where id = $1`, [acc])).rows[0].connection_status, "connected");
    const ok = await h.request("POST", "/v1/webhooks/meta/deauthorize", { body: { signed_request: signedRequest(h, { user_id: "17841400000006001" }) } });
    assert.equal(ok.status, 200, ok.text);
    assert.equal((await h.sql.query(`select connection_status from app.instagram_accounts where id = $1`, [acc])).rows[0].connection_status, "disconnected");
    const live = (await h.sql.query(`select count(*)::int as c from app.automations where account_id = $1 and status = 'active'`, [acc])).rows[0].c;
    assert.equal(live, 0);
    // A comment arriving afterwards is not answered.
    scriptSend(h, sentOk);
    h.stub.calls = [];
    await postWebhook(h, commentPayload([{ commentId: "1810000000000001", text: "guide", accountId: "17841400000006001" }]));
    assert.equal(h.stub.callsTo(/\/messages$/).length, 0);
  });

  it("data deletion: returns a confirmation code and status URL; the status endpoint confirms it", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    await connectInstagram(h, u.token, { accountId: "17841400000006002" });
    const r = await h.request("POST", "/v1/webhooks/meta/data-deletion", { body: { signed_request: signedRequest(h, { user_id: "17841400000006002" }) } });
    assert.equal(r.status, 200, r.text);
    const raw = r.body as unknown as { url: string; confirmation_code: string };
    assert.match(raw.confirmation_code, /^[A-Za-z0-9_-]{8,40}$/);
    // B-008: the status URL must be the page that actually renders deletion status.
    assert.ok(raw.url.endsWith(`/data-deletion?code=${raw.confirmation_code}`), raw.url);
    const status = await h.request("GET", `/v1/webhooks/meta/data-deletion/${raw.confirmation_code}`);
    assert.equal(status.status, 200, status.text);
    const unknown = await h.request("GET", "/v1/webhooks/meta/data-deletion/doesnotexist123");
    assert.equal(unknown.status, 404);
    const row = (await h.sql.query(`select connection_status, granted_scopes from app.instagram_accounts where ig_account_id = '17841400000006002'`)).rows[0];
    assert.equal(row.connection_status, "disconnected");
    assert.deepEqual(row.granted_scopes, []);
  });

  it("sweepInterrupted: a stale RESERVED attempt is released, a stale SENDING attempt becomes AMBIGUOUS (never re-sent)", async () => {
    const u = await h.createUser();
    await giveSubscription(h, u.id);
    const acc = await connectInstagram(h, u.token, { accountId: "17841400000006003" });
    await publishAutomation(h, u.token, acc);
    scriptSend(h, sentOk);
    await postWebhook(h, commentPayload([{ commentId: "1820000000000001", text: "hi", accountId: "17841400000006003" }, { commentId: "1820000000000002", text: "hi", accountId: "17841400000006003" }]));
    // Simulate a function killed mid-flight: one attempt still RESERVED (usage reserved), one still SENDING.
    await h.sql.query(`update app.usage_periods set confirmed = confirmed - 2, reserved = reserved + 2 where user_id = $1`, [u.id]);
    await h.sql.query(`update app.reply_attempts ra set state = case when ce.comment_id = '1820000000000001' then 'RESERVED'::app."ReplyState" else 'SENDING'::app."ReplyState" end, reservation_held = true, message_id = null, started_at = now() - interval '10 minutes' from app.comment_events ce where ce.id = ra.comment_event_id and ce.comment_id in ('1820000000000001','1820000000000002')`);
    const svc = h.app.get(PrivateRepliesService);
    const r = await svc.sweepInterrupted();
    assert.deepEqual(r, { failed: 1, ambiguous: 1 });
    const usage = (await h.sql.query(`select reserved, confirmed from app.usage_periods where user_id = $1`, [u.id])).rows[0];
    assert.equal(usage.reserved, 1, "the SENDING one keeps its reservation until reconciled");
    // Admin: Meta has no record → resolve as not sent → reservation released, still no send.
    h.stub.calls = [];
    h.stub.on("GET", /\/conversations\?/, () => json(200, { data: [] }));
    const ev = (await h.sql.query(`select id from app.comment_events where comment_id = '1820000000000002'`)).rows[0] as { id: string };
    const admin = await h.createUser({ admin: true });
    assert.equal((await svc.reconcile(ev.id, { id: admin.id, email: admin.email })).outcome, "not_found");
    await svc.resolveNotSent(ev.id, { id: admin.id, email: admin.email }, "Checked Instagram inbox; no message was delivered.");
    const after = (await h.sql.query(`select reserved from app.usage_periods where user_id = $1`, [u.id])).rows[0];
    assert.equal(after.reserved, 0);
    assert.equal(h.stub.callsTo(/\/messages$/).length, 0);
    const audit = (await h.sql.query(`select action from app.audit_logs where action in ('reply.reconciled','reply.resolved_not_sent')`)).rows.map((x) => (x as { action: string }).action);
    assert.deepEqual(audit.sort(), ["reply.reconciled", "reply.resolved_not_sent"]);
    // B-012: the resolution must be visible as a decision, not as "outcome unknown" (which re-offers the actions and
    // tells the customer it "may have arrived").
    assert.deepEqual((await h.sql.query(`select state, reason from app.comment_events where id = $1`, [ev.id])).rows[0], { state: "FAILED", reason: "marked_not_delivered" });
    const log = await h.app.get(AdminService).automationLog(ev.id);
    assert.equal(log.outcome, "not_sent");
    assert.equal(log.reason, "marked_not_delivered");
    assert.deepEqual(log.timeline.slice(-2).map((t) => [t.stage, t.note]), [["reply_unconfirmed", "No definite answer from Instagram"], ["reply_failed", "Admin marked the reply as not delivered"]]);
    assert.equal((await h.sql.query(`select reason from app.audit_logs where action = 'reply.resolved_not_sent'`)).rows[0].reason, "Checked Instagram inbox; no message was delivered.");
    // Double-resolve is harmless.
    await assert.rejects(svc.resolveNotSent(ev.id, { id: admin.id, email: admin.email }, "Checked Instagram inbox again for this one."));
  });

  it("ignores comments for unknown accounts and non-comment fields without error", async () => {
    const body = JSON.stringify({ object: "instagram", entry: [{ id: "99999999", time: 1, changes: [{ field: "mentions", value: {} }] }] });
    const r = await postWebhook(h, body);
    assert.equal(r.status, 200);
    const r2 = await postWebhook(h, commentPayload([{ commentId: "1830000000000001", text: "guide", accountId: "17841499999999999" }]));
    assert.equal(r2.status, 200);
    assert.equal((await h.sql.query(`select state from app.comment_events where comment_id = '1830000000000001'`)).rows[0].state, "IGNORED");
    void IG;
  });
});
