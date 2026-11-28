/**
 * Keyword normalisation and matching — algorithm `beevo-keyword-v1`.
 *
 * This module is the single documented definition used by the builder (instant feedback and the
 * "try a comment" checker). The Beevo backend MUST implement exactly the same steps for delivery and
 * conflict detection (see docs/beevo/phase-3-handoff.md §Keyword matching). No fuzzy, stemming or AI matching.
 */
export const KEYWORD_ALGORITHM = "beevo-keyword-v1";

export const keywordRules = {
  /** Keywords per automation. Beevo product rule (not a Meta limit). */
  maxCount: 20,
  /** Code points per keyword after normalisation. Beevo product rule. */
  maxLength: 40,
} as const;

/** Invisible characters removed before matching. ZWJ (U+200D) and ZWNJ (U+200C) are kept: Indic scripts and emoji depend on them. */
const STRIP = /[\u200B\u2060\uFEFF]/g;
const WS = /\s+/gu;
/** Characters that form part of a word for boundary checks. */
const WORD_CHAR = /[\p{L}\p{M}\p{N}_\u200C\u200D]/u;
/** A keyword must contain at least one letter, number or emoji. */
const MEANINGFUL = /[\p{L}\p{N}\p{Extended_Pictographic}]/u;

/** Step 1 of the algorithm. Applied identically to keywords and comment text. */
export function normalizeText(raw: string): string {
  return raw.normalize("NFKC").replace(STRIP, "").toLowerCase().replace(WS, " ").trim();
}

export const normalizeKeyword = normalizeText;

export const codePointLength = (s: string) => [...s].length;

export type KeywordProblem = "keyword_empty" | "keyword_too_long" | "keyword_no_letters" | "keyword_duplicate" | "keywords_too_many";

/** Validates one candidate against the keywords already added. Returns the canonical keyword or the problem. */
export function checkKeyword(raw: string, existing: readonly string[]): { ok: true; keyword: string } | { ok: false; problem: KeywordProblem; keyword: string } {
  const keyword = normalizeKeyword(raw);
  if (!keyword) return { ok: false, problem: "keyword_empty", keyword };
  if (codePointLength(keyword) > keywordRules.maxLength) return { ok: false, problem: "keyword_too_long", keyword };
  if (!MEANINGFUL.test(keyword)) return { ok: false, problem: "keyword_no_letters", keyword };
  if (existing.some((k) => normalizeKeyword(k) === keyword)) return { ok: false, problem: "keyword_duplicate", keyword };
  if (existing.length >= keywordRules.maxCount) return { ok: false, problem: "keywords_too_many", keyword };
  return { ok: true, keyword };
}

/** Splits pasted or typed input on commas and new lines (the only separators — spaces stay inside phrases). */
export function splitKeywordInput(raw: string): string[] {
  return raw.split(/[,\n،、，]/u).map((s) => s.trim()).filter(Boolean);
}

/** True when `keyword` (normalised) occurs in `text` (normalised) as a whole phrase. */
export function containsPhrase(text: string, keyword: string): boolean {
  if (!keyword) return false;
  const needLeft = WORD_CHAR.test(firstChar(keyword));
  const needRight = WORD_CHAR.test(lastChar(keyword));
  let from = 0;
  while (from <= text.length - keyword.length) {
    const i = text.indexOf(keyword, from);
    if (i === -1) return false;
    const end = i + keyword.length;
    const leftOk = !needLeft || i === 0 || !WORD_CHAR.test(lastChar(text.slice(0, i)));
    const rightOk = !needRight || end === text.length || !WORD_CHAR.test(firstChar(text.slice(end)));
    if (leftOk && rightOk) return true;
    from = i + 1;
  }
  return false;
}

/** Returns the first configured keyword (in order) that matches the comment, or null. */
export function matchComment(comment: string, keywords: readonly string[]): string | null {
  const text = normalizeText(comment);
  if (!text) return null;
  for (const k of keywords) {
    const kw = normalizeKeyword(k);
    if (kw && containsPhrase(text, kw)) return k;
  }
  return null;
}

/**
 * Keywords made redundant by a shorter keyword in the same list: every comment that matches the longer
 * phrase also matches the shorter one. Warning only — it never blocks publishing.
 */
export function redundantKeywords(keywords: readonly string[]): { keyword: string; coveredBy: string }[] {
  const out: { keyword: string; coveredBy: string }[] = [];
  const norm = keywords.map(normalizeKeyword);
  norm.forEach((k, i) => {
    const j = norm.findIndex((other, jj) => jj !== i && other !== k && containsPhrase(k, other));
    if (j !== -1) out.push({ keyword: keywords[i], coveredBy: keywords[j] });
  });
  return out;
}

function firstChar(s: string): string {
  return String.fromCodePoint(s.codePointAt(0) ?? 32);
}
function lastChar(s: string): string {
  const arr = [...s];
  return arr.length ? arr[arr.length - 1] : " ";
}
