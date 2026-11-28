import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { IsIn, IsOptional, IsString, IsUUID, Length, Matches, MaxLength } from "class-validator";
import { CurrentUser, type AuthUser } from "../../common/auth.js";
import { RateLimiter } from "../../common/rate-limit.js";
import { InstagramService } from "./instagram.service.js";

class OAuthStartDto {
  @IsOptional() @IsUUID() reconnectAccountId?: string | null;
  @IsOptional() @IsString() @MaxLength(300) returnTo?: string | null;
}

class OAuthCallbackDto {
  @IsString() @Length(20, 200) @Matches(/^[A-Za-z0-9_-]+$/) state: string;
  @IsOptional() @IsString() @MaxLength(2000) code?: string | null;
  @IsOptional() @IsIn(["access_denied"]) error?: string | null;
}

class MediaQueryDto {
  @IsOptional() @IsString() @Matches(/^\d{1,5}$/) cursor?: string;
}

const MEDIA_ID = /^[0-9]{1,40}$/;

@Controller({ path: "instagram", version: "1" })
export class InstagramController {
  constructor(
    private readonly ig: InstagramService,
    private readonly limiter: RateLimiter,
  ) {}

  @Get("accounts")
  list(@CurrentUser() user: AuthUser) {
    return this.ig.listAccounts(user.id);
  }

  @Post("oauth/start")
  @HttpCode(200)
  async start(@CurrentUser() user: AuthUser, @Body() dto: OAuthStartDto) {
    await this.limiter.consume(`oauth_start:${user.id}`, 10, 600);
    return this.ig.startOAuth(user, dto.reconnectAccountId ?? null, dto.returnTo ?? null);
  }

  @Post("oauth/callback")
  @HttpCode(200)
  async callback(@CurrentUser() user: AuthUser, @Body() dto: OAuthCallbackDto) {
    await this.limiter.consume(`oauth_cb:${user.id}`, 10, 600);
    return this.ig.completeOAuth(user, dto);
  }

  @Delete("accounts/:id")
  disconnect(@CurrentUser() user: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.ig.disconnect(user, user.id, id);
  }

  @Post("accounts/:id/refresh")
  @HttpCode(200)
  async refresh(@CurrentUser() user: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    await this.limiter.consume(`ig_refresh:${user.id}`, 20, 600);
    return this.ig.refreshAccount(user, id);
  }

  @Get("accounts/:id/media")
  media(@CurrentUser() user: AuthUser, @Param("id", new ParseUUIDPipe()) id: string, @Query() q: MediaQueryDto) {
    return this.ig.listMedia(user.id, id, q.cursor ?? null);
  }

  @Post("accounts/:id/media/refresh")
  @HttpCode(200)
  async refreshMedia(@CurrentUser() user: AuthUser, @Param("id", new ParseUUIDPipe()) id: string) {
    await this.limiter.consume(`ig_media_refresh:${user.id}`, 10, 600);
    return this.ig.refreshMedia(user.id, id);
  }

  @Get("accounts/:id/media/:mediaId")
  async mediaItem(@CurrentUser() user: AuthUser, @Param("id", new ParseUUIDPipe()) id: string, @Param("mediaId") mediaId: string) {
    if (!MEDIA_ID.test(mediaId)) return { mediaId, eligible: false, reason: "unavailable" as const, checkedAt: new Date().toISOString(), media: null };
    return this.ig.checkMedia(user.id, id, mediaId);
  }
}
