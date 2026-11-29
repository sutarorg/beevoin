import { test } from "node:test";
import assert from "node:assert/strict";
import { readCallback, reasonFor, returnPath } from "./oauth-return";

const STATE = "s".repeat(43);

test("readCallback accepts code+state, maps any Meta error to access_denied and rejects malformed input", () => {
  assert.deepEqual(readCallback(new URLSearchParams({ code: "AQabc_-1#_", state: STATE })), { state: STATE, code: "AQabc_-1", error: null });
  assert.deepEqual(readCallback(new URLSearchParams({ error: "access_denied", error_reason: "user_denied", state: STATE })), { state: STATE, code: null, error: "access_denied" });
  assert.equal(readCallback(new URLSearchParams({ code: "abc" })), null, "missing state");
  assert.equal(readCallback(new URLSearchParams({ code: "a b<script>", state: STATE })), null, "bad code chars");
  assert.equal(readCallback(new URLSearchParams({ state: STATE })), null, "no code and no error");
});

test("reasonFor maps every API refusal to a reason the Instagram page explains", () => {
  const f = (o: object) => ({ ok: false as const, code: "validation" as const, message: "x", ...o });
  assert.equal(reasonFor(f({ code: "validation", reason: "oauth_state_invalid" })), "state_mismatch");
  assert.equal(reasonFor(f({ fieldErrors: { account: "not_professional_account" } })), "not_professional_account");
  assert.equal(reasonFor(f({ fieldErrors: { account: "account_mismatch" } })), "account_mismatch");
  assert.equal(reasonFor(f({ fieldErrors: { account: "no_instagram_account" } })), "no_instagram_account");
  assert.equal(reasonFor(f({ code: "forbidden", reason: "entitlement_exceeded" })), "account_limit_reached");
  assert.equal(reasonFor(f({ code: "payment_required", reason: "plan_required" })), "plan_required");
  assert.equal(reasonFor(f({ code: "conflict", reason: "conflict" })), "account_already_connected");
  assert.equal(reasonFor(f({ code: "unavailable", reason: "oauth_failed" })), "oauth_failed");
});

test("returnPath only returns to allowed dashboard paths and never claims success with missing permissions", () => {
  assert.equal(returnPath("/dashboard/instagram", { status: "success", accountId: "a1", permissionsMissing: false }), "/dashboard/instagram?connect=success&account=a1");
  assert.equal(returnPath("/dashboard/automations/create", { status: "success", accountId: "a1", permissionsMissing: true }), "/dashboard/automations/create?connect=error&reason=permissions_declined&account=a1");
  assert.equal(returnPath("/dashboard/automations/x1?edit=1", { status: "cancelled" }), "/dashboard/automations/x1?edit=1&connect=cancelled");
  assert.equal(returnPath("https://evil.test/", { status: "cancelled" }), "/dashboard/instagram?connect=cancelled");
  assert.equal(returnPath("//evil.test", { status: "error", reason: "state_mismatch" }), "/dashboard/instagram?connect=error&reason=state_mismatch");
});
