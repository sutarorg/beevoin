import { Injectable } from "@nestjs/common";
import { Db } from "./db.js";
import { Errors } from "./errors.js";
import { sha256Hex } from "./crypto.js";

/**
 * Fixed-window rate limiting stored in PostgreSQL (one upsert per check; no Redis).
 * Buckets are hashed so emails and IPs are not stored in clear text.
 */
@Injectable()
export class RateLimiter {
  constructor(private readonly db: Db) {}

  async consume(bucket: string, limit: number, windowSec: number): Promise<void> {
    const now = Date.now();
    const windowStart = new Date(Math.floor(now / (windowSec * 1000)) * windowSec * 1000);
    const key = sha256Hex(bucket).slice(0, 40);
    const rows = await this.db.system.$queryRaw<{ count: number }[]>`
      insert into app.rate_limits (bucket, window_start, count) values (${key}, ${windowStart}, 1)
      on conflict (bucket, window_start) do update set count = app.rate_limits.count + 1
      returning count`;
    // Opportunistic cleanup inside the request (≈1% of calls): bounded, no scheduler.
    if (Math.random() < 0.01) {
      await this.db.system.$executeRaw`delete from app.rate_limits where ctid in (select ctid from app.rate_limits where window_start < now() - interval '1 day' limit 500)`;
    }
    if ((rows[0]?.count ?? 0) > limit) {
      throw Errors.rateLimited(Math.max(1, Math.ceil((windowStart.getTime() + windowSec * 1000 - now) / 1000)));
    }
  }
}
