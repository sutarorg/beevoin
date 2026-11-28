/**
 * The API and the web app must apply identical rules. These tests fail the build if the backend copies of the
 * shared modules drift from the frontend sources, or if the server plan config differs from the public pricing page.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { PLAN_IDS, PLANS } from "../../src/shared/plans.js";
import { CONSENT_VERSION } from "../../src/modules/testimonials/testimonials.service.js";

// dist-test/test/unit → backend → repo root
const here = dirname(fileURLToPath(import.meta.url));
const backend = resolve(here, "../../..");
const web = resolve(backend, "..");
const read = (p: string) => readFileSync(p, "utf8");
const normalise = (s: string) => s.replace(/(from\s+"\.[^"]*?)\.js"/g, '$1"').replace(/\r\n/g, "\n");

describe("shared rules parity (backend ⇄ web)", () => {
  for (const f of ["keywords", "message"]) {
    it(`src/shared/${f}.ts is identical to the web app's src/lib/automation/${f}.ts`, () => {
      assert.equal(normalise(read(resolve(backend, `src/shared/${f}.ts`))), normalise(read(resolve(web, `src/lib/automation/${f}.ts`))));
    });
  }

  it("testimonial consent version equals the web app's src/lib/admin/consent.ts", () => {
    const m = /CONSENT_VERSION\s*=\s*"([^"]+)"/.exec(read(resolve(web, "src/lib/admin/consent.ts")));
    assert.equal(m?.[1], CONSENT_VERSION);
  });

  it("server plan config equals src/content/pricing.ts (prices and every limit)", () => {
    const src = read(resolve(web, "src/content/pricing.ts"));
    for (const id of PLAN_IDS) {
      const block = new RegExp(`id:\\s*"${id}"[\\s\\S]*?price:\\s*\\{\\s*monthly:\\s*(\\d+),\\s*annual:\\s*(\\d+)\\s*\\}[\\s\\S]*?limits:\\s*\\{\\s*instagramAccounts:\\s*(\\d+),\\s*activeAutomations:\\s*(\\d+),\\s*successfulRepliesPerMonth:\\s*(\\d+)\\s*\\}`).exec(src);
      assert.ok(block, `pricing.ts entry for ${id} not found`);
      const [, monthly, annual, accounts, active, replies] = block.map(Number);
      const p = PLANS[id];
      assert.deepEqual(p.prices, { monthly, annual }, id);
      assert.equal(p.entitlements.instagramAccounts, accounts, id);
      assert.equal(p.entitlements.activeAutomations, active, id);
      assert.equal(p.entitlements.successfulRepliesPerMonth, replies, id);
      assert.equal(p.prices.annual, p.prices.monthly * 10, `${id}: annual is 10 × monthly`);
    }
  });

  it("matches the owner's plan table exactly", () => {
    assert.deepEqual(
      PLAN_IDS.map((id) => [id, PLANS[id].prices.monthly, PLANS[id].prices.annual, PLANS[id].entitlements.instagramAccounts, PLANS[id].entitlements.activeAutomations, PLANS[id].entitlements.successfulRepliesPerMonth, PLANS[id].entitlements.dataExport, PLANS[id].entitlements.prioritySupport]),
      [
        ["starter", 299, 2990, 1, 5, 1000, false, false],
        ["growth", 699, 6990, 2, 20, 5000, true, false],
        ["pro", 1499, 14990, 5, 50, 20000, true, true],
      ],
    );
  });
});
