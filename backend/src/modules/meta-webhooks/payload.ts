import type { CommentChange } from "../private-replies/private-replies.service.js";

/** Narrowing parser for Instagram webhook payloads (object "instagram"). Unknown shapes are skipped, never trusted. */
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 && v.length < 5000 ? v : typeof v === "number" ? String(v) : null);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

export interface ParsedWebhook {
  object: string | null;
  comments: CommentChange[];
  /** Changes for fields Beevo doesn't act on (counted, then ignored). */
  otherChanges: number;
}

export function parseInstagramWebhook(body: unknown): ParsedWebhook {
  const root = obj(body);
  const out: ParsedWebhook = { object: str(root?.object), comments: [], otherChanges: 0 };
  if (!root || !Array.isArray(root.entry)) return out;
  for (const entryRaw of root.entry.slice(0, 1000)) {
    const entry = obj(entryRaw);
    const igAccountId = str(entry?.id);
    if (!entry || !igAccountId || !Array.isArray(entry.changes)) continue;
    for (const changeRaw of entry.changes) {
      const change = obj(changeRaw);
      const value = obj(change?.value);
      if (!change || !value || change.field !== "comments") {
        out.otherChanges++;
        continue;
      }
      // `id` per the comments webhook reference; `comment_id` is accepted defensively (seen on some Unified Login apps).
      const commentId = str(value.id) ?? str(value.comment_id);
      if (!commentId) {
        out.otherChanges++;
        continue;
      }
      const from = obj(value.from);
      const media = obj(value.media);
      out.comments.push({
        igAccountId,
        commentId,
        text: typeof value.text === "string" ? value.text : "",
        mediaId: str(media?.id),
        mediaProductType: str(media?.media_product_type),
        fromId: str(from?.id),
        fromUsername: str(from?.username),
        parentId: str(value.parent_id),
      });
    }
  }
  return out;
}

/** Meta signed_request (deauthorize / data deletion): base64url(signature).base64url(payload), HMAC-SHA256 with the app secret. */
export function splitSignedRequest(signed: string): { sig: Buffer; payloadPart: string; payload: Record<string, unknown> } | null {
  const [sigPart, payloadPart] = signed.split(".", 2);
  if (!sigPart || !payloadPart) return null;
  try {
    const payload = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf8")) as unknown;
    const p = obj(payload);
    if (!p) return null;
    return { sig: Buffer.from(sigPart, "base64url"), payloadPart, payload: p };
  } catch {
    return null;
  }
}
