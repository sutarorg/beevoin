import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { attemptTimeline } from "../../src/modules/admin/attempt-timeline.js";

const t0 = new Date("2026-11-27T17:43:00Z");
const t1 = new Date("2026-11-27T17:43:10Z");
const t2 = new Date("2026-11-28T07:53:00Z");
const base = { attempt: 1, startedAt: t0, finishedAt: t1, reconciledAt: null, classification: "ok" } as const;

describe("attemptTimeline (B-011: history is not rewritten by reconciliation)", () => {
  it("a directly confirmed send says Instagram confirmed it", () => {
    const tl = attemptTimeline({ ...base, state: "SENT", classification: "ok" });
    assert.deepEqual(tl.map((e) => e.note), ["Attempt 1", "Instagram confirmed the private reply"]);
  });

  it("an unresolved AMBIGUOUS attempt says there was no definite answer", () => {
    const tl = attemptTimeline({ ...base, state: "AMBIGUOUS", classification: "timeout" });
    assert.deepEqual(tl.map((e) => e.note), ["Attempt 1", "No definite answer from Instagram"]);
    assert.equal(tl[1].stage, "reply_unconfirmed", "an unknown outcome is never presented as a failure");
  });

  it("AMBIGUOUS later confirmed by an admin keeps the original 'no answer' entry, then the reconciliation", () => {
    // reconcile overwrites classification with "ok" — the timeline must not rely on it
    const tl = attemptTimeline({ ...base, state: "SENT", classification: "ok", reconciledAt: t2 });
    assert.deepEqual(tl, [
      { at: t0.toISOString(), stage: "reply_attempted", note: "Attempt 1" },
      { at: t1.toISOString(), stage: "reply_unconfirmed", note: "No definite answer from Instagram" },
      { at: t2.toISOString(), stage: "reply_sent", note: "Admin checked with Instagram: the reply was delivered" },
    ]);
    assert.ok(!tl.some((e) => e.note === "Instagram confirmed the private reply" && e.at === t1.toISOString()));
  });

  it("AMBIGUOUS later marked not delivered keeps the 'no answer' entry and records the admin decision", () => {
    const tl = attemptTimeline({ ...base, state: "FAILED", classification: "timeout", reconciledAt: t2 });
    assert.deepEqual(tl.map((e) => [e.stage, e.note]), [
      ["reply_attempted", "Attempt 1"],
      ["reply_unconfirmed", "No definite answer from Instagram"],
      ["reply_failed", "Admin marked the reply as not delivered"],
    ]);
  });

  it("a definite failure names the public classification (timeout is shown as platform error)", () => {
    assert.equal(attemptTimeline({ ...base, state: "FAILED", classification: "rate_limited" })[1].note, "Instagram error: rate limited");
    assert.equal(attemptTimeline({ ...base, state: "FAILED", classification: "timeout" })[1].note, "Instagram error: platform error");
  });

  it("an in-flight attempt has only the start entry", () => {
    assert.equal(attemptTimeline({ ...base, state: "SENDING", classification: "not_attempted", finishedAt: null }).length, 1);
  });
});

describe("admin retry summary (B-013) — same wording as the web app's retrySummary", async () => {
  const { retrySummary } = await import("../../src/modules/admin/admin.service.js");
  const r = (states: string[]) => ({ attempted: states.length, results: states.map((state) => ({ state })) });
  it("reports only backend-confirmed counts", () => {
    assert.match(retrySummary(r([])), /^Nothing to retry right now\..*never resent/);
    assert.equal(retrySummary(r(["SENT"])), "Retried 1 comment: 1 reply sent.");
    assert.equal(retrySummary(r(["SENT", "FAILED", "AMBIGUOUS"])), "Retried 3 comments: 1 reply sent, 1 still not sent, 1 unconfirmed (won’t be resent).");
    assert.equal(retrySummary(r(["FAILED", "FAILED"])), "Retried 2 comments: 0 replies sent, 2 still not sent.");
  });
});
