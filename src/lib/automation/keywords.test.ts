import { test } from "node:test";
import assert from "node:assert/strict";
import { checkKeyword, containsPhrase, matchComment, normalizeText, redundantKeywords, splitKeywordInput, keywordRules } from "./keywords";

test("normalizeText: NFKC, case, whitespace, invisible characters", () => {
  assert.equal(normalizeText("  GUIDE\u00A0  Please "), "guide please");
  assert.equal(normalizeText("ＧＵＩＤＥ"), "guide"); // full-width → NFKC
  assert.equal(normalizeText("gui\u200Bde"), "guide"); // zero-width space removed
  assert.equal(normalizeText("Ｐｒｉｃｅ\tLIST\n"), "price list");
  assert.equal(normalizeText("क्\u200Dष"), "क्\u200Dष"); // ZWJ kept (Indic)
});

test("matchComment: case-insensitive whole words", () => {
  assert.equal(matchComment("Guide please!", ["guide"]), "guide");
  assert.equal(matchComment("GUIDE", ["guide"]), "guide");
  assert.equal(matchComment("send the guide.", ["guide"]), "guide");
  assert.equal(matchComment("guided tour", ["guide"]), null);
  assert.equal(matchComment("misguide", ["guide"]), null);
  assert.equal(matchComment("start the party", ["art"]), null);
  assert.equal(matchComment("guide_book", ["guide"]), null); // underscore is a word character
});

test("matchComment: phrases, order and punctuation", () => {
  assert.equal(matchComment("What is the PRICE   list?", ["price list"]), "price list");
  assert.equal(matchComment("price for the list", ["price list"]), null);
  assert.equal(matchComment("link and price", ["price", "link"]), "price"); // first configured keyword wins
  assert.equal(matchComment("(LINK)", ["link"]), "link");
  assert.equal(matchComment("big#sale today", ["#sale"]), "#sale"); // non-word edge needs no boundary
});

test("matchComment: Unicode scripts and emoji", () => {
  assert.equal(matchComment("मुझे कीमत बताइए", ["कीमत"]), "कीमत");
  assert.equal(matchComment("कीमतें", ["कीमत"]), null); // combining marks count as word characters
  assert.equal(matchComment("love it🔥🔥", ["🔥"]), "🔥");
  assert.equal(matchComment("Café menu", ["cafe"]), null); // no accent folding: exact characters only
  assert.equal(matchComment("CAFÉ menu", ["café"]), "café");
});

test("matchComment: empty input never matches", () => {
  assert.equal(matchComment("", ["guide"]), null);
  assert.equal(matchComment("   ", ["guide"]), null);
  assert.equal(matchComment("guide", []), null);
});

test("containsPhrase finds a later valid occurrence", () => {
  assert.equal(containsPhrase("guided guide", "guide"), true);
});

test("checkKeyword: validation and canonical form", () => {
  assert.deepEqual(checkKeyword("  Price  List ", []), { ok: true, keyword: "price list" });
  assert.equal((checkKeyword("   ", []) as { problem: string }).problem, "keyword_empty");
  assert.equal((checkKeyword("!!!", []) as { problem: string }).problem, "keyword_no_letters");
  assert.equal((checkKeyword("GUIDE", ["guide"]) as { problem: string }).problem, "keyword_duplicate");
  assert.equal((checkKeyword("a".repeat(keywordRules.maxLength + 1), []) as { problem: string }).problem, "keyword_too_long");
  assert.equal(checkKeyword("ह".repeat(keywordRules.maxLength), []).ok, true); // counted in code points, not bytes
  const full = Array.from({ length: keywordRules.maxCount }, (_, i) => `k${i}`);
  assert.equal((checkKeyword("new", full) as { problem: string }).problem, "keywords_too_many");
  assert.equal(checkKeyword("🔥", []).ok, true);
});

test("splitKeywordInput: commas and new lines separate, spaces don’t", () => {
  assert.deepEqual(splitKeywordInput("guide, price list\nlink,,"), ["guide", "price list", "link"]);
});

test("redundantKeywords: longer phrase covered by shorter keyword", () => {
  assert.deepEqual(redundantKeywords(["price", "price list", "guide"]), [{ keyword: "price list", coveredBy: "price" }]);
  assert.deepEqual(redundantKeywords(["prices", "price"]), []); // whole words: no overlap
});
