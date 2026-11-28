import { Controller, Get, HttpCode, Injectable, Module, Param, ParseUUIDPipe, Post, Res, SetMetadata } from "@nestjs/common";
import type { Response } from "express";
import { AuditService } from "../../common/audit.js";
import { CurrentUser, type AuthUser } from "../../common/auth.js";
import { Db } from "../../common/db.js";
import { ApiError, Errors } from "../../common/errors.js";
import { RAW_RESPONSE } from "../../common/http.js";
import { log } from "../../common/logger.js";
import { RateLimiter } from "../../common/rate-limit.js";
import type { DataExport } from "../../generated/prisma/client.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { SupabaseAdmin } from "../storage/supabase-admin.js";
import { SubscriptionsService } from "../subscriptions/subscriptions.service.js";

const EXPORT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_EVENTS = 20_000;

export function toExportDto(e: DataExport) {
  const expired = e.status === "ready" && e.expiresAt !== null && e.expiresAt < new Date();
  return {
    id: e.id,
    status: expired ? ("expired" as const) : e.status,
    createdAt: e.createdAt.toISOString(),
    completedAt: e.completedAt?.toISOString() ?? null,
    expiresAt: e.expiresAt?.toISOString() ?? null,
    sizeBytes: e.sizeBytes,
    failureReason: e.failureReason,
  };
}

/**
 * Data export (Growth and Pro). Built synchronously inside the request (no queue): the JSON document is
 * assembled from the customer's own rows, stored in a private bucket for 7 days and streamed back through the API.
 * Secrets (Instagram tokens) and other customers' data are never included.
 */
@Injectable()
export class ExportsService {
  constructor(
    private readonly db: Db,
    private readonly storage: SupabaseAdmin,
    private readonly subs: SubscriptionsService,
    private readonly notify: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async list(userId: string) {
    const rows = await this.db.asUser(userId, (tx) => tx.dataExport.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 20 }));
    return rows.map(toExportDto);
  }

  async get(userId: string, id: string) {
    const e = await this.db.asUser(userId, (tx) => tx.dataExport.findFirst({ where: { id, userId } }));
    if (!e) throw Errors.notFound("That export");
    return toExportDto(e);
  }

  async document(userId: string) {
    const s = this.db.system;
    const [profile, subscriptions, payments, accounts, automations, events, tickets, consents, testimonials] = await Promise.all([
      s.profile.findUnique({ where: { id: userId }, select: { id: true, email: true, name: true, emailVerified: true, createdAt: true, termsAcceptedAt: true } }),
      s.subscription.findMany({ where: { userId }, select: { plan: true, interval: true, status: true, currentPeriodStart: true, currentPeriodEnd: true, cancelAtPeriodEnd: true, cancelledAt: true, createdAt: true } }),
      s.payment.findMany({ where: { userId }, select: { amount: true, taxAmount: true, currency: true, status: true, description: true, providerCreatedAt: true } }),
      s.instagramAccount.findMany({ where: { userId }, select: { username: true, displayName: true, accountType: true, connectionStatus: true, grantedScopes: true, connectedAt: true, disconnectedAt: true } }),
      s.automation.findMany({ where: { userId }, select: { id: true, name: true, status: true, igMediaId: true, mediaPermalink: true, triggerType: true, keywords: true, replyText: true, replyLinks: true, createdAt: true, publishedAt: true } }),
      s.commentEvent.findMany({ where: { userId }, orderBy: { receivedAt: "desc" }, take: MAX_EVENTS, select: { automationId: true, commenterUsername: true, textExcerpt: true, state: true, reason: true, receivedAt: true } }),
      s.supportTicket.findMany({ where: { userId }, select: { reference: true, category: true, subject: true, message: true, createdAt: true } }),
      s.consent.findMany({ where: { userId } }),
      s.testimonial.findMany({ where: { userId }, select: { text: true, publicName: true, publicRole: true, state: true, submittedAt: true, consentGivenAt: true, consentWithdrawnAt: true, publishedAt: true } }),
    ]);
    return {
      format: "beevo-export-v1",
      generatedAt: new Date().toISOString(),
      notes: "Your Beevo account data. Instagram access tokens are never exported. Comment text is limited to the 120-character excerpt Beevo keeps.",
      profile,
      subscriptions,
      payments: payments.map((p) => ({ ...p, amountPaise: p.amount, taxPaise: p.taxAmount })),
      instagramAccounts: accounts,
      automations,
      replyHistory: events,
      supportRequests: tickets,
      consents,
      testimonials,
    };
  }

  async create(user: AuthUser) {
    const { entitlements } = await this.subs.entitlements(user.id);
    if (!entitlements) throw new ApiError(402, "plan_required", "Data export needs an active Growth or Pro plan.");
    if (!entitlements.dataExport) throw new ApiError(403, "feature_not_in_plan", "Your plan doesn’t include data export. Growth and Pro include it.");
    const row = await this.db.system.dataExport.create({ data: { userId: user.id, status: "processing" } });
    const path = `${user.id}/${row.id}.json`;
    try {
      const body = Buffer.from(JSON.stringify(await this.document(user.id), null, 2), "utf8");
      await this.storage.upload("exports", path, body, "application/json");
      const done = await this.db.system.dataExport.update({ where: { id: row.id }, data: { status: "ready", storagePath: path, sizeBytes: body.length, completedAt: new Date(), expiresAt: new Date(Date.now() + EXPORT_TTL_MS) } });
      await this.audit.record({ actor: { type: "customer", id: user.id, email: user.email }, action: "export.created", target: { type: "export", id: row.id }, subjectUserId: user.id, result: "success", metadata: { sizeBytes: body.length } });
      await this.notify.exportReady(user.id, row.id);
      return toExportDto(done);
    } catch (e) {
      log.error("export.failed", { error: e instanceof Error ? e : String(e) });
      const failed = await this.db.system.dataExport.update({ where: { id: row.id }, data: { status: "failed", failureReason: "We couldn’t build the export. Please try again." } });
      if (e instanceof ApiError && e.code === "integration_not_configured") throw e;
      return toExportDto(failed);
    }
  }

  async download(userId: string, id: string) {
    const e = await this.db.asUser(userId, (tx) => tx.dataExport.findFirst({ where: { id, userId } }));
    if (!e) throw Errors.notFound("That export");
    if (e.status === "ready" && e.expiresAt && e.expiresAt < new Date()) throw new ApiError(410, "export_expired", "That download has expired. Request a new export.");
    if (e.status !== "ready" || !e.storagePath) throw new ApiError(409, "conflict", "That export isn’t ready.");
    const file = await this.storage.download("exports", e.storagePath);
    if (!file) throw new ApiError(410, "export_expired", "That download has expired. Request a new export.");
    return file;
  }
}

@Controller({ path: "exports", version: "1" })
export class ExportsController {
  constructor(
    private readonly svc: ExportsService,
    private readonly limiter: RateLimiter,
  ) {}

  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.svc.list(u.id);
  }

  @Post()
  @HttpCode(200)
  async create(@CurrentUser() u: AuthUser) {
    await this.limiter.consume(`export:${u.id}`, 5, 86_400);
    return this.svc.create(u);
  }

  @Get(":id")
  get(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.svc.get(u.id, id);
  }

  @Get(":id/download")
  @SetMetadata(RAW_RESPONSE, true)
  async download(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string, @Res() res: Response) {
    const file = await this.svc.download(u.id, id);
    res.setHeader("content-type", file.contentType.includes("json") ? "application/json; charset=utf-8" : file.contentType);
    res.setHeader("content-length", String(file.body.length));
    res.setHeader("cache-control", "private, no-store");
    res.setHeader("x-content-type-options", "nosniff");
    res.status(200).end(file.body);
  }
}

@Module({ controllers: [ExportsController], providers: [ExportsService], exports: [ExportsService] })
export class ExportsModule {}
