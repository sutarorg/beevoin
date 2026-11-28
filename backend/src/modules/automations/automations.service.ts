import { Injectable } from "@nestjs/common";
import { AuditService } from "../../common/audit.js";
import type { AuthUser } from "../../common/auth.js";
import { Db, isUniqueViolation, overlapConflictId, type Tx } from "../../common/db.js";
import { ApiError, Errors } from "../../common/errors.js";
import { Prisma, type Automation as AutomationRow, type AutomationStatus, type CommentEvent, type DeliveryReason, type ReplyState } from "../../generated/prisma/client.js";
import { AutomationValidationService, type AutomationFields, type ValidationResult } from "../automation-validation/validation.service.js";
import { isEntitled, SubscriptionsService } from "../subscriptions/subscriptions.service.js";
import { UsageService } from "../usage/usage.service.js";

export type DeliveryOutcome = "sent" | "skipped" | "not_sent";
type PublicReason =
  | "keyword_not_matched" | "own_comment" | "already_replied" | "reply_window_expired" | "reply_allowance_reached" | "automation_paused"
  | "permission_missing" | "recipient_unavailable" | "instagram_error" | "rate_limited" | "subscription_inactive"
  | "reels_not_supported" | "account_over_allowance" | "outcome_unknown" | "marked_not_delivered";

/** Terminal pipeline states shown in history. In-flight states (RECEIVED/RESERVED/SENDING) are not shown. */
export const HISTORY_STATES: ReplyState[] = ["SENT", "FAILED", "AMBIGUOUS", "NOT_MATCHED", "INELIGIBLE", "IGNORED"];

export function outcomeOf(state: ReplyState, reason: DeliveryReason | null): DeliveryOutcome {
  if (state === "SENT") return "sent";
  if (state === "NOT_MATCHED" || state === "IGNORED") return "skipped";
  if (state === "INELIGIBLE" && (reason === "already_replied" || reason === "automation_paused" || reason === "own_comment")) return "skipped";
  return "not_sent";
}

export function publicReason(state: ReplyState, reason: DeliveryReason | null): PublicReason | null {
  if (state === "SENT") return null;
  if (state === "AMBIGUOUS") return "outcome_unknown";
  if (state === "NOT_MATCHED") return "keyword_not_matched";
  switch (reason) {
    case null:
      return state === "FAILED" ? "instagram_error" : null;
    case "no_automation":
    case "unsupported_event":
      return null;
    default:
      return reason;
  }
}

export const toDeliveryEvent = (e: Pick<CommentEvent, "id" | "automationId" | "commenterUsername" | "textExcerpt" | "state" | "reason" | "receivedAt">, automationName: string, accountUsername: string) => ({
  id: e.id,
  automationId: e.automationId ?? "",
  automationName,
  accountUsername,
  commenterUsername: e.commenterUsername,
  commentExcerpt: e.textExcerpt,
  outcome: outcomeOf(e.state, e.reason),
  reason: publicReason(e.state, e.reason),
  occurredAt: e.receivedAt.toISOString(),
});

type AutomationWithAccount = AutomationRow & { account: { id: string; username: string; connectionStatus: "connected" | "needs_reconnect" | "disconnected"; permissionStatus: "granted" | "missing" | "expired"; reelsCapability: boolean } };

export interface IssueContext {
  entitled: boolean;
  activeLimit: number | null;
  activeCount: number;
  allowanceReached: boolean;
  mediaAvailable: Map<string, boolean>;
}

@Injectable()
export class AutomationsService {
  constructor(
    private readonly db: Db,
    private readonly validation: AutomationValidationService,
    private readonly subs: SubscriptionsService,
    private readonly usage: UsageService,
    private readonly audit: AuditService,
  ) {}

  // ───────────── Read models ─────────────

  async issueContext(userId: string, rows: AutomationRow[]): Promise<IssueContext> {
    const { sub, entitlements } = await this.subs.entitlements(userId);
    const usage = isEntitled(sub) ? await this.usage.forUser(userId) : null;
    const media = rows.length
      ? await this.db.system.instagramMedia.findMany({ where: { OR: rows.map((r) => ({ accountId: r.accountId, igMediaId: r.igMediaId })) }, select: { accountId: true, igMediaId: true, available: true } })
      : [];
    return {
      entitled: entitlements !== null,
      activeLimit: entitlements?.activeAutomations ?? null,
      activeCount: await this.db.system.automation.count({ where: { userId, status: "active" } }),
      allowanceReached: usage ? usage.successfulReplies.used >= usage.successfulReplies.limit : false,
      mediaAvailable: new Map(media.map((m) => [`${m.accountId}:${m.igMediaId}`, m.available])),
    };
  }

  toDto(a: AutomationWithAccount, ctx: IssueContext, summary: { sent: number; skipped: number; notSent: number; lastEventAt: string | null } | null) {
    const now = a.updatedAt.toISOString();
    const issues: { code: string; detectedAt: string }[] = [];
    const available = ctx.mediaAvailable.get(`${a.accountId}:${a.igMediaId}`) ?? true;
    if (a.account.connectionStatus === "disconnected") issues.push({ code: "account_disconnected", detectedAt: now });
    else if (a.account.connectionStatus === "needs_reconnect" || a.account.permissionStatus !== "granted") issues.push({ code: "permission_expired", detectedAt: now });
    if (!available) issues.push({ code: "media_unavailable", detectedAt: now });
    if (a.mediaType === "reel" && !a.account.reelsCapability) issues.push({ code: "media_unsupported", detectedAt: now });
    if (a.status === "active") {
      if (!ctx.entitled) issues.push({ code: "subscription_inactive", detectedAt: now });
      else if (ctx.activeLimit !== null && ctx.activeCount > ctx.activeLimit) issues.push({ code: "automation_limit_reached", detectedAt: now });
      if (ctx.allowanceReached) issues.push({ code: "reply_allowance_reached", detectedAt: now });
    }
    return {
      id: a.id,
      name: a.name,
      status: a.status,
      account: { id: a.account.id, username: a.account.username, connectionStatus: a.account.connectionStatus },
      media: { id: a.igMediaId, type: a.mediaType, caption: a.mediaCaption, thumbnailUrl: a.mediaThumbnail, permalink: a.mediaPermalink, postedAt: a.mediaPostedAt?.toISOString() ?? null, available, eligible: available && !(a.mediaType === "reel" && !a.account.reelsCapability) },
      trigger: a.triggerType === "keyword" ? { type: "keyword" as const, keywords: a.keywords } : { type: "any_comment" as const },
      reply: { text: a.replyText, links: a.replyLinks },
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
      publishedAt: a.publishedAt?.toISOString() ?? null,
      version: a.version,
      deliverySummary: summary,
      issues,
    };
  }

  async summaries(ids: string[]): Promise<Map<string, { sent: number; skipped: number; notSent: number; lastEventAt: string | null }>> {
    const out = new Map<string, { sent: number; skipped: number; notSent: number; lastEventAt: string | null }>();
    if (!ids.length) return out;
    const rows = await this.db.system.commentEvent.groupBy({ by: ["automationId", "state", "reason"], where: { automationId: { in: ids }, state: { in: HISTORY_STATES } }, _count: { _all: true }, _max: { receivedAt: true } });
    for (const r of rows) {
      if (!r.automationId) continue;
      const s = out.get(r.automationId) ?? { sent: 0, skipped: 0, notSent: 0, lastEventAt: null };
      const o = outcomeOf(r.state, r.reason);
      if (o === "sent") s.sent += r._count._all;
      else if (o === "skipped") s.skipped += r._count._all;
      else s.notSent += r._count._all;
      const last = r._max.receivedAt?.toISOString() ?? null;
      if (last && (!s.lastEventAt || last > s.lastEventAt)) s.lastEventAt = last;
      out.set(r.automationId, s);
    }
    return out;
  }

  async list(userId: string, q: { q?: string; status?: AutomationStatus; sort?: "updated_desc" | "created_desc" | "name_asc"; page?: number; pageSize?: number }) {
    const page = Math.max(1, q.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, q.pageSize ?? 20));
    const where: Prisma.AutomationWhereInput = { userId, ...(q.status ? { status: q.status } : {}), ...(q.q ? { name: { contains: q.q.slice(0, 80), mode: "insensitive" } } : {}) };
    const orderBy: Prisma.AutomationOrderByWithRelationInput = q.sort === "created_desc" ? { createdAt: "desc" } : q.sort === "name_asc" ? { name: "asc" } : { updatedAt: "desc" };
    const [rows, total] = await this.db.asUser(userId, (tx) =>
      Promise.all([tx.automation.findMany({ where, orderBy: [orderBy, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize, include: { account: { select: accountSel } } }), tx.automation.count({ where })]),
    );
    const ctx = await this.issueContext(userId, rows);
    const sums = await this.summaries(rows.map((r) => r.id));
    return { items: rows.map((r) => this.toDto(r, ctx, sums.get(r.id) ?? { sent: 0, skipped: 0, notSent: 0, lastEventAt: null })), page, pageSize, total };
  }

  private async load(userId: string, id: string, tx?: Tx): Promise<AutomationWithAccount> {
    const run = (t: Tx) => t.automation.findFirst({ where: { id, userId }, include: { account: { select: accountSel } } });
    const row = tx ? await run(tx) : await this.db.asUser(userId, run);
    if (!row) throw Errors.notFound("That automation");
    return row;
  }

  async get(userId: string, id: string) {
    const row = await this.load(userId, id);
    const ctx = await this.issueContext(userId, [row]);
    const sums = await this.summaries([row.id]);
    return this.toDto(row, ctx, sums.get(row.id) ?? { sent: 0, skipped: 0, notSent: 0, lastEventAt: null });
  }

  // ───────────── Validation endpoint ─────────────

  async validateRequest(userId: string, intent: "draft" | "publish", automationId: string | null, input: AutomationFields | null): Promise<ValidationResult> {
    let fields = input;
    let current: AutomationRow | null = null;
    if (automationId) current = await this.load(userId, automationId);
    if (!fields) {
      if (!current) throw Errors.validation({ input: "Provide the automation to validate." });
      fields = fieldsOf(current);
    }
    const { result } = await this.validation.validate(userId, intent, fields, { excludeAutomationId: automationId, currentStatus: current?.status ?? null });
    return result;
  }

  // ───────────── Create / update (idempotent per requestKey) ─────────────

  async findRequest(userId: string, requestKey: string) {
    const r = await this.db.asUser(userId, (tx) => tx.automationRequest.findUnique({ where: { userId_requestKey: { userId, requestKey } } }));
    if (!r) throw Errors.notFound("That request");
    return { automation: await this.get(userId, r.automationId), outcome: r.outcome as "published" | "updated" | "draft_saved", replayed: true };
  }

  private async replay(userId: string, requestKey: string) {
    const r = await this.db.system.automationRequest.findUnique({ where: { userId_requestKey: { userId, requestKey } } });
    return r ? { automation: await this.get(userId, r.automationId).catch(() => null), outcome: r.outcome as "published" | "updated" | "draft_saved", replayed: true } : null;
  }

  private invalid(result: ValidationResult): ApiError {
    if (result.conflicts.length) return new ApiError(409, "automation_conflict", "Another active automation on this post would reply to the same comments.", undefined, { validation: result });
    return new ApiError(422, "automation_invalid", "This automation can’t be saved yet. Fix the highlighted issues.", undefined, { validation: result });
  }

  /** Re-checks limits inside the write transaction (serialised per customer) so concurrent publishes can't exceed the plan. */
  private async lockAndCheckActiveLimit(tx: Tx, userId: string, excludeId: string | null) {
    await tx.$executeRaw`select pg_advisory_xact_lock(hashtextextended(${"automations:" + userId}, 0))`;
    const { entitlements } = await this.subs.entitlements(userId, tx);
    if (!entitlements) throw new ApiError(402, "plan_required", "Publishing needs an active plan. You can still save a draft.");
    const active = await tx.automation.count({ where: { userId, status: "active", ...(excludeId ? { id: { not: excludeId } } : {}) } });
    if (active >= entitlements.activeAutomations) throw new ApiError(403, "entitlement_exceeded", "All active automation slots on your plan are in use. Pause another automation or change plan.");
  }

  private async conflictError(e: unknown, userId: string, result: ValidationResult): Promise<never> {
    const id = overlapConflictId(e);
    if (id === null) throw e;
    const other = id ? await this.db.system.automation.findFirst({ where: { id, userId }, select: { id: true, name: true, status: true } }) : null;
    const conflicts = other ? [{ automationId: other.id, automationName: other.name, status: other.status, reason: "keyword_overlap" as const, overlappingKeywords: [] }] : [];
    throw new ApiError(409, "automation_conflict", "Another active automation on this post would reply to the same comments.", undefined, { validation: { ...result, valid: false, conflicts } });
  }

  async create(user: AuthUser, input: AutomationFields & { publish: boolean; requestKey: string }) {
    const previous = await this.replay(user.id, input.requestKey);
    if (previous?.automation) return previous;
    const intent = input.publish ? "publish" : "draft";
    const { result, normalised: n } = await this.validation.validate(user.id, intent, input);
    if (!result.valid) throw this.invalid(result);
    const media = n.media ?? { type: "image" as const, caption: null, thumbnailUrl: null, permalink: null, postedAt: null };
    const outcome = input.publish ? "published" : "draft_saved";
    let id: string;
    try {
      id = await this.db.asUser(user.id, async (tx) => {
        if (input.publish) await this.lockAndCheckActiveLimit(tx, user.id, null);
        const row = await tx.automation.create({
          data: {
            userId: user.id, accountId: n.accountId, igMediaId: n.mediaId, mediaType: media.type, mediaCaption: media.caption?.slice(0, 500) ?? null, mediaThumbnail: media.thumbnailUrl, mediaPermalink: media.permalink, mediaPostedAt: media.postedAt,
            name: n.name, status: input.publish ? "active" : "draft", triggerType: n.triggerType, keywords: n.keywords, replyText: n.replyText, replyLinks: n.replyLinks, publishedAt: input.publish ? new Date() : null,
          },
        });
        await tx.automationRequest.create({ data: { userId: user.id, requestKey: input.requestKey, automationId: row.id, outcome } });
        return row.id;
      });
    } catch (e) {
      if (isUniqueViolation(e)) {
        const again = await this.replay(user.id, input.requestKey);
        if (again?.automation) return again;
      }
      return this.conflictError(e, user.id, result);
    }
    await this.audit.record({ actor: { type: "customer", id: user.id, email: user.email }, action: input.publish ? "automation.published" : "automation.draft_saved", target: { type: "automation", id, label: n.name }, subjectUserId: user.id, result: "success" });
    return { automation: await this.get(user.id, id), outcome, replayed: false };
  }

  async update(user: AuthUser, id: string, input: AutomationFields & { publish: boolean; requestKey: string; version: number }) {
    const previous = await this.replay(user.id, input.requestKey);
    if (previous?.automation) return previous;
    const current = await this.load(user.id, id);
    if (current.version !== input.version) throw Errors.versionConflict();
    // Active stays active (full validation). Draft/paused + publish → active. Otherwise keep status (draft rules).
    const targetStatus: AutomationStatus = current.status === "active" || input.publish ? "active" : current.status;
    const intent = targetStatus === "active" ? "publish" : "draft";
    const { result, normalised: n } = await this.validation.validate(user.id, intent, input, { excludeAutomationId: id, currentStatus: current.status });
    if (!result.valid) throw this.invalid(result);
    const outcome = current.status !== "active" && targetStatus === "active" ? "published" : targetStatus === "active" || current.status === "paused" ? "updated" : "draft_saved";
    const media = n.media;
    try {
      await this.db.asUser(user.id, async (tx) => {
        if (targetStatus === "active") await this.lockAndCheckActiveLimit(tx, user.id, id);
        const res = await tx.automation.updateMany({
          where: { id, userId: user.id, version: input.version },
          data: {
            accountId: n.accountId, igMediaId: n.mediaId, name: n.name, status: targetStatus, triggerType: n.triggerType, keywords: n.keywords, replyText: n.replyText, replyLinks: n.replyLinks,
            ...(media ? { mediaType: media.type, mediaCaption: media.caption?.slice(0, 500) ?? null, mediaThumbnail: media.thumbnailUrl, mediaPermalink: media.permalink, mediaPostedAt: media.postedAt } : {}),
            publishedAt: targetStatus === "active" && current.status !== "active" ? new Date() : current.publishedAt,
            pausedReason: targetStatus === "active" ? null : current.pausedReason,
            version: { increment: 1 },
          },
        });
        if (res.count !== 1) throw Errors.versionConflict();
        await tx.automationRequest.create({ data: { userId: user.id, requestKey: input.requestKey, automationId: id, outcome } });
      });
    } catch (e) {
      if (e instanceof ApiError) throw e;
      if (isUniqueViolation(e)) {
        const again = await this.replay(user.id, input.requestKey);
        if (again?.automation) return again;
      }
      return this.conflictError(e, user.id, result);
    }
    await this.audit.record({ actor: { type: "customer", id: user.id, email: user.email }, action: `automation.${outcome}`, target: { type: "automation", id, label: n.name }, subjectUserId: user.id, result: "success", changes: current.status !== targetStatus ? [{ field: "status", before: current.status, after: targetStatus }] : [] });
    return { automation: await this.get(user.id, id), outcome, replayed: false };
  }

  /** Pause (auth + version) or resume (full validation). */
  async setStatus(user: AuthUser, id: string, status: "active" | "paused", version: number) {
    const current = await this.load(user.id, id);
    if (current.version !== version) throw Errors.versionConflict();
    if (status === current.status) return this.get(user.id, id);
    if (status === "paused") {
      if (current.status !== "active") throw Errors.conflict("Only active automations can be paused.");
      const n = await this.db.asUser(user.id, (tx) => tx.automation.updateMany({ where: { id, userId: user.id, version }, data: { status: "paused", pausedReason: "customer", version: { increment: 1 } } }));
      if (n.count !== 1) throw Errors.versionConflict();
    } else {
      if (current.status === "draft") throw Errors.conflict("Publish the draft from the editor instead.");
      const { result } = await this.validation.validate(user.id, "publish", fieldsOf(current), { excludeAutomationId: id, currentStatus: current.status });
      if (!result.valid) throw this.invalid(result);
      try {
        await this.db.asUser(user.id, async (tx) => {
          await this.lockAndCheckActiveLimit(tx, user.id, id);
          const n = await tx.automation.updateMany({ where: { id, userId: user.id, version }, data: { status: "active", pausedReason: null, version: { increment: 1 } } });
          if (n.count !== 1) throw Errors.versionConflict();
        });
      } catch (e) {
        if (e instanceof ApiError) throw e;
        return this.conflictError(e, user.id, result);
      }
    }
    await this.audit.record({ actor: { type: "customer", id: user.id, email: user.email }, action: status === "paused" ? "automation.paused" : "automation.resumed", target: { type: "automation", id, label: current.name }, subjectUserId: user.id, result: "success", changes: [{ field: "status", before: current.status, after: status }] });
    return this.get(user.id, id);
  }

  async remove(user: AuthUser, id: string) {
    const current = await this.load(user.id, id);
    await this.db.asUser(user.id, (tx) => tx.automation.deleteMany({ where: { id, userId: user.id } }));
    await this.audit.record({ actor: { type: "customer", id: user.id, email: user.email }, action: "automation.deleted", target: { type: "automation", id, label: current.name }, subjectUserId: user.id, result: "success" });
    return null;
  }

  async deliveries(userId: string, id: string, q: { outcome?: DeliveryOutcome; page?: number; pageSize?: number }) {
    const a = await this.load(userId, id);
    const page = Math.max(1, q.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, q.pageSize ?? 20));
    const states: Prisma.CommentEventWhereInput =
      q.outcome === "sent" ? { state: "SENT" }
      : q.outcome === "skipped" ? { OR: [{ state: { in: ["NOT_MATCHED", "IGNORED"] } }, { state: "INELIGIBLE", reason: { in: ["already_replied", "automation_paused", "own_comment"] } }] }
      : q.outcome === "not_sent" ? { OR: [{ state: { in: ["FAILED", "AMBIGUOUS"] } }, { state: "INELIGIBLE", NOT: { reason: { in: ["already_replied", "automation_paused", "own_comment"] } } }] }
      : { state: { in: HISTORY_STATES } };
    const where: Prisma.CommentEventWhereInput = { automationId: id, userId, ...states };
    const [rows, total] = await this.db.asUser(userId, (tx) => Promise.all([tx.commentEvent.findMany({ where, orderBy: { receivedAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }), tx.commentEvent.count({ where })]));
    return { items: rows.map((e) => toDeliveryEvent(e, a.name, a.account.username)), page, pageSize, total };
  }
}

const accountSel = { id: true, username: true, connectionStatus: true, permissionStatus: true, reelsCapability: true } as const;

export function fieldsOf(a: AutomationRow): AutomationFields {
  return {
    name: a.name,
    accountId: a.accountId,
    mediaId: a.igMediaId,
    trigger: a.triggerType === "keyword" ? { type: "keyword", keywords: a.keywords } : { type: "any_comment" },
    reply: { text: a.replyText, links: a.replyLinks },
  };
}
