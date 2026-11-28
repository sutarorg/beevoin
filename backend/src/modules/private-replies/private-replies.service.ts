import { Inject, Injectable } from "@nestjs/common";
import { AuditService } from "../../common/audit.js";
import { APP_CONFIG, type AppConfig } from "../../common/config.js";
import { currentCorrelationId } from "../../common/context.js";
import { Db, isUniqueViolation } from "../../common/db.js";
import { ApiError, Errors } from "../../common/errors.js";
import { log } from "../../common/logger.js";
import type { CommentEvent, DeliveryReason, InstagramAccount, ReplyAttempt } from "../../generated/prisma/client.js";
import { matchComment } from "../../shared/keywords.js";
import { composeReply, utf8Bytes } from "../../shared/message.js";
import { InstagramService } from "../instagram/instagram.service.js";
import { MetaApiError, MetaClient, type SendOutcome } from "../instagram/meta-client.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { isEntitled, SubscriptionsService } from "../subscriptions/subscriptions.service.js";
import { UsageService } from "../usage/usage.service.js";

/** Meta: a private reply must be sent within 7 days of the comment. A safety margin of one hour is kept. */
const REPLY_WINDOW_MS = 7 * 86_400_000 - 3_600_000;
/** In-flight records older than this are treated as interrupted (function crash/timeout). */
const STUCK_AFTER_MS = 5 * 60_000;

export interface CommentChange {
  igAccountId: string;
  commentId: string;
  text: string;
  mediaId: string | null;
  mediaProductType: string | null;
  fromId: string | null;
  fromUsername: string | null;
  parentId: string | null;
}

export type ProcessResult = { state: CommentEvent["state"]; reason: DeliveryReason | null; duplicate: boolean; commentEventId: string | null };

const failureReason = (c: Exclude<SendOutcome, { kind: "sent" }>["classification"]): DeliveryReason => {
  switch (c) {
    case "rate_limited":
      return "rate_limited";
    case "token_expired":
    case "permission_error":
      return "permission_missing";
    case "window_expired":
      return "reply_window_expired";
    case "recipient_unavailable":
      return "recipient_unavailable";
    case "timeout":
      return "outcome_unknown";
    default:
      return "instagram_error";
  }
};

/** Classifications that a person may retry (only from a definite FAILED, never from AMBIGUOUS). */
const RETRYABLE: ReadonlySet<string> = new Set(["rate_limited", "platform_error"]);

/**
 * The reply pipeline, executed synchronously inside the webhook request (owner decision D2: no queues):
 * dedupe → match → entitlement → reserve → SENDING → Meta send (no DB transaction open) → persist outcome.
 */
@Injectable()
export class PrivateRepliesService {
  constructor(
    private readonly db: Db,
    private readonly ig: InstagramService,
    private readonly meta: MetaClient,
    private readonly subs: SubscriptionsService,
    private readonly usage: UsageService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Records the comment exactly once. Returns null when this comment was already seen (Meta retry/duplicate).
   */
  async record(change: CommentChange, webhookEventId: string | null, opts: { keepText?: boolean } = {}): Promise<CommentEvent | null> {
    // Owner is resolved up front so comments left RECEIVED (time budget) are visible to — and retryable by — their owner.
    const owner = await this.db.system.instagramAccount.findFirst({ where: { igAccountId: change.igAccountId, connectionStatus: { not: "disconnected" } }, select: { id: true, userId: true } });
    try {
      return await this.db.system.commentEvent.create({
        data: {
          accountId: owner?.id ?? null,
          userId: owner?.userId ?? null,
          igAccountId: change.igAccountId,
          commentId: change.commentId,
          igMediaId: change.mediaId,
          mediaProductType: change.mediaProductType,
          commenterIgId: change.fromId,
          commenterUsername: change.fromUsername?.slice(0, 60) ?? null,
          textExcerpt: change.text.slice(0, 120),
          // Full text is kept only while the comment waits for processing (time budget exhausted); cleared after.
          pendingText: opts.keepText ? change.text.slice(0, 2200) : null,
          webhookEventId,
          correlationId: currentCorrelationId(),
        },
      });
    } catch (e) {
      if (isUniqueViolation(e)) return null;
      throw e;
    }
  }

  private async finish(ev: CommentEvent, state: CommentEvent["state"], reason: DeliveryReason | null, extra: { accountId?: string; userId?: string; automationId?: string | null; matchedKeyword?: string | null } = {}): Promise<ProcessResult> {
    await this.db.system.commentEvent.update({ where: { id: ev.id }, data: { state, reason, pendingText: null, ...extra } });
    return { state, reason, duplicate: false, commentEventId: ev.id };
  }

  /** Full pipeline for one comment. */
  async process(change: CommentChange, webhookEventId: string | null): Promise<ProcessResult> {
    const ev = await this.record(change, webhookEventId);
    if (!ev) return { state: "IGNORED", reason: "already_replied", duplicate: true, commentEventId: null };
    return this.evaluateAndSend(ev, change.text);
  }

  async evaluateAndSend(ev: CommentEvent, text: string, opts: { attempt?: number } = {}): Promise<ProcessResult> {
    const account = await this.db.system.instagramAccount.findFirst({ where: { igAccountId: ev.igAccountId, connectionStatus: { not: "disconnected" } } });
    if (!account) return this.finish(ev, "IGNORED", "no_automation");
    const ids = { accountId: account.id, userId: account.userId };
    if (ev.commenterIgId === account.igAccountId || (ev.commenterUsername && ev.commenterUsername.toLowerCase() === account.username.toLowerCase())) {
      return this.finish(ev, "IGNORED", "own_comment", ids);
    }
    if (!ev.igMediaId) return this.finish(ev, "IGNORED", "unsupported_event", ids);

    const automation = await this.db.system.automation.findFirst({
      where: { accountId: account.id, igMediaId: ev.igMediaId, status: "active" },
      orderBy: [{ publishedAt: "asc" }, { id: "asc" }],
    });
    if (!automation) {
      const paused = await this.db.system.automation.findFirst({ where: { accountId: account.id, igMediaId: ev.igMediaId, status: "paused" }, select: { id: true } });
      return paused ? this.finish(ev, "INELIGIBLE", "automation_paused", { ...ids, automationId: paused.id }) : this.finish(ev, "IGNORED", "no_automation", ids);
    }
    const withAuto = { ...ids, automationId: automation.id };

    // Deterministic matching (beevo-keyword-v1).
    let matched: string | null = null;
    if (automation.triggerType === "keyword") {
      matched = matchComment(text, automation.keywords);
      if (!matched) return this.finish(ev, "NOT_MATCHED", "keyword_not_matched", withAuto);
    }
    const m = { ...withAuto, matchedKeyword: matched };

    // Entitlement and eligibility.
    const owner = await this.db.system.profile.findUnique({ where: { id: account.userId }, select: { status: true } });
    const sub = await this.subs.current(account.userId);
    if (owner?.status !== "active" || !isEntitled(sub)) return this.finish(ev, "INELIGIBLE", "subscription_inactive", m);
    // After a downgrade, only the oldest N connected accounts (N = plan allowance) keep sending.
    const connected = await this.db.system.instagramAccount.findMany({ where: { userId: account.userId, connectionStatus: { not: "disconnected" } }, orderBy: { connectedAt: "asc" }, select: { id: true } });
    const rank = connected.findIndex((a) => a.id === account.id);
    const allowance = (await this.subs.entitlements(account.userId)).entitlements?.instagramAccounts ?? 0;
    if (rank < 0 || rank >= allowance) return this.finish(ev, "INELIGIBLE", "account_over_allowance", m);
    if (account.connectionStatus !== "connected" || account.permissionStatus !== "granted") return this.finish(ev, "INELIGIBLE", "permission_missing", m);
    const product = (ev.mediaProductType ?? "").toUpperCase();
    if ((product === "REELS" || automation.mediaType === "reel") && !account.reelsCapability) return this.finish(ev, "INELIGIBLE", "reels_not_supported", m);
    if (Date.now() - ev.receivedAt.getTime() > REPLY_WINDOW_MS) return this.finish(ev, "INELIGIBLE", "reply_window_expired", m);

    const message = composeReply(automation.replyText, automation.replyLinks);
    if (!message || utf8Bytes(message) > 1000) return this.finish(ev, "INELIGIBLE", "unsupported_event", m);

    // Reserve one unit of usage and claim the comment — one short transaction.
    const period = await this.usage.ensurePeriod(sub);
    const attemptNo = opts.attempt ?? 1;
    const attempt = await this.db.tx(async (tx) => {
      const ok = await this.usage.reserve(tx, period.id);
      if (!ok) return null;
      const a = await tx.replyAttempt.create({ data: { commentEventId: ev.id, attempt: attemptNo, state: "RESERVED", usagePeriodId: period.id, reservationHeld: true, replyBytes: utf8Bytes(message) } });
      await tx.commentEvent.update({ where: { id: ev.id }, data: { state: "RESERVED", reason: null, pendingText: null, ...m } });
      return a;
    });
    if (!attempt) {
      void this.notifications.replyAllowance(account.userId, period.periodStart, "reached", period.replyLimit);
      return this.finish(ev, "INELIGIBLE", "reply_allowance_reached", m);
    }
    return this.send(ev, attempt, account, message);
  }

  private async send(ev: CommentEvent, attempt: ReplyAttempt, account: InstagramAccount, message: string): Promise<ProcessResult> {
    const token = await this.ig.usableToken(account);
    if (!token) return this.settleFailed(ev, attempt, "permission_error", { httpStatus: null, code: null, subcode: null, type: null, message: "no usable token", fbtraceId: null }, 0);

    // SENDING is committed BEFORE the external call: if the process dies mid-call the record shows an
    // in-flight send (later treated as AMBIGUOUS), never a "not sent" that could be retried into a duplicate.
    await this.db.tx(async (tx) => {
      await tx.replyAttempt.update({ where: { id: attempt.id }, data: { state: "SENDING", startedAt: new Date() } });
      await tx.commentEvent.update({ where: { id: ev.id }, data: { state: "SENDING" } });
    });

    let outcome: SendOutcome;
    try {
      outcome = await this.meta.sendPrivateReply(account.igAccountId, token, ev.commentId, message);
    } catch (e) {
      // Configuration errors etc. thrown before any network I/O → definitely not sent.
      log.error("reply.send_threw", { error: e instanceof Error ? e : String(e) });
      return this.settleFailed(ev, attempt, "platform_error", { httpStatus: null, code: null, subcode: null, type: null, message: "send not attempted", fbtraceId: null }, 0);
    }

    if (outcome.kind === "sent") {
      const updated = await this.db.tx(async (tx) => {
        await tx.replyAttempt.update({ where: { id: attempt.id }, data: { state: "SENT", classification: "ok", httpStatus: outcome.httpStatus, messageId: outcome.messageId, reservationHeld: false, finishedAt: new Date(), durationMs: outcome.durationMs } });
        await this.usage.confirm(tx, attempt.usagePeriodId!);
        await tx.commentEvent.update({ where: { id: ev.id }, data: { state: "SENT", reason: null } });
        return tx.usagePeriod.findUnique({ where: { id: attempt.usagePeriodId! } });
      });
      if (updated) {
        if (updated.confirmed >= updated.replyLimit) void this.notifications.replyAllowance(account.userId, updated.periodStart, "reached", updated.replyLimit);
        else if (updated.confirmed >= Math.ceil(updated.replyLimit * 0.8)) void this.notifications.replyAllowance(account.userId, updated.periodStart, "low", updated.replyLimit);
      }
      log.info("reply.sent", { commentEventId: ev.id, ms: outcome.durationMs });
      return { state: "SENT", reason: null, duplicate: false, commentEventId: ev.id };
    }
    if (outcome.kind === "failed") {
      if (outcome.classification === "token_expired" || outcome.classification === "permission_error") await this.ig.markNeedsReconnect(account, outcome.classification === "token_expired" ? "expired" : "missing");
      return this.settleFailed(ev, attempt, outcome.classification, outcome.error, outcome.durationMs);
    }
    // AMBIGUOUS: reservation stays held, never re-sent automatically.
    await this.db.tx(async (tx) => {
      await tx.replyAttempt.update({
        where: { id: attempt.id },
        data: { state: "AMBIGUOUS", classification: outcome.classification, httpStatus: outcome.error.httpStatus, errorCode: outcome.error.code, errorSubcode: outcome.error.subcode, errorType: outcome.error.type, errorMessage: outcome.error.message, fbtraceId: outcome.error.fbtraceId, finishedAt: new Date(), durationMs: outcome.durationMs },
      });
      await tx.commentEvent.update({ where: { id: ev.id }, data: { state: "AMBIGUOUS", reason: "outcome_unknown" } });
    });
    log.warn("reply.ambiguous", { commentEventId: ev.id, classification: outcome.classification, ms: outcome.durationMs });
    return { state: "AMBIGUOUS", reason: "outcome_unknown", duplicate: false, commentEventId: ev.id };
  }

  private async settleFailed(ev: CommentEvent, attempt: ReplyAttempt, classification: Exclude<SendOutcome, { kind: "sent" }>["classification"], error: MetaApiError["info"], durationMs: number): Promise<ProcessResult> {
    const reason = failureReason(classification);
    await this.db.tx(async (tx) => {
      await tx.replyAttempt.update({
        where: { id: attempt.id },
        data: { state: "FAILED", classification, httpStatus: error.httpStatus, errorCode: error.code, errorSubcode: error.subcode, errorType: error.type, errorMessage: error.message, fbtraceId: error.fbtraceId, reservationHeld: false, finishedAt: new Date(), durationMs },
      });
      if (attempt.usagePeriodId) await this.usage.release(tx, attempt.usagePeriodId);
      await tx.commentEvent.update({ where: { id: ev.id }, data: { state: "FAILED", reason } });
    });
    log.info("reply.failed", { commentEventId: ev.id, classification });
    return { state: "FAILED", reason, duplicate: false, commentEventId: ev.id };
  }

  /**
   * Inline recovery for interrupted requests (no scheduler): RESERVED never reached SENDING → definitely not sent
   * → FAILED + release. SENDING for too long → AMBIGUOUS (reservation held). Bounded per call.
   */
  async sweepInterrupted(limit = 50): Promise<{ failed: number; ambiguous: number }> {
    const cutoff = new Date(Date.now() - STUCK_AFTER_MS);
    const stuck = await this.db.system.replyAttempt.findMany({ where: { state: { in: ["RESERVED", "SENDING"] }, startedAt: { lt: cutoff } }, take: limit });
    let failed = 0;
    let ambiguous = 0;
    for (const a of stuck) {
      await this.db.tx(async (tx) => {
        const claimed = await tx.replyAttempt.updateMany({ where: { id: a.id, state: a.state }, data: a.state === "RESERVED" ? { state: "FAILED", classification: "platform_error", reservationHeld: false, errorMessage: "interrupted before sending", finishedAt: new Date() } : { state: "AMBIGUOUS", classification: "timeout", errorMessage: "interrupted while sending", finishedAt: new Date() } });
        if (claimed.count !== 1) return;
        if (a.state === "RESERVED") {
          if (a.usagePeriodId) await this.usage.release(tx, a.usagePeriodId);
          await tx.commentEvent.update({ where: { id: a.commentEventId }, data: { state: "FAILED", reason: "instagram_error" } });
          failed++;
        } else {
          await tx.commentEvent.update({ where: { id: a.commentEventId }, data: { state: "AMBIGUOUS", reason: "outcome_unknown" } });
          ambiguous++;
        }
      });
    }
    return { failed, ambiguous };
  }

  // ───────────── Manual actions (synchronous, bounded, audited) ─────────────

  /**
   * Retries definite failures (rate limit / transient platform error) and comments left RECEIVED by an exhausted
   * webhook time budget. Never touches AMBIGUOUS. Only within Meta's 7-day window. At most `limit` per call.
   */
  async retryEligible(scope: { userId: string; automationId?: string; commentEventId?: string }, actor: { type: "customer" | "admin"; id: string; email: string }, limit = 20) {
    if (!this.config.meta) throw Errors.notConfigured("meta");
    const since = new Date(Date.now() - REPLY_WINDOW_MS);
    // Unprocessed comments have no automation yet: an automation-scoped retry also covers them on that automation's account.
    let automationScope = {};
    if (scope.automationId) {
      const auto = await this.db.system.automation.findFirst({ where: { id: scope.automationId, userId: scope.userId }, select: { accountId: true } });
      if (!auto) throw Errors.notFound("That automation");
      automationScope = { AND: [{ OR: [{ automationId: scope.automationId }, { automationId: null, accountId: auto.accountId, state: "RECEIVED" as const }] }] };
    }
    const candidates = await this.db.system.commentEvent.findMany({
      where: {
        userId: scope.userId,
        ...automationScope,
        ...(scope.commentEventId ? { id: scope.commentEventId } : {}),
        receivedAt: { gt: since },
        OR: [{ state: "RECEIVED", receivedAt: { lt: new Date(Date.now() - 60_000) } }, { state: "FAILED", reason: { in: ["rate_limited", "instagram_error"] } }],
      },
      include: { attempts: { orderBy: { attempt: "desc" } } },
      orderBy: { receivedAt: "asc" },
      take: limit,
    });
    const results: { commentEventId: string; state: string }[] = [];
    for (const ev of candidates) {
      if (ev.attempts.some((a) => a.state === "AMBIGUOUS" || a.state === "SENT" || a.reconciledAt)) continue;
      const last = ev.attempts[0];
      if (last && !RETRYABLE.has(last.classification)) continue;
      // Claim the event so two concurrent retries can't both send.
      const claimed = await this.db.system.commentEvent.updateMany({ where: { id: ev.id, state: ev.state, updatedAt: ev.updatedAt }, data: { state: "RECEIVED" } });
      if (claimed.count !== 1) continue;
      const fresh = await this.db.system.commentEvent.findUniqueOrThrow({ where: { id: ev.id } });
      const r = await this.evaluateAndSend(fresh, ev.pendingText ?? ev.textExcerpt ?? "", { attempt: (last?.attempt ?? 0) + 1 });
      results.push({ commentEventId: ev.id, state: r.state });
    }
    await this.audit.record({ actor: { type: actor.type, id: actor.id, email: actor.email }, action: "replies.retry_requested", target: { type: scope.automationId ? "automation" : "customer", id: scope.automationId ?? scope.userId }, subjectUserId: scope.userId, result: "success", metadata: { attempted: results.length, sent: results.filter((r) => r.state === "SENT").length } });
    return { attempted: results.length, results };
  }

  /**
   * Checks an AMBIGUOUS send with Meta (Conversations API). Found → SENT (usage confirmed).
   * Not found → stays AMBIGUOUS; an admin may then resolve it as not sent (reservation released, no retry).
   */
  async reconcile(commentEventId: string, actor: { id: string; email: string }) {
    const ev = await this.db.system.commentEvent.findUnique({ where: { id: commentEventId }, include: { attempts: { where: { state: "AMBIGUOUS" } } } });
    const attempt = ev?.attempts[0];
    if (!ev || !attempt) throw Errors.notFound("That ambiguous reply");
    const account = ev.accountId ? await this.db.system.instagramAccount.findUnique({ where: { id: ev.accountId } }) : null;
    const token = account ? await this.ig.usableToken(account) : null;
    if (!account || !token || !ev.commenterIgId) throw new ApiError(409, "conflict", "Beevo can’t check this with Instagram because the account isn’t connected.");
    let messageId: string | null;
    try {
      messageId = await this.meta.findSentMessage(account.igAccountId, token, ev.commenterIgId, attempt.startedAt);
    } catch {
      throw Errors.unavailable("meta", "Instagram didn’t answer the check. The reply stays marked as unknown.");
    }
    if (messageId) {
      await this.db.tx(async (tx) => {
        const n = await tx.replyAttempt.updateMany({ where: { id: attempt.id, state: "AMBIGUOUS" }, data: { state: "SENT", classification: "ok", messageId, reservationHeld: false, reconciledAt: new Date(), reconciledBy: actor.email } });
        if (n.count !== 1) return;
        if (attempt.usagePeriodId) await this.usage.confirm(tx, attempt.usagePeriodId);
        await tx.commentEvent.update({ where: { id: ev.id }, data: { state: "SENT", reason: null } });
      });
    }
    await this.audit.record({ actor: { type: "admin", id: actor.id, email: actor.email }, action: "reply.reconciled", target: { type: "customer", id: ev.userId ?? "unknown" }, subjectUserId: ev.userId, result: "success", metadata: { commentEventId, found: Boolean(messageId) } });
    return { commentEventId, outcome: messageId ? ("confirmed_sent" as const) : ("not_found" as const) };
  }

  /** Admin decision after a negative reconciliation: mark as not sent and release the reservation. Never re-sent. */
  async resolveNotSent(commentEventId: string, actor: { id: string; email: string }, reason: string) {
    const ev = await this.db.system.commentEvent.findUnique({ where: { id: commentEventId }, include: { attempts: { where: { state: "AMBIGUOUS" } } } });
    const attempt = ev?.attempts[0];
    if (!ev || !attempt) throw Errors.notFound("That ambiguous reply");
    await this.db.tx(async (tx) => {
      const n = await tx.replyAttempt.updateMany({ where: { id: attempt.id, state: "AMBIGUOUS" }, data: { state: "FAILED", reservationHeld: false, reconciledAt: new Date(), reconciledBy: actor.email } });
      if (n.count !== 1) return;
      if (attempt.usagePeriodId) await this.usage.release(tx, attempt.usagePeriodId);
      await tx.commentEvent.update({ where: { id: ev.id }, data: { state: "FAILED", reason: "marked_not_delivered" } });
    });
    await this.audit.record({ actor: { type: "admin", id: actor.id, email: actor.email }, action: "reply.resolved_not_sent", target: { type: "customer", id: ev.userId ?? "unknown" }, subjectUserId: ev.userId, result: "success", reason, metadata: { commentEventId } });
    return { commentEventId, state: "FAILED" as const };
  }
}
