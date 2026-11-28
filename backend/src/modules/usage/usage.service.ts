import { Injectable } from "@nestjs/common";
import { Db, type Tx } from "../../common/db.js";
import type { Subscription as SubRow, UsagePeriod } from "../../generated/prisma/client.js";
import { usagePeriodFor } from "../../shared/periods.js";
import { PLANS } from "../../shared/plans.js";
import { isEntitled, SubscriptionsService } from "../subscriptions/subscriptions.service.js";

export interface Meter { used: number; limit: number }
export interface UsageDto {
  period: { start: string; end: string };
  successfulReplies: Meter;
  activeAutomations: Meter;
  instagramAccounts: Meter;
}

/**
 * Usage metering. Only CONFIRMED successful private replies count as usage.
 * A reply in flight holds a reservation (so concurrent sends can never exceed the limit); a definite
 * failure releases it; an AMBIGUOUS outcome keeps it held until reconciliation decides.
 */
@Injectable()
export class UsageService {
  constructor(
    private readonly db: Db,
    private readonly subs: SubscriptionsService,
  ) {}

  /** Finds or creates the usage row for the period containing `at`. Keeps the limit in sync with the plan. */
  async ensurePeriod(sub: SubRow, at = new Date(), tx?: Tx): Promise<UsagePeriod> {
    const c = tx ?? this.db.system;
    const { start, end } = usagePeriodFor(sub.usageAnchor, at);
    const limit = PLANS[sub.plan].entitlements.successfulRepliesPerMonth;
    const rows = await c.$queryRaw<UsagePeriod[]>`
      insert into app.usage_periods (id, user_id, period_start, period_end, reply_limit, updated_at)
      values (gen_random_uuid(), ${sub.userId}::uuid, ${start}, ${end}, ${limit}, now())
      on conflict (user_id, period_start) do update set reply_limit = excluded.reply_limit, updated_at = now()
        where app.usage_periods.reply_limit <> excluded.reply_limit
      returning id, user_id as "userId", period_start as "periodStart", period_end as "periodEnd", reply_limit as "replyLimit", reserved, confirmed, updated_at as "updatedAt"`;
    if (rows[0]) return rows[0];
    return c.usagePeriod.findUniqueOrThrow({ where: { userId_periodStart: { userId: sub.userId, periodStart: start } } });
  }

  /** Atomically reserves one reply. Returns false when confirmed + reserved has reached the limit. */
  async reserve(tx: Tx, periodId: string): Promise<boolean> {
    const n = await tx.$executeRaw`update app.usage_periods set reserved = reserved + 1, updated_at = now()
      where id = ${periodId}::uuid and confirmed + reserved < reply_limit`;
    return n === 1;
  }

  async confirm(tx: Tx, periodId: string): Promise<void> {
    await tx.$executeRaw`update app.usage_periods set reserved = reserved - 1, confirmed = confirmed + 1, updated_at = now() where id = ${periodId}::uuid and reserved > 0`;
  }

  async release(tx: Tx, periodId: string): Promise<void> {
    await tx.$executeRaw`update app.usage_periods set reserved = reserved - 1, updated_at = now() where id = ${periodId}::uuid and reserved > 0`;
  }

  /** Customer-facing usage, or null without an entitled subscription. */
  async forUser(userId: string): Promise<UsageDto | null> {
    const sub = await this.subs.current(userId);
    if (!isEntitled(sub)) return null;
    const period = await this.ensurePeriod(sub);
    const ent = PLANS[sub.plan].entitlements;
    const [activeAutomations, connected] = await Promise.all([
      this.db.system.automation.count({ where: { userId, status: "active" } }),
      this.db.system.instagramAccount.count({ where: { userId, connectionStatus: { not: "disconnected" } } }),
    ]);
    return {
      period: { start: period.periodStart.toISOString(), end: period.periodEnd.toISOString() },
      successfulReplies: { used: period.confirmed, limit: period.replyLimit },
      activeAutomations: { used: activeAutomations, limit: ent.activeAutomations },
      instagramAccounts: { used: connected, limit: ent.instagramAccounts },
    };
  }
}
