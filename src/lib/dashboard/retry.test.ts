import assert from "node:assert/strict";
import { test } from "node:test";
import { retrySummary } from "./retry";
import { deliveryBadge, deliveryReason } from "./labels";

const r = (states: string[]) => ({ attempted: states.length, results: states.map((state, i) => ({ commentEventId: String(i), state })) }) as Parameters<typeof retrySummary>[0];

test("B-006 retry summary reports only what the backend confirmed", () => {
  assert.match(retrySummary(r([])), /^Nothing to retry right now\..*never resent/);
  assert.equal(retrySummary(r(["SENT"])), "Retried 1 comment: 1 reply sent.");
  assert.equal(retrySummary(r(["SENT", "FAILED", "AMBIGUOUS"])), "Retried 3 comments: 1 reply sent, 1 still not sent, 1 unconfirmed (won’t be resent).");
  assert.equal(retrySummary(r(["FAILED", "FAILED"])), "Retried 2 comments: 0 replies sent, 2 still not sent.");
});

test("B-005 an unconfirmed send is never labelled 'Not sent' and always has an explanation", () => {
  assert.deepEqual(deliveryBadge({ outcome: "not_sent", reason: "outcome_unknown" }), { label: "Unconfirmed", tone: "warning" });
  assert.equal(deliveryBadge({ outcome: "not_sent", reason: "rate_limited" }).label, "Not sent");
  assert.equal(deliveryBadge({ outcome: "sent", reason: null }).label, "Sent");
  assert.match(deliveryReason.outcome_unknown, /won’t resend/);
});

test("B-012 an unconfirmed reply resolved by an admin reads as a decision, not as 'may have arrived'", () => {
  assert.deepEqual(deliveryBadge({ outcome: "not_sent", reason: "marked_not_delivered" }), { label: "Not sent", tone: "danger" });
  assert.doesNotMatch(deliveryReason.marked_not_delivered, /may have arrived/);
  assert.match(deliveryReason.marked_not_delivered, /won’t be resent/);
  assert.match(deliveryReason.marked_not_delivered, /doesn’t count/);
});

test("B-005 every reason the backend can emit has customer copy (contract parity)", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../../../backend/src/modules/automations/automations.service.ts", import.meta.url), "utf8");
  const block = /type PublicReason =([\s\S]*?);/.exec(src)?.[1] ?? "";
  const reasons = [...block.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
  assert.ok(reasons.length >= 14, `parsed ${reasons.length} backend reasons`);
  for (const k of reasons) assert.ok((deliveryReason as Record<string, string>)[k], `missing copy for backend reason ${k}`);
});
