import { Inject, Injectable } from "@nestjs/common";
import { AuditService } from "../../common/audit.js";
import type { AuthUser } from "../../common/auth.js";
import { APP_CONFIG, type AppConfig } from "../../common/config.js";
import { decryptSecret, encryptSecret, randomToken, sha256Hex } from "../../common/crypto.js";
import { Db } from "../../common/db.js";
import { ApiError, Errors } from "../../common/errors.js";
import { log } from "../../common/logger.js";
import type { InstagramAccount as AccountRow, InstagramMedia as MediaRow, MediaType } from "../../generated/prisma/client.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { SubscriptionsService } from "../subscriptions/subscriptions.service.js";
import { MetaApiError, MetaClient, requiredScopes, type IgMediaItem, type IgProfile } from "./meta-client.js";

const OAUTH_TTL_MS = 10 * 60_000;
/** Refresh when the token is at least a day old and has less than this left (Meta: refreshable after 24 h, valid 60 days). */
const REFRESH_WHEN_REMAINING_MS = 45 * 86_400_000;
const MEDIA_CACHE_MS = 10 * 60_000;

/** Normalised result of either login setup, before anything is stored. */
interface Grant {
  accessToken: string;
  permissions: string[];
  expiresAt: Date | null;
  profile: IgProfile;
  appScopedId: string | null;
  clientBusinessId: string | null;
}

/**
 * Unified Login can share several Instagram accounts in one login. Beevo connects one per login:
 * the account being reconnected, otherwise the first shared account this customer hasn't connected yet,
 * otherwise the first shared account (a plain re-login refreshes its token).
 */
export function pickSharedAccount<T extends { igAccountId: string }>(shared: T[], reconnectIgAccountId: string | null, alreadyConnected: Set<string>): T | null {
  if (!shared.length) return null;
  if (reconnectIgAccountId) return shared.find((a) => a.igAccountId === reconnectIgAccountId) ?? null;
  return shared.find((a) => !alreadyConnected.has(a.igAccountId)) ?? shared[0];
}

/** Business, Creator, or (Unified Login) a professional account shared through a business portfolio. */
export function isProfessional(type: string): boolean {
  return type === "business" || type === "creator" || type === "professional";
}

export type MediaIneligibleReason = "reels_not_supported" | "unsupported_type" | "unavailable" | "comments_disabled";

export interface InstagramMediaDto {
  id: string;
  accountId: string;
  type: MediaType;
  caption: string | null;
  thumbnailUrl: string | null;
  permalink: string | null;
  postedAt: string;
  eligible: boolean;
  ineligibleReason: MediaIneligibleReason | null;
}

/** Allow-listed return paths after the OAuth round trip (no open redirects). */
export function safeReturnTo(raw: string | null | undefined): string {
  const fallback = "/dashboard/instagram";
  if (!raw || raw.length > 300) return fallback;
  if (!raw.startsWith("/dashboard") || raw.startsWith("//") || raw.includes("\\") || /[\u0000-\u001f]/.test(raw)) return fallback;
  return raw;
}

export function mediaTypeOf(m: Pick<IgMediaItem, "mediaType" | "mediaProductType">): MediaType | null {
  const product = (m.mediaProductType ?? "FEED").toUpperCase();
  if (product === "STORY" || product === "AD") return null;
  if (product === "REELS") return "reel";
  switch (m.mediaType.toUpperCase()) {
    case "IMAGE":
      return "image";
    case "CAROUSEL_ALBUM":
      return "carousel";
    case "VIDEO":
      return "video";
    default:
      return null;
  }
}

@Injectable()
export class InstagramService {
  constructor(
    private readonly db: Db,
    private readonly meta: MetaClient,
    private readonly subs: SubscriptionsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private get key() {
    if (!this.config.tokenEncryption) throw Errors.notConfigured("token_encryption");
    return this.config.tokenEncryption;
  }

  private aad(accountId: string) {
    return `instagram_account:${accountId}`;
  }

  encryptToken(accountId: string, token: string) {
    return encryptSecret(token, this.key.key, this.aad(accountId));
  }

  /** Decrypts the account token. Server memory only — never returned or logged. */
  decryptToken(account: Pick<AccountRow, "id" | "tokenCiphertext">): string | null {
    if (!account.tokenCiphertext) return null;
    try {
      return decryptSecret(account.tokenCiphertext, this.key.key, this.aad(account.id));
    } catch {
      log.error("instagram.token_decrypt_failed", { accountId: account.id });
      return null;
    }
  }

  /**
   * Returns a usable token, refreshing it opportunistically (no scheduler: refresh happens whenever the account
   * is used and the token is due). Marks the account `needs_reconnect` when Meta rejects the token.
   */
  async usableToken(account: AccountRow): Promise<string | null> {
    if (account.connectionStatus === "disconnected") return null;
    const token = this.decryptToken(account);
    if (!token) return null;
    const now = Date.now();
    if (account.tokenExpiresAt && account.tokenExpiresAt.getTime() <= now) {
      await this.markNeedsReconnect(account, "expired");
      return null;
    }
    const refreshedAt = (account.tokenRefreshedAt ?? account.connectedAt).getTime();
    const remaining = account.tokenExpiresAt ? account.tokenExpiresAt.getTime() - now : Infinity;
    // Unified Login tokens (Business Integration System User) can't be refreshed with ig_refresh_token: when one
    // has an expiry and reaches it, the account is marked needs_reconnect above.
    if (this.config.meta?.loginMode === "instagram" && now - refreshedAt >= 86_400_000 && remaining < REFRESH_WHEN_REMAINING_MS) {
      try {
        const fresh = await this.meta.refresh(token);
        await this.db.system.instagramAccount.update({
          where: { id: account.id },
          data: { tokenCiphertext: this.encryptToken(account.id, fresh.accessToken), tokenKeyVersion: this.key.version, tokenExpiresAt: new Date(now + fresh.expiresIn * 1000), tokenRefreshedAt: new Date(now) },
        });
        return fresh.accessToken;
      } catch (e) {
        if (e instanceof MetaApiError && (e.classification === "token_expired" || e.classification === "permission_error")) {
          await this.markNeedsReconnect(account, e.classification === "token_expired" ? "expired" : "missing");
          return null;
        }
        log.warn("instagram.token_refresh_deferred", { accountId: account.id, classification: e instanceof MetaApiError ? e.classification : "unknown" });
      }
    }
    return token;
  }

  async markNeedsReconnect(account: Pick<AccountRow, "id" | "userId" | "username" | "connectionStatus">, permission: "expired" | "missing") {
    if (account.connectionStatus !== "connected") return;
    const n = await this.db.system.instagramAccount.updateMany({
      where: { id: account.id, connectionStatus: "connected" },
      data: { connectionStatus: "needs_reconnect", permissionStatus: permission },
    });
    if (n.count === 1) {
      await this.audit.record({ actor: { type: "system" }, action: "instagram.needs_reconnect", target: { type: "instagram_account", id: account.id, label: account.username }, subjectUserId: account.userId, result: "success", metadata: { permission } });
      await this.notifications.accountNeedsReconnect(account.userId, account.username, account.id);
    }
  }

  // ───────────── OAuth ─────────────

  async startOAuth(user: AuthUser, reconnectAccountId: string | null, returnTo: string | null): Promise<{ authorizationUrl: string }> {
    if (!this.config.meta) throw Errors.notConfigured("meta");
    if (reconnectAccountId) {
      const acc = await this.db.system.instagramAccount.findFirst({ where: { id: reconnectAccountId, userId: user.id } });
      if (!acc) throw Errors.notFound("That Instagram account");
    } else {
      await this.assertCanConnectAnother(user.id);
    }
    const state = randomToken(32);
    await this.db.system.oAuthState.create({
      data: { stateHash: sha256Hex(state), userId: user.id, reconnectAccountId, returnTo: safeReturnTo(returnTo), expiresAt: new Date(Date.now() + OAUTH_TTL_MS) },
    });
    return { authorizationUrl: this.meta.authorizeUrl(state) };
  }

  private async assertCanConnectAnother(userId: string) {
    const { entitlements } = await this.subs.entitlements(userId);
    if (!entitlements) throw new ApiError(402, "plan_required", "Choose a plan before connecting an Instagram account.");
    const connected = await this.db.system.instagramAccount.count({ where: { userId, connectionStatus: { not: "disconnected" } } });
    if (connected >= entitlements.instagramAccounts) {
      throw new ApiError(403, "entitlement_exceeded", `Your plan includes ${entitlements.instagramAccounts} Instagram account${entitlements.instagramAccounts === 1 ? "" : "s"}. Disconnect one or change plan to add another.`);
    }
  }

  /**
   * Completes Business Login. The state must: exist, belong to this signed-in user (CSRF/session binding),
   * be unexpired (10 min) and unused (single-use, consumed atomically before the code is exchanged).
   */
  async completeOAuth(user: AuthUser, input: { code?: string | null; state: string; error?: string | null }): Promise<{ accountId: string | null; returnTo: string; status: "success" | "cancelled" }> {
    const stateHash = sha256Hex(input.state);
    const row = await this.db.system.oAuthState.findUnique({ where: { stateHash } });
    const invalid = new ApiError(400, "oauth_state_invalid", "This connection link has expired or was already used. Start again from Instagram accounts.");
    if (!row || row.userId !== user.id) {
      await this.audit.record({ actor: { type: "customer", id: user.id, email: user.email }, action: "instagram.oauth_state_rejected", target: { type: "account", id: user.id }, subjectUserId: user.id, result: "denied", metadata: { reason: row ? "user_mismatch" : "unknown_state" } });
      throw invalid;
    }
    const consumed = await this.db.system.oAuthState.updateMany({ where: { id: row.id, consumedAt: null, expiresAt: { gt: new Date() } }, data: { consumedAt: new Date() } });
    if (consumed.count !== 1) throw invalid;
    if (input.error || !input.code) return { accountId: null, returnTo: row.returnTo, status: "cancelled" };

    const reconnectRow = row.reconnectAccountId ? await this.db.system.instagramAccount.findFirst({ where: { id: row.reconnectAccountId, userId: user.id }, select: { igAccountId: true } }) : null;
    const grant = this.meta.loginMode === "unified" ? await this.grantUnified(user.id, input.code, reconnectRow?.igAccountId ?? null) : await this.grantInstagram(input.code);
    const profile = grant.profile;
    if (profile.accountType === "personal") {
      throw new ApiError(422, "validation", "This is a personal Instagram account. Switch it to a Professional (Business or Creator) account in Instagram, then connect again.", { account: "not_professional_account" });
    }
    const missing = requiredScopes(this.meta.loginMode).filter((s) => !grant.permissions.includes(s));

    const existingOwner = await this.db.system.instagramAccount.findFirst({ where: { igAccountId: profile.igAccountId, connectionStatus: { not: "disconnected" }, userId: { not: user.id } } });
    if (existingOwner) throw Errors.conflict("This Instagram account is already connected to a different Beevo account.");

    let account = await this.db.system.instagramAccount.findUnique({ where: { userId_igAccountId: { userId: user.id, igAccountId: profile.igAccountId } } });
    if (row.reconnectAccountId && account?.id !== row.reconnectAccountId) {
      throw new ApiError(422, "validation", "You signed in to a different Instagram account than the one you’re reconnecting. Sign in as the original account.", { account: "account_mismatch" });
    }
    if (!account || account.connectionStatus === "disconnected") await this.assertCanConnectAnother(user.id);

    const now = new Date();
    const base = {
      igAppScopedId: grant.appScopedId,
      metaClientBusinessId: grant.clientBusinessId,
      username: profile.username,
      displayName: profile.name,
      profilePictureUrl: profile.profilePictureUrl,
      accountType: profile.accountType,
      grantedScopes: grant.permissions,
      missingPermissions: missing,
      permissionStatus: missing.length ? ("missing" as const) : ("granted" as const),
      connectionStatus: missing.length ? ("needs_reconnect" as const) : ("connected" as const),
      tokenExpiresAt: grant.expiresAt,
      tokenRefreshedAt: now,
      tokenKeyVersion: this.key.version,
      lastSyncedAt: now,
      disconnectedAt: null,
    };
    if (account) {
      account = await this.db.system.instagramAccount.update({ where: { id: account.id }, data: { ...base, tokenCiphertext: this.encryptToken(account.id, grant.accessToken), connectedAt: account.connectionStatus === "disconnected" ? now : account.connectedAt } });
    } else {
      const created = await this.db.system.instagramAccount.create({ data: { ...base, userId: user.id, igAccountId: profile.igAccountId, connectedAt: now } });
      account = await this.db.system.instagramAccount.update({ where: { id: created.id }, data: { tokenCiphertext: this.encryptToken(created.id, grant.accessToken) } });
    }
    // Webhook subscription is a separate external call made after the record is saved (no open transaction).
    let subscribed = false;
    try {
      subscribed = await this.meta.subscribeComments(profile.igAccountId, grant.accessToken);
    } catch (e) {
      log.warn("instagram.subscribe_failed", { accountId: account.id, classification: e instanceof MetaApiError ? e.classification : "unknown" });
    }
    await this.db.system.instagramAccount.update({ where: { id: account.id }, data: { webhookSubscribed: subscribed } });
    await this.audit.record({
      actor: { type: "customer", id: user.id, email: user.email },
      action: row.reconnectAccountId ? "instagram.reconnected" : "instagram.connected",
      target: { type: "instagram_account", id: account.id, label: profile.username },
      subjectUserId: user.id,
      result: "success",
      metadata: { accountType: profile.accountType, missingPermissions: missing.join(",") || null, webhookSubscribed: subscribed, loginMode: this.meta.loginMode },
    });
    return { accountId: account.id, returnTo: row.returnTo, status: "success" };
  }

  private oauthFailed(e: unknown, step: string): never {
    log.warn("instagram.oauth_exchange_failed", { step, mode: this.meta.loginMode, classification: e instanceof MetaApiError ? e.classification : "unknown", code: e instanceof MetaApiError ? e.info.code : null });
    throw new ApiError(502, "oauth_failed", "Instagram didn’t complete the connection. Please try again.");
  }

  /** Instagram Login: code → short-lived → long-lived (≈60 days) → /me profile. */
  private async grantInstagram(code: string): Promise<Grant> {
    try {
      const short = await this.meta.exchangeCode(code);
      const long = await this.meta.longLived(short.accessToken);
      const profile = await this.meta.profile(long.accessToken);
      return { accessToken: long.accessToken, permissions: short.permissions, expiresAt: new Date(Date.now() + long.expiresIn * 1000), profile, appScopedId: profile.appScopedId, clientBusinessId: null };
    } catch (e) {
      return this.oauthFailed(e, "instagram_exchange");
    }
  }

  /**
   * Unified Login: code → Business Integration System User token → client business → shared Instagram accounts →
   * profile of the chosen account. A login that shares no Instagram account is refused with a clear reason.
   */
  private async grantUnified(userId: string, code: string, reconnectIgAccountId: string | null): Promise<Grant> {
    let tokenGrant: Awaited<ReturnType<MetaClient["exchangeCodeUnified"]>>;
    let identity: Awaited<ReturnType<MetaClient["businessIdentity"]>>;
    let shared: Awaited<ReturnType<MetaClient["assignedInstagramAccounts"]>>;
    try {
      tokenGrant = await this.meta.exchangeCodeUnified(code);
      identity = await this.meta.businessIdentity(tokenGrant.accessToken);
      shared = await this.meta.assignedInstagramAccounts(tokenGrant.accessToken);
    } catch (e) {
      return this.oauthFailed(e, "unified_exchange");
    }
    if (!shared.length) {
      throw new ApiError(422, "validation", "No Instagram account was shared with Beevo. Connect again and select your Instagram professional account — it must belong to a Meta business portfolio.", { account: "no_instagram_account" });
    }
    const mine = await this.db.system.instagramAccount.findMany({ where: { userId, connectionStatus: { not: "disconnected" } }, select: { igAccountId: true } });
    const chosen = pickSharedAccount(shared, reconnectIgAccountId, new Set(mine.map((m) => m.igAccountId)));
    if (!chosen) {
      throw new ApiError(422, "validation", "You shared a different Instagram account than the one you’re reconnecting. Connect again and select the original account.", { account: "account_mismatch" });
    }
    let profile: IgProfile;
    try {
      profile = await this.meta.accountProfile(chosen.igAccountId, tokenGrant.accessToken);
    } catch (e) {
      return this.oauthFailed(e, "unified_profile");
    }
    return { accessToken: tokenGrant.accessToken, permissions: tokenGrant.permissions, expiresAt: tokenGrant.expiresAt, profile, appScopedId: identity.appScopedId, clientBusinessId: identity.clientBusinessId };
  }

  // ───────────── Accounts ─────────────

  async listAccounts(userId: string) {
    return this.db.asUser(userId, async (tx) => {
      const accounts = await tx.instagramAccount.findMany({
        where: { userId, connectionStatus: { not: "disconnected" } },
        orderBy: { connectedAt: "asc" },
        select: accountSelect,
      });
      const automations = await tx.automation.findMany({ where: { userId, accountId: { in: accounts.map((a) => a.id) } }, select: { id: true, name: true, status: true, accountId: true }, orderBy: { updatedAt: "desc" } });
      const { entitlements } = await this.subs.entitlements(userId, tx);
      const allowance = entitlements?.instagramAccounts ?? 0;
      return accounts.map((a, i) => toAccountDto(a, automations.filter((x) => x.accountId === a.id), i < allowance));
    });
  }

  async ownedAccount(userId: string, accountId: string): Promise<AccountRow> {
    const acc = await this.db.system.instagramAccount.findFirst({ where: { id: accountId, userId, connectionStatus: { not: "disconnected" } } });
    if (!acc) throw Errors.notFound("That Instagram account");
    return acc;
  }

  /** Re-reads the profile from Instagram and refreshes the token when due. */
  async refreshAccount(user: AuthUser, accountId: string) {
    const acc = await this.ownedAccount(user.id, accountId);
    const token = await this.usableToken(acc);
    if (token) {
      try {
        const p = this.meta.loginMode === "unified" ? await this.meta.accountProfile(acc.igAccountId, token) : await this.meta.profile(token);
        await this.db.system.instagramAccount.update({
          where: { id: acc.id },
          data: { username: p.username, displayName: p.name, profilePictureUrl: p.profilePictureUrl, accountType: p.accountType, lastSyncedAt: new Date() },
        });
      } catch (e) {
        if (e instanceof MetaApiError && (e.classification === "token_expired" || e.classification === "permission_error")) {
          await this.markNeedsReconnect(acc, e.classification === "token_expired" ? "expired" : "missing");
        } else throw Errors.unavailable("meta", "Instagram didn’t respond. Please try again.");
      }
    }
    const list = await this.listAccounts(user.id);
    const out = list.find((a) => a.id === acc.id);
    if (!out) throw Errors.notFound("That Instagram account");
    return out;
  }

  /** Disconnect: deletes the stored token, unsubscribes webhooks (best effort) and pauses the account's automations. */
  async disconnect(actor: AuthUser | { type: "admin"; id: string; email: string }, userId: string, accountId: string, reason?: string) {
    const acc = await this.ownedAccount(userId, accountId);
    const token = this.decryptToken(acc);
    const affected = await this.db.tx(async (tx) => {
      const autos = await tx.automation.findMany({ where: { accountId: acc.id, status: "active" }, select: { id: true, name: true } });
      await tx.automation.updateMany({ where: { accountId: acc.id, status: "active" }, data: { status: "paused", pausedReason: "account_disconnected", version: { increment: 1 } } });
      await tx.instagramAccount.update({ where: { id: acc.id }, data: { connectionStatus: "disconnected", tokenCiphertext: null, tokenExpiresAt: null, webhookSubscribed: false, disconnectedAt: new Date() } });
      return autos;
    });
    if (token) {
      try {
        await this.meta.unsubscribe(acc.igAccountId, token);
      } catch {
        log.info("instagram.unsubscribe_skipped", { accountId: acc.id });
      }
    }
    const isAdmin = "type" in actor;
    await this.audit.record({
      actor: isAdmin ? { type: "admin", id: actor.id, email: actor.email } : { type: "customer", id: actor.id, email: actor.email },
      action: "instagram.disconnected",
      target: { type: "instagram_account", id: acc.id, label: acc.username },
      subjectUserId: userId,
      result: "success",
      reason: reason ?? null,
      metadata: { pausedAutomations: affected.length },
    });
    return { affectedAutomations: affected.map((a) => ({ id: a.id, name: a.name, status: "paused" as const })) };
  }

  // ───────────── Media ─────────────

  mediaEligibility(account: Pick<AccountRow, "reelsCapability">, m: Pick<MediaRow, "type" | "available" | "commentsEnabled">): MediaIneligibleReason | null {
    if (!m.available) return "unavailable";
    if (m.type === "reel" && !account.reelsCapability) return "reels_not_supported";
    if (!m.commentsEnabled) return "comments_disabled";
    return null;
  }

  private toMediaDto(account: AccountRow, m: MediaRow): InstagramMediaDto {
    const reason = this.mediaEligibility(account, m);
    return { id: m.igMediaId, accountId: account.id, type: m.type, caption: m.caption, thumbnailUrl: m.thumbnailUrl, permalink: m.permalink, postedAt: m.postedAt.toISOString(), eligible: reason === null, ineligibleReason: reason };
  }

  /** Lists cached media; syncs the first page from Instagram when the cache is older than 10 minutes. */
  async listMedia(userId: string, accountId: string, cursor: string | null) {
    const acc = await this.ownedAccount(userId, accountId);
    if (!cursor && (!acc.mediaSyncedAt || Date.now() - acc.mediaSyncedAt.getTime() > MEDIA_CACHE_MS)) {
      await this.syncMedia(acc).catch((e: unknown) => {
        if (e instanceof ApiError && e.code !== "integration_unavailable") throw e;
      });
    }
    const pageSize = 24;
    const offset = cursor && /^\d{1,5}$/.test(cursor) ? Number(cursor) : 0;
    const rows = await this.db.asUser(userId, (tx) => tx.instagramMedia.findMany({ where: { accountId: acc.id, available: true }, orderBy: { postedAt: "desc" }, skip: offset, take: pageSize + 1 }));
    const fresh = await this.ownedAccount(userId, accountId);
    return { items: rows.slice(0, pageSize).map((m) => this.toMediaDto(fresh, m)), nextCursor: rows.length > pageSize ? String(offset + pageSize) : null };
  }

  /** Pulls up to 4 pages (100 items) of media from Instagram into the cache. */
  async syncMedia(acc: AccountRow): Promise<{ count: number; syncedAt: string }> {
    const token = await this.usableToken(acc);
    if (!token) throw new ApiError(409, "conflict", "Reconnect this Instagram account to load its posts.", undefined, { reason: "account_disconnected" });
    const items: IgMediaItem[] = [];
    let after: string | null = null;
    try {
      for (let page = 0; page < 4; page++) {
        const r = await this.meta.listMedia(acc.igAccountId, token, after);
        items.push(...r.items);
        if (!r.next) break;
        after = r.next;
      }
    } catch (e) {
      if (e instanceof MetaApiError && (e.classification === "token_expired" || e.classification === "permission_error")) {
        await this.markNeedsReconnect(acc, e.classification === "token_expired" ? "expired" : "missing");
        throw new ApiError(409, "conflict", "Reconnect this Instagram account to load its posts.", undefined, { reason: "permission_expired" });
      }
      throw Errors.unavailable("meta", "Instagram didn’t return your posts. Please try again.");
    }
    const now = new Date();
    for (const it of items) {
      const type = mediaTypeOf(it);
      if (!type) continue;
      const data = { type, mediaProductType: it.mediaProductType, caption: it.caption?.slice(0, 2200) ?? null, thumbnailUrl: it.thumbnailUrl, permalink: it.permalink, postedAt: new Date(it.timestamp), commentsEnabled: it.commentsEnabled, available: true, syncedAt: now };
      await this.db.system.instagramMedia.upsert({ where: { accountId_igMediaId: { accountId: acc.id, igMediaId: it.id } }, create: { ...data, accountId: acc.id, userId: acc.userId, igMediaId: it.id }, update: data });
    }
    await this.db.system.instagramAccount.update({ where: { id: acc.id }, data: { mediaSyncedAt: now, lastSyncedAt: now } });
    return { count: items.filter((i) => mediaTypeOf(i)).length, syncedAt: now.toISOString() };
  }

  async refreshMedia(userId: string, accountId: string) {
    return this.syncMedia(await this.ownedAccount(userId, accountId));
  }

  /** Fresh server-side check of one media item (existence, ownership, type, comments, Reels capability). */
  async checkMedia(userId: string, accountId: string, mediaId: string) {
    const acc = await this.ownedAccount(userId, accountId);
    const checkedAt = new Date().toISOString();
    const token = await this.usableToken(acc);
    if (!token) throw new ApiError(409, "conflict", "Reconnect this Instagram account first.", undefined, { reason: "account_disconnected" });
    let item: IgMediaItem | null;
    try {
      item = await this.meta.getMedia(mediaId, token);
    } catch {
      throw Errors.unavailable("meta", "Instagram didn’t confirm this post. Please try again.");
    }
    if (!item) {
      await this.db.system.instagramMedia.updateMany({ where: { accountId: acc.id, igMediaId: mediaId }, data: { available: false } });
      return { mediaId, eligible: false, reason: "unavailable" as const, checkedAt, media: null };
    }
    const type = mediaTypeOf(item);
    if (!type) return { mediaId, eligible: false, reason: "unsupported_type" as const, checkedAt, media: null };
    const row = await this.db.system.instagramMedia.upsert({
      where: { accountId_igMediaId: { accountId: acc.id, igMediaId: item.id } },
      create: { accountId: acc.id, userId: acc.userId, igMediaId: item.id, type, mediaProductType: item.mediaProductType, caption: item.caption, thumbnailUrl: item.thumbnailUrl, permalink: item.permalink, postedAt: new Date(item.timestamp), commentsEnabled: item.commentsEnabled },
      update: { type, mediaProductType: item.mediaProductType, caption: item.caption, thumbnailUrl: item.thumbnailUrl, permalink: item.permalink, commentsEnabled: item.commentsEnabled, available: true, syncedAt: new Date() },
    });
    const dto = this.toMediaDto(acc, row);
    return { mediaId, eligible: dto.eligible, reason: dto.ineligibleReason, checkedAt, media: dto };
  }
}

export const accountSelect = {
  id: true,
  userId: true,
  igAccountId: true,
  username: true,
  displayName: true,
  profilePictureUrl: true,
  accountType: true,
  connectionStatus: true,
  permissionStatus: true,
  missingPermissions: true,
  connectedAt: true,
  lastSyncedAt: true,
  mediaSyncedAt: true,
  reelsCapability: true,
  tokenExpiresAt: true,
} as const;

type AccountView = { [K in keyof typeof accountSelect]: AccountRow[K] };

export function toAccountDto(a: AccountView, autos: { id: string; name: string; status: "draft" | "active" | "paused" }[], withinAllowance: boolean) {
  const professional = isProfessional(a.accountType);
  return {
    id: a.id,
    username: a.username,
    displayName: a.displayName,
    profilePictureUrl: a.profilePictureUrl,
    accountType: a.accountType,
    eligible: professional && a.permissionStatus === "granted" && a.connectionStatus === "connected",
    connectionStatus: a.connectionStatus,
    permissionStatus: a.permissionStatus,
    missingPermissions: a.missingPermissions,
    connectedAt: a.connectedAt.toISOString(),
    lastSyncedAt: a.lastSyncedAt?.toISOString() ?? null,
    mediaSyncedAt: a.mediaSyncedAt?.toISOString() ?? null,
    capabilities: { reels: a.reelsCapability },
    withinAllowance,
    automations: { total: autos.length, active: autos.filter((x) => x.status === "active").length, items: autos.slice(0, 10).map((x) => ({ id: x.id, name: x.name, status: x.status })) },
  };
}

export type InstagramAccountDto = ReturnType<typeof toAccountDto>;
