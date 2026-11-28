import { test } from "node:test";
import assert from "node:assert/strict";
import { authFailure } from "./auth-errors";

test("B-010 unconfirmed login offers a recovery action instead of a dead end", () => {
  const f = authFailure({ code: "email_not_confirmed", status: 400 });
  assert.equal(f.reason, "email_not_confirmed");
  assert.match(f.message, /send a new one/);
});

test("other auth errors keep their mapping and carry no recovery reason", () => {
  assert.deepEqual(authFailure({ code: "invalid_credentials", status: 400 }), { code: "unauthorized", message: "That email and password don’t match an account." });
  assert.equal(authFailure({ code: "over_email_send_rate_limit", status: 429 }).code, "rate_limited");
  assert.equal(authFailure({ code: undefined, status: 503 }).code, "unavailable");
});
