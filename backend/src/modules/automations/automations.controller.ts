import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from "@nestjs/common";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { CurrentUser, type AuthUser } from "../../common/auth.js";
import { RateLimiter } from "../../common/rate-limit.js";
import type { AutomationFields } from "../automation-validation/validation.service.js";
import { PrivateRepliesService } from "../private-replies/private-replies.service.js";
import { AutomationsService } from "./automations.service.js";

class TriggerDto {
  @IsIn(["any_comment", "keyword"]) type: "any_comment" | "keyword";
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) @MaxLength(200, { each: true }) keywords?: string[];
}
class ReplyDto {
  @IsString() @MaxLength(5000) text: string;
  @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(2000, { each: true }) links: string[];
}
class FieldsDto {
  @IsString() @MaxLength(400) name: string;
  @IsString() @MaxLength(64) accountId: string;
  @IsString() @MaxLength(64) mediaId: string;
  @ValidateNested() @Type(() => TriggerDto) trigger: TriggerDto;
  @ValidateNested() @Type(() => ReplyDto) reply: ReplyDto;
}
class AutomationInputDto extends FieldsDto {
  @IsBoolean() publish: boolean;
  @IsUUID() requestKey: string;
}
class AutomationUpdateDto extends AutomationInputDto {
  @IsInt() @Min(1) version: number;
}
class ValidateDto {
  @IsIn(["draft", "publish"]) intent: "draft" | "publish";
  @IsOptional() @IsUUID() automationId: string | null;
  @IsOptional() @ValidateNested() @Type(() => FieldsDto) input: FieldsDto | null;
}
class StatusDto {
  @IsIn(["active", "paused"]) status: "active" | "paused";
  @IsInt() @Min(1) version: number;
}
class ListQueryDto {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsIn(["draft", "active", "paused"]) status?: "draft" | "active" | "paused";
  @IsOptional() @IsIn(["updated_desc", "created_desc", "name_asc"]) sort?: "updated_desc" | "created_desc" | "name_asc";
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}
class DeliveriesQueryDto {
  @IsOptional() @IsIn(["sent", "skipped", "not_sent"]) outcome?: "sent" | "skipped" | "not_sent";
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

function fields(d: FieldsDto): AutomationFields {
  return {
    name: d.name,
    accountId: d.accountId,
    mediaId: d.mediaId,
    trigger: d.trigger.type === "keyword" ? { type: "keyword", keywords: d.trigger.keywords ?? [] } : { type: "any_comment" },
    reply: { text: d.reply.text, links: d.reply.links },
  };
}

@Controller({ path: "automations", version: "1" })
export class AutomationsController {
  constructor(
    private readonly svc: AutomationsService,
    private readonly limiter: RateLimiter,
    private readonly replies: PrivateRepliesService,
  ) {}

  @Get()
  list(@CurrentUser() u: AuthUser, @Query() q: ListQueryDto) {
    return this.svc.list(u.id, q);
  }

  @Post()
  @HttpCode(200)
  async create(@CurrentUser() u: AuthUser, @Body() d: AutomationInputDto) {
    await this.limiter.consume(`auto_write:${u.id}`, 60, 600);
    return this.svc.create(u, { ...fields(d), publish: d.publish, requestKey: d.requestKey });
  }

  @Post("validate")
  @HttpCode(200)
  async validate(@CurrentUser() u: AuthUser, @Body() d: ValidateDto) {
    await this.limiter.consume(`auto_validate:${u.id}`, 120, 600);
    return this.svc.validateRequest(u.id, d.intent, d.automationId ?? null, d.input ? fields(d.input) : null);
  }

  @Get("requests/:key")
  request(@CurrentUser() u: AuthUser, @Param("key", new ParseUUIDPipe()) key: string) {
    return this.svc.findRequest(u.id, key);
  }

  @Get(":id")
  get(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.svc.get(u.id, id);
  }

  @Put(":id")
  async update(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string, @Body() d: AutomationUpdateDto) {
    await this.limiter.consume(`auto_write:${u.id}`, 60, 600);
    return this.svc.update(u, id, { ...fields(d), publish: d.publish, requestKey: d.requestKey, version: d.version });
  }

  @Post(":id/status")
  @HttpCode(200)
  status(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string, @Body() d: StatusDto) {
    return this.svc.setStatus(u, id, d.status, d.version);
  }

  @Delete(":id")
  remove(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.svc.remove(u, id);
  }

  /**
   * "Retry eligible failed replies" (owner decision D2): synchronous, at most 20 per request, only definite
   * transient failures and comments left unprocessed, only within Meta's 7-day window. Never AMBIGUOUS.
   */
  @Post(":id/deliveries/retry")
  @HttpCode(200)
  async retry(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    await this.limiter.consume(`reply_retry:${u.id}`, 5, 600);
    await this.svc.get(u.id, id);
    return this.replies.retryEligible({ userId: u.id, automationId: id }, { type: "customer", id: u.id, email: u.email });
  }

  @Get(":id/deliveries")
  deliveries(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string, @Query() q: DeliveriesQueryDto) {
    return this.svc.deliveries(u.id, id, q);
  }
}
