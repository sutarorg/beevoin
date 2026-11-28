import { test } from "node:test";
import assert from "node:assert/strict";
import { trustedStatus, wasDowngraded } from "./integrations";

const ev = (kind: "health_check" | "recorded_approval" | "manual_record" | "none", checkedAt: string | null = "2026-11-27T10:00:00Z") => ({ kind, checkedAt, recordedBy: null, reference: null });

test("operational with a health check stays operational", () => {
  assert.equal(trustedStatus({ key: "database", status: "operational", evidence: ev("health_check") }), "operational");
});
test("operational without evidence is downgraded to unverified", () => {
  assert.equal(trustedStatus({ key: "database", status: "operational", evidence: ev("none") }), "unverified");
  assert.equal(trustedStatus({ key: "resend", status: "operational", evidence: ev("manual_record") }), "unverified");
  assert.equal(trustedStatus({ key: "database", status: "operational", evidence: ev("health_check", null) }), "unverified");
  assert.equal(trustedStatus({ key: "database", status: "operational", evidence: ev("health_check", "not a date") }), "unverified");
  assert.ok(wasDowngraded({ key: "database", status: "operational", evidence: ev("none") }));
});
test("Reels proof needs a recorded approval, a health check is not enough", () => {
  assert.equal(trustedStatus({ key: "reels_proof", status: "operational", evidence: ev("health_check") }), "unverified");
  assert.equal(trustedStatus({ key: "reels_proof", status: "operational", evidence: ev("recorded_approval") }), "operational");
});
test("non-operational statuses pass through unchanged", () => {
  for (const s of ["needs_attention", "not_configured", "pending_approval", "blocked", "unverified", "error"] as const) {
    assert.equal(trustedStatus({ key: "storage", status: s, evidence: ev("none") }), s);
  }
});
