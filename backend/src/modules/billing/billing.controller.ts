import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, Max, Min } from "class-validator";
import { CurrentUser, type AuthUser } from "../../common/auth.js";
import { RateLimiter } from "../../common/rate-limit.js";
import type { BillingInterval, PlanId } from "../../shared/plans.js";
import { BillingService } from "./billing.service.js";

class PlanChoiceDto {
  @IsIn(["starter", "growth", "pro"]) plan: PlanId;
  @IsIn(["monthly", "annual"]) interval: BillingInterval;
}
class PageDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

@Controller({ path: "billing", version: "1" })
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly limiter: RateLimiter,
  ) {}

  @Get("subscription")
  subscription(@CurrentUser() u: AuthUser) {
    return this.billing.subscription(u.id);
  }

  @Post("subscription/refresh")
  @HttpCode(200)
  async refresh(@CurrentUser() u: AuthUser) {
    await this.limiter.consume(`billing_refresh:${u.id}`, 10, 600);
    return this.billing.refresh(u);
  }

  @Post("subscription/change")
  @HttpCode(200)
  async change(@CurrentUser() u: AuthUser, @Body() d: PlanChoiceDto) {
    await this.limiter.consume(`billing_write:${u.id}`, 10, 600);
    return this.billing.change(u, d.plan, d.interval);
  }

  @Post("subscription/cancel")
  @HttpCode(200)
  async cancel(@CurrentUser() u: AuthUser) {
    await this.limiter.consume(`billing_write:${u.id}`, 10, 600);
    return this.billing.setCancel(u, true);
  }

  @Post("subscription/resume")
  @HttpCode(200)
  async resume(@CurrentUser() u: AuthUser) {
    await this.limiter.consume(`billing_write:${u.id}`, 10, 600);
    return this.billing.setCancel(u, false);
  }

  @Post("subscription/payment-method")
  @HttpCode(200)
  async paymentMethod(@CurrentUser() u: AuthUser) {
    await this.limiter.consume(`billing_write:${u.id}`, 10, 600);
    return this.billing.paymentMethodLink(u);
  }

  @Post("checkout")
  @HttpCode(200)
  async checkout(@CurrentUser() u: AuthUser, @Body() d: PlanChoiceDto) {
    await this.limiter.consume(`checkout:${u.id}`, 10, 600);
    return this.billing.checkout(u, d.plan, d.interval);
  }

  @Get("checkouts/:id")
  async checkoutStatus(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    await this.limiter.consume(`checkout_poll:${u.id}`, 120, 600);
    return this.billing.checkoutStatus(u, id);
  }

  @Get("payments")
  payments(@CurrentUser() u: AuthUser, @Query() q: PageDto) {
    return this.billing.payments(u.id, q.page ?? 1, q.pageSize ?? 20);
  }

  @Get("payments/:id/:kind")
  document(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string, @Param("kind") kind: string) {
    if (kind !== "invoice" && kind !== "receipt") return this.billing.paymentDocument(u.id, id, "receipt");
    return this.billing.paymentDocument(u.id, id, kind);
  }
}
