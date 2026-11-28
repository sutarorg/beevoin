/**
 * Test fixtures — exist only under test/. Provider responses follow the shapes in Meta's official docs
 * (Business Login for Instagram, Graph media, private replies) and Dodo/Resend API references.
 */
import { createHmac, randomUUID } from "node:crypto";
import { json, type Harness } from "./harness.js";

export const IG = {
  accountId: "17841400000000001",
  appScopedId: "9000000000000001",
  username: "creator_one",
  postId: "18000000000000001",
  reelId: "18000000000000002",
  storyId: "18000000000000003",
};

export interface MetaScript {
  accountId?: string;
  username?: string;
  accountType?: string;
  permissions?: string;
}

/** Installs Meta OAuth + profile + media + subscribe routes for one Instagram professional account. */
export function scriptMeta(h: Harness, s: MetaScript = {}) {
  const accountId = s.accountId ?? IG.accountId;
  h.stub
    .on("POST", /api\.instagram\.com\/oauth\/access_token/, () =>
      json(200, { data: [{ access_token: `IGQshort${accountId}xxxxxxxxxxxxxxxxxxxx`, user_id: accountId, permissions: s.permissions ?? "instagram_business_basic,instagram_business_manage_comments,instagram_business_manage_messages" }] }),
    )
    .on("GET", /graph\.instagram\.com\/access_token\?/, () => json(200, { access_token: `IGQlong${accountId}xxxxxxxxxxxxxxxxxxxxx`, token_type: "bearer", expires_in: 5183944 }))
    .on("GET", /graph\.instagram\.com\/v27\.0\/me\?/, (c) => {
      const tokenAcc = /IGQlong(\d+)/.exec(c.headers.authorization ?? "")?.[1] ?? accountId;
      return json(200, { id: `app_${tokenAcc}`, user_id: tokenAcc, username: tokenAcc === accountId ? (s.username ?? IG.username) : `user_${tokenAcc}`, name: "Creator One", account_type: s.accountType ?? "BUSINESS", profile_picture_url: "https://scontent.cdninstagram.com/p.jpg" });
    })
    .on("POST", /subscribed_apps\?subscribed_fields=comments/, () => json(200, { success: true }))
    .on("DELETE", /subscribed_apps$/, () => json(200, { success: true }))
    .on("GET", /\/v27\.0\/\d+\/media\?/, () =>
      json(200, {
        data: [
          { id: IG.postId, caption: "Comment GUIDE for the free guide", media_type: "IMAGE", media_product_type: "FEED", media_url: "https://scontent.cdninstagram.com/m1.jpg", permalink: "https://www.instagram.com/p/AAA/", timestamp: "2026-11-20T10:00:00+0000", is_comment_enabled: true },
          { id: IG.reelId, caption: "Reel", media_type: "VIDEO", media_product_type: "REELS", thumbnail_url: "https://scontent.cdninstagram.com/r.jpg", permalink: "https://www.instagram.com/reel/BBB/", timestamp: "2026-11-21T10:00:00+0000", is_comment_enabled: true },
          { id: IG.storyId, media_type: "IMAGE", media_product_type: "STORY", timestamp: "2026-11-22T10:00:00+0000" },
        ],
        paging: { cursors: { before: "b", after: "a" } },
      }),
    )
    .on("GET", new RegExp(`/v27\\.0/(${IG.postId}|${IG.reelId})\\?fields=`), (c) => {
      const isReel = c.url.includes(IG.reelId);
      return json(200, isReel
        ? { id: IG.reelId, caption: "Reel", media_type: "VIDEO", media_product_type: "REELS", thumbnail_url: "https://scontent.cdninstagram.com/r.jpg", permalink: "https://www.instagram.com/reel/BBB/", timestamp: "2026-11-21T10:00:00+0000", is_comment_enabled: true }
        : { id: IG.postId, caption: "Comment GUIDE for the free guide", media_type: "IMAGE", media_product_type: "FEED", media_url: "https://scontent.cdninstagram.com/m1.jpg", permalink: "https://www.instagram.com/p/AAA/", timestamp: "2026-11-20T10:00:00+0000", is_comment_enabled: true });
    });
}

/** Simulates an active, webhook-applied Dodo subscription (billing tests cover the real webhook path). */
export async function giveSubscription(h: Harness, userId: string, plan: "starter" | "growth" | "pro" = "starter", opts: { status?: string; anchor?: Date } = {}) {
  const anchor = opts.anchor ?? new Date(Date.now() - 3 * 86_400_000);
  await h.sql.query(
    `insert into app.subscriptions (id, user_id, provider_subscription_id, plan, interval, status, amount, current_period_start, current_period_end, renews_at, usage_anchor, provider_updated_at, updated_at)
     values (gen_random_uuid(), $1, $2, $3, 'monthly', $4, $5, $6, $7, $7, $6, now(), now())`,
    [userId, `sub_${randomUUID().slice(0, 12)}`, plan, opts.status ?? "active", plan === "starter" ? 29900 : plan === "growth" ? 69900 : 149900, anchor, new Date(anchor.getTime() + 30 * 86_400_000)],
  );
}

/** Runs the real OAuth start → callback flow against the scripted Meta endpoints. Returns the Beevo account ID. */
export async function connectInstagram(h: Harness, token: string, s: MetaScript = {}): Promise<string> {
  scriptMeta(h, s);
  const start = await h.request("POST", "/v1/instagram/oauth/start", { token, body: { returnTo: "/dashboard/instagram" } });
  if (start.status !== 200) throw new Error(`oauth start failed: ${start.status} ${start.text}`);
  const url = new URL((start.body.data as { authorizationUrl: string }).authorizationUrl);
  const state = url.searchParams.get("state")!;
  const cb = await h.request("POST", "/v1/instagram/oauth/callback", { token, body: { state, code: "AQBx-code#_" } });
  if (cb.status !== 200) throw new Error(`oauth callback failed: ${cb.status} ${cb.text}`);
  return (cb.body.data as { accountId: string }).accountId;
}

export async function publishAutomation(h: Harness, token: string, accountId: string, opts: { keywords?: string[]; mediaId?: string; name?: string; publish?: boolean } = {}) {
  return h.request("POST", "/v1/automations", {
    token,
    body: {
      name: opts.name ?? "Guide DM",
      accountId,
      mediaId: opts.mediaId ?? IG.postId,
      trigger: opts.keywords ? { type: "keyword", keywords: opts.keywords } : { type: "any_comment" },
      reply: { text: "Here’s your guide 👇", links: ["https://example.com/guide"] },
      publish: opts.publish ?? true,
      requestKey: randomUUID(),
    },
  });
}

export function commentPayload(changes: { commentId: string; text: string; mediaId?: string; fromId?: string; fromUsername?: string; product?: string; accountId?: string }[]) {
  const byAccount = new Map<string, unknown[]>();
  for (const c of changes) {
    const acc = c.accountId ?? IG.accountId;
    const list = byAccount.get(acc) ?? [];
    list.push({ field: "comments", value: { id: c.commentId, from: { id: c.fromId ?? `fan_${c.commentId}`, username: c.fromUsername ?? `fan_${c.commentId}` }, text: c.text, media: { id: c.mediaId ?? IG.postId, media_product_type: c.product ?? "FEED" } } });
    byAccount.set(acc, list);
  }
  return JSON.stringify({ object: "instagram", entry: [...byAccount.entries()].map(([id, ch]) => ({ id, time: Math.floor(Date.now() / 1000), changes: ch })) });
}

export function metaSignature(h: Harness, body: string) {
  return `sha256=${createHmac("sha256", h.config.meta!.appSecret).update(body).digest("hex")}`;
}

export function postWebhook(h: Harness, body: string, signature = metaSignature(h, body)) {
  return h.request("POST", "/v1/webhooks/meta", { rawBody: body, headers: { "content-type": "application/json", "x-hub-signature-256": signature } });
}

/** Scripts the private-reply endpoint. */
export function scriptSend(h: Harness, handler: (commentId: string) => Response | Promise<Response>) {
  h.stub.on("POST", /\/v27\.0\/\d+\/messages$/, (c) => handler((JSON.parse(c.body) as { recipient: { comment_id: string } }).recipient.comment_id));
}

export const sentOk = (commentId: string) => json(200, { recipient_id: `r_${commentId}`, message_id: `m_${commentId}` });
