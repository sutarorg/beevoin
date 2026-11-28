import { Inject, Injectable } from "@nestjs/common";
import { APP_CONFIG, type AppConfig } from "../../common/config.js";
import { Db } from "../../common/db.js";
import type { AutomationStatus } from "../../generated/prisma/client.js";
import { issueCopy, nameRules, type ValidationCode, type ValidationField } from "../../shared/issue-copy.js";
import { checkKeyword, keywordRules, normalizeKeyword, redundantKeywords } from "../../shared/keywords.js";
import { checkLink, cleanReplyText, composeReply, replyRules, utf8Bytes } from "../../shared/message.js";
import type { PlanId } from "../../shared/plans.js";
import { InstagramService, type MediaIneligibleReason } from "../instagram/instagram.service.js";
import { isEntitled, SubscriptionsService } from "../subscriptions/subscriptions.service.js";
import { UsageService, type UsageDto } from "../usage/usage.service.js";

export type Trigger = { type: "any_comment" } | { type: "keyword"; keywords: string[] };
export interface AutomationFields { name: string; accountId: string; mediaId: string; trigger: Trigger; reply: { text: string; links: string[] } }

export interface ValidationIssue { field: ValidationField; code: ValidationCode; severity: "error" | "warning"; message: string; index?: number }
export interface AutomationConflict { automationId: string; automationName: string; status: AutomationStatus; reason: "any_comment_overlap" | "keyword_overlap"; overlappingKeywords: string[] }
export interface ValidationResult {
  valid: boolean;
  intent: "draft" | "publish";
  issues: ValidationIssue[];
  conflicts: AutomationConflict[];
  usage: UsageDto | null;
  plan: { id: PlanId; status: string } | null;
  checkedAt: string;
}

/** Normalised, storable form of the input (canonical keywords, cleaned text, canonical links). */
export interface NormalisedAutomation {
  name: string;
  accountId: string;
  mediaId: string;
  triggerType: "any_comment" | "keyword";
  keywords: string[];
  replyText: string;
  replyLinks: string[];
  media: { type: "image" | "carousel" | "video" | "reel"; caption: string | null; thumbnailUrl: string | null; permalink: string | null; postedAt: Date | null } | null;
}

const issue = (field: ValidationField, code: ValidationCode, severity: "error" | "warning" = "error", index?: number): ValidationIssue => ({
  field,
  code,
  severity,
  message: issueCopy[code],
  ...(index === undefined ? {} : { index }),
});

/** Errors that still block saving a DRAFT. Everything else is downgraded to a warning for drafts. */
const DRAFT_BLOCKING = new Set<ValidationCode>(["name_required", "name_too_long", "account_required", "account_not_found", "media_required", "links_too_many", "keywords_too_many"]);

const mediaReasonCode = (r: MediaIneligibleReason): ValidationCode =>
  r === "unavailable" ? "media_unavailable" : r === "reels_not_supported" ? "reels_not_supported" : r === "comments_disabled" ? "comments_disabled" : "media_unsupported";

/** Conflict rule (phase-3 handoff §6): same media, both active; any_comment overlaps everything; keyword sets overlap on a shared canonical keyword. */
export function findOverlap(a: { triggerType: string; keywords: string[] }, b: { triggerType: string; keywords: string[] }): { reason: "any_comment_overlap" | "keyword_overlap"; overlappingKeywords: string[] } | null {
  if (a.triggerType === "any_comment" || b.triggerType === "any_comment") return { reason: "any_comment_overlap", overlappingKeywords: [] };
  const shared = a.keywords.filter((k) => b.keywords.includes(k));
  return shared.length ? { reason: "keyword_overlap", overlappingKeywords: shared } : null;
}

@Injectable()
export class AutomationValidationService {
  constructor(
    private readonly db: Db,
    private readonly ig: InstagramService,
    private readonly subs: SubscriptionsService,
    private readonly usage: UsageService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  normalise(input: AutomationFields): Omit<NormalisedAutomation, "media"> {
    const keywords = input.trigger.type === "keyword" ? Array.from(new Set(input.trigger.keywords.map(normalizeKeyword).filter(Boolean))) : [];
    const links: string[] = [];
    for (const l of input.reply.links) {
      if (!l.trim()) continue;
      const r = checkLink(l, links);
      links.push(r.url);
    }
    return { name: input.name.trim(), accountId: input.accountId, mediaId: input.mediaId, triggerType: input.trigger.type, keywords, replyText: cleanReplyText(input.reply.text).trim(), replyLinks: links };
  }

  /**
   * Full server-side validation. `fresh` re-checks the media with Instagram (used for publish/resume);
   * `excludeAutomationId` is the automation being edited (not counted against limits or conflicts).
   */
  async validate(userId: string, intent: "draft" | "publish", input: AutomationFields, opts: { excludeAutomationId?: string | null; currentStatus?: AutomationStatus | null } = {}): Promise<{ result: ValidationResult; normalised: NormalisedAutomation }> {
    const issues: ValidationIssue[] = [];
    const conflicts: AutomationConflict[] = [];
    const norm = this.normalise(input);
    let media: NormalisedAutomation["media"] = null;

    // Name
    if (!norm.name) issues.push(issue("name", "name_required"));
    else if ([...norm.name].length > nameRules.maxLength) issues.push(issue("name", "name_too_long"));

    // Account
    const { sub, entitlements } = await this.subs.entitlements(userId);
    let accountOk = false;
    if (!input.accountId) issues.push(issue("account", "account_required"));
    else {
      const accounts = await this.ig.listAccounts(userId);
      const acc = accounts.find((a) => a.id === input.accountId);
      if (!acc) issues.push(issue("account", "account_not_found"));
      else {
        accountOk = true;
        if (acc.connectionStatus === "disconnected") issues.push(issue("account", "account_disconnected"));
        else if (acc.permissionStatus === "expired" || acc.connectionStatus === "needs_reconnect") issues.push(issue("account", "permission_expired"));
        else if (acc.permissionStatus === "missing" || acc.missingPermissions.length) issues.push(issue("account", "permission_missing"));
        else if (acc.accountType !== "business" && acc.accountType !== "creator") issues.push(issue("account", "not_professional_account"));
        else if (entitlements && !acc.withinAllowance) issues.push(issue("account", "account_over_allowance"));
      }
    }

    // Media
    if (!input.mediaId) issues.push(issue("media", "media_required"));
    else if (accountOk) {
      if (intent === "publish") {
        try {
          const check = await this.ig.checkMedia(userId, input.accountId, input.mediaId);
          if (!check.eligible && check.reason) issues.push(issue("media", mediaReasonCode(check.reason)));
          if (check.media) media = { type: check.media.type, caption: check.media.caption, thumbnailUrl: check.media.thumbnailUrl, permalink: check.media.permalink, postedAt: new Date(check.media.postedAt) };
        } catch {
          issues.push(issue("media", "media_unavailable"));
        }
      } else {
        const cached = await this.db.system.instagramMedia.findFirst({ where: { accountId: input.accountId, igMediaId: input.mediaId } });
        const acc = await this.db.system.instagramAccount.findUnique({ where: { id: input.accountId }, select: { reelsCapability: true } });
        if (cached && acc) {
          const reason = this.ig.mediaEligibility(acc, cached);
          if (reason) issues.push(issue("media", mediaReasonCode(reason)));
          media = { type: cached.type, caption: cached.caption, thumbnailUrl: cached.thumbnailUrl, permalink: cached.permalink, postedAt: cached.postedAt };
        } else issues.push(issue("media", "media_unavailable"));
      }
    }

    // Trigger + keywords (beevo-keyword-v1)
    if (input.trigger.type === "keyword") {
      const kws = input.trigger.keywords;
      if (!kws.length) issues.push(issue("keywords", "keywords_required"));
      if (kws.length > keywordRules.maxCount) issues.push(issue("keywords", "keywords_too_many"));
      kws.forEach((k, i) => {
        const r = checkKeyword(k, kws.slice(0, i));
        if (!r.ok && r.problem !== "keywords_too_many") issues.push(issue("keywords", r.problem, "error", i));
      });
      for (const r of redundantKeywords(kws)) issues.push(issue("keywords", "keyword_redundant", "warning", kws.indexOf(r.keyword)));
    }

    // Reply (one initial private reply: text + up to 3 links, ≤1000 UTF-8 bytes composed)
    if (!cleanReplyText(input.reply.text).trim()) issues.push(issue("reply_text", "reply_text_required"));
    const links = input.reply.links;
    if (links.filter((l) => l.trim()).length > replyRules.maxLinks) issues.push(issue("reply_links", "links_too_many"));
    links.forEach((l, i) => {
      if (!l.trim()) return;
      const r = checkLink(l, links.slice(0, i));
      if (!r.ok) issues.push(issue("reply_links", r.problem, "error", i));
    });
    if (utf8Bytes(composeReply(input.reply.text, links)) > replyRules.maxBytes) issues.push(issue("reply_text", "reply_too_long"));

    // Plan, conflicts and sending availability: only for publish.
    let usage: UsageDto | null = null;
    if (intent === "publish") {
      if (!isEntitled(sub) || !entitlements) issues.push(issue("plan", "subscription_inactive"));
      else {
        usage = await this.usage.forUser(userId);
        const otherActive = await this.db.system.automation.count({ where: { userId, status: "active", ...(opts.excludeAutomationId ? { id: { not: opts.excludeAutomationId } } : {}) } });
        if (otherActive >= entitlements.activeAutomations) issues.push(issue("plan", "automation_limit_reached"));
        if (usage && usage.successfulReplies.used >= usage.successfulReplies.limit) issues.push(issue("plan", "reply_allowance_reached", "warning"));
      }
      if (!this.config.meta) issues.push(issue("account", "meta_sending_unavailable"));
      if (input.accountId && input.mediaId) {
        const others = await this.db.system.automation.findMany({
          where: { userId, accountId: input.accountId, igMediaId: input.mediaId, status: "active", ...(opts.excludeAutomationId ? { id: { not: opts.excludeAutomationId } } : {}) },
          select: { id: true, name: true, status: true, triggerType: true, keywords: true },
        });
        for (const o of others) {
          const ov = findOverlap({ triggerType: norm.triggerType, keywords: norm.keywords }, o);
          if (ov) conflicts.push({ automationId: o.id, automationName: o.name, status: o.status, ...ov });
        }
        if (conflicts.length) issues.push(issue("conflict", "automation_conflict"));
      }
    }

    if (intent === "draft") for (const i of issues) if (i.severity === "error" && !DRAFT_BLOCKING.has(i.code)) i.severity = "warning";

    const valid = !issues.some((i) => i.severity === "error");
    return {
      result: { valid, intent, issues, conflicts, usage, plan: sub ? { id: sub.plan, status: sub.status } : null, checkedAt: new Date().toISOString() },
      normalised: { ...norm, media },
    };
  }
}


