import { Body, Controller, Get, Header, HttpCode, Inject, Param, Post, Query, Req, SetMetadata } from "@nestjs/common";
import { createHmac, timingSafeEqual } from "node:crypto";
import { IsString, MaxLength } from "class-validator";
import { AuditService } from "../../common/audit.js";
import { Public, type AuthedRequest } from "../../common/auth.js";
import { APP_CONFIG, type AppConfig } from "../../common/config.js";
import { currentCorrelationId } from "../../common/context.js";
import { hmacSha256Hex, randomToken, safeEqual, sha256Hex } from "../../common/crypto.js";
import { Db } from "../../common/db.js";
import { ApiError, Errors } from "../../common/errors.js";
import { RAW_RESPONSE } from "../../common/http.js";
import { log } from "../../common/logger.js";
import { RateLimiter } from "../../common/rate-limit.js";
import { InstagramService } from "../instagram/instagram.service.js";
import { PrivateRepliesService } from "../private-replies/private-replies.service.js";
import { parseInstagramWebhook, splitSignedRequest } from "./payload.js";

class SignedRequestDto {
  @IsString() @MaxLength(10000) signed_request: string;
}

/**
 * Meta webhooks for Instagram (comments). Every signed delivery is answered 200 once accepted:
 * duplicates are absorbed by the unique comment ID, and comments that don't fit the time budget are stored
 * as RECEIVED for a manual retry (owner decision D2) instead of asking Meta to redeliver.
 */
@Controller({ path: "webhooks/meta", version: "1" })
export class MetaWebhooksController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly db: Db,
    private readonly replies: PrivateRepliesService,
    private readonly ig: InstagramService,
    private readonly audit: AuditService,
    private readonly limiter: RateLimiter,
  ) {}

  private get meta() {
    if (!this.config.meta) throw Errors.notConfigured("meta");
    return this.config.meta;
  }

  /** Verification request: echo hub.challenge only when hub.verify_token matches. */
  @Public()
  @Get()
  @SetMetadata(RAW_RESPONSE, true)
  @Header("content-type", "text/plain; charset=utf-8")
  verify(@Query("hub.mode") mode: string, @Query("hub.verify_token") token: string, @Query("hub.challenge") challenge: string) {
    if (mode === "subscribe" && typeof token === "string" && safeEqual(token, this.meta.verifyToken) && typeof challenge === "string" && /^[A-Za-z0-9_-]{1,200}$/.test(challenge)) {
      return challenge;
    }
    throw new ApiError(403, "forbidden", "Verification failed.");
  }

  @Public()
  @Post()
  @HttpCode(200)
  @SetMetadata(RAW_RESPONSE, true)
  async receive(@Req() req: AuthedRequest) {
    const started = Date.now();
    const meta = this.meta;
    const raw = req.rawBody;
    const header = req.headers["x-hub-signature-256"];
    const sig = typeof header === "string" && header.startsWith("sha256=") ? header.slice(7) : "";
    if (!raw || !/^[0-9a-f]{64}$/i.test(sig) || !safeEqual(hmacSha256Hex(meta.appSecret, raw), sig.toLowerCase())) {
      log.warn("meta_webhook.signature_invalid", { hasBody: Boolean(raw), hasHeader: Boolean(sig) });
      throw new ApiError(401, "signature_invalid", "Invalid signature.");
    }
    const parsed = parseInstagramWebhook(req.body);
    if (parsed.object !== "instagram") return { received: true, processed: 0 };

    const bodyHash = sha256Hex(raw);
    // Atomic insert-or-get (concurrent identical deliveries are common: Meta retries while we're still working).
    const rows = await this.db.system.$queryRaw<{ id: string }[]>`
      insert into app.meta_webhook_events (id, body_sha256, change_count, correlation_id)
      values (gen_random_uuid(), ${bodyHash}, ${parsed.comments.length + parsed.otherChanges}, ${currentCorrelationId()})
      on conflict (body_sha256) do update set body_sha256 = excluded.body_sha256
      returning id`;
    const event = { id: rows[0].id };

    // Inline recovery of interrupted sends from earlier requests (bounded; no scheduler).
    await this.replies.sweepInterrupted(20).catch(() => undefined);

    let processed = 0;
    let deferred = 0;
    for (const change of parsed.comments) {
      if (Date.now() - started > meta.webhookBudgetMs) {
        const rec = await this.replies.record(change, event.id, { keepText: true });
        if (rec) deferred++;
        continue;
      }
      try {
        await this.replies.process(change, event.id);
        processed++;
      } catch (e) {
        log.error("meta_webhook.comment_failed", { error: e instanceof Error ? e : String(e) });
      }
    }
    await this.db.system.metaWebhookEvent.update({ where: { id: event.id }, data: { processedCount: { increment: processed } } });
    if (deferred) log.warn("meta_webhook.budget_exhausted", { deferred, budgetMs: meta.webhookBudgetMs });
    log.info("meta_webhook.done", { comments: parsed.comments.length, processed, deferred, ms: Date.now() - started });
    return { received: true, processed, deferred };
  }

  private verifySigned(signed: string): Record<string, unknown> {
    const parts = splitSignedRequest(signed);
    if (!parts) throw new ApiError(400, "signature_invalid", "Invalid signed_request.");
    const expected = createHmac("sha256", this.meta.appSecret).update(parts.payloadPart).digest();
    if (parts.sig.length !== expected.length || !timingSafeEqual(parts.sig, expected)) throw new ApiError(400, "signature_invalid", "Invalid signed_request.");
    return parts.payload;
  }

  /**
   * Deauthorize callback: the person removed Beevo in Instagram/Facebook → stop using the token, pause automations.
   * `user_id` is matched against the Instagram account ID, the stored app-scoped ID (Instagram Login: the Instagram
   * user; Unified Login: the business integration system user) and the client business ID.
   */
  @Public()
  @Post("deauthorize")
  @HttpCode(200)
  async deauthorize(@Body() dto: SignedRequestDto, @Req() req: AuthedRequest) {
    await this.limiter.consume(`meta_deauth:${req.ip}`, 60, 60);
    const payload = this.verifySigned(dto.signed_request);
    const igUser = typeof payload.user_id === "string" || typeof payload.user_id === "number" ? String(payload.user_id) : null;
    if (!igUser) return { ok: true };
    const accounts = await this.db.system.instagramAccount.findMany({ where: { OR: [{ igAccountId: igUser }, { igAppScopedId: igUser }, { metaClientBusinessId: igUser }], connectionStatus: { not: "disconnected" } } });
    for (const a of accounts) await this.ig.disconnect({ type: "admin", id: "meta", email: "meta-deauthorize" }, a.userId, a.id, "Removed by the account owner in Instagram (deauthorize callback)");
    return { ok: true };
  }

  /** Data deletion callback: deletes Instagram-derived data for this account and returns a status URL + code. */
  @Public()
  @Post("data-deletion")
  @HttpCode(200)
  @SetMetadata(RAW_RESPONSE, true) // Meta requires exactly { url, confirmation_code }
  async dataDeletion(@Body() dto: SignedRequestDto, @Req() req: AuthedRequest) {
    await this.limiter.consume(`meta_deletion:${req.ip}`, 60, 60);
    const payload = this.verifySigned(dto.signed_request);
    const igUser = typeof payload.user_id === "string" || typeof payload.user_id === "number" ? String(payload.user_id) : null;
    const code = randomToken(12);
    let deleted = 0;
    if (igUser) {
      const accounts = await this.db.system.instagramAccount.findMany({ where: { OR: [{ igAccountId: igUser }, { igAppScopedId: igUser }, { metaClientBusinessId: igUser }] } });
      for (const a of accounts) {
        if (a.connectionStatus !== "disconnected") await this.ig.disconnect({ type: "admin", id: "meta", email: "meta-data-deletion" }, a.userId, a.id, "Meta data deletion request");
        await this.db.system.instagramMedia.deleteMany({ where: { accountId: a.id } });
        await this.db.system.instagramAccount.update({ where: { id: a.id }, data: { profilePictureUrl: null, displayName: null, grantedScopes: [], missingPermissions: [] } });
        await this.db.system.commentEvent.updateMany({ where: { igAccountId: a.igAccountId }, data: { textExcerpt: null, pendingText: null, commenterUsername: null } });
        deleted++;
      }
      // Commenter data is pseudonymised for comments on these accounts.
      await this.db.system.commentEvent.updateMany({ where: { igAccountId: igUser }, data: { textExcerpt: null, pendingText: null, commenterUsername: null } });
    }
    await this.audit.record({ actor: { type: "system", email: "meta-data-deletion" }, action: "meta.data_deletion", target: { type: "instagram_account", id: igUser ?? "unknown" }, result: "success", metadata: { confirmationCode: code, accounts: deleted } });
    return { url: `${this.config.webAppUrl}/data-deletion?code=${encodeURIComponent(code)}`, confirmation_code: code };
  }

  @Public()
  @Get("data-deletion/:code")
  async deletionStatus(@Param("code") code: string) {
    if (!/^[A-Za-z0-9_-]{8,40}$/.test(code)) throw Errors.notFound("That deletion request");
    const row = await this.db.system.auditLog.findFirst({ where: { action: "meta.data_deletion", metadata: { path: ["confirmationCode"], equals: code } }, select: { occurredAt: true } });
    if (!row) throw Errors.notFound("That deletion request");
    return { confirmationCode: code, status: "completed", completedAt: row.occurredAt.toISOString() };
  }
}
