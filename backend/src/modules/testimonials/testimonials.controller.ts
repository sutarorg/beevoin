import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { Type } from "class-transformer";
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { AdminOnly, CurrentUser, Public, type AuthUser } from "../../common/auth.js";
import { RateLimiter } from "../../common/rate-limit.js";
import type { TestimonialState } from "../../generated/prisma/client.js";
import type { UploadedFile } from "./files.js";
import { TestimonialsService, type TestimonialAction } from "./testimonials.service.js";

const STATES = ["pending_review", "evidence_required", "consent_required", "approved", "rejected", "published", "unpublished"] as const;
const ACTIONS = ["request_evidence", "request_consent", "approve", "reject", "publish", "unpublish"] as const;
/** Multer memory storage with hard limits; anything above is rejected before reaching the service. */
const multipart = (field: string, maxBytes: number) => FileFieldsInterceptor([{ name: field, maxCount: 1 }], { limits: { fileSize: maxBytes, files: 1, fields: 20, fieldSize: 8 * 1024 } });
type Files = Record<string, UploadedFile[] | undefined> | undefined;

class SubmitDto {
  @IsString() @MaxLength(700) text: string;
  @IsString() @MaxLength(80) publicName: string;
  @IsOptional() @IsString() @MaxLength(100) publicRole: string = "";
  @IsIn(["yes", "no"]) materialConnection: string;
  @IsOptional() @IsString() @MaxLength(400) materialDetails: string = "";
  @IsString() @MaxLength(60) consentVersion: string;
  @IsIn(["given"]) consent: string;
  @IsOptional() @IsIn(["granted"]) portraitRights?: string;
  @IsUUID() requestKey: string;
}
class MaterialDto {
  @IsBoolean() received: boolean;
  @IsOptional() @IsString() @MaxLength(300) details: string | null;
}
class ConsentDto {
  @IsIn(["give", "withdraw"]) action: "give" | "withdraw";
  @IsUUID() requestKey: string;
  @IsOptional() @IsString() @MaxLength(60) consentVersion?: string;
  @IsOptional() @ValidateNested() @Type(() => MaterialDto) materialConnection?: MaterialDto;
}
class ListDto {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsIn(STATES) state?: TestimonialState;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}
class IntakeDto {
  @IsString() @MaxLength(40) customerId: string;
  @IsString() @MaxLength(700) text: string;
  @IsString() @MaxLength(80) publicName: string;
  @IsOptional() @IsString() @MaxLength(100) publicRole: string = "";
  @IsIn(["email", "screenshot", "document"]) evidenceKind: string;
  @IsString() @MaxLength(600) evidenceDescription: string;
  @IsUUID() requestKey: string;
}
class EvidenceDto {
  @IsIn(["customer_account", "screenshot", "document", "email", "note"]) kind: string;
  @IsString() @MaxLength(600) description: string;
  @Type(() => Number) @IsInt() @Min(1) version: number;
  @IsUUID() requestKey: string;
}
class TransitionDto {
  @IsIn(ACTIONS) action: TestimonialAction;
  @IsString() @Length(1, 600) note: string;
  @IsInt() @Min(1) version: number;
  @IsUUID() requestKey: string;
}

/** Customer side: a customer's own feedback, submitted and consented by themselves only. */
@Controller({ path: "testimonials", version: "1" })
export class TestimonialsController {
  constructor(private readonly svc: TestimonialsService, private readonly limiter: RateLimiter) {}

  @Public()
  @Get("published")
  published() {
    return this.svc.published();
  }

  @Get()
  async list(@CurrentUser() u: AuthUser) {
    return { items: await this.svc.mine(u.id) };
  }

  @Post()
  @HttpCode(201)
  @UseInterceptors(multipart("portrait", 2 * 1024 * 1024))
  async submit(@CurrentUser() u: AuthUser, @Body() d: SubmitDto, @UploadedFiles() files: Files) {
    await this.limiter.consume(`testimonial_submit:${u.id}`, 5, 86_400);
    return this.svc.submit(u, d, files?.portrait?.[0]);
  }

  @Post(":id/consent")
  @HttpCode(200)
  async consent(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string, @Body() d: ConsentDto) {
    await this.limiter.consume(`testimonial_consent:${u.id}`, 20, 3600);
    return this.svc.consent(u, id, d);
  }
}

@AdminOnly()
@Controller({ path: "admin/testimonials", version: "1" })
export class AdminTestimonialsController {
  constructor(private readonly svc: TestimonialsService) {}

  @Get()
  list(@Query() q: ListDto) {
    return this.svc.list(q);
  }

  @Post()
  @HttpCode(201)
  @UseInterceptors(multipart("file", 5 * 1024 * 1024))
  intake(@CurrentUser() u: AuthUser, @Body() d: IntakeDto, @UploadedFiles() files: Files) {
    return this.svc.intake(u, d, files?.file?.[0]);
  }

  @Get(":id")
  get(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.svc.get(id);
  }

  @Post(":id/transitions")
  @HttpCode(200)
  transition(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string, @Body() d: TransitionDto) {
    return this.svc.transition(u, id, d);
  }

  @Post(":id/evidence")
  @HttpCode(200)
  @UseInterceptors(multipart("file", 5 * 1024 * 1024))
  evidence(@CurrentUser() u: AuthUser, @Param("id", new ParseUUIDPipe()) id: string, @Body() d: EvidenceDto, @UploadedFiles() files: Files) {
    return this.svc.addEvidence(u, id, d, files?.file?.[0]);
  }
}
