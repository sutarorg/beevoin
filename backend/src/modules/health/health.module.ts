import { Controller, Get, Inject, Module } from "@nestjs/common";
import { Public } from "../../common/auth.js";
import { APP_CONFIG, type AppConfig } from "../../common/config.js";
import { Db } from "../../common/db.js";
import { ApiError } from "../../common/errors.js";

/**
 * Liveness (`/v1/health`) and readiness (`/v1/health/ready`: database round trip).
 * Reports which integrations are configured — never their values.
 */
@Controller({ path: "health", version: "1" })
class HealthController {
  constructor(
    private readonly db: Db,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Public()
  @Get()
  live() {
    return { status: "ok", environment: this.config.appEnv, time: new Date().toISOString() };
  }

  @Public()
  @Get("ready")
  async ready() {
    let dbMs: number;
    try {
      dbMs = await this.db.ping();
    } catch {
      throw new ApiError(503, "integration_unavailable", "Database unavailable.", undefined, { integration: "database" });
    }
    return {
      status: "ready",
      database: { ok: true, latencyMs: dbMs },
      integrations: {
        meta: this.config.meta !== null,
        dodo: this.config.dodo !== null,
        resend: this.config.resend !== null,
        supabaseAdmin: this.config.supabase.secretKey !== null,
        tokenEncryption: this.config.tokenEncryption !== null,
      },
    };
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
