import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { startHarness, type Harness } from "../support/harness.js";

describe("health and auth basics", () => {
  let h: Harness;
  before(async () => (h = await startHarness()));
  after(async () => h.close());

  it("liveness is public and reports the environment", async () => {
    const r = await h.request("GET", "/v1/health");
    assert.equal(r.status, 200);
    assert.equal((r.body.data as { status: string }).status, "ok");
    assert.ok(r.headers.get("x-correlation-id"));
  });

  it("readiness performs a database round trip", async () => {
    const r = await h.request("GET", "/v1/health/ready");
    assert.equal(r.status, 200);
    assert.equal((r.body.data as { database: { ok: boolean } }).database.ok, true);
  });

  it("echoes a safe caller correlation ID and replaces an unsafe one", async () => {
    const ok = await h.request("GET", "/v1/health", { headers: { "x-correlation-id": "abc12345-test" } });
    assert.equal(ok.headers.get("x-correlation-id"), "abc12345-test");
    const bad = await h.request("GET", "/v1/health", { headers: { "x-correlation-id": "<script>" } });
    assert.notEqual(bad.headers.get("x-correlation-id"), "<script>");
  });

  it("unknown routes return the structured 404 envelope", async () => {
    const r = await h.request("GET", "/v1/nope");
    assert.equal(r.status, 404);
    assert.equal(r.body.code, "not_found");
    assert.ok(r.body.details?.correlationId);
  });
});
