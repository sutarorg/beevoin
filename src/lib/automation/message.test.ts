import { test } from "node:test";
import assert from "node:assert/strict";
import { checkLink, cleanReplyText, composeReply, linkify, replyRules, utf8Bytes } from "./message";

test("utf8Bytes counts bytes, not characters", () => {
  assert.equal(utf8Bytes("abc"), 3);
  assert.equal(utf8Bytes("नमस्ते"), 18); // 6 code points × 3 bytes
  assert.equal(utf8Bytes("👋"), 4);
  assert.equal(replyRules.maxBytes, 1000);
});

test("composeReply: text, blank line, one link per line", () => {
  assert.equal(composeReply("  Hi!  ", []), "Hi!");
  assert.equal(composeReply("Hi!", ["https://a.com/x", " ", "https://b.com"]), "Hi!\n\nhttps://a.com/x\nhttps://b.com");
  assert.equal(composeReply("Line 1\r\nLine 2", []), "Line 1\nLine 2");
});

test("cleanReplyText strips control characters but keeps new lines", () => {
  assert.equal(cleanReplyText("a\u0007b\nc\td"), "ab\nc\td");
});

test("checkLink: adds https, rejects unsafe or incomplete links", () => {
  assert.deepEqual(checkLink("example.com/guide"), { ok: true, url: "https://example.com/guide" });
  assert.deepEqual(checkLink("https://shop.example.in"), { ok: true, url: "https://shop.example.in" });
  assert.equal((checkLink("http://example.com") as { problem: string }).problem, "link_not_https");
  assert.equal((checkLink("javascript:alert(1)") as { problem: string }).problem, "link_invalid");
  assert.equal((checkLink("https://localhost/x") as { problem: string }).problem, "link_invalid");
  assert.equal((checkLink("https://user:pw@example.com") as { problem: string }).problem, "link_invalid");
  assert.equal((checkLink("https://exa mple.com") as { problem: string }).problem, "link_invalid");
  assert.equal((checkLink(`https://example.com/${"a".repeat(600)}`) as { problem: string }).problem, "link_too_long");
  assert.equal((checkLink("https://example.com/a", ["https://example.com/a"]) as { problem: string }).problem, "link_duplicate");
  assert.equal(checkLink("https://xn--h2brj9c.xn--h2brj9c/").ok, true); // punycode IDN TLD
});

test("linkify marks https links only", () => {
  assert.deepEqual(linkify("Get it: https://a.com/x now"), [{ text: "Get it: " }, { text: "https://a.com/x", href: "https://a.com/x" }, { text: " now" }]);
});
