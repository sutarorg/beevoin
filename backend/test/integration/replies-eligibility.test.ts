import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { commentPayload, connectInstagram, giveSubscription, postWebhook, publishAutomation, scriptSend, sentOk } from "../support/fixtures.js";
import { startHarness, type Harness } from "../support/harness.js";

/** Eligibility gates that must stop a send before any usage is reserved or Meta is called. */
describe("private reply eligibility gates", () => {
  let h: Harness;
  let n = 0;
  const cid = () => `1795000000${String(++n).padStart(7, "0")}`;
  const event = async (commentId: string) => (await h.sql.query(`select state, reason from app.comment_events where comment_id = $1`, [commentId])).rows[0] as { state: string; reason: string | null } | undefined;
  const reserved = async (userId: string) => Number((await h.sql.query(`select coalesce(sum(reserved + confirmed), 0) as n from app.usage_periods where user_id = $1`, [userId])).rows[0].n);
  const sends = () => h.stub.callsTo(/\/messages$/).length;

  async function setup(accountId: string, plan: "starter" | "growth" = "starter") {
    const u = await h.createUser();
    await giveSubscription(h, u.id, plan);
    const acc = await connectInstagram(h, u.token, { accountId });
    const r = await publishAutomation(h, u.token, acc, { keywords: ["guide"] });
    assert.equal(r.status, 200, r.text);
    return { u, acc, automation: (r.body.data as { automation: { id: string; version: number } }).automation };
  }

  before(async () => {
    h = await startHarness();
    scriptSend(h, sentOk);
  });
  after(async () => h.close());
  beforeEach(() => {
    h.stub.calls = [];
  });

  it("a paused automation is skipped (automation_paused) with no send and no usage", async () => {
    const { u, automation } = await setup("17841400000005001");
    const p = await h.request("POST", `/v1/automations/${automation.id}/status`, { token: u.token, body: { status: "paused", version: automation.version } });
    assert.equal(p.status, 200, p.text);
    const id = cid();
    assert.equal((await postWebhook(h, commentPayload([{ commentId: id, text: "guide please", accountId: "17841400000005001" }]))).status, 200);
    assert.deepEqual(await event(id), { state: "INELIGIBLE", reason: "automation_paused" });
    assert.equal(sends(), 0);
    assert.equal(await reserved(u.id), 0);
  });

  it("no subscription (expired) or a suspended owner: INELIGIBLE subscription_inactive, never sent", async () => {
    const a = await setup("17841400000005002");
    await h.sql.query(`update app.subscriptions set status = 'expired' where user_id = $1`, [a.u.id]);
    const id1 = cid();
    await postWebhook(h, commentPayload([{ commentId: id1, text: "guide", accountId: "17841400000005002" }]));
    assert.deepEqual(await event(id1), { state: "INELIGIBLE", reason: "subscription_inactive" });

    const b = await setup("17841400000005003");
    await h.sql.query(`update app.profiles set status = 'suspended' where id = $1`, [b.u.id]);
    const id2 = cid();
    await postWebhook(h, commentPayload([{ commentId: id2, text: "guide", accountId: "17841400000005003" }]));
    assert.deepEqual(await event(id2), { state: "INELIGIBLE", reason: "subscription_inactive" });
    assert.equal(sends(), 0);
  });

  it("a disconnected account is ignored; one needing reconnect is ineligible (permission_missing)", async () => {
    const a = await setup("17841400000005004");
    const d = await h.request("DELETE", `/v1/instagram/accounts/${a.acc}`, { token: a.u.token });
    assert.equal(d.status, 200, d.text);
    const id1 = cid();
    assert.equal((await postWebhook(h, commentPayload([{ commentId: id1, text: "guide", accountId: "17841400000005004" }]))).status, 200);
    assert.equal((await event(id1))?.state, "IGNORED");

    const b = await setup("17841400000005005");
    await h.sql.query(`update app.instagram_accounts set connection_status = 'needs_reconnect', permission_status = 'expired' where id = $1`, [b.acc]);
    const id2 = cid();
    await postWebhook(h, commentPayload([{ commentId: id2, text: "guide", accountId: "17841400000005005" }]));
    assert.deepEqual(await event(id2), { state: "INELIGIBLE", reason: "permission_missing" });
    assert.equal(sends(), 0);
  });

  it("the retry route refuses another customer's automation (404) and admins retry only within one customer", async () => {
    const owner = await setup("17841400000005006");
    const intruder = await h.createUser();
    await giveSubscription(h, intruder.id, "starter");
    const r = await h.request("POST", `/v1/automations/${owner.automation.id}/deliveries/retry`, { token: intruder.token });
    assert.equal(r.status, 404);
    const own = await h.request("POST", `/v1/automations/${owner.automation.id}/deliveries/retry`, { token: owner.u.token });
    assert.equal(own.status, 200, own.text);
    assert.equal((own.body.data as { attempted: number }).attempted, 0);

    const admin = await h.createUser({ admin: true });
    // B-013: the admin retry is a customer operation — reason (audited) + request key, like every other operation.
    const op = (customerId: string, token: string, operation: Record<string, unknown>, reason = "Customer ticket #QA-13: retry rate-limited replies.", requestKey: string = randomUUID()) =>
      h.request("POST", `/v1/admin/customers/${customerId}/operations`, { token, body: { operation, reason, requestKey } });
    assert.equal((await op(owner.u.id, admin.token, { type: "retry_replies" }, "short")).status, 422, "a reason of 10–500 characters is required");
    assert.equal((await op(intruder.id, admin.token, { type: "retry_replies", automationId: owner.automation.id })).status, 404);
    assert.equal((await op(owner.u.id, admin.token, { type: "retry_replies", extra: 1 })).status, 422, "unknown operation fields are rejected");
    const key = randomUUID();
    const ok = await op(owner.u.id, admin.token, { type: "retry_replies" }, undefined, key);
    assert.equal(ok.status, 200, ok.text);
    assert.match((ok.body.data as { message: string }).message, /^Nothing to retry right now\./);
    const again = await op(owner.u.id, admin.token, { type: "retry_replies" }, undefined, key);
    assert.equal((again.body.data as { auditId: string }).auditId, (ok.body.data as { auditId: string }).auditId, "same request key → same result, applied once");
    const audit = (await h.sql.query(`select reason, metadata from app.audit_logs where action = 'customer.retry_replies' and result = 'success' and subject_user_id = $1`, [owner.u.id])).rows;
    assert.equal(audit.length, 1);
    assert.equal(audit[0].reason, "Customer ticket #QA-13: retry rate-limited replies.");
    assert.equal(audit[0].metadata.attempted, 0);
    assert.equal((await op(owner.u.id, owner.u.token, { type: "retry_replies" })).status, 403);
    // The old reason-less route is gone.
    assert.equal((await h.request("POST", `/v1/admin/customers/${owner.u.id}/replies/retry`, { token: admin.token, body: {} })).status, 404);
  });
});
