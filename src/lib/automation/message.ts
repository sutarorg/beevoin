/**
 * Private reply rules.
 * Meta (Send Messages, updated 28 Sep 2026): "Message text must be UTF-8 and be a 1000 bytes or less.
 * Links must be valid formatted URLs." Links are sent inside the same text message, so they share the limit.
 * The link count/length limits are Beevo product rules.
 */
export const replyRules = {
  /** Meta limit, UTF-8 bytes, for the whole composed message. */
  maxBytes: 1000,
  maxLinks: 3,
  /** Beevo rule: characters per link. */
  maxLinkLength: 500,
} as const;

const encoder = new TextEncoder();
export const utf8Bytes = (s: string) => encoder.encode(s).length;

/** Removes carriage returns and control characters other than new lines and tabs; keeps the user's line breaks. */
export function cleanReplyText(raw: string): string {
  return raw.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

/** The exact text Beevo sends: trimmed text, a blank line, then one link per line. */
export function composeReply(text: string, links: readonly string[]): string {
  const t = cleanReplyText(text).trim();
  const l = links.map((x) => x.trim()).filter(Boolean);
  if (!l.length) return t;
  return t ? `${t}\n\n${l.join("\n")}` : l.join("\n");
}

export type LinkProblem = "link_invalid" | "link_not_https" | "link_too_long" | "link_duplicate";

/**
 * Normalises a link the user typed: trims it and adds `https://` when no scheme was given.
 * Returns the problem when the result is not a complete https URL that Beevo will send.
 */
export function checkLink(raw: string, others: readonly string[] = []): { ok: true; url: string } | { ok: false; problem: LinkProblem; url: string } {
  let url = raw.trim();
  if (url && !/^[a-z][a-z0-9+.-]*:/i.test(url)) url = `https://${url.replace(/^\/+/, "")}`;
  if (url.length > replyRules.maxLinkLength) return { ok: false, problem: "link_too_long", url };
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { ok: false, problem: "link_invalid", url };
  }
  if (u.protocol === "http:") return { ok: false, problem: "link_not_https", url };
  if (u.protocol !== "https:") return { ok: false, problem: "link_invalid", url };
  const host = u.hostname;
  const tld = host.split(".").pop() ?? "";
  const hostOk = host.includes(".") && !host.startsWith(".") && !host.endsWith(".") && (/^[a-z]{2,63}$/i.test(tld) || /^xn--[a-z0-9-]+$/i.test(tld));
  if (!hostOk || u.username || u.password || /\s/.test(raw.trim())) return { ok: false, problem: "link_invalid", url };
  const canonical = u.toString();
  // `new URL` adds a trailing slash to bare origins; keep what the user typed when it is equivalent.
  const out = canonical === `${url}/` ? url : canonical;
  if (others.some((o) => o.trim() && sameUrl(o, out))) return { ok: false, problem: "link_duplicate", url: out };
  return { ok: true, url: out };
}

function sameUrl(a: string, b: string): boolean {
  try {
    return new URL(a.trim()).toString() === new URL(b.trim()).toString();
  } catch {
    return a.trim() === b.trim();
  }
}

/** Splits a composed message into text and link segments for previews (links are rendered, never followed). */
export function linkify(message: string): { text: string; href?: string }[] {
  const parts: { text: string; href?: string }[] = [];
  const re = /https:\/\/[^\s]+/g;
  let last = 0;
  for (const m of message.matchAll(re)) {
    if (m.index! > last) parts.push({ text: message.slice(last, m.index) });
    parts.push({ text: m[0], href: m[0] });
    last = m.index! + m[0].length;
  }
  if (last < message.length) parts.push({ text: message.slice(last) });
  return parts;
}
