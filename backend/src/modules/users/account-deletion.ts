import { Body, Controller, HttpCode, Injectable, Post } from "@nestjs/common";
import { IsEmail, MaxLength } from "class-validator";
import { AuditService } from "../../common/audit.js";
import { CurrentUser, type AuthUser } from "../../common/auth.js";
import { Db } from "../../common/db.js";
import { ApiError, Errors } from "../../common/errors.js";
import { log } from "../../common/logger.js";
import { RateLimiter } from "../../common/rate-limit.js";
import { BillingService } from "../billing/billing.service.js";
import { DodoClient } from "../billing/dodo-client.js";
import { InstagramService } from "../instagram/instagram.service.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { SupabaseAdmin } from "../storage/supabase-admin.js";

class DeletionDto {
  @IsEmail() @MaxLength(254) confirmEmail: string;
}

/**
 * Account deletion — completed synchronously (no scheduler). Order makes every step safe to repeat:
 * 1 re-verify the session with Supabase · 2 cancel a live subscription at Dodo (no refund, D5) ·
 * 3 disconnect Instagram (tokens wiped, webhooks unsubscribed) · 4 delete stored export files ·
 * 5 audit + confirmation email · 6 delete rows without a cascading FK · 7 delete the Supabase user, which
 * cascades to the profile and all customer data. Payments are kept with user_id = null (legal retention).
 */
@Injectable()
export class AccountDeletionService {
  constructor(
    private readonly db: Db,
    private readonly supabase: SupabaseAdmin,
    private readonly dodo: DodoClient,
    private readonly billing: BillingService,
    private readonly ig: InstagramService,
    private readonly notify: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async delete(user: AuthUser, confirmEmail: string) {
    if (confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()) throw Errors.validation({ confirmEmail: "This doesn’t match your account email." }, "Type your account email exactly to confirm.");
    const verified = await this.supabase.getUser(user.accessToken);
    if (!verified || verified.id !== user.id) throw Errors.unauthorized();

    const live = await this.db.system.subscription.findMany({ where: { userId: user.id, status: { in: ["active", "on_hold", "pending"] } } });
    for (const s of live) {
      const remote = await this.dodo.cancelNow(s.providerSubscriptionId);
      await this.billing.applySubscription(remote, new Date());
    }

    const accounts = await this.db.system.instagramAccount.findMany({ where: { userId: user.id, connectionStatus: { not: "disconnected" } }, select: { id: true } });
    for (const a of accounts) await this.ig.disconnect(user, user.id, a.id, "Account deleted by the customer");

    const files = await this.db.system.dataExport.findMany({ where: { userId: user.id, storagePath: { not: null } }, select: { storagePath: true } });
    await this.supabase.remove("exports", files.map((f) => f.storagePath!));

    await this.audit.record({ actor: { type: "customer", id: user.id, email: user.email }, action: "account.deleted", target: { type: "account", id: user.id }, subjectUserId: user.id, result: "success", metadata: { cancelledSubscriptions: live.length, disconnectedAccounts: accounts.length, exportFiles: files.length } });
    await this.notify.accountDeleted(user.email, user.id);

    await this.db.tx(async (tx) => {
      await tx.commentEvent.deleteMany({ where: { userId: user.id } }); // reply attempts cascade
      await tx.supportTicket.deleteMany({ where: { userId: user.id } });
      await tx.emailLog.updateMany({ where: { userId: user.id }, data: { userId: null } });
    });
    try {
      await this.supabase.deleteUser(user.id);
    } catch (e) {
      log.error("account.delete_auth_failed", { error: e instanceof Error ? e.message : String(e) });
      throw e instanceof ApiError ? e : Errors.unavailable("supabase");
    }
    // If the auth.users row was already gone (404), make sure the profile cascade still happened.
    await this.db.system.profile.deleteMany({ where: { id: user.id } });
    return { status: "completed" as const, scheduledFor: null };
  }
}

@Controller({ path: "account", version: "1" })
export class AccountController {
  constructor(
    private readonly svc: AccountDeletionService,
    private readonly limiter: RateLimiter,
  ) {}

  @Post("deletion")
  @HttpCode(200)
  async delete(@CurrentUser() u: AuthUser, @Body() d: DeletionDto) {
    await this.limiter.consume(`account_delete:${u.id}`, 5, 3600);
    return this.svc.delete(u, d.confirmEmail);
  }
}
