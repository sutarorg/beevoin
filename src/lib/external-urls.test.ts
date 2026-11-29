import { test } from "node:test";
import assert from "node:assert/strict";
import { isDodoUrl, isMetaAuthorizeUrl, qaEmulatorOrigin } from "./external-urls";

test("official provider hosts over https are allowed", () => {
  assert.equal(isMetaAuthorizeUrl("https://www.instagram.com/oauth/authorize?client_id=1", {}), true);
  assert.equal(isMetaAuthorizeUrl("https://www.facebook.com/dialog/oauth?client_id=1&config_id=2", {}), true, "Unified Login");
  assert.equal(isDodoUrl("https://test.checkout.dodopayments.com/session/abc", {}), true);
  assert.equal(isDodoUrl("https://dodopayments.com/x", {}), true);
});

test("look-alike, http and foreign hosts are rejected", () => {
  assert.equal(isMetaAuthorizeUrl("http://www.instagram.com/oauth/authorize", {}), false);
  assert.equal(isMetaAuthorizeUrl("https://www.instagram.com.evil.test/oauth", {}), false);
  assert.equal(isMetaAuthorizeUrl("https://www.facebook.com.evil.test/dialog/oauth", {}), false);
  assert.equal(isDodoUrl("https://dodopayments.com.evil.test/pay", {}), false);
  assert.equal(isDodoUrl("https://evil-dodopayments.com/pay", {}), false);
  assert.equal(isDodoUrl("not a url", {}), false);
});

test("QA emulator origin is honoured only for loopback http origins and never on Vercel production", () => {
  const env = { BEEVO_QA_EMULATOR_ORIGIN: "http://localhost:54321" };
  assert.equal(qaEmulatorOrigin(env), "http://localhost:54321");
  assert.equal(isMetaAuthorizeUrl("http://localhost:54321/meta-authorize/oauth/authorize", env), true);
  assert.equal(isDodoUrl("http://localhost:54321/dodo/checkout/cks_1", env), true);
  // other ports / hosts on loopback are not the emulator
  assert.equal(isDodoUrl("http://localhost:3000/dodo/checkout/cks_1", env), false);
  // a non-loopback value is ignored entirely
  assert.equal(qaEmulatorOrigin({ BEEVO_QA_EMULATOR_ORIGIN: "https://attacker.example" }), null);
  assert.equal(isDodoUrl("https://attacker.example/pay", { BEEVO_QA_EMULATOR_ORIGIN: "https://attacker.example" }), false);
  // never on a Vercel production deployment
  assert.equal(qaEmulatorOrigin({ ...env, VERCEL_ENV: "production" }), null);
  assert.equal(isDodoUrl("http://localhost:54321/dodo/checkout/cks_1", { ...env, VERCEL_ENV: "production" }), false);
});
