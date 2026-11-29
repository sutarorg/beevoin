import { Inject, Injectable } from "@nestjs/common";
import { APP_CONFIG, type AppConfig } from "../../common/config.js";
import { Errors } from "../../common/errors.js";
import { fetchWithTimeout, HTTP_FETCH, TimeoutError, type FetchLike } from "../../common/http-client.js";

/**
 * Two Meta setups are supported (config `meta.loginMode`). Neither needs a Facebook Page.
 *
 * - **Unified Login** (default; the only setup offered to Meta apps created since late Oct 2026):
 *   www.facebook.com/dialog/oauth with `config_id` → code exchange on graph.facebook.com → Business Integration
 *   System User token. `/me` is the system user, so the client's Instagram accounts come from
 *   `/me/assigned_instagram_accounts`. All other calls use graph.facebook.com with the Instagram account ID.
 * - **Instagram Login** (older apps): www.instagram.com (authorize), api.instagram.com (code exchange),
 *   graph.instagram.com (everything else), 60-day token refreshed with ig_refresh_token.
 *
 * Media, subscribed_apps, private replies (/{ig-id}/messages) and conversations use the same paths on both hosts.
 * Tokens are passed in the Authorization header for Graph calls (never in logged URLs) except where Meta's
 * token endpoints require query parameters.
 */
export const INSTAGRAM_LOGIN_SCOPES = ["instagram_business_basic", "instagram_business_manage_comments", "instagram_business_manage_messages"] as const;
/** Permissions the Unified Login configuration must include (set in the App Dashboard, not in the login URL). */
export const UNIFIED_LOGIN_SCOPES = ["instagram_basic", "instagram_manage_comments", "instagram_manage_messages"] as const;

export function requiredScopes(mode: "unified" | "instagram"): readonly string[] {
  return mode === "unified" ? UNIFIED_LOGIN_SCOPES : INSTAGRAM_LOGIN_SCOPES;
}

export type MetaClassification =
  | "ok"
  | "rate_limited"
  | "permission_error"
  | "token_expired"
  | "window_expired"
  | "recipient_unavailable"
  | "invalid_request"
  | "platform_error"
  | "timeout";

export interface MetaErrorInfo {
  httpStatus: number | null;
  code: number | null;
  subcode: number | null;
  type: string | null;
  message: string | null;
  fbtraceId: string | null;
}

export class MetaApiError extends Error {
  constructor(
    public readonly info: MetaErrorInfo,
    public readonly classification: MetaClassification,
  ) {
    super(`Meta API error ${info.code ?? info.httpStatus}: ${classification}`);
  }
}

/** Result of a private-reply send. `ambiguous` = Meta may or may not have delivered it (never re-send). */
export type SendOutcome =
  | { kind: "sent"; messageId: string; recipientId: string | null; httpStatus: number; durationMs: number }
  | { kind: "failed"; classification: Exclude<MetaClassification, "ok" | "timeout">; error: MetaErrorInfo; durationMs: number }
  | { kind: "ambiguous"; classification: "timeout" | "platform_error"; error: MetaErrorInfo; durationMs: number };

const RATE_LIMIT_CODES = new Set([4, 17, 32, 613, 80002, 80006, 80007]);
/** Network errors that prove the request never reached Meta (safe to call "failed"). */
const NOT_SENT_NET = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ERR_INVALID_URL", "UND_ERR_CONNECT_TIMEOUT"]);

export function classifyMetaError(info: MetaErrorInfo): Exclude<MetaClassification, "ok" | "timeout"> {
  const { code, subcode, httpStatus } = info;
  if (code !== null && RATE_LIMIT_CODES.has(code)) return "rate_limited";
  if (code === 190 || subcode === 463 || subcode === 467) return "token_expired";
  if (code === 10 && subcode === 2534022) return "window_expired";
  if (code === 100 && (subcode === 2534025 || subcode === 2018001)) return "recipient_unavailable";
  if (code === 551 || subcode === 2018278 || subcode === 2534014) return "recipient_unavailable";
  if (code === 10 || (code !== null && code >= 200 && code < 300) || code === 3) return "permission_error";
  if (code === 1 || code === 2 || (httpStatus !== null && httpStatus >= 500)) return "platform_error";
  return "invalid_request";
}

interface GraphErrorBody {
  error?: { message?: string; type?: string; code?: number; error_subcode?: number; fbtrace_id?: string };
  error_type?: string;
  error_message?: string;
  code?: number;
}

function errorInfo(httpStatus: number | null, body: GraphErrorBody | null): MetaErrorInfo {
  const e = body?.error;
  return {
    httpStatus,
    code: e?.code ?? (typeof body?.code === "number" ? body.code : null),
    subcode: e?.error_subcode ?? null,
    type: e?.type ?? body?.error_type ?? null,
    message: (e?.message ?? body?.error_message ?? null)?.slice(0, 300) ?? null,
    fbtraceId: e?.fbtrace_id ?? null,
  };
}

export interface IgProfile {
  igAccountId: string;
  appScopedId: string | null;
  username: string;
  name: string | null;
  accountType: "business" | "creator" | "professional" | "personal" | "unknown";
  profilePictureUrl: string | null;
}

/** Result of the Unified Login code exchange plus `debug_token` inspection. */
export interface UnifiedGrant {
  accessToken: string;
  /** Granted permissions reported by debug_token. */
  permissions: string[];
  /** null = the configuration issues non-expiring tokens. */
  expiresAt: Date | null;
}

export interface AssignedIgAccount {
  igAccountId: string;
  username: string | null;
}

export interface IgMediaItem {
  id: string;
  caption: string | null;
  mediaType: string;
  mediaProductType: string | null;
  thumbnailUrl: string | null;
  mediaUrl: string | null;
  permalink: string | null;
  timestamp: string;
  commentsEnabled: boolean;
}

const MEDIA_FIELDS = "id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp,is_comment_enabled";

@Injectable()
export class MetaClient {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(HTTP_FETCH) private readonly http: FetchLike,
  ) {}

  private get meta() {
    if (!this.config.meta) throw Errors.notConfigured("meta");
    return this.config.meta;
  }

  private graph(path: string) {
    return `${this.config.providers.metaGraph}/${this.meta.graphVersion}${path}`;
  }

  get loginMode(): "unified" | "instagram" {
    return this.meta.loginMode;
  }

  /** Authorization URL: Facebook Login for Business with `config_id` (unified) or Business Login for Instagram. */
  authorizeUrl(state: string): string {
    if (this.meta.loginMode === "unified") {
      // Format from Meta's "Get started with the Instagram API with Unified Login" (Step 4). `prompt=login` always
      // offers both the Instagram and the Facebook login options; `state` is the standard OAuth CSRF parameter.
      const u = new URL(`${this.config.providers.metaAuthorize}/dialog/oauth`);
      u.searchParams.set("client_id", this.meta.appId);
      u.searchParams.set("config_id", this.meta.configId ?? "");
      u.searchParams.set("redirect_uri", this.meta.redirectUri);
      u.searchParams.set("response_type", "code");
      u.searchParams.set("override_default_response_type", "true");
      u.searchParams.set("prompt", "login");
      u.searchParams.set("state", state);
      return u.toString();
    }
    const u = new URL(`${this.config.providers.metaAuthorize}/oauth/authorize`);
    u.searchParams.set("client_id", this.meta.appId);
    u.searchParams.set("redirect_uri", this.meta.redirectUri);
    u.searchParams.set("response_type", "code");
    u.searchParams.set("scope", INSTAGRAM_LOGIN_SCOPES.join(","));
    u.searchParams.set("state", state);
    u.searchParams.set("enable_fb_login", "false");
    u.searchParams.set("force_reauth", "true");
    return u.toString();
  }

  private async call<T>(url: string, init: RequestInit, timeoutMs = 10_000): Promise<T> {
    let res: Response;
    try {
      res = await fetchWithTimeout(this.http, url, init, timeoutMs);
    } catch (e) {
      if (e instanceof TimeoutError) throw new MetaApiError(errorInfo(null, null), "timeout");
      throw new MetaApiError({ ...errorInfo(null, null), message: "network error" }, "platform_error");
    }
    const body = (await res.json().catch(() => null)) as (T & GraphErrorBody) | null;
    if (!res.ok || body?.error || (body && "error_type" in body && body.error_type)) {
      const info = errorInfo(res.status, body);
      throw new MetaApiError(info, classifyMetaError(info));
    }
    if (body === null) throw new MetaApiError(errorInfo(res.status, null), "platform_error");
    return body;
  }

  /** Step 2: code → short-lived token (+ granted permissions). */
  async exchangeCode(code: string): Promise<{ accessToken: string; userId: string; permissions: string[] }> {
    const form = new URLSearchParams({
      client_id: this.meta.appId,
      client_secret: this.meta.appSecret,
      grant_type: "authorization_code",
      redirect_uri: this.meta.redirectUri,
      code: code.replace(/#_$/, ""),
    });
    type Row = { access_token: string; user_id: string | number; permissions: string | string[] };
    const body = await this.call<{ data?: Row[] } & Partial<Row>>(`${this.config.providers.metaApi}/oauth/access_token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form,
    });
    const row = body.data?.[0] ?? (body as Partial<Row>);
    if (!row.access_token || row.user_id === undefined) throw new MetaApiError(errorInfo(200, null), "invalid_request");
    const perms = Array.isArray(row.permissions) ? row.permissions : String(row.permissions ?? "").split(",");
    return { accessToken: row.access_token, userId: String(row.user_id), permissions: perms.map((p) => p.trim()).filter(Boolean) };
  }

  /**
   * Unified Login: code → Business Integration System User token (server-to-server on graph.facebook.com, with the
   * Meta app ID and secret), then `debug_token` for the granted permissions and expiry (0 = never expires).
   */
  async exchangeCodeUnified(code: string): Promise<UnifiedGrant> {
    const u = new URL(this.graph("/oauth/access_token"));
    u.searchParams.set("client_id", this.meta.appId);
    u.searchParams.set("client_secret", this.meta.appSecret);
    u.searchParams.set("redirect_uri", this.meta.redirectUri);
    u.searchParams.set("code", code.replace(/#_=?_?$/, ""));
    const tok = await this.call<{ access_token?: string; expires_in?: number }>(u.toString(), { method: "GET" });
    if (!tok.access_token) throw new MetaApiError(errorInfo(200, null), "invalid_request");
    const d = new URL(this.graph("/debug_token"));
    d.searchParams.set("input_token", tok.access_token);
    d.searchParams.set("access_token", `${this.meta.appId}|${this.meta.appSecret}`);
    type Debug = { data?: { is_valid?: boolean; app_id?: string | number; scopes?: string[]; expires_at?: number } };
    const dbg = await this.call<Debug>(d.toString(), { method: "GET" });
    const data = dbg.data ?? {};
    if (data.is_valid === false || (data.app_id !== undefined && String(data.app_id) !== this.meta.appId)) throw new MetaApiError(errorInfo(200, null), "permission_error");
    const expiresAt = data.expires_at && data.expires_at > 0 ? new Date(data.expires_at * 1000) : tok.expires_in && tok.expires_in > 0 ? new Date(Date.now() + tok.expires_in * 1000) : null;
    return { accessToken: tok.access_token, permissions: (data.scopes ?? []).map((p) => String(p).trim()).filter(Boolean), expiresAt };
  }

  /** Unified Login: `/me` is the business integration system user. Returns its app-scoped ID and the client business ID. */
  async businessIdentity(token: string): Promise<{ appScopedId: string | null; clientBusinessId: string | null }> {
    const b = await this.call<{ id?: string; client_business_id?: string }>(this.graph("/me?fields=id,client_business_id"), { method: "GET", headers: { authorization: `Bearer ${token}` } });
    return { appScopedId: b.id ?? null, clientBusinessId: b.client_business_id ?? null };
  }

  /** Unified Login: the Instagram professional accounts the client shared with Beevo (one token covers all of them). */
  async assignedInstagramAccounts(token: string): Promise<AssignedIgAccount[]> {
    const b = await this.call<{ data?: { id: string | number; username?: string }[] }>(this.graph("/me/assigned_instagram_accounts?fields=id,username&limit=50"), { method: "GET", headers: { authorization: `Bearer ${token}` } });
    return (b.data ?? []).map((a) => ({ igAccountId: String(a.id), username: a.username ?? null }));
  }

  /**
   * Unified Login: profile of one shared Instagram account. Only professional accounts can be shared through a
   * business portfolio, so the type is reported as "professional" (Graph does not expose Business vs Creator here).
   */
  async accountProfile(igAccountId: string, token: string): Promise<IgProfile> {
    const b = await this.call<{ id: string | number; username: string; name?: string; profile_picture_url?: string }>(
      this.graph(`/${encodeURIComponent(igAccountId)}?fields=id,username,name,profile_picture_url`),
      { method: "GET", headers: { authorization: `Bearer ${token}` } },
    );
    return { igAccountId: String(b.id), appScopedId: null, username: b.username, name: b.name ?? null, accountType: "professional", profilePictureUrl: b.profile_picture_url ?? null };
  }

  /** Step 3: short-lived → long-lived (≈60 days). */
  async longLived(shortToken: string): Promise<{ accessToken: string; expiresIn: number }> {
    const u = new URL(`${this.config.providers.metaGraph}/access_token`);
    u.searchParams.set("grant_type", "ig_exchange_token");
    u.searchParams.set("client_secret", this.meta.appSecret);
    u.searchParams.set("access_token", shortToken);
    const b = await this.call<{ access_token: string; expires_in: number }>(u.toString(), { method: "GET" });
    return { accessToken: b.access_token, expiresIn: b.expires_in };
  }

  /** Refresh a long-lived token (must be ≥24 h old and unexpired). */
  async refresh(longToken: string): Promise<{ accessToken: string; expiresIn: number }> {
    const u = new URL(`${this.config.providers.metaGraph}/refresh_access_token`);
    u.searchParams.set("grant_type", "ig_refresh_token");
    u.searchParams.set("access_token", longToken);
    const b = await this.call<{ access_token: string; expires_in: number }>(u.toString(), { method: "GET" });
    return { accessToken: b.access_token, expiresIn: b.expires_in };
  }

  /** Instagram Login only: `/me` is the Instagram account. In unified mode use `accountProfile(igAccountId, token)`. */
  async profile(token: string): Promise<IgProfile> {
    const b = await this.call<{ id: string; user_id?: string | number; username: string; name?: string; account_type?: string; profile_picture_url?: string }>(
      this.graph("/me?fields=id,user_id,username,name,account_type,profile_picture_url"),
      { method: "GET", headers: { authorization: `Bearer ${token}` } },
    );
    const t = (b.account_type ?? "").toUpperCase();
    return {
      igAccountId: String(b.user_id ?? b.id),
      appScopedId: b.id ?? null,
      username: b.username,
      name: b.name ?? null,
      accountType: t === "BUSINESS" ? "business" : t === "MEDIA_CREATOR" || t === "CREATOR" ? "creator" : t === "PERSONAL" ? "personal" : "unknown",
      profilePictureUrl: b.profile_picture_url ?? null,
    };
  }

  async subscribeComments(igAccountId: string, token: string): Promise<boolean> {
    const b = await this.call<{ success?: boolean }>(this.graph(`/${encodeURIComponent(igAccountId)}/subscribed_apps?subscribed_fields=comments`), {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    });
    return b.success === true;
  }

  async unsubscribe(igAccountId: string, token: string): Promise<void> {
    await this.call<{ success?: boolean }>(this.graph(`/${encodeURIComponent(igAccountId)}/subscribed_apps`), {
      method: "DELETE",
      headers: { authorization: `Bearer ${token}` },
    });
  }

  async listMedia(igAccountId: string, token: string, after: string | null, limit = 25): Promise<{ items: IgMediaItem[]; next: string | null }> {
    const u = new URL(this.graph(`/${encodeURIComponent(igAccountId)}/media`));
    u.searchParams.set("fields", MEDIA_FIELDS);
    u.searchParams.set("limit", String(limit));
    if (after) u.searchParams.set("after", after);
    type Raw = { id: string; caption?: string; media_type: string; media_product_type?: string; thumbnail_url?: string; media_url?: string; permalink?: string; timestamp: string; is_comment_enabled?: boolean };
    const b = await this.call<{ data: Raw[]; paging?: { cursors?: { after?: string }; next?: string } }>(u.toString(), {
      method: "GET",
      headers: { authorization: `Bearer ${token}` },
    });
    return { items: b.data.map(mapMedia), next: b.paging?.next ? (b.paging.cursors?.after ?? null) : null };
  }

  /** Fresh single-media check. Returns null when the media no longer exists (or isn't visible to this token). */
  async getMedia(mediaId: string, token: string): Promise<IgMediaItem | null> {
    try {
      type Raw = Parameters<typeof mapMedia>[0];
      const b = await this.call<Raw>(this.graph(`/${encodeURIComponent(mediaId)}?fields=${MEDIA_FIELDS}`), { method: "GET", headers: { authorization: `Bearer ${token}` } });
      return mapMedia(b);
    } catch (e) {
      if (e instanceof MetaApiError && e.classification === "invalid_request" && e.info.code === 100) return null;
      throw e;
    }
  }

  /**
   * Sends the ONE private reply for a comment. Never retried here. Outcome classification:
   * 2xx + message_id → sent; Meta error body (4xx, or 2xx with error) → failed; timeout, connection reset
   * after sending, or 5xx → ambiguous.
   */
  async sendPrivateReply(igAccountId: string, token: string, commentId: string, text: string): Promise<SendOutcome> {
    const started = Date.now();
    let res: Response;
    try {
      res = await fetchWithTimeout(
        this.http,
        this.graph(`/${encodeURIComponent(igAccountId)}/messages`),
        {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: JSON.stringify({ recipient: { comment_id: commentId }, message: { text } }),
        },
        this.meta.sendTimeoutMs,
      );
    } catch (e) {
      const durationMs = Date.now() - started;
      if (e instanceof TimeoutError) return { kind: "ambiguous", classification: "timeout", error: { ...errorInfo(null, null), message: `timed out after ${e.afterMs} ms` }, durationMs };
      const code = (e as { cause?: { code?: string } }).cause?.code ?? "";
      if (NOT_SENT_NET.has(code)) return { kind: "failed", classification: "platform_error", error: { ...errorInfo(null, null), message: `network: ${code}` }, durationMs };
      return { kind: "ambiguous", classification: "platform_error", error: { ...errorInfo(null, null), message: `network: ${code || "unknown"}` }, durationMs };
    }
    const durationMs = Date.now() - started;
    const body = (await res.json().catch(() => null)) as ({ message_id?: string; recipient_id?: string } & GraphErrorBody) | null;
    if (res.ok && body?.message_id && !body.error) return { kind: "sent", messageId: body.message_id, recipientId: body.recipient_id ?? null, httpStatus: res.status, durationMs };
    const info = errorInfo(res.status, body);
    if (res.status >= 500 || (res.ok && !body?.error)) return { kind: "ambiguous", classification: "platform_error", error: info, durationMs };
    const classification = classifyMetaError(info);
    if (classification === "platform_error") return { kind: "ambiguous", classification, error: info, durationMs };
    return { kind: "failed", classification, error: info, durationMs };
  }

  /**
   * Reconciliation for AMBIGUOUS sends: looks for a message from the business to this commenter created at or after
   * `since`. Returns the message ID when found, null when the conversation shows no such message.
   */
  async findSentMessage(igAccountId: string, token: string, commenterIgId: string, since: Date): Promise<string | null> {
    const u = new URL(this.graph(`/${encodeURIComponent(igAccountId)}/conversations`));
    u.searchParams.set("platform", "instagram");
    u.searchParams.set("user_id", commenterIgId);
    u.searchParams.set("fields", "messages.limit(20){id,created_time,from}");
    type Conv = { messages?: { data?: { id: string; created_time: string; from?: { id?: string } }[] } };
    const b = await this.call<{ data: Conv[] }>(u.toString(), { method: "GET", headers: { authorization: `Bearer ${token}` } });
    for (const conv of b.data ?? []) {
      for (const m of conv.messages?.data ?? []) {
        if (m.from?.id === igAccountId && new Date(m.created_time).getTime() >= since.getTime() - 60_000) return m.id;
      }
    }
    return null;
  }
}

function mapMedia(r: { id: string; caption?: string; media_type: string; media_product_type?: string; thumbnail_url?: string; media_url?: string; permalink?: string; timestamp: string; is_comment_enabled?: boolean }): IgMediaItem {
  return {
    id: r.id,
    caption: r.caption ?? null,
    mediaType: r.media_type,
    mediaProductType: r.media_product_type ?? null,
    thumbnailUrl: r.thumbnail_url ?? (r.media_type === "IMAGE" || r.media_type === "CAROUSEL_ALBUM" ? (r.media_url ?? null) : null),
    mediaUrl: r.media_url ?? null,
    permalink: r.permalink ?? null,
    timestamp: r.timestamp,
    commentsEnabled: r.is_comment_enabled !== false,
  };
}
