import { Inject, Injectable } from "@nestjs/common";
import { AuditService } from "../../common/audit.js";
import type { AuthUser } from "../../common/auth.js";
import { APP_CONFIG, type AppConfig } from "../../common/config.js";
import { currentCorrelationId } from "../../common/context.js";
import { maskRef } from "../../common/crypto.js";
import { Db } from "../../common/db.js";
import { ApiError, Errors } from "../../common/errors.js";
import { fetchWithTimeout, HTTP_FETCH, type FetchLike } from "../../common/http-client.js";
import { Prisma, type AuditLog, type CommentEvent, type DeliveryReason, type Dispute, type MetaClassification, type Payment, type ReplyAttempt, type ReplyState, type Subscription } from "../../generated/prisma/client.js";
import { PLANS, type PlanId } from "../../shared/plans.js";
import { outcomeOf, publicReason } from "../automations/automations.service.js";
import { attemptTimeline } from "./attempt-timeline.js";
import { BillingService } from "../billing/billing.service.js";
import { DodoClient } from "../billing/dodo-client.js";
import { InstagramService } from "../instagram/instagram.service.js";
import { requiredScopes } from "../instagram/meta-client.js";
import { PrivateRepliesService } from "../private-replies/private-replies.service.js";
import { SupabaseAdmin } from "../storage/supabase-admin.js";
import { SubscriptionsService } from "../subscriptions/subscriptions.service.js";
import { UsageService } from "../usage/usage.service.js";

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
const ref = (r: string) => ({ display: maskRef(r), url: null });
const LIVE = ["active", "on_hold"] as const;
const OPEN_DISPUTE = ["opened", "challenged"] as const;
type Outcome = "sent" | "skipped" | "not_sent";
type PublicClassification = Exclude<MetaClassification, "timeout">;
const pubClass = (c: MetaClassification | null | undefined): PublicClassification => (!c ? "not_attempted" : c === "timeout" ? "platform_error" : c);
const page = (q: { page?: number; pageSize?: number }) => ({ page: q.page ?? 1, pageSize: q.pageSize ?? 25 });
const dayStart = (d: string) => new Date(`${d}T00:00:00+05:30`);
const dayEnd = (d: string) => new Date(new Date(`${d}T00:00:00+05:30`).getTime() + 86_400_000);
const DELETED = { id: "deleted", name: null, email: "Deleted account" };
const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
/** Truthful summary of a retry; counts come only from the per-comment results. Same wording as the web app's retrySummary. */
export function retrySummary(r: { attempted: number; results: { state: string }[] }): string {
  if (r.attempted === 0) return "Nothing to retry right now. Only replies Instagram turned down temporarily (rate limit or an Instagram error) in the last 7 days can be retried. Unconfirmed replies are never resent, to avoid duplicates.";
  const by = (s: string) => r.results.filter((x) => x.state === s).length;
  const sent = by("SENT");
  const unconfirmed = by("AMBIGUOUS");
  const failed = r.attempted - sent - unconfirmed;
  const parts = [`${count(sent, "reply", "replies")} sent`];
  if (failed > 0) parts.push(`${failed.toLocaleString("en-IN")} still not sent`);
  if (unconfirmed > 0) parts.push(`${unconfirmed.toLocaleString("en-IN")} unconfirmed (won’t be resent)`);
  return `Retried ${count(r.attempted, "comment", "comments")}: ${parts.join(", ")}.`;
}

export type AdminOperation =
  | { type: "suspend"; confirmEmail: string }
  | { type: "reactivate" }
  | { type: "resend_verification" }
  | { type: "sync_subscription" }
  | { type: "disconnect_instagram"; accountId: string; confirmUsername: string }
  | { type: "pause_automation"; automationId: string }
  /** D2 "Retry eligible failed replies" for one customer (optionally one automation). Never AMBIGUOUS; bounded; synchronous. */
  | { type: "retry_replies"; automationId?: string };
export interface OperationResult { operation: AdminOperation["type"]; status: "completed"; message: string; auditId: string; correlationId: string }

export const INTEGRATION_KEYS = ["meta_app", "meta_oauth", "meta_permissions", "meta_webhook", "posts_capability", "reels_proof", "dodo_config", "dodo_merchant_review", "resend", "supabase_auth", "database", "storage"] as const;
export type IntegrationKey = (typeof INTEGRATION_KEYS)[number];
type IntegrationStatus = "operational" | "needs_attention" | "not_configured" | "pending_approval" | "blocked" | "unverified" | "error";
type EvidenceKind = "health_check" | "recorded_approval" | "manual_record" | "none";
interface IntegrationCheck { key: IntegrationKey; status: IntegrationStatus; summary: string; evidence: { kind: EvidenceKind; checkedAt: string | null; recordedBy: string | null; reference: string | null }; details: { label: string; value: string }[]; canRecheck: boolean }
const RECHECKABLE: readonly IntegrationKey[] = ["meta_webhook", "dodo_config", "resend", "supabase_auth", "database", "storage"];
const APPROVAL_KEYS: readonly IntegrationKey[] = ["meta_permissions", "posts_capability", "reels_proof", "dodo_merchant_review"];

function stageOf(e: Pick<CommentEvent, "state" | "automationId">) {
  switch (e.state) {
    case "SENT": return "reply_sent" as const;
    case "FAILED": return "reply_failed" as const;
    case "AMBIGUOUS": return "reply_unconfirmed" as const;
    case "RESERVED": case "SENDING": return "reply_attempted" as const;
    case "NOT_MATCHED": case "IGNORED": case "INELIGIBLE": return "skipped" as const;
    default: return e.automationId ? ("matched" as const) : ("webhook_received" as const);
  }
}
const SUMMARY: Record<ReplyState, string> = {
  RECEIVED: "Comment received; not processed yet",
  IGNORED: "Ignored (no automation applies)",
  NOT_MATCHED: "Comment didn’t match the keywords",
  INELIGIBLE: "Not eligible for a reply",
  RESERVED: "Reply allowance reserved",
  SENDING: "Private reply being sent",
  SENT: "Private reply sent",
  FAILED: "Private reply failed",
  AMBIGUOUS: "Outcome unknown — needs reconciliation with Instagram",
};

/** Prisma filter for the customer-facing outcome buckets (mirrors automations.service outcomeOf). */
function outcomeWhere(o: Outcome): Prisma.CommentEventWhereInput {
  const skipReasons: DeliveryReason[] = ["already_replied", "automation_paused", "own_comment"];
  if (o === "sent") return { state: "SENT" };
  if (o === "skipped") return { OR: [{ state: { in: ["NOT_MATCHED", "IGNORED"] } }, { state: "INELIGIBLE", reason: { in: skipReasons } }] };
  return { AND: [{ state: { notIn: ["SENT", "NOT_MATCHED", "IGNORED"] } }, { NOT: { state: "INELIGIBLE", reason: { in: skipReasons } } }] };
}

@Injectable()
export class AdminService {
  constructor(
    private readonly db: Db,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(HTTP_FETCH) private readonly http: FetchLike,
    private readonly audit: AuditService,
    private readonly subs: SubscriptionsService,
    private readonly usage: UsageService,
    private readonly billing: BillingService,
    private readonly dodo: DodoClient,
    private readonly ig: InstagramService,
    private readonly supabase: SupabaseAdmin,
    private readonly replies: PrivateRepliesService,
  ) {}

  private actor(a: AuthUser) {
    return { type: "admin" as const, id: a.id, email: a.email, name: a.name };
  }

  session(a: AuthUser) {
    return { adminId: a.id, name: a.name, email: a.email, role: "admin" as const, mfa: a.aal === "aal2" };
  }

  // ───────────── Customers ─────────────

  /** Batch-builds AdminCustomer rows for the given profile ids (order preserved). */
  private async customerRows(ids: string[]) {
    if (!ids.length) return [];
    const [profiles, subs, accounts, autos] = await Promise.all([
      this.db.system.profile.findMany({ where: { id: { in: ids } } }),
      this.db.system.subscription.findMany({ where: { userId: { in: ids } }, orderBy: { createdAt: "desc" } }),
      this.db.system.instagramAccount.groupBy({ by: ["userId"], where: { userId: { in: ids }, connectionStatus: { not: "disconnected" } }, _count: { _all: true } }),
      this.db.system.automation.groupBy({ by: ["userId", "status"], where: { userId: { in: ids } }, _count: { _all: true } }),
    ]);
    const byId = new Map(profiles.map((p) => [p.id, p]));
    const current = new Map<string, Subscription>();
    for (const s of subs) {
      const have = current.get(s.userId);
      const live = (LIVE as readonly string[]).includes(s.status);
      if (!have || (live && !(LIVE as readonly string[]).includes(have.status))) current.set(s.userId, s);
    }
    return ids.flatMap((id) => {
      const p = byId.get(id);
      if (!p) return [];
      const s = current.get(id) ?? null;
      const ent = s?.status === "active" ? PLANS[s.plan].entitlements : null;
      const mine = autos.filter((a) => a.userId === id);
      return [{
        id: p.id,
        name: p.name,
        email: p.email,
        emailVerified: p.emailVerified,
        createdAt: p.createdAt.toISOString(),
        lastActiveAt: iso(p.lastActiveAt),
        status: p.status,
        plan: s && (LIVE as readonly string[]).includes(s.status) ? s.plan : null,
        subscriptionStatus: s?.status ?? null,
        accounts: { connected: accounts.find((a) => a.userId === id)?._count._all ?? 0, limit: ent?.instagramAccounts ?? null },
        automations: { active: mine.find((a) => a.status === "active")?._count._all ?? 0, limit: ent?.activeAutomations ?? null, total: mine.reduce((n, a) => n + a._count._all, 0) },
      }];
    });
  }

  async customers(q: { q?: string; status?: string; plan?: string; subscription?: string; verified?: "yes" | "no"; sort?: string; page?: number; pageSize?: number }) {
    const { page: pg, pageSize } = page(q);
    const conds: Prisma.Sql[] = [Prisma.sql`not exists (select 1 from app.role_assignments r where r.user_id = p.id and r.role = 'admin')`];
    const term = q.q?.trim();
    if (term) {
      const like = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      conds.push(Prisma.sql`(p.email ilike ${like} or coalesce(p.name, '') ilike ${like} or p.id::text = ${term.toLowerCase()})`);
    }
    if (q.status) conds.push(Prisma.sql`p.status::text = ${q.status}`);
    if (q.verified) conds.push(Prisma.sql`p.email_verified = ${q.verified === "yes"}`);
    if (q.plan === "none") conds.push(Prisma.sql`(s.status is null or s.status::text not in ('active','on_hold'))`);
    else if (q.plan) conds.push(Prisma.sql`s.plan::text = ${q.plan} and s.status::text in ('active','on_hold')`);
    if (q.subscription) conds.push(Prisma.sql`s.status::text = ${q.subscription}`);
    const order = {
      created_asc: Prisma.sql`p.created_at asc, p.id`,
      name_asc: Prisma.sql`lower(coalesce(p.name, p.email)) asc, p.id`,
      last_active_desc: Prisma.sql`p.last_active_at desc nulls last, p.id`,
      created_desc: Prisma.sql`p.created_at desc, p.id`,
    }[q.sort ?? "created_desc"] ?? Prisma.sql`p.created_at desc, p.id`;
    const rows = await this.db.system.$queryRaw<{ id: string; total: bigint }[]>`
      select p.id, count(*) over () as total
      from app.profiles p
      left join lateral (
        select x.plan, x.status from app.subscriptions x where x.user_id = p.id
        order by (x.status in ('active','on_hold')) desc, x.created_at desc limit 1
      ) s on true
      where ${Prisma.join(conds, " and ")}
      order by ${order}
      limit ${pageSize} offset ${(pg - 1) * pageSize}`;
    let total = rows.length ? Number(rows[0].total) : 0;
    if (!rows.length && pg > 1) {
      const c = await this.db.system.$queryRaw<{ n: bigint }[]>`select count(*) as n from app.profiles p left join lateral (select x.plan, x.status from app.subscriptions x where x.user_id = p.id order by (x.status in ('active','on_hold')) desc, x.created_at desc limit 1) s on true where ${Prisma.join(conds, " and ")}`;
      total = Number(c[0].n);
    }
    return { items: await this.customerRows(rows.map((r) => r.id)), page: pg, pageSize, total };
  }

  private subscriptionDto(s: Subscription & { user: { id: string; name: string | null; email: string } }) {
    return {
      id: s.id,
      customer: { id: s.user.id, name: s.user.name, email: s.user.email },
      plan: s.plan,
      interval: s.interval,
      amount: s.amount,
      currency: s.currency,
      status: s.status,
      currentPeriodStart: iso(s.currentPeriodStart),
      currentPeriodEnd: iso(s.currentPeriodEnd),
      renewsAt: s.status === "active" && !s.cancelAtPeriodEnd ? iso(s.renewsAt) : null,
      cancelAtPeriodEnd: s.cancelAtPeriodEnd,
      cancelledAt: iso(s.cancelledAt),
      providerRef: ref(s.providerSubscriptionId),
      createdAt: s.createdAt.toISOString(),
      lastSyncedAt: iso(s.lastSyncedAt),
    };
  }

  private paymentDto(p: Payment & { user: { id: string; name: string | null; email: string } | null; disputes: Dispute[] }) {
    const d = [...p.disputes].sort((a, b) => b.openedAt.getTime() - a.openedAt.getTime())[0];
    return {
      id: p.id,
      customer: p.user ? { id: p.user.id, name: p.user.name, email: p.user.email } : DELETED,
      amount: p.amount,
      currency: p.currency,
      taxAmount: p.taxAmount,
      plan: p.plan,
      interval: p.interval,
      status: p.status,
      failureReason: p.failureReason,
      createdAt: p.providerCreatedAt.toISOString(),
      providerRef: ref(p.providerPaymentId),
      dispute: d ? { status: d.status, openedAt: d.openedAt.toISOString(), updatedAt: d.updatedAt.toISOString(), reason: d.reason } : null,
    };
  }

  private auditDto(a: AuditLog) {
    return {
      id: a.id,
      occurredAt: a.occurredAt.toISOString(),
      actor: { type: a.actorType, id: a.actorId, email: a.actorEmail, name: a.actorName },
      action: a.action,
      target: { type: a.targetType, id: a.targetId, label: a.targetLabel },
      result: a.result,
      reason: a.reason,
      correlationId: a.correlationId,
      metadata: (a.metadata ?? {}) as Record<string, string | number | boolean | null>,
      changes: (a.changes ?? []) as { field: string; before: string | null; after: string | null }[],
    };
  }

  async customer(admin: AuthUser, id: string) {
    const [row] = await this.customerRows([id]);
    if (!row) throw Errors.notFound("That customer");
    const profile = await this.db.system.profile.findUniqueOrThrow({ where: { id } });
    const isAdmin = await this.db.system.roleAssignment.findUnique({ where: { userId: id } });
    if (isAdmin?.role === "admin") throw Errors.notFound("That customer");
    const sub = await this.subs.current(id);
    const user = { id: profile.id, name: profile.name, email: profile.email };
    const [bc, accounts, automations, payments, failures, audit, usage] = await Promise.all([
      this.db.system.billingCustomer.findUnique({ where: { userId: id } }),
      this.db.system.instagramAccount.findMany({ where: { userId: id }, orderBy: { connectedAt: "asc" } }),
      this.db.system.automation.findMany({ where: { userId: id }, orderBy: { updatedAt: "desc" }, take: 100, include: { account: { select: { username: true, connectionStatus: true, permissionStatus: true, reelsCapability: true } } } }),
      this.db.system.payment.findMany({ where: { userId: id }, orderBy: { providerCreatedAt: "desc" }, take: 10, include: { disputes: true } }),
      this.db.system.commentEvent.findMany({ where: { userId: id, ...outcomeWhere("not_sent") }, orderBy: { receivedAt: "desc" }, take: 10, include: { attempts: { orderBy: { attempt: "desc" }, take: 1 } } }),
      this.db.system.auditLog.findMany({ where: { subjectUserId: id }, orderBy: { occurredAt: "desc" }, take: 10 }),
      this.usage.forUser(id),
    ]);
    const media = automations.length ? await this.db.system.instagramMedia.findMany({ where: { OR: automations.map((a) => ({ accountId: a.accountId, igMediaId: a.igMediaId })) }, select: { accountId: true, igMediaId: true, available: true } }) : [];
    const avail = new Map(media.map((m) => [`${m.accountId}:${m.igMediaId}`, m.available]));
    const counts = automations.length
      ? await this.db.system.commentEvent.groupBy({ by: ["automationId", "state", "reason"], where: { automationId: { in: automations.map((a) => a.id) } }, _count: { _all: true } })
      : [];
    const logs = await this.logRows(failures, true);
    const detail = {
      customer: row,
      profile: { signupPlanIntent: profile.signupPlanIntent, termsAcceptedAt: iso(profile.termsAcceptedAt), deletionScheduledFor: null, suspendedAt: iso(profile.suspendedAt), suspensionReason: profile.suspensionReason },
      subscription: sub ? this.subscriptionDto({ ...sub, user }) : null,
      billing: bc ? { providerCustomer: ref(bc.providerCustomerId), billingEmail: bc.billingEmail, country: bc.country, paymentMethod: bc.paymentMethod } : null,
      instagramAccounts: accounts.map((a) => {
        const mine = automations.filter((x) => x.accountId === a.id);
        return {
          id: a.id, username: a.username, accountType: a.accountType, connectionStatus: a.connectionStatus, permissionStatus: a.permissionStatus,
          connectedAt: a.connectedAt.toISOString(), lastSyncedAt: iso(a.lastSyncedAt), tokenExpiresAt: iso(a.tokenExpiresAt), reelsCapability: a.reelsCapability,
          automations: { active: mine.filter((x) => x.status === "active").length, total: mine.length },
        };
      }),
      automations: automations.map((a) => {
        const available = avail.get(`${a.accountId}:${a.igMediaId}`) ?? true;
        const issues: string[] = [];
        if (a.account.connectionStatus === "disconnected") issues.push("account_disconnected");
        else if (a.account.connectionStatus === "needs_reconnect" || a.account.permissionStatus !== "granted") issues.push("permission_expired");
        if (!available) issues.push("media_unavailable");
        if (a.mediaType === "reel" && !a.account.reelsCapability) issues.push("media_unsupported");
        if (a.status === "active" && sub?.status !== "active") issues.push("subscription_inactive");
        const c = counts.filter((x) => x.automationId === a.id);
        return {
          id: a.id, name: a.name, status: a.status, accountId: a.accountId, accountUsername: a.account.username,
          media: { id: a.igMediaId, type: a.mediaType, available },
          trigger: a.triggerType === "keyword" ? { type: "keyword" as const, keywords: a.keywords } : { type: "any_comment" as const },
          updatedAt: a.updatedAt.toISOString(), issues,
          sent: c.filter((x) => x.state === "SENT").reduce((n, x) => n + x._count._all, 0),
          notSent: c.filter((x) => outcomeOf(x.state, x.reason) === "not_sent").reduce((n, x) => n + x._count._all, 0),
        };
      }),
      usage,
      payments: payments.map((p) => this.paymentDto({ ...p, user })),
      deliveryFailures: logs,
      recentAudit: audit.map((a) => this.auditDto(a)),
    };
    // Viewing customer data is itself audited (DPDP: who accessed whose personal data, and when).
    await this.audit.record({ actor: this.actor(admin), action: "customer.viewed", target: { type: "customer", id, label: profile.email }, subjectUserId: id, result: "success" });
    return detail;
  }

  // ───────────── Customer operations ─────────────

  private async claim(adminId: string, key: string): Promise<OperationResult | "claimed" | "in_progress"> {
    const n = await this.db.system.$executeRaw`insert into app.idempotency_keys (scope, actor_id, key, result) values ('admin_op', ${adminId}, ${key}, '{"pending":true}'::jsonb) on conflict do nothing`;
    if (n === 1) return "claimed";
    const row = await this.db.system.idempotencyKey.findUnique({ where: { scope_actorId_key: { scope: "admin_op", actorId: adminId, key } } });
    const r = row?.result as (OperationResult & { pending?: boolean }) | null;
    return !r || r.pending ? "in_progress" : r;
  }
  private async release(adminId: string, key: string) {
    await this.db.system.idempotencyKey.deleteMany({ where: { scope: "admin_op", actorId: adminId, key } });
  }
  private async complete(adminId: string, key: string, result: OperationResult) {
    await this.db.system.idempotencyKey.update({ where: { scope_actorId_key: { scope: "admin_op", actorId: adminId, key } }, data: { result: result as unknown as Prisma.InputJsonValue } });
  }

  async operate(admin: AuthUser, customerId: string, req: { operation: AdminOperation; reason: string; requestKey: string }): Promise<OperationResult> {
    const reason = req.reason.trim();
    if (reason.length < 10 || reason.length > 500) throw Errors.validation({ reason: "Explain why in 10–500 characters. It’s stored in the audit log." });
    const claimed = await this.claim(admin.id, req.requestKey);
    if (claimed === "in_progress") throw Errors.conflict("This operation is already being applied. Refresh in a moment.");
    if (claimed !== "claimed") return claimed;
    const op = req.operation;
    const profile = await this.db.system.profile.findUnique({ where: { id: customerId } });
    const target = { type: "customer" as const, id: customerId, label: profile?.email ?? null };
    try {
      if (!profile) throw Errors.notFound("That customer");
      const role = await this.db.system.roleAssignment.findUnique({ where: { userId: customerId } });
      if (role?.role === "admin") throw Errors.forbidden("Staff accounts can’t be changed from the customer console.");
      const { message, changes, metadata } = await this.apply(admin, profile, op, reason);
      const auditId = await this.audit.record({ actor: this.actor(admin), action: `customer.${op.type}`, target, subjectUserId: customerId, result: "success", reason, changes, metadata: { ...metadata, requestKey: req.requestKey } });
      const result: OperationResult = { operation: op.type, status: "completed", message, auditId, correlationId: currentCorrelationId() };
      await this.complete(admin.id, req.requestKey, result);
      return result;
    } catch (e) {
      await this.release(admin.id, req.requestKey);
      const code = e instanceof ApiError ? e.code : "internal";
      await this.audit.record({ actor: this.actor(admin), action: `customer.${op.type}`, target, subjectUserId: profile ? customerId : null, result: "failure", reason, metadata: { error: code } }).catch(() => undefined);
      throw e;
    }
  }

  private async apply(admin: AuthUser, p: { id: string; email: string; emailVerified: boolean; status: string; suspendedAt: Date | null }, op: AdminOperation, reason: string): Promise<{ message: string; changes: { field: string; before: string | null; after: string | null }[]; metadata: Record<string, string | number | boolean | null> }> {
    switch (op.type) {
      case "suspend": {
        if (op.confirmEmail.trim().toLowerCase() !== p.email.toLowerCase()) throw Errors.validation({ confirmEmail: "Type the customer’s email exactly to confirm." });
        if (p.status === "suspended") throw Errors.conflict("This customer is already suspended.");
        await this.db.system.profile.update({ where: { id: p.id }, data: { status: "suspended", suspendedAt: new Date(), suspensionReason: reason } });
        return { message: "Customer suspended. They can still sign in to read, export or delete their data; replies stop immediately.", changes: [{ field: "status", before: p.status, after: "suspended" }], metadata: {} };
      }
      case "reactivate": {
        if (p.status !== "suspended") throw Errors.conflict("Only suspended customers can be reactivated.");
        await this.db.system.profile.update({ where: { id: p.id }, data: { status: "active", suspendedAt: null, suspensionReason: null } });
        return { message: "Customer reactivated. Paused automations stay paused until the customer resumes them.", changes: [{ field: "status", before: "suspended", after: "active" }], metadata: {} };
      }
      case "resend_verification": {
        if (p.emailVerified) throw Errors.conflict("This customer’s email is already verified.");
        await this.supabase.resendVerification(p.email);
        return { message: "Verification email re-sent by Supabase Auth.", changes: [], metadata: {} };
      }
      case "sync_subscription": {
        const s = await this.subs.current(p.id);
        if (!s) throw Errors.conflict("This customer has no subscription to sync.");
        const remote = await this.dodo.getSubscription(s.providerSubscriptionId);
        await this.billing.applySubscription(remote, new Date());
        const after = await this.subs.current(p.id);
        return { message: `Subscription synced from Dodo: ${after?.status ?? s.status}.`, changes: s.status !== after?.status ? [{ field: "subscription.status", before: s.status, after: after?.status ?? null }] : [], metadata: { plan: after?.plan ?? s.plan } };
      }
      case "disconnect_instagram": {
        const acc = await this.db.system.instagramAccount.findFirst({ where: { id: op.accountId, userId: p.id } });
        if (!acc) throw Errors.notFound("That Instagram account");
        if (op.confirmUsername.trim().replace(/^@/, "").toLowerCase() !== acc.username.toLowerCase()) throw Errors.validation({ confirmUsername: "Type the account’s username exactly to confirm." });
        if (acc.connectionStatus === "disconnected") throw Errors.conflict("This account is already disconnected.");
        await this.ig.disconnect({ type: "admin", id: admin.id, email: admin.email }, p.id, acc.id, reason);
        return { message: `@${acc.username} disconnected. Its active automations were paused.`, changes: [{ field: "instagram_account.connection", before: acc.connectionStatus, after: "disconnected" }], metadata: { accountId: acc.id } };
      }
      case "pause_automation": {
        const a = await this.db.system.automation.findFirst({ where: { id: op.automationId, userId: p.id } });
        if (!a) throw Errors.notFound("That automation");
        if (a.status !== "active") throw Errors.conflict("Only active automations can be paused.");
        const n = await this.db.system.automation.updateMany({ where: { id: a.id, status: "active", version: a.version }, data: { status: "paused", pausedReason: "admin", version: { increment: 1 } } });
        if (n.count !== 1) throw Errors.versionConflict();
        return { message: `“${a.name}” paused. The customer can resume it.`, changes: [{ field: "automation.status", before: "active", after: "paused" }], metadata: { automationId: a.id } };
      }
      case "retry_replies": {
        // B-013: was a separate endpoint with no reason and no request key; now audited like every other operation.
        const r = await this.replies.retryEligible({ userId: p.id, automationId: op.automationId }, { type: "admin", id: admin.id, email: admin.email });
        const sent = r.results.filter((x) => x.state === "SENT").length;
        return { message: retrySummary(r), changes: [], metadata: { attempted: r.attempted, sent, automationId: op.automationId ?? null } };
      }
    }
  }

  // ───────────── Subscriptions & payments ─────────────

  async subscriptions(q: { q?: string; status?: Subscription["status"]; plan?: PlanId; interval?: Subscription["interval"]; cancelling?: "yes" | "no"; customerId?: string; sort?: string; page?: number; pageSize?: number }) {
    const { page: pg, pageSize } = page(q);
    const term = q.q?.trim();
    const where: Prisma.SubscriptionWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.plan ? { plan: q.plan } : {}),
      ...(q.interval ? { interval: q.interval } : {}),
      ...(q.cancelling ? { cancelAtPeriodEnd: q.cancelling === "yes" } : {}),
      ...(q.customerId ? { userId: q.customerId } : {}),
      ...(term ? { OR: [{ user: { email: { contains: term, mode: "insensitive" } } }, { user: { name: { contains: term, mode: "insensitive" } } }, { providerSubscriptionId: term }] } : {}),
    };
    const orderBy: Prisma.SubscriptionOrderByWithRelationInput[] = q.sort === "period_end_asc" ? [{ currentPeriodEnd: { sort: "asc", nulls: "last" } }, { id: "asc" }] : q.sort === "amount_desc" ? [{ amount: "desc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }];
    const [rows, total] = await Promise.all([
      this.db.system.subscription.findMany({ where, orderBy, skip: (pg - 1) * pageSize, take: pageSize, include: { user: { select: { id: true, name: true, email: true } } } }),
      this.db.system.subscription.count({ where }),
    ]);
    return { items: rows.map((s) => this.subscriptionDto(s)), page: pg, pageSize, total };
  }

  async payments(q: { q?: string; status?: Payment["status"]; dispute?: "any" | "open" | "none"; plan?: PlanId; customerId?: string; from?: string; to?: string; sort?: string; page?: number; pageSize?: number }) {
    const { page: pg, pageSize } = page(q);
    const term = q.q?.trim();
    const where: Prisma.PaymentWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.plan ? { plan: q.plan } : {}),
      ...(q.customerId ? { userId: q.customerId } : {}),
      ...(q.dispute === "any" ? { disputes: { some: {} } } : q.dispute === "open" ? { disputes: { some: { status: { in: [...OPEN_DISPUTE] } } } } : q.dispute === "none" ? { disputes: { none: {} } } : {}),
      ...(q.from || q.to ? { providerCreatedAt: { ...(q.from ? { gte: dayStart(q.from) } : {}), ...(q.to ? { lt: dayEnd(q.to) } : {}) } } : {}),
      ...(term ? { OR: [{ user: { email: { contains: term, mode: "insensitive" } } }, { providerPaymentId: term }] } : {}),
    };
    const orderBy: Prisma.PaymentOrderByWithRelationInput[] = q.sort === "date_asc" ? [{ providerCreatedAt: "asc" }, { id: "asc" }] : q.sort === "amount_desc" ? [{ amount: "desc" }, { id: "asc" }] : [{ providerCreatedAt: "desc" }, { id: "asc" }];
    const [rows, total] = await Promise.all([
      this.db.system.payment.findMany({ where, orderBy, skip: (pg - 1) * pageSize, take: pageSize, include: { user: { select: { id: true, name: true, email: true } }, disputes: true } }),
      this.db.system.payment.count({ where }),
    ]);
    return { items: rows.map((p) => this.paymentDto(p)), page: pg, pageSize, total };
  }

  // ───────────── Automation logs ─────────────

  private async logRows(events: (CommentEvent & { attempts: ReplyAttempt[] })[], _customerKnown = false) {
    const userIds = [...new Set(events.map((e) => e.userId).filter((x): x is string => !!x))];
    const accIds = [...new Set(events.map((e) => e.accountId).filter((x): x is string => !!x))];
    const autoIds = [...new Set(events.map((e) => e.automationId).filter((x): x is string => !!x))];
    const [users, accs, autos] = await Promise.all([
      userIds.length ? this.db.system.profile.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true } }) : [],
      accIds.length ? this.db.system.instagramAccount.findMany({ where: { id: { in: accIds } }, select: { id: true, username: true } }) : [],
      autoIds.length ? this.db.system.automation.findMany({ where: { id: { in: autoIds } }, select: { id: true, name: true } }) : [],
    ]);
    return events.map((e) => {
      const last = e.attempts[0];
      const auto = autos.find((a) => a.id === e.automationId) ?? null;
      return {
        id: e.id,
        occurredAt: e.receivedAt.toISOString(),
        customer: users.find((u) => u.id === e.userId) ?? DELETED,
        account: accs.find((a) => a.id === e.accountId) ?? { id: e.accountId ?? "", username: "unknown" },
        automation: auto,
        mediaId: e.igMediaId,
        commentId: e.commentId,
        stage: stageOf(e),
        trigger: { type: e.matchedKeyword ? ("keyword" as const) : ("any_comment" as const), matched: e.state !== "NOT_MATCHED" && !!e.automationId, matchedKeyword: e.matchedKeyword },
        outcome: outcomeOf(e.state, e.reason),
        reason: publicReason(e.state, e.reason),
        classification: last?.state === "SENT" ? ("ok" as const) : pubClass(last?.classification),
        correlationId: e.correlationId,
        summary: SUMMARY[e.state],
      };
    });
  }

  async automationLogs(q: { q?: string; outcome?: Outcome; classification?: PublicClassification; customerId?: string; accountId?: string; automationId?: string; from?: string; to?: string; page?: number; pageSize?: number }) {
    const { page: pg, pageSize } = page(q);
    const term = q.q?.trim();
    const and: Prisma.CommentEventWhereInput[] = [{ userId: { not: null } }];
    if (q.outcome) and.push(outcomeWhere(q.outcome));
    if (q.classification === "not_attempted") and.push({ attempts: { none: {} } });
    else if (q.classification === "platform_error") and.push({ attempts: { some: { classification: { in: ["platform_error", "timeout"] } } } });
    else if (q.classification === "ok") and.push({ attempts: { some: { state: "SENT" } } });
    else if (q.classification) and.push({ attempts: { some: { classification: q.classification } } });
    if (q.customerId) and.push({ userId: q.customerId });
    if (q.accountId) and.push({ accountId: q.accountId });
    if (q.automationId) and.push({ automationId: q.automationId });
    if (q.from) and.push({ receivedAt: { gte: dayStart(q.from) } });
    if (q.to) and.push({ receivedAt: { lt: dayEnd(q.to) } });
    if (term) {
      const isUuid = /^[0-9a-f-]{36}$/i.test(term);
      const emailUsers = await this.db.system.profile.findMany({ where: { email: { contains: term, mode: "insensitive" } }, select: { id: true }, take: 50 });
      and.push({ OR: [{ correlationId: term }, { commentId: term }, ...(isUuid ? [{ id: term }, { automationId: term }, { webhookEventId: term }] : []), ...(emailUsers.length ? [{ userId: { in: emailUsers.map((u) => u.id) } }] : [])] });
    }
    const where: Prisma.CommentEventWhereInput = { AND: and };
    const [rows, total] = await Promise.all([
      this.db.system.commentEvent.findMany({ where, orderBy: [{ receivedAt: "desc" }, { id: "asc" }], skip: (pg - 1) * pageSize, take: pageSize, include: { attempts: { orderBy: { attempt: "desc" }, take: 1 } } }),
      this.db.system.commentEvent.count({ where }),
    ]);
    return { items: await this.logRows(rows), page: pg, pageSize, total };
  }

  async automationLog(id: string) {
    const e = await this.db.system.commentEvent.findFirst({ where: { id, userId: { not: null } }, include: { attempts: { orderBy: { attempt: "asc" } } } });
    if (!e) throw Errors.notFound("That log entry");
    const [base] = await this.logRows([{ ...e, attempts: [...e.attempts].reverse() }]);
    const timeline: { at: string; stage: ReturnType<typeof stageOf>; note: string }[] = [{ at: e.receivedAt.toISOString(), stage: "webhook_received", note: "Signed webhook accepted" }];
    if (e.automationId) timeline.push({ at: e.receivedAt.toISOString(), stage: "matched", note: e.matchedKeyword ? `Matched keyword “${e.matchedKeyword}”` : "Matched any-comment trigger" });
    for (const a of e.attempts) {
      timeline.push(...attemptTimeline(a));
    }
    if (!e.attempts.length && (e.state === "NOT_MATCHED" || e.state === "IGNORED" || e.state === "INELIGIBLE")) timeline.push({ at: e.updatedAt.toISOString(), stage: "skipped", note: SUMMARY[e.state] });
    const last = e.attempts[e.attempts.length - 1];
    return {
      ...base,
      timeline,
      technical: {
        webhookEventId: e.webhookEventId,
        commenterRef: e.commenterIgId ? `…${e.commenterIgId.slice(-4)}` : null,
        metaRequest: last ? { endpoint: `/${this.config.meta?.graphVersion ?? "v27.0"}/{ig-user-id}/messages`, method: "POST" } : null,
        metaResponse: last ? { httpStatus: last.httpStatus, errorCode: last.errorCode, errorSubcode: last.errorSubcode, errorType: last.errorType, fbtraceId: last.fbtraceId, message: last.errorMessage ? last.errorMessage.slice(0, 300) : null } : null,
        attempt: last?.attempt ?? 0,
        durationMs: last?.durationMs ?? null,
        replyTemplateBytes: last?.replyBytes ?? null,
      },
    };
  }

  // ───────────── Integrations ─────────────

  private async computed(key: IntegrationKey): Promise<Omit<IntegrationCheck, "canRecheck">> {
    const none = { kind: "none" as const, checkedAt: null, recordedBy: null, reference: null };
    const m = this.config.meta;
    const d = this.config.dodo;
    switch (key) {
      case "meta_app":
        return m ? { key, status: "unverified", summary: "Meta app credentials are configured. App Live mode is confirmed by a recorded approval.", evidence: none, details: [{ label: "App ID", value: `ending ${m.appId.slice(-4)}` }, { label: "Login setup", value: m.loginMode === "unified" ? "Unified Login" : "Instagram Login" }, { label: "Graph API", value: `${this.config.providers.metaGraph.replace(/^https?:\/\//, "")} ${m.graphVersion}` }] } : { key, status: "not_configured", summary: "META_APP_ID / META_APP_SECRET are not set.", evidence: none, details: [] };
      case "meta_oauth": {
        if (!m) return { key, status: "not_configured", summary: "Instagram connection (Meta login) is not configured.", evidence: none, details: [] };
        const setup = m.loginMode === "unified" ? "Unified Login" : "Instagram Login";
        const oauthDetails = [{ label: "Login setup", value: setup }, ...(m.configId ? [{ label: "Configuration ID", value: m.configId }] : []), { label: "Redirect URI", value: m.redirectUri }];
        const last = await this.db.system.instagramAccount.findFirst({ where: { connectionStatus: "connected" }, orderBy: { connectedAt: "desc" }, select: { connectedAt: true } });
        return last ? { key, status: "operational", summary: `An Instagram account was connected through ${setup}.`, evidence: { kind: "health_check", checkedAt: last.connectedAt.toISOString(), recordedBy: "system", reference: null }, details: oauthDetails } : { key, status: "unverified", summary: "Configured, but no account has connected yet.", evidence: none, details: oauthDetails };
      }
      case "meta_webhook": {
        if (!m) return { key, status: "not_configured", summary: "Webhook verify token / app secret are not set.", evidence: none, details: [] };
        const last = await this.db.system.metaWebhookEvent.findFirst({ orderBy: { receivedAt: "desc" }, select: { receivedAt: true } });
        const subscribed = await this.db.system.instagramAccount.count({ where: { webhookSubscribed: true } });
        const details = [{ label: "Subscribed fields", value: "comments" }, { label: "Accounts subscribed", value: String(subscribed) }];
        if (!last) return { key, status: "unverified", summary: "No signed webhook has been received yet.", evidence: none, details };
        const fresh = Date.now() - last.receivedAt.getTime() < 7 * 86_400_000;
        return { key, status: fresh ? "operational" : "needs_attention", summary: fresh ? "Signed webhooks are arriving." : "No signed webhook in the last 7 days.", evidence: { kind: "health_check", checkedAt: last.receivedAt.toISOString(), recordedBy: "system", reference: null }, details };
      }
      case "meta_permissions":
        return { key, status: "pending_approval", summary: `Advanced Access for ${requiredScopes(m?.loginMode ?? "unified").join(", ")} must be approved by Meta, and the app must be Live.`, evidence: none, details: [] };
      case "posts_capability":
        return { key, status: "pending_approval", summary: "Private replies on Posts have not been proved against a live account yet.", evidence: none, details: [] };
      case "reels_proof":
        return { key, status: "blocked", summary: "Reels stay disabled until a recorded end-to-end proof exists.", evidence: none, details: [] };
      case "dodo_config": {
        if (!d) return { key, status: "not_configured", summary: "Dodo API key / webhook secret / products are not set.", evidence: none, details: [] };
        const last = await this.db.system.dodoWebhookEvent.findFirst({ orderBy: { receivedAt: "desc" }, select: { receivedAt: true } });
        const details = [{ label: "Environment", value: d.environment }, { label: "Products", value: `${Object.values(d.products).filter(Boolean).length} of 6 configured` }];
        return last ? { key, status: "operational", summary: "Signed Dodo webhooks have been verified.", evidence: { kind: "health_check", checkedAt: last.receivedAt.toISOString(), recordedBy: "system", reference: null }, details } : { key, status: "unverified", summary: "Configured; no signed webhook received yet.", evidence: none, details };
      }
      case "dodo_merchant_review":
        return { key, status: "pending_approval", summary: "Dodo merchant review must be approved before live payments.", evidence: none, details: [] };
      case "resend": {
        if (!this.config.resend) return { key, status: "not_configured", summary: "RESEND_API_KEY / EMAIL_FROM are not set. Emails are skipped and logged.", evidence: none, details: [] };
        const last = await this.db.system.emailLog.findFirst({ where: { status: { in: ["sent", "failed"] } }, orderBy: { createdAt: "desc" }, select: { status: true, createdAt: true } });
        const details = [{ label: "From", value: this.config.resend.from }];
        if (!last) return { key, status: "unverified", summary: "Configured; no email sent yet.", evidence: none, details };
        return { key, status: last.status === "sent" ? "operational" : "needs_attention", summary: last.status === "sent" ? "The last email was accepted by Resend." : "The last email failed.", evidence: { kind: "health_check", checkedAt: last.createdAt.toISOString(), recordedBy: "system", reference: null }, details };
      }
      case "supabase_auth":
        return { key, status: "unverified", summary: "Run a check to fetch the JWKS.", evidence: none, details: [{ label: "Issuer", value: this.config.supabase.issuer }] };
      case "database":
        return { key, status: "unverified", summary: "Run a check for a database round trip.", evidence: none, details: [] };
      case "storage":
        return this.config.supabase.secretKey ? { key, status: "unverified", summary: "Run a check to reach the private buckets.", evidence: none, details: [{ label: "Buckets", value: `${this.supabase.bucket("exports")}, ${this.supabase.bucket("evidence")}` }] } : { key, status: "not_configured", summary: "SUPABASE_SECRET_KEY is not set.", evidence: none, details: [] };
    }
  }

  /** Recorded approvals and stored health checks override computed state; "operational" needs real evidence. */
  private async report(): Promise<IntegrationCheck[]> {
    const records = new Map((await this.db.system.integrationRecord.findMany()).map((r) => [r.key, r]));
    return Promise.all(
      INTEGRATION_KEYS.map(async (key) => {
        const c = await this.computed(key);
        const r = records.get(key);
        let out: Omit<IntegrationCheck, "canRecheck"> = c;
        const live = c.evidence.kind === "health_check" && c.evidence.checkedAt;
        if (r && (!live || new Date(c.evidence.checkedAt!).getTime() < r.recordedAt.getTime())) {
          const evidence = (["recorded_approval", "manual_record", "health_check"].includes(r.evidence) ? r.evidence : "manual_record") as EvidenceKind;
          let status = r.status as IntegrationStatus;
          if (status === "operational" && evidence === "manual_record") status = "unverified";
          if (status === "operational" && key === "reels_proof" && evidence !== "recorded_approval") status = "blocked";
          out = { key, status, summary: r.summary, evidence: { kind: evidence, checkedAt: r.recordedAt.toISOString(), recordedBy: r.recordedBy, reference: r.reference }, details: c.details };
        }
        if ((c.status === "not_configured") && out.status !== "not_configured" && !APPROVAL_KEYS.includes(key)) out = c;
        return { ...out, canRecheck: RECHECKABLE.includes(key) };
      }),
    );
  }

  async integrations() {
    return { checkedAt: new Date().toISOString(), checks: await this.report() };
  }

  async checkIntegration(admin: AuthUser, key: IntegrationKey, requestKey: string) {
    if (!RECHECKABLE.includes(key)) throw Errors.conflict("This item depends on an external approval and can’t be checked automatically.");
    const prior = await this.db.system.idempotencyKey.findUnique({ where: { scope_actorId_key: { scope: "integration_check", actorId: admin.id, key: requestKey } } });
    if (prior) return (await this.report()).find((c) => c.key === key)!;
    let status: IntegrationStatus = "error";
    let summary = "";
    const t0 = Date.now();
    try {
      if (key === "database") {
        const ms = await this.db.ping();
        status = "operational";
        summary = `Database round trip in ${ms} ms.`;
      } else if (key === "supabase_auth") {
        const res = await fetchWithTimeout(this.http, this.config.supabase.jwksUrl, { method: "GET" }, 5000);
        const j = res.ok ? ((await res.json()) as { keys?: unknown[] }) : null;
        status = j?.keys?.length ? "operational" : "error";
        summary = j?.keys?.length ? `JWKS reachable (${j.keys.length} key${j.keys.length === 1 ? "" : "s"}).` : `JWKS request failed (HTTP ${res.status}).`;
      } else if (key === "storage") {
        if (!this.config.supabase.secretKey) {
          status = "not_configured";
          summary = "SUPABASE_SECRET_KEY is not set.";
        } else {
          const [a, b] = await Promise.all([this.supabase.bucketReachable("exports"), this.supabase.bucketReachable("evidence")]);
          status = a.ok && b.ok ? "operational" : "error";
          summary = a.ok && b.ok ? "Both private buckets are reachable." : `Bucket check failed (exports ${a.status}, evidence ${b.status}).`;
        }
      } else {
        const c = await this.computed(key);
        status = c.status;
        summary = c.summary;
      }
    } catch {
      status = "error";
      summary = `The check didn’t complete (${Date.now() - t0} ms).`;
    }
    await this.db.tx(async (tx) => {
      await tx.integrationRecord.upsert({ where: { key }, create: { key, status, evidence: "health_check", summary, recordedBy: admin.email }, update: { status, evidence: "health_check", summary, recordedBy: admin.email, recordedAt: new Date(), reference: null } });
      await tx.$executeRaw`insert into app.idempotency_keys (scope, actor_id, key, result) values ('integration_check', ${admin.id}, ${requestKey}, ${JSON.stringify({ key })}::jsonb) on conflict do nothing`;
    });
    await this.audit.record({ actor: this.actor(admin), action: "integration.checked", target: { type: "integration", id: key, label: key }, result: status === "operational" ? "success" : "failure", metadata: { status } });
    return (await this.report()).find((c) => c.key === key)!;
  }

  // ───────────── Overview ─────────────

  async overview() {
    const now = Date.now();
    const istNow = new Date(now + 5.5 * 3600_000);
    const since = new Date(Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), 1) - 5.5 * 3600_000);
    const notAdmin: Prisma.ProfileWhereInput = { OR: [{ role: { is: null } }, { role: { isNot: { role: "admin" } } }] };
    const s = this.db.system;
    const [total, verified, suspended, newLast7Days, active, onHold, cancelling, failed30, disputes, connected, needsReconnect, autos, confirmed, recent, payEvents, failures24, failRows, integrations] = await Promise.all([
      s.profile.count({ where: notAdmin }),
      s.profile.count({ where: { ...notAdmin, emailVerified: true } }),
      s.profile.count({ where: { ...notAdmin, status: "suspended" } }),
      s.profile.count({ where: { ...notAdmin, createdAt: { gte: new Date(now - 7 * 86_400_000) } } }),
      s.subscription.count({ where: { status: "active" } }),
      s.subscription.count({ where: { status: "on_hold" } }),
      s.subscription.count({ where: { status: "active", cancelAtPeriodEnd: true } }),
      s.payment.count({ where: { status: "failed", providerCreatedAt: { gte: new Date(now - 30 * 86_400_000) } } }),
      s.dispute.count({ where: { status: { in: [...OPEN_DISPUTE] } } }),
      s.instagramAccount.count({ where: { connectionStatus: "connected" } }),
      s.instagramAccount.count({ where: { connectionStatus: "needs_reconnect" } }),
      s.automation.count({ where: { status: "active" } }),
      s.replyAttempt.count({ where: { state: "SENT", finishedAt: { gte: since } } }),
      s.profile.findMany({ where: notAdmin, orderBy: { createdAt: "desc" }, take: 5, select: { id: true } }),
      s.payment.findMany({ orderBy: { providerUpdatedAt: "desc" }, take: 5, include: { user: { select: { id: true, name: true, email: true } }, disputes: true } }),
      s.commentEvent.count({ where: { state: { in: ["FAILED", "AMBIGUOUS"] }, receivedAt: { gte: new Date(now - 86_400_000) } } }),
      s.commentEvent.findMany({ where: { state: { in: ["FAILED", "AMBIGUOUS"] }, userId: { not: null } }, orderBy: { receivedAt: "desc" }, take: 5, include: { attempts: { orderBy: { attempt: "desc" }, take: 1 } } }),
      this.report(),
    ]);
    return {
      generatedAt: new Date(now).toISOString(),
      customers: { total, verified, suspended, newLast7Days },
      subscriptions: { active, onHold, cancelling },
      paymentProblems: { failedLast30Days: failed30, onHold, openDisputes: disputes },
      instagram: { connected, needsReconnect },
      automations: { active: autos },
      replies: { confirmed, since: since.toISOString() },
      recentSignups: await this.customerRows(recent.map((r) => r.id)),
      recentPaymentEvents: payEvents.map((p) => this.paymentDto(p)),
      automationFailures: { last24h: failures24, recent: await this.logRows(failRows) },
      integrations,
    };
  }

  // ───────────── Audit ─────────────

  async auditLogs(q: { q?: string; action?: string; result?: AuditLog["result"]; targetType?: string; from?: string; to?: string; page?: number; pageSize?: number }) {
    const { page: pg, pageSize } = page(q);
    const term = q.q?.trim();
    const where: Prisma.AuditLogWhereInput = {
      ...(q.action ? { action: q.action } : {}),
      ...(q.result ? { result: q.result } : {}),
      ...(q.targetType ? { targetType: q.targetType } : {}),
      ...(q.from || q.to ? { occurredAt: { ...(q.from ? { gte: dayStart(q.from) } : {}), ...(q.to ? { lt: dayEnd(q.to) } : {}) } } : {}),
      ...(term ? { OR: [{ correlationId: term }, { targetId: term }, { actorEmail: { equals: term, mode: "insensitive" } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      this.db.system.auditLog.findMany({ where, orderBy: [{ occurredAt: "desc" }, { id: "asc" }], skip: (pg - 1) * pageSize, take: pageSize }),
      this.db.system.auditLog.count({ where }),
    ]);
    return { items: rows.map((a) => this.auditDto(a)), page: pg, pageSize, total };
  }

  async auditLog(id: string) {
    const a = await this.db.system.auditLog.findUnique({ where: { id } });
    if (!a) throw Errors.notFound("That audit entry");
    return this.auditDto(a);
  }

  // ───────────── Reply operations (admin) ─────────────

  async ownerOfEvent(id: string) {
    const e = await this.db.system.commentEvent.findUnique({ where: { id }, select: { userId: true } });
    if (!e?.userId) throw Errors.notFound("That log entry");
    return e.userId;
  }
}
