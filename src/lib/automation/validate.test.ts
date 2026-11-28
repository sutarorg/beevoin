import { test } from "node:test";
import assert from "node:assert/strict";
import type { InstagramAccount } from "@/lib/api/dashboard-contracts";
import { accountProblem, activeSteps, emptyDraft, errorsFor, furthestReachable, mediaProblem, sameDraft, suggestName, isSuggestedName, toInput, validateDraft } from "./validate";

const account = (over: Partial<InstagramAccount> = {}): InstagramAccount => ({
  id: "a1", username: "test", displayName: null, profilePictureUrl: null, accountType: "business", eligible: true,
  connectionStatus: "connected", permissionStatus: "granted", missingPermissions: [], connectedAt: "2026-01-01T00:00:00Z",
  lastSyncedAt: null, mediaSyncedAt: null, capabilities: { reels: false }, withinAllowance: true,
  automations: { total: 0, active: 0, items: [] }, ...over,
});

const complete = () => ({ ...emptyDraft(), name: "Guide", accountId: "a1", mediaId: "m1", triggerType: "keyword" as const, keywords: ["guide"], reply: { text: "Here you go", links: ["https://example.com"] } });

test("accountProblem covers every blocking state", () => {
  assert.equal(accountProblem(account()), null);
  assert.equal(accountProblem(account({ connectionStatus: "disconnected" })), "account_disconnected");
  assert.equal(accountProblem(account({ connectionStatus: "needs_reconnect", permissionStatus: "expired" })), "permission_expired");
  assert.equal(accountProblem(account({ permissionStatus: "missing", missingPermissions: ["instagram_business_manage_messages"] })), "permission_missing");
  assert.equal(accountProblem(account({ eligible: false, accountType: "personal" })), "not_professional_account");
  assert.equal(accountProblem(account({ withinAllowance: false })), "account_over_allowance");
});

test("mediaProblem maps backend reasons", () => {
  assert.equal(mediaProblem({ eligible: true, ineligibleReason: null }), null);
  assert.equal(mediaProblem({ eligible: false, ineligibleReason: "reels_not_supported" }), "reels_not_supported");
  assert.equal(mediaProblem({ eligible: false, ineligibleReason: "unavailable" }), "media_unavailable");
  assert.equal(mediaProblem({ eligible: false, ineligibleReason: "comments_disabled" }), "comments_disabled");
  assert.equal(mediaProblem({ eligible: false, ineligibleReason: "unsupported_type" }), "media_unsupported");
});

test("a complete draft has no errors", () => {
  assert.deepEqual(validateDraft(complete(), { account: account(), media: { eligible: true, ineligibleReason: null } }), []);
});

test("empty draft reports one blocking issue per required field", () => {
  const codes = validateDraft(emptyDraft()).map((i) => i.code).sort();
  assert.deepEqual(codes, ["account_required", "media_required", "name_required", "reply_text_required", "trigger_required"].sort());
});

test("any-comment never blocks on keywords", () => {
  const d = { ...complete(), triggerType: "any_comment" as const, keywords: ["", "dup", "DUP"] };
  assert.equal(errorsFor(validateDraft(d), "keywords").length, 0);
  assert.deepEqual(activeSteps(d), ["account", "content", "trigger", "reply", "review", "publish"]);
});

test("keyword errors: required, duplicate, redundant warning", () => {
  assert.equal(validateDraft({ ...complete(), keywords: [] }).some((i) => i.code === "keywords_required"), true);
  const dup = validateDraft({ ...complete(), keywords: ["guide", "GUIDE"] });
  assert.deepEqual(dup.filter((i) => i.code === "keyword_duplicate").map((i) => i.index), [1]);
  const red = validateDraft({ ...complete(), keywords: ["price", "price list"] }).find((i) => i.code === "keyword_redundant");
  assert.equal(red?.severity, "warning");
});

test("reply: byte limit includes links; invalid links flagged by index", () => {
  const long = { ...complete(), reply: { text: "न".repeat(330), links: ["https://example.com/abc"] } }; // 990 + 2 + 23 bytes
  assert.equal(validateDraft(long).some((i) => i.code === "reply_too_long"), true);
  const bad = validateDraft({ ...complete(), reply: { text: "Hi", links: ["https://ok.com", "nope", "http://plain.com"] } });
  assert.deepEqual(bad.filter((i) => i.field === "reply_links").map((i) => [i.code, i.index]), [["link_invalid", 1], ["link_not_https", 2]]);
});

test("context issues: account state and ineligible media", () => {
  const issues = validateDraft(complete(), { account: account({ permissionStatus: "expired" }), media: { eligible: false, ineligibleReason: "reels_not_supported" } });
  assert.deepEqual(issues.map((i) => i.code), ["permission_expired", "reels_not_supported"]);
  assert.equal(validateDraft(complete(), { account: null })[0].code, "account_not_found");
});

test("furthestReachable stops at the first incomplete step", () => {
  assert.equal(furthestReachable(validateDraft(emptyDraft()), emptyDraft()), "account");
  const d = { ...complete(), reply: { text: "", links: [] } };
  assert.equal(furthestReachable(validateDraft(d), d), "reply");
  assert.equal(furthestReachable(validateDraft(complete()), complete()), "review");
});

test("toInput builds the strict wire shape", () => {
  const input = toInput({ ...complete(), keywords: ["Guide"], reply: { text: " Hi\r\nthere ", links: [" https://a.com ", ""] } }, "rk-1", true);
  assert.deepEqual(input, { name: "Guide", accountId: "a1", mediaId: "m1", trigger: { type: "keyword", keywords: ["guide"] }, reply: { text: "Hi\nthere", links: ["https://a.com"] }, publish: true, requestKey: "rk-1" });
  assert.deepEqual(toInput({ ...complete(), triggerType: "any_comment" }, "k", false).trigger, { type: "any_comment" });
});

test("sameDraft ignores keywords hidden by any-comment and whitespace", () => {
  assert.equal(sameDraft({ ...complete(), triggerType: "any_comment" }, { ...complete(), triggerType: "any_comment", keywords: [] }), true);
  assert.equal(sameDraft(complete(), { ...complete(), name: "Guide " }), true);
  assert.equal(sameDraft(complete(), { ...complete(), name: "Other" }), false);
});

test("suggestName uses only the user’s own choices", () => {
  assert.equal(suggestName({ ...complete(), keywords: ["guide", "price"] }, { caption: "Festive collection is live now", type: "image", postedAt: "2026-10-02T10:00:00Z" }), "GUIDE, PRICE on “Festive collection is live n…”");
  assert.equal(suggestName({ ...complete(), triggerType: "any_comment" }, null), "Any comment on post");
});

test("isSuggestedName refreshes Beevo suggestions but never a typed name", () => {
  const media = { caption: "Festive collection is live now", type: "image" as const, postedAt: "2026-10-02T10:00:00Z" };
  const old = suggestName({ ...complete(), keywords: ["guide please", "price list"] }, media);
  assert.equal(isSuggestedName(old, media), true);
  assert.equal(isSuggestedName("", media), true);
  assert.equal(isSuggestedName("Any comment on “Festive collection is live n…”", media), true);
  assert.equal(isSuggestedName("Diwali guide", media), false);
  assert.equal(isSuggestedName("guide on “Festive collection is live n…”", media), false);
  assert.equal(isSuggestedName(old, { ...media, caption: "Another post" }), false);
});
