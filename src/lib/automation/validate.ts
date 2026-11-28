import type {
  Automation, AutomationDraft, AutomationInput, InstagramAccount, InstagramMedia, ValidationCode, ValidationField, ValidationIssue,
} from "@/lib/api/dashboard-contracts";
import { checkKeyword, keywordRules, normalizeKeyword, redundantKeywords } from "./keywords";
import { checkLink, composeReply, replyRules, utf8Bytes } from "./message";

/**
 * Instant, client-side pre-check of a builder draft. Same codes as the backend’s AutomationValidationResult,
 * but the backend remains the final authority (ownership, live account/media state, plan, conflicts).
 */
export const nameRules = { maxLength: 80 } as const;

export type StepId = "account" | "content" | "trigger" | "keywords" | "reply" | "review" | "publish";
export const STEPS: { id: StepId; label: string; title: string }[] = [
  { id: "account", label: "Account", title: "Choose an Instagram account" },
  { id: "content", label: "Content", title: "Choose the post" },
  { id: "trigger", label: "Trigger", title: "Choose when to reply" },
  { id: "keywords", label: "Keywords", title: "Add keywords" },
  { id: "reply", label: "Private reply", title: "Write the private reply" },
  { id: "review", label: "Review", title: "Review your automation" },
  { id: "publish", label: "Publish", title: "Publish" },
];
export const stepIndex = (id: StepId) => STEPS.findIndex((s) => s.id === id);

export const fieldStep: Record<ValidationField, StepId> = {
  account: "account",
  media: "content",
  trigger: "trigger",
  keywords: "keywords",
  reply_text: "reply",
  reply_links: "reply",
  name: "review",
  plan: "review",
  conflict: "review",
};

/** Customer-facing copy per code. Server messages are used only for codes not listed here. */
export const issueCopy: Record<ValidationCode, string> = {
  name_required: "Give this automation a name so you can find it later.",
  name_too_long: `Keep the name to ${nameRules.maxLength} characters or fewer.`,
  account_required: "Choose the Instagram account this automation uses.",
  account_not_found: "This Instagram account is no longer connected to your Beevo account.",
  account_disconnected: "This account is disconnected. Reconnect it to use it.",
  permission_expired: "Instagram permission expired. Reconnect the account to approve Beevo again.",
  permission_missing: "A required Instagram permission wasn’t approved. Reconnect and allow all permissions.",
  not_professional_account: "Only Instagram Business or Creator accounts can be used.",
  account_over_allowance: "This account is beyond your plan’s Instagram account allowance.",
  media_required: "Choose the post this automation watches.",
  media_unavailable: "This post was deleted, archived or can’t be read. Choose another post.",
  media_unsupported: "This type of content isn’t supported. Choose a post.",
  reels_not_supported: "Reels aren’t available for this account yet. Choose a post.",
  comments_disabled: "Comments are turned off on this post, so nobody can trigger a reply.",
  trigger_required: "Choose when Beevo should reply.",
  keywords_required: "Add at least one keyword, or switch to “Any comment”.",
  keyword_empty: "Type a keyword first.",
  keyword_too_long: `Keywords can be up to ${keywordRules.maxLength} characters.`,
  keyword_no_letters: "A keyword needs at least one letter, number or emoji.",
  keyword_duplicate: "That keyword is already added.",
  keywords_too_many: `You can add up to ${keywordRules.maxCount} keywords.`,
  keyword_redundant: "Already covered by a shorter keyword — it can be removed.",
  reply_text_required: "Write the message people will receive.",
  reply_too_long: `The message (text and links together) must be ${replyRules.maxBytes.toLocaleString("en-IN")} bytes or less — Instagram’s limit.`,
  link_invalid: "Enter a complete web address, like https://example.com/guide.",
  link_not_https: "Use a secure https:// link.",
  link_too_long: `Links can be up to ${replyRules.maxLinkLength} characters.`,
  link_duplicate: "This link is already added.",
  links_too_many: `You can add up to ${replyRules.maxLinks} links.`,
  subscription_inactive: "Publishing needs an active plan. You can still save a draft.",
  automation_limit_reached: "All active automation slots on your plan are in use. Pause another automation or change plan.",
  reply_allowance_reached: "Your monthly private-reply allowance is used up. This automation won’t send replies until it resets.",
  automation_conflict: "Another active automation on this post would reply to the same comments.",
  meta_sending_unavailable: "Instagram isn’t accepting private replies for this account right now. Reconnect it or try again later.",
};

const issue = (field: ValidationField, code: ValidationCode, index?: number, severity: "error" | "warning" = "error"): ValidationIssue => ({
  field, code, severity, message: issueCopy[code], ...(index === undefined ? {} : { index }),
});

/** Why an account can’t be used for a new automation, or null when it can. */
export function accountProblem(a: InstagramAccount): ValidationCode | null {
  if (a.connectionStatus === "disconnected") return "account_disconnected";
  if (a.permissionStatus === "expired" || a.connectionStatus === "needs_reconnect") return "permission_expired";
  if (a.permissionStatus === "missing" || a.missingPermissions.length) return "permission_missing";
  if (!a.eligible || a.accountType === "personal") return "not_professional_account";
  if (!a.withinAllowance) return "account_over_allowance";
  return null;
}

export function mediaProblem(m: Pick<InstagramMedia, "eligible" | "ineligibleReason">): ValidationCode | null {
  if (m.eligible) return null;
  switch (m.ineligibleReason) {
    case "unavailable": return "media_unavailable";
    case "reels_not_supported": return "reels_not_supported";
    case "comments_disabled": return "comments_disabled";
    default: return "media_unsupported";
  }
}

export interface DraftContext {
  /** The selected account as listed by the API (undefined → not loaded / not found). */
  account?: InstagramAccount | null;
  /** The selected media, when known to the builder. */
  media?: Pick<InstagramMedia, "eligible" | "ineligibleReason"> | null;
}

export function validateDraft(d: AutomationDraft, ctx: DraftContext = {}): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  // Account
  if (!d.accountId) out.push(issue("account", "account_required"));
  else if (ctx.account === null) out.push(issue("account", "account_not_found"));
  else if (ctx.account) {
    const p = accountProblem(ctx.account);
    if (p) out.push(issue("account", p));
  }
  // Media
  if (!d.mediaId) out.push(issue("media", "media_required"));
  else if (ctx.media) {
    const p = mediaProblem(ctx.media);
    if (p) out.push(issue("media", p));
  }
  // Trigger + keywords
  if (!d.triggerType) out.push(issue("trigger", "trigger_required"));
  if (d.triggerType === "keyword") {
    if (!d.keywords.length) out.push(issue("keywords", "keywords_required"));
    if (d.keywords.length > keywordRules.maxCount) out.push(issue("keywords", "keywords_too_many"));
    d.keywords.forEach((k, i) => {
      const r = checkKeyword(k, d.keywords.slice(0, i));
      if (!r.ok && r.problem !== "keywords_too_many") out.push(issue("keywords", r.problem, i));
    });
    for (const r of redundantKeywords(d.keywords)) out.push(issue("keywords", "keyword_redundant", d.keywords.indexOf(r.keyword), "warning"));
  }
  // Reply
  const text = d.reply.text.trim();
  if (!text) out.push(issue("reply_text", "reply_text_required"));
  const links = d.reply.links;
  if (links.filter((l) => l.trim()).length > replyRules.maxLinks) out.push(issue("reply_links", "links_too_many"));
  links.forEach((l, i) => {
    if (!l.trim()) return;
    const r = checkLink(l, links.slice(0, i));
    if (!r.ok) out.push(issue("reply_links", r.problem, i));
  });
  if (utf8Bytes(composeReply(d.reply.text, links)) > replyRules.maxBytes) out.push(issue("reply_text", "reply_too_long"));
  // Name
  const name = d.name.trim();
  if (!name) out.push(issue("name", "name_required"));
  else if ([...name].length > nameRules.maxLength) out.push(issue("name", "name_too_long"));
  return out;
}

export const errorsFor = (issues: ValidationIssue[], step: StepId) => issues.filter((i) => i.severity === "error" && fieldStep[i.field] === step);

/** Steps that apply to this draft (keywords only for the keyword trigger). */
export function activeSteps(d: Pick<AutomationDraft, "triggerType">): StepId[] {
  return STEPS.map((s) => s.id).filter((id) => id !== "keywords" || d.triggerType !== "any_comment");
}

/** A step is complete when it has no blocking issues. Review/publish completion is decided by the server. */
export function stepComplete(step: StepId, issues: ValidationIssue[], d: AutomationDraft): boolean {
  if (step === "keywords" && d.triggerType === "any_comment") return true;
  if (step === "review" || step === "publish") return false;
  return errorsFor(issues, step).length === 0;
}

/** Furthest step the user may open: every earlier applicable step must be complete. */
export function furthestReachable(issues: ValidationIssue[], d: AutomationDraft): StepId {
  const steps = activeSteps(d);
  for (const s of steps) {
    if (s === "review") return "review";
    if (!stepComplete(s, issues, d)) return s;
  }
  return "review";
}

/** A short default name built from the user’s own choices (never invented content). */
type NameMedia = Pick<InstagramMedia, "caption" | "type" | "postedAt">;

function nameWhere(media?: NameMedia | null): string {
  const cap = media?.caption?.trim().replace(/\s+/g, " ");
  return cap ? `“${[...cap].slice(0, 28).join("").trimEnd()}${[...cap].length > 28 ? "…" : ""}”` : media?.postedAt ? `post of ${new Date(media.postedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : "post";
}

export function suggestName(d: AutomationDraft, media?: NameMedia | null): string {
  const trig = d.triggerType === "keyword" && d.keywords.length ? d.keywords.slice(0, 2).map((k) => k.toUpperCase()).join(", ") : "Any comment";
  return [...`${trig} on ${nameWhere(media)}`].slice(0, nameRules.maxLength).join("");
}

/**
 * True when `name` is empty or still has the exact shape of a Beevo suggestion for this post
 * ("Any comment on …" / "KEYWORD, KEYWORD on …"), so it can be refreshed after the trigger or
 * keywords change. A name the person typed themselves never matches and is never overwritten.
 */
export function isSuggestedName(name: string, media?: NameMedia | null): boolean {
  const n = name.trim();
  if (!n) return true;
  const suffix = ` on ${nameWhere(media)}`;
  const full = [...n];
  if (full.length >= nameRules.maxLength) return false; // truncated suggestions are left alone
  if (!n.endsWith(suffix)) return false;
  const trig = n.slice(0, -suffix.length);
  return trig === "Any comment" || (trig.length > 0 && trig === trig.toUpperCase() && trig !== trig.toLowerCase());
}

export function toInput(d: AutomationDraft, requestKey: string, publish: boolean): AutomationInput {
  return {
    name: d.name.trim(),
    accountId: d.accountId ?? "",
    mediaId: d.mediaId ?? "",
    trigger: d.triggerType === "keyword" ? { type: "keyword", keywords: d.keywords.map(normalizeKeyword) } : { type: "any_comment" },
    reply: { text: d.reply.text.replace(/\r\n?/g, "\n").trim(), links: d.reply.links.map((l) => l.trim()).filter(Boolean) },
    publish,
    requestKey,
  };
}

export const emptyDraft = (): AutomationDraft => ({ name: "", accountId: null, mediaId: null, triggerType: null, keywords: [], reply: { text: "", links: [] } });

export function draftFromAutomation(a: Automation): AutomationDraft {
  return {
    name: a.name,
    accountId: a.account.id,
    mediaId: a.media.id,
    triggerType: a.trigger.type,
    keywords: a.trigger.type === "keyword" ? [...a.trigger.keywords] : [],
    reply: { text: a.reply.text, links: [...a.reply.links] },
  };
}

export function sameDraft(a: AutomationDraft, b: AutomationDraft): boolean {
  return JSON.stringify(normalizeForCompare(a)) === JSON.stringify(normalizeForCompare(b));
}
function normalizeForCompare(d: AutomationDraft) {
  return {
    ...d,
    name: d.name.trim(),
    keywords: d.triggerType === "keyword" ? d.keywords : [],
    reply: { text: d.reply.text.trim(), links: d.reply.links.map((l) => l.trim()).filter(Boolean) },
  };
}
