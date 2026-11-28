import { test } from "node:test";
import assert from "node:assert/strict";
import { confirmDestination, safeNext, signedInRedirect } from "./redirect";

const O = "http://localhost:3000";

test("B-002: a token-hash email link whose next wraps /auth/confirm?next=… lands on the inner destination", () => {
  // exactly what Supabase renders from {{ .SiteURL }}/auth/confirm?token_hash=…&type=signup&next={{ .RedirectTo }}
  const link = new URL(`${O}/auth/confirm?token_hash=abc&type=signup&next=${O}/auth/confirm?next=%2Fdashboard%2Fbilling%3Fplan%3Dgrowth%26interval%3Dmonthly`);
  assert.equal(confirmDestination(link.searchParams.get("next"), O, "/dashboard"), "/dashboard/billing?plan=growth&interval=monthly");
  const rec = new URL(`${O}/auth/confirm?token_hash=abc&type=recovery&next=${O}/auth/confirm?next=/reset-password`);
  assert.equal(confirmDestination(rec.searchParams.get("next"), O, "/reset-password"), "/reset-password");
});

test("confirmDestination keeps plain paths, rejects other origins and never loops back to /auth/confirm", () => {
  assert.equal(confirmDestination("/dashboard/billing?plan=pro", O, "/dashboard"), "/dashboard/billing?plan=pro");
  assert.equal(confirmDestination(`${O}/reset-password`, O, "/x"), "/reset-password");
  assert.equal(confirmDestination("https://evil.test/dashboard", O, "/dashboard"), "/dashboard");
  assert.equal(confirmDestination(`${O}/auth/confirm?next=https://evil.test/x`, O, "/dashboard"), "/dashboard");
  assert.equal(confirmDestination(`/auth/confirm?next=${encodeURIComponent("/auth/confirm?next=/a")}`, O, "/dashboard"), "/dashboard");
  assert.equal(confirmDestination(null, O, "/reset-password"), "/reset-password");
  assert.equal(confirmDestination("//evil.test", O, "/dashboard"), "/dashboard");
});

test("safeNext rejects protocol-relative and backslash paths", () => {
  assert.equal(safeNext("//evil.test"), "/dashboard");
  assert.equal(safeNext("/\\evil.test"), "/dashboard");
  assert.equal(safeNext("/dashboard/automations?x=1"), "/dashboard/automations?x=1");
});

test("B-009 signed-in visitors keep their plan choice and a safe next", () => {
  const q = (s: string) => new URLSearchParams(s);
  assert.equal(signedInRedirect("/signup", q("plan=starter&billing=annual")), "/dashboard/billing?plan=starter&interval=annual");
  assert.equal(signedInRedirect("/signup", q("plan=pro")), "/dashboard/billing?plan=pro&interval=monthly");
  assert.equal(signedInRedirect("/signup", q("plan=free&billing=annual")), "/dashboard");
  assert.equal(signedInRedirect("/signup", q("plan=growth&billing=weekly")), "/dashboard/billing?plan=growth&interval=monthly");
  assert.equal(signedInRedirect("/signup", q("")), "/dashboard");
  assert.equal(signedInRedirect("/login", q("next=%2Fdashboard%2Fbilling%3Fcheckout%3Dabc")), "/dashboard/billing?checkout=abc");
  assert.equal(signedInRedirect("/login", q("next=/admin/customers")), "/admin/customers");
  assert.equal(signedInRedirect("/login", q("next=//evil.example/dashboard")), "/dashboard");
  assert.equal(signedInRedirect("/login", q("next=https://evil.example")), "/dashboard");
  assert.equal(signedInRedirect("/login", q("next=/pricing")), "/dashboard");
});

test("B-002 retest: works when the server's request origin differs from the site URL (proxy / 0.0.0.0)", () => {
  const next = "http://localhost:3000/auth/confirm?next=/dashboard/billing?plan=pro&interval=annual";
  for (const reqOrigin of ["http://0.0.0.0:3000", "https://3000-sbx.e2b.app"]) {
    assert.equal(confirmDestination(next, ["http://localhost:3000", reqOrigin], "/dashboard"), "/dashboard/billing?plan=pro&interval=annual");
  }
  // an untrusted origin is still refused, even when wrapped
  assert.equal(confirmDestination("https://evil.example/auth/confirm?next=/dashboard/billing", ["http://localhost:3000", "http://0.0.0.0:3000"], "/dashboard"), "/dashboard");
  assert.equal(confirmDestination("http://localhost:3000/auth/confirm?next=https://evil.example/x", ["http://localhost:3000"], "/dashboard"), "/dashboard");
});
