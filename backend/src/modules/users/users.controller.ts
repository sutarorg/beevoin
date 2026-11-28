import { Body, Controller, Get, Patch } from "@nestjs/common";
import { IsString, MaxLength } from "class-validator";
import { CurrentUser, type AuthUser } from "../../common/auth.js";
import { RateLimiter } from "../../common/rate-limit.js";
import { UsageService } from "../usage/usage.service.js";
import { UsersService } from "./users.service.js";

class UpdateProfileDto {
  @IsString() @MaxLength(200) name: string;
}

@Controller({ version: "1" })
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly usage: UsageService,
    private readonly limiter: RateLimiter,
  ) {}

  @Get("me")
  me(@CurrentUser() u: AuthUser) {
    return this.users.me(u);
  }

  @Patch("me")
  async update(@CurrentUser() u: AuthUser, @Body() d: UpdateProfileDto) {
    await this.limiter.consume(`profile:${u.id}`, 20, 600);
    return this.users.updateName(u, d.name);
  }

  @Get("usage")
  usageNow(@CurrentUser() u: AuthUser) {
    return this.usage.forUser(u.id);
  }

  @Get("dashboard/overview")
  overview(@CurrentUser() u: AuthUser) {
    return this.users.overview(u);
  }
}
