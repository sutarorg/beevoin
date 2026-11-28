import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, registerDecorator, type ValidationArguments } from "class-validator";
import { AdminOnly, CurrentUser, type AuthUser } from "../../common/auth.js";
import { Errors } from "../../common/errors.js";
import { RateLimiter } from "../../common/rate-limit.js";
import { PrivateRepliesService } from "../private-replies/private-replies.service.js";
import { AdminService, INTEGRATION_KEYS, type AdminOperation, type IntegrationKey } from "./admin.service.js";

const PLAN = ["starter", "growth", "pro"] as const;
const SUB_STATUS = ["pending", "active", "on_hold", "cancelled", "failed", "expired"] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

class PageDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}
class CustomerQueryDto extends PageDto {
  @IsOptional() @IsString() @MaxLength(120) q?: string;
  @IsOptional() @IsIn(["active", "suspended", "deletion_scheduled"]) status?: string;
  @IsOptional() @IsIn([...PLAN, "none"]) plan?: string;
  @IsOptional() @IsIn(SUB_STATUS) subscription?: string;
  @IsOptional() @IsIn(["yes", "no"]) verified?: "yes" | "no";
  @IsOptional() @IsIn(["created_desc", "created_asc", "name_asc", "last_active_desc"]) sort?: string;
}
class SubscriptionQueryDto extends PageDto {
  @IsOptional() @IsString() @MaxLength(120) q?: string;
  @IsOptional() @IsIn(SUB_STATUS) status?: (typeof SUB_STATUS)[number];
  @IsOptional() @IsIn(PLAN) plan?: (typeof PLAN)[number];
  @IsOptional() @IsIn(["monthly", "annual"]) interval?: "monthly" | "annual";
  @IsOptional() @IsIn(["yes", "no"]) cancelling?: "yes" | "no";
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsIn(["created_desc", "period_end_asc", "amount_desc"]) sort?: string;
}
class PaymentQueryDto extends PageDto {
  @IsOptional() @IsString() @MaxLength(120) q?: string;
  @IsOptional() @IsIn(["succeeded", "failed", "processing", "cancelled"]) status?: "succeeded" | "failed" | "processing" | "cancelled";
  @IsOptional() @IsIn(["any", "open", "none"]) dispute?: "any" | "open" | "none";
  @IsOptional() @IsIn(PLAN) plan?: (typeof PLAN)[number];
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @Matches(DATE) from?: string;
  @IsOptional() @Matches(DATE) to?: string;
  @IsOptional() @IsIn(["date_desc", "date_asc", "amount_desc"]) sort?: string;
}
const CLASSES = ["ok", "rate_limited", "permission_error", "token_expired", "window_expired", "recipient_unavailable", "invalid_request", "platform_error", "not_attempted"] as const;
class LogQueryDto extends PageDto {
  @IsOptional() @IsString() @MaxLength(120) q?: string;
  @IsOptional() @IsIn(["sent", "skipped", "not_sent"]) outcome?: "sent" | "skipped" | "not_sent";
  @IsOptional() @IsIn(CLASSES) classification?: (typeof CLASSES)[number];
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() accountId?: string;
  @IsOptional() @IsUUID() automationId?: string;
  @IsOptional() @Matches(DATE) from?: string;
  @IsOptional() @Matches(DATE) to?: string;
}
class AuditQueryDto extends PageDto {
  @IsOptional() @IsString() @MaxLength(120) q?: string;
  @IsOptional() @IsString() @Matches(/^[a-z_]+\.[a-z_.]+$/) @MaxLength(80) action?: string;
  @IsOptional() @IsIn(["success", "failure", "denied"]) result?: "success" | "failure" | "denied";
  @IsOptional() @IsIn(["customer", "subscription", "instagram_account", "automation", "integration", "testimonial", "admin"]) targetType?: string;
  @IsOptional() @Matches(DATE) from?: string;
  @IsOptional() @Matches(DATE) to?: string;
}

/** Validates the discriminated `operation` union by hand (class-validator has no native union support). */
function IsAdminOperation() {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: "isAdminOperation",
      target: object.constructor,
      propertyName,
      validator: {
        validate(v: unknown) {
          if (!v || typeof v !== "object") return false;
          const o = v as Record<string, unknown>;
          const str = (k: string, max: number) => typeof o[k] === "string" && (o[k] as string).length > 0 && (o[k] as string).length <= max;
          const uuid = (k: string) => typeof o[k] === "string" && /^[0-9a-f-]{36}$/i.test(o[k] as string);
          const keys = Object.keys(o);
          switch (o.type) {
            case "suspend": return str("confirmEmail", 320) && keys.length === 2;
            case "reactivate": case "resend_verification": case "sync_subscription": return keys.length === 1;
            case "disconnect_instagram": return uuid("accountId") && str("confirmUsername", 60) && keys.length === 3;
            case "pause_automation": return uuid("automationId") && keys.length === 2;
            case "retry_replies": return keys.length === 1 || (uuid("automationId") && keys.length === 2);
            default: return false;
          }
        },
        defaultMessage: (_a: ValidationArguments) => "Choose a valid operation.",
      },
    });
}
class OperationDto {
  @IsAdminOperation() operation: AdminOperation;
  @IsString() @Length(1, 600) reason: string;
  @IsUUID() requestKey: string;
}
class KeyDto {
  @IsUUID() requestKey: string;
}
class ResolveDto {
  @IsString() @Length(10, 500) reason: string;
}

/** Every route here requires the admin role from app.role_assignments (403 + audit otherwise). */
@AdminOnly()
@Controller({ path: "admin", version: "1" })
export class AdminController {
  constructor(private readonly svc: AdminService, private readonly replies: PrivateRepliesService, private readonly limiter: RateLimiter) {}

  @Get("session")
  session(@CurrentUser() u: AuthUser) {
    return this.svc.session(u);
  }

  @Get("overview")
  overview() {
    return this.svc.overview();
  }

  @Get("customers")
  customers(@Query() q: CustomerQueryDto) {
    return this.svc.customers(q);
  }

  @Get("customers/:id")
  customer(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.svc.customer(u, id);
  }

  @Post("customers/:id/operations")
  @HttpCode(200)
  async operate(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string, @Body() d: OperationDto) {
    await this.limiter.consume(`admin_op:${u.id}`, 60, 600);
    // Sends messages: keep the tighter budget the dedicated retry route had.
    if (d.operation.type === "retry_replies") await this.limiter.consume(`admin_retry:${u.id}`, 10, 600);
    return this.svc.operate(u, id, d);
  }

  @Get("subscriptions")
  subscriptions(@Query() q: SubscriptionQueryDto) {
    return this.svc.subscriptions(q);
  }

  @Get("payments")
  payments(@Query() q: PaymentQueryDto) {
    return this.svc.payments(q);
  }

  @Get("automation-logs")
  logs(@Query() q: LogQueryDto) {
    return this.svc.automationLogs(q);
  }

  @Get("automation-logs/:id")
  log(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.svc.automationLog(id);
  }

  /** AMBIGUOUS replies: ask Instagram whether the message exists. Never re-sends. */
  @Post("automation-logs/:id/reconcile")
  @HttpCode(200)
  async reconcile(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    await this.limiter.consume(`admin_reconcile:${u.id}`, 30, 600);
    return this.replies.reconcile(id, { id: u.id, email: u.email });
  }

  /** AMBIGUOUS replies: an admin confirms from Instagram that nothing was delivered (releases the reservation). */
  @Post("automation-logs/:id/resolve-not-sent")
  @HttpCode(200)
  resolve(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string, @Body() d: ResolveDto) {
    return this.replies.resolveNotSent(id, { id: u.id, email: u.email }, d.reason.trim());
  }

  @Get("integrations")
  integrations() {
    return this.svc.integrations();
  }

  @Post("integrations/:key/check")
  @HttpCode(200)
  async check(@CurrentUser() u: AuthUser, @Param("key") key: string, @Body() d: KeyDto) {
    if (!(INTEGRATION_KEYS as readonly string[]).includes(key)) throw Errors.notFound("That integration");
    await this.limiter.consume(`admin_check:${u.id}`, 30, 600);
    return this.svc.checkIntegration(u, key as IntegrationKey, d.requestKey);
  }

  @Get("audit-logs")
  audit(@Query() q: AuditQueryDto) {
    return this.svc.auditLogs(q);
  }

  @Get("audit-logs/:id")
  auditEntry(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.svc.auditLog(id);
  }
}
