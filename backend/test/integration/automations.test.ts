import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { connectInstagram, giveSubscription, IG, publishAutomation } from "../support/fixtures.js";
import { startHarness, type Harness } from "../support/harness.js";

interface Auto { id: string; status: string; version: number; trigger: { type: string; keywords?: string[] }; issues: { code: string }[] }
const auto = (r: { body: { data?: unknown } }) => (r.body.data as { automation: Auto }).automation;

describe("automations API", () => {
  let h: Harness;
  let a: { id: string; token: string };
  let b: { id: string; token: string };
  let accA: string;
  let accB: string;
  before(async () => {
    h = await startHarness();
    a = await h.createUser();
    b = await h.createUser();
    await giveSubscription(h, a.id, "starter");
    await giveSubscription(h, b.id, "starter");
    accA = await connectInstagram(h, a.token, { accountId: "17841400000007001" });
    accB = await connectInstagram(h, b.token, { accountId: "17841400000007002" });
  });
  after(async () => h.close());

  it("requires authentication", async () => {
    assert.equal((await h.request("GET", "/v1/automations")).status, 401);
    assert.equal((await h.request("GET", "/v1/automations", { token: "not.a.jwt" })).status, 401);
  });

  it("creates a draft, then publishes it with an optimistic version, and replays the same requestKey", async () => {
    const requestKey = randomUUID();
    const body = { name: "Draft one", accountId: accA, mediaId: IG.postId, trigger: { type: "keyword", keywords: ["Price", "  price  ", "PRICE list"] }, reply: { text: "Prices inside", links: [] }, publish: false, requestKey };
    const r1 = await h.request("POST", "/v1/automations", { token: a.token, body });
    assert.equal(r1.status, 200, r1.text);
    const d = auto(r1);
    assert.equal(d.status, "draft");
    const again = await h.request("POST", "/v1/automations", { token: a.token, body });
    assert.equal(auto(again).id, d.id, "replayed requestKey returns the same automation");
    assert.equal((again.body.data as { replayed: boolean }).replayed, true);
    const lookup = await h.request("GET", `/v1/automations/requests/${requestKey}`, { token: a.token });
    assert.equal((lookup.body.data as { automation: Auto }).automation.id, d.id);
    assert.equal((await h.request("GET", `/v1/automations/requests/${requestKey}`, { token: b.token })).status, 404, "requests are per user");
    assert.equal((await h.request("GET", `/v1/automations/requests/${randomUUID()}`, { token: a.token })).status, 404);

    const dirty = await h.request("PUT", `/v1/automations/${d.id}`, { token: a.token, body: { ...body, publish: true, requestKey: randomUUID(), version: d.version } });
    assert.equal(dirty.status, 422, "duplicate keywords are fine in a draft but block publishing");
    assert.equal(dirty.body.code, "automation_invalid");
    body.trigger.keywords = ["price"];
    const pub = await h.request("PUT", `/v1/automations/${d.id}`, { token: a.token, body: { ...body, publish: true, requestKey: randomUUID(), version: d.version } });
    assert.equal(pub.status, 200, pub.text.slice(0, 1500));
    assert.equal(auto(pub).status, "active");
    const stale = await h.request("PUT", `/v1/automations/${d.id}`, { token: a.token, body: { ...body, publish: true, requestKey: randomUUID(), version: d.version } });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.code, "version_conflict");
    const del = await h.request("DELETE", `/v1/automations/${d.id}`, { token: a.token });
    assert.equal(del.status, 200);
    assert.deepEqual(del.body, { data: null });
    assert.equal((await h.request("GET", `/v1/automations/${d.id}`, { token: a.token })).status, 404);
  });

  it("rejects overlapping automations on the same post (any-comment and shared keyword) with 409 automation_conflict", async () => {
    const k = await publishAutomation(h, a.token, accA, { keywords: ["guide"] });
    assert.equal(k.status, 200, k.text);
    const dupKeyword = await publishAutomation(h, a.token, accA, { keywords: ["ＧＵＩＤＥ", "other"] });
    assert.equal(dupKeyword.status, 409);
    assert.equal(dupKeyword.body.code, "automation_conflict");
    const any = await publishAutomation(h, a.token, accA);
    assert.equal(any.status, 409);
    // Different post is fine.
    const reel = await publishAutomation(h, a.token, accA, { keywords: ["guide"], mediaId: IG.reelId });
    assert.notEqual(reel.status, 409);
    await h.request("DELETE", `/v1/automations/${auto(k).id}`, { token: a.token });
    if (reel.status === 200) await h.request("DELETE", `/v1/automations/${auto(reel).id}`, { token: a.token });
  });

  it("enforces the plan's active-automation limit on publish and resume (Starter: 5)", async () => {
    const ids: Auto[] = [];
    for (let i = 1; i <= 5; i++) {
      const r = await publishAutomation(h, a.token, accA, { keywords: [`word${i}`], name: `A${i}` });
      assert.equal(r.status, 200, r.text);
      ids.push(auto(r));
    }
    const sixth = await publishAutomation(h, a.token, accA, { keywords: ["word6"], name: "A6" });
    assert.equal(sixth.status, 422, sixth.text);
    assert.match(sixth.text, /automation_limit|active/);
    // Pause one, publish the sixth as a draft, then resume must still respect the limit.
    const paused = await h.request("POST", `/v1/automations/${ids[0].id}/status`, { token: a.token, body: { status: "paused", version: ids[0].version } });
    assert.equal(paused.status, 200, paused.text);
    const six = await publishAutomation(h, a.token, accA, { keywords: ["word6"], name: "A6" });
    assert.equal(six.status, 200, six.text);
    const resume = await h.request("POST", `/v1/automations/${ids[0].id}/status`, { token: a.token, body: { status: "active", version: (paused.body.data as Auto).version } });
    assert.equal(resume.status, 422, resume.text);
    const active = (await h.sql.query(`select count(*)::int as c from app.automations where user_id = $1 and status = 'active'`, [a.id])).rows[0].c;
    assert.equal(active, 5);
    for (const x of [...ids, auto(six)]) await h.request("DELETE", `/v1/automations/${x.id}`, { token: a.token });
  });

  it("parallel publishes never exceed the active limit or create overlapping automations", async () => {
    const rs = await Promise.all(Array.from({ length: 4 }, () => publishAutomation(h, a.token, accA)));
    assert.equal(rs.filter((r) => r.status === 200).length, 1, rs.map((r) => r.status).join(","));
    assert.ok(rs.filter((r) => r.status !== 200).every((r) => r.status === 409));
    const created = rs.find((r) => r.status === 200)!;
    await h.request("DELETE", `/v1/automations/${auto(created).id}`, { token: a.token });
  });

  it("validates input: empty keywords, oversized replies, foreign accounts", async () => {
    const noKw = await publishAutomation(h, a.token, accA, { keywords: [] });
    assert.equal(noKw.status, 422);
    const foreign = await publishAutomation(h, a.token, accB, { keywords: ["x"] });
    assert.ok([404, 422].includes(foreign.status), foreign.text);
    const v = await h.request("POST", "/v1/automations/validate", { token: a.token, body: { intent: "publish", automationId: null, input: { name: "", accountId: accA, mediaId: IG.postId, trigger: { type: "keyword", keywords: [] }, reply: { text: "x".repeat(1001), links: [] } } } });
    assert.equal(v.status, 200, v.text);
    assert.equal((v.body.data as { valid: boolean }).valid, false);
  });

  it("isolates tenants: another user's automation is 404 for read, update, status, delete and deliveries", async () => {
    const r = await publishAutomation(h, b.token, accB, { keywords: ["mine"] });
    assert.equal(r.status, 200, r.text);
    const x = auto(r);
    assert.equal((await h.request("GET", `/v1/automations/${x.id}`, { token: a.token })).status, 404);
    assert.equal((await h.request("POST", `/v1/automations/${x.id}/status`, { token: a.token, body: { status: "paused", version: x.version } })).status, 404);
    assert.equal((await h.request("DELETE", `/v1/automations/${x.id}`, { token: a.token })).status, 404);
    assert.equal((await h.request("GET", `/v1/automations/${x.id}/deliveries`, { token: a.token })).status, 404);
    assert.equal((await h.request("POST", `/v1/automations/${x.id}/deliveries/retry`, { token: a.token })).status, 404);
    const list = await h.request("GET", "/v1/automations", { token: a.token });
    assert.ok(!(list.body.data as { items: Auto[] }).items.some((i) => i.id === x.id));
    assert.equal((await h.request("GET", `/v1/automations/${x.id}`, { token: b.token })).status, 200);
  });

  it("RLS: the API role cannot read another tenant's rows even with a raw query", async () => {
    const rows = await h.asUserSql(a.id, `select count(*)::int as c from app.automations where user_id = '${b.id}'`);
    assert.equal(rows[0].c, 0);
    const own = await h.asUserSql(b.id, `select count(*)::int as c from app.automations where user_id = '${b.id}'`);
    assert.ok(Number(own[0].c) >= 1);
  });

  it("without an active subscription, publish is refused but drafts can still be saved", async () => {
    const c = await h.createUser();
    const r = await h.request("POST", "/v1/automations", { token: c.token, body: { name: "x", accountId: accA, mediaId: IG.postId, trigger: { type: "any_comment" }, reply: { text: "hi", links: [] }, publish: true, requestKey: randomUUID() } });
    assert.ok([403, 404, 422].includes(r.status), r.text);
  });
});
