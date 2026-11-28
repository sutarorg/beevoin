import { Injectable } from "@nestjs/common";
import { AuditService } from "../../common/audit.js";
import type { AuthUser } from "../../common/auth.js";
import { Db } from "../../common/db.js";
import { Errors } from "../../common/errors.js";
import { AutomationsService, HISTORY_STATES, toDeliveryEvent } from "../automations/automations.service.js";
import { InstagramService } from "../instagram/instagram.service.js";
import { SubscriptionsService, toSubscriptionDto } from "../subscriptions/subscriptions.service.js";
import { UsageService } from "../usage/usage.service.js";

type AlertKind =
  | "account_disconnected" | "permission_expired" | "payment_failed" | "subscription_inactive" | "subscription_ending"
  | "reply_allowance_low" | "reply_allowance_reached" | "automation_limit_reached" | "media_unavailable" | "email_unverified";
interface Alert { id: string; kind: AlertKind; severity: "critical" | "warning" | "info"; accountId?: string; accountUsername?: string; automationId?: string; automationName?: string; date?: string }

/** Low-allowance warning threshold: 80 % of the monthly reply allowance. */
const LOW_ALLOWANCE = 0.8;

@Injectable()
export class UsersService {
  constructor(
    private readonly db: Db,
    private readonly subs: SubscriptionsService,
    private readonly usage: UsageService,
    private readonly ig: InstagramService,
    private readonly automations: AutomationsService,
    private readonly audit: AuditService,
  ) {}

  async profile(userId: string) {
    const p = await this.db.asUser(userId, (tx) => tx.profile.findUnique({ where: { id: userId } }));
    if (!p) throw Errors.notFound("Your profile");
    return { id: p.id, name: p.name, email: p.email, emailVerified: p.emailVerified, createdAt: p.createdAt.toISOString() };
  }

  async me(user: AuthUser) {
    const [profile, sub, usage, accounts] = await Promise.all([this.profile(user.id), this.subs.current(user.id), this.usage.forUser(user.id), this.ig.listAccounts(user.id)]);
    await this.db.system.profile.updateMany({ where: { id: user.id, OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: new Date(Date.now() - 15 * 60_000) } }] }, data: { lastActiveAt: new Date() } });
    return {
      profile,
      subscription: sub ? toSubscriptionDto(sub) : null,
      usage,
      accountHealth: { connected: accounts.filter((a) => a.connectionStatus === "connected" && a.permissionStatus === "granted").length, needsAttention: accounts.filter((a) => a.connectionStatus !== "connected" || a.permissionStatus !== "granted").length },
    };
  }

  async updateName(user: AuthUser, name: string) {
    const clean = name.normalize("NFC").replace(/\s+/g, " ").trim();
    if (!clean) throw Errors.validation({ name: "Enter your name." });
    if (clean.length > 80) throw Errors.validation({ name: "Use 80 characters or fewer." });
    const before = await this.profile(user.id);
    await this.db.asUser(user.id, (tx) => tx.profile.update({ where: { id: user.id }, data: { name: clean } }));
    await this.audit.record({ actor: { type: "customer", id: user.id, email: user.email }, action: "profile.updated", target: { type: "customer", id: user.id }, subjectUserId: user.id, result: "success", changes: [{ field: "name", before: before.name, after: clean }] });
    return this.profile(user.id);
  }

  async overview(user: AuthUser) {
    const [sub, usage, accounts, list, counts, profile] = await Promise.all([
      this.subs.current(user.id),
      this.usage.forUser(user.id),
      this.ig.listAccounts(user.id),
      this.automations.list(user.id, { sort: "updated_desc", page: 1, pageSize: 100 }),
      this.db.asUser(user.id, (tx) => tx.automation.groupBy({ by: ["status"], where: { userId: user.id }, _count: { _all: true } })),
      this.profile(user.id),
    ]);
    const events = await this.db.asUser(user.id, (tx) =>
      tx.commentEvent.findMany({
        where: { userId: user.id, automationId: { not: null }, state: { in: HISTORY_STATES } },
        orderBy: { receivedAt: "desc" },
        take: 10,
        include: { automation: { select: { name: true, account: { select: { username: true } } } } },
      }),
    );
    const count = (s: "active" | "paused" | "draft") => counts.find((c) => c.status === s)?._count._all ?? 0;
    const withIssues = list.items.filter((a) => a.issues.length > 0);

    const alerts: Alert[] = [];
    if (!profile.emailVerified) alerts.push({ id: "email_unverified", kind: "email_unverified", severity: "warning" });
    if (!sub || ["cancelled", "expired", "failed", "pending"].includes(sub.status)) alerts.push({ id: "subscription_inactive", kind: "subscription_inactive", severity: "critical" });
    else if (sub.status === "on_hold") alerts.push({ id: `payment_failed:${sub.id}`, kind: "payment_failed", severity: "critical" });
    else if (sub.cancelAtPeriodEnd && sub.currentPeriodEnd) alerts.push({ id: `subscription_ending:${sub.id}`, kind: "subscription_ending", severity: "info", date: sub.currentPeriodEnd.toISOString() });
    for (const a of accounts) {
      if (a.connectionStatus === "needs_reconnect" || a.permissionStatus !== "granted") alerts.push({ id: `permission_expired:${a.id}`, kind: "permission_expired", severity: "critical", accountId: a.id, accountUsername: a.username });
    }
    if (usage) {
      const { used, limit } = usage.successfulReplies;
      if (used >= limit) alerts.push({ id: `reply_allowance_reached:${usage.period.start}`, kind: "reply_allowance_reached", severity: "critical", date: usage.period.end });
      else if (used >= limit * LOW_ALLOWANCE) alerts.push({ id: `reply_allowance_low:${usage.period.start}`, kind: "reply_allowance_low", severity: "warning", date: usage.period.end });
      if (usage.activeAutomations.used > usage.activeAutomations.limit) alerts.push({ id: "automation_limit_reached", kind: "automation_limit_reached", severity: "warning" });
    }
    for (const a of withIssues) {
      if (a.issues.some((i) => i.code === "media_unavailable")) alerts.push({ id: `media_unavailable:${a.id}`, kind: "media_unavailable", severity: "warning", automationId: a.id, automationName: a.name });
      if (a.issues.some((i) => i.code === "account_disconnected")) alerts.push({ id: `account_disconnected:${a.id}`, kind: "account_disconnected", severity: "warning", automationId: a.id, automationName: a.name, accountUsername: a.account.username });
    }

    return {
      subscription: sub ? toSubscriptionDto(sub) : null,
      usage,
      accounts: { total: accounts.length, connected: accounts.filter((a) => a.connectionStatus === "connected" && a.permissionStatus === "granted").length, needsAttention: accounts.filter((a) => a.connectionStatus !== "connected" || a.permissionStatus !== "granted").length },
      automations: { active: count("active"), paused: count("paused"), draft: count("draft"), withIssues: withIssues.length, recent: list.items.slice(0, 5) },
      recentActivity: events.map((e) => toDeliveryEvent(e, e.automation?.name ?? "Deleted automation", e.automation?.account.username ?? "")),
      alerts,
    };
  }
}
