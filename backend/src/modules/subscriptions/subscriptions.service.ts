import { Injectable } from "@nestjs/common";
import { Db, type Tx } from "../../common/db.js";
import type { Subscription as SubRow } from "../../generated/prisma/client.js";
import { PLANS, type Entitlements, type PlanId, type BillingInterval } from "../../shared/plans.js";

export interface SubscriptionDto {
  id: string;
  plan: PlanId;
  interval: BillingInterval;
  status: SubRow["status"];
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  renewsAt: string | null;
  cancelAtPeriodEnd: boolean;
  cancelledAt: string | null;
  scheduledChange: { plan: PlanId; interval: BillingInterval; effectiveAt: string } | null;
  lastPaymentStatus: "paid" | "failed" | "pending" | "none";
  entitlements: Entitlements;
  updatedAt: string;
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export function toSubscriptionDto(s: SubRow): SubscriptionDto {
  const lps = s.lastPaymentStatus;
  return {
    id: s.id,
    plan: s.plan,
    interval: s.interval,
    status: s.status,
    currentPeriodStart: iso(s.currentPeriodStart),
    currentPeriodEnd: iso(s.currentPeriodEnd),
    renewsAt: s.status === "active" && !s.cancelAtPeriodEnd ? iso(s.renewsAt) : null,
    cancelAtPeriodEnd: s.cancelAtPeriodEnd,
    cancelledAt: iso(s.cancelledAt),
    scheduledChange:
      s.scheduledPlan && s.scheduledInterval && s.scheduledEffectiveAt
        ? { plan: s.scheduledPlan, interval: s.scheduledInterval, effectiveAt: s.scheduledEffectiveAt.toISOString() }
        : null,
    lastPaymentStatus: lps === "paid" || lps === "failed" || lps === "pending" ? lps : "none",
    entitlements: { ...PLANS[s.plan].entitlements },
    updatedAt: s.updatedAt.toISOString(),
  };
}

/** Only an `active` subscription grants entitlements (on_hold = renewal failed; cancelled/expired/failed = none). */
export const isEntitled = (s: Pick<SubRow, "status"> | null): s is SubRow => s?.status === "active";

@Injectable()
export class SubscriptionsService {
  constructor(private readonly db: Db) {}

  /** The customer's current subscription: the live one if any, otherwise the most recent. */
  async current(userId: string, tx?: Tx): Promise<SubRow | null> {
    const c = tx ?? this.db.system;
    const live = await c.subscription.findFirst({ where: { userId, status: { in: ["active", "on_hold"] } }, orderBy: { createdAt: "desc" } });
    if (live) return live;
    return c.subscription.findFirst({ where: { userId }, orderBy: { updatedAt: "desc" } });
  }

  async entitlements(userId: string, tx?: Tx): Promise<{ sub: SubRow | null; entitlements: Entitlements | null }> {
    const sub = await this.current(userId, tx);
    return { sub, entitlements: isEntitled(sub) ? { ...PLANS[sub.plan].entitlements } : null };
  }
}
